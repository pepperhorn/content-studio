import assert from 'node:assert/strict'
import test from 'node:test'
import { sql } from 'drizzle-orm'
import { MiB } from '../../packages/contracts/domain.ts'
import { sha } from '../../packages/core/access.ts'
import { fixture, file, sample, upload } from './fixture.ts'

test('resumable uploads enforce identity, order, digests, class and commit boundaries', async (t) => {
  const { workspace, base, store } = await fixture(t)
  const a = workspace('north', 'alice')
  const b = workspace('south', 'bob')
  const privateStore = workspace('policy', 'owner', false)
  for (const classification of ['local', 'cloud', 'synthetic']) {
    await privateStore.request('uploads', sample('x', 'sample', classification), 403)
  }
  a.admin({ action: 'member', actor: 'ed', role: 'editor' })
  const ed = a.grant('service', 'ed')
  const bytes = Buffer.alloc(MiB + 1, 65)
  const input = { ...sample(), files: [file(bytes)] }
  const pending = await a.request('uploads', input)
  const key = { captureId: input.captureId, digest: pending.digest }
  const send = async (sequence: number, part: Buffer, status = 200, chunkDigest = sha(part)) => {
    const params = new URLSearchParams({
      ...key,
      file: '0',
      sequence: String(sequence),
      chunkDigest,
    })
    const response = await fetch(base + a.w + '/chunks?' + params, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + a.auth.value,
        'Content-Type': 'application/octet-stream',
      },
      body: new Uint8Array(part),
    })
    assert.equal(response.status, status)
    return response.json()
  }
  assert.deepEqual(pending.next, [0])
  await a.request('uploads', { ...input, title: 'changed' }, 409)
  await a.request('uploads', { ...input, files: [file(Buffer.from('different'))] }, 409)
  await a.request('captures', sample(), 409)
  await a.request('finalize', key, 404, ed.value)
  await b.request('finalize', key, 404)
  await a.request('finalize', { ...key, digest: sha('wrong') }, 409)
  await a.request('finalize', key, 409)
  const first = bytes.subarray(0, MiB),
    last = bytes.subarray(MiB)
  await send(1, last, 409)
  await send(0, last, 400)
  await send(0, bytes, 413)
  await send(0, first, 400, sha('wrong'))
  for (let i = 0; i < 2; i++) assert.deepEqual(await send(0, first), { next: 1 })
  await send(0, Buffer.alloc(MiB, 66), 409)
  assert.deepEqual((await a.request('uploads', input)).next, [1])
  const policy = (enabled: boolean) =>
    a.admin({ action: 'policy', classification: 'synthetic', enabled })
  policy(false)
  await send(1, last, 403)
  await a.request('finalize', key, 403)
  policy(true)
  await send(1, last)
  assert.equal((await a.request('search')).count, 0)
  const receipt = await a.request('finalize', key)
  assert.equal(receipt.status, 'received')
  assert.deepEqual(await a.request('finalize', key), receipt)
  assert.deepEqual(await a.request('uploads', input), receipt)
  assert.deepEqual(await a.request('captures', upload(sample(), [bytes])), receipt)
  policy(false)
  await a.request('uploads', input, 403)
  await a.request('finalize', key, 403)
  policy(true)
  assert.deepEqual(store.db.all(sql`SELECT 1 FROM chunks`), [])
  assert.deepEqual(store.db.all(sql`SELECT 1 FROM uploads`), [])
  assert.equal((await a.request('search')).count, 1)
  assert.equal((await b.request('search')).count, 0)
})

test('workspace capacity and 24-hour inactivity bound provisional staging', async (t) => {
  const { workspace, advance, store } = await fixture(t)
  const a = workspace('north', 'alice')
  const b = workspace('south', 'bob')
  const info = { ...file(Buffer.from('sample')), length: 64 * MiB }
  const input = { ...sample(), files: [info, info] }
  await a.request('uploads', { ...input, files: [{ ...info, length: info.length + 1 }] }, 400)
  await a.request('uploads', { ...input, files: [info, info, info] }, 400)
  for (let n = 0; n < 3; n++) await a.request('uploads', { ...input, captureId: 'large' + n })
  await a.request('uploads', input, 429)
  await b.request('uploads', input)
  const hour = 3600000
  advance(23 * hour)
  await a.request('uploads', input, 429, a.grant('service').value)
  await b.request('uploads', input)
  advance(hour)
  await a.request('uploads', input, 200, a.grant('service').value)
  assert.equal(store.db.all(sql`SELECT 1 FROM uploads`).length, 2)
  advance(23 * hour)
  await b.request('uploads', sample('new'), 200, b.grant('service').value)
  assert.equal(store.db.all(sql`SELECT 1 FROM uploads WHERE workspace='south'`).length, 1)
})

test('failed verification exposes no original and expiry reclaims actual chunk bytes', async (t) => {
  const app = await fixture(t)
  const a = app.workspace('west', 'alice')
  const actual = Buffer.from('memo')
  const input = { ...sample(), files: [file(Buffer.from('note'))] }
  const { digest } = await a.request('uploads', input)
  const key = { captureId: input.captureId, digest }
  const params = new URLSearchParams({ ...key, file: '0', sequence: '0', chunkDigest: sha(actual) })
  const response = await fetch(app.base + 'west/chunks?' + params, {
    method: 'POST',
    headers: {
      connection: 'close',
      Authorization: 'Bearer ' + a.auth.value,
      'Content-Type': 'application/octet-stream',
    },
    body: actual,
  })
  assert.equal(response.status, 200)
  await a.request('finalize', key, 400)
  assert.equal((await a.request('search')).count, 0)
  assert.equal(app.store.db.all(sql`SELECT 1 FROM objects`).length, 0)
  assert.equal(app.store.db.all(sql`SELECT 1 FROM chunks`).length, 1)
  app.advance(24 * 3600000)
  await app.restart()
  assert.equal(app.store.db.all(sql`SELECT 1 FROM chunks`).length, 0)
  assert.deepEqual((await a.request('uploads', input, 200, a.grant('service').value)).next, [0])
})
