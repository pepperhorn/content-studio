import { readdirSync, readFileSync, existsSync, truncateSync } from 'node:fs'
import { join } from 'node:path'
import { studio } from '../../packages/core/studio.ts'
import { capture } from '../../packages/contracts/domain.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { sql } from 'drizzle-orm'
import { MiB } from '../../packages/contracts/domain.ts'
import { sha } from '../../packages/core/access.ts'
import { editorial, kitCommand, fixture, file, sample, upload } from './fixture.ts'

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
  const staging = join(app.dir, 'staging', a.w)
  assert.equal(readdirSync(staging).length, 1)
  app.advance(24 * 3600000)
  await app.restart()
  assert.deepEqual(readdirSync(staging), [])
  assert.equal(app.store.db.all(sql`SELECT 1 FROM chunks`).length, 0)
  assert.deepEqual((await a.request('uploads', input, 200, a.grant('service').value)).next, [0])
})

test('resumable chunk schema has no payload columns', async (t) => {
  const { store } = await fixture(t)
  const columns = store.db.all<{ name: string; type: string }>(sql`PRAGMA table_info(chunks)`)
  assert.deepEqual(
    columns.filter((c) => c.type === 'BLOB'),
    [],
  )
  assert.ok(columns.some((c) => c.name === 'length'))
})

test('file staging survives failed writes and rollback, then publishes exactly one verified original', async (t) => {
  const app = await fixture(t)
  const a = app.workspace('north', 'alice')
  const service = () => studio(app.store, a.w, { kind: 'service', value: a.auth.value })
  const bytes = Buffer.concat([Buffer.alloc(MiB, 65), Buffer.from('last slice')])
  const input = capture.parse({ ...sample(), files: [file(bytes)] })
  const { digest } = service().beginUpload(input)
  const key = { captureId: input.captureId, digest }
  function send(sequence: number) {
    const part = bytes.subarray(sequence * MiB, (sequence + 1) * MiB)
    return service().uploadChunk({ ...key, file: 0, sequence, chunkDigest: sha(part) }, part)
  }
  const root = join(app.dir, 'staging', a.w)
  const originals = join(app.dir, 'originals', a.w)
  send(0)
  const path = join(root, readdirSync(root)[0], '0')
  assert.deepEqual(readFileSync(path), bytes.subarray(0, MiB))
  const abort = (table: string) =>
    app.store.db.$client.exec(`CREATE TEMP TRIGGER interrupt BEFORE INSERT ON ${table}
    BEGIN SELECT RAISE(ABORT,'fixture interruption'); END`)
  const interrupted = (error: Error) =>
    error.cause instanceof Error && error.cause.message === 'fixture interruption'
  abort('chunks')
  assert.throws(() => send(1), interrupted)
  assert.deepEqual(readFileSync(path), bytes)
  await app.restart()
  assert.deepEqual(service().beginUpload(input), { status: 'pending', digest, next: [1] })
  send(1)
  assert.deepEqual(readFileSync(path), bytes)
  for (const suffix of ['', '-wal']) {
    const dbPath = join(app.dir, 'studio.sqlite' + suffix)
    if (existsSync(dbPath))
      assert.equal(readFileSync(dbPath).includes(bytes.subarray(0, 4096)), false)
  }
  abort('triage')
  await assert.rejects(service().finalizeUpload(key), interrupted)
  assert.equal(service().search('', false).count, 0)
  assert.equal(readdirSync(originals).length, 1)
  await app.restart()
  assert.deepEqual(readdirSync(originals), [])
  assert.deepEqual(readFileSync(path), bytes)
  const [receipt, replay] = await Promise.all([
    service().finalizeUpload(key),
    service().finalizeUpload(key),
  ])
  assert.deepEqual(receipt, replay)
  assert.deepEqual(readdirSync(root), [])
  await app.restart()
  assert.deepEqual(await service().finalizeUpload(key), receipt)
  const original = service().read(receipt.id).files[0]
  assert.deepEqual(readdirSync(originals), [original.id])
  assert.deepEqual(service().download(original.id), bytes)
  const again = { ...input, captureId: 'same-file' }
  const other = service().beginUpload(again)
  for (const sequence of [0, 1]) {
    const part = bytes.subarray(sequence * MiB, (sequence + 1) * MiB)
    service().uploadChunk(
      {
        captureId: again.captureId,
        digest: other.digest,
        file: 0,
        sequence,
        chunkDigest: sha(part),
      },
      part,
    )
  }
  await service().finalizeUpload({ captureId: again.captureId, digest: other.digest })
  assert.deepEqual(readdirSync(originals), [original.id])
  assert.deepEqual(service().download(original.id), bytes)
})

test('finalize rechecks authorization and generation after file verification, and recovers missing bytes', async (t) => {
  const app = await fixture(t)
  const a = app.workspace('north', 'alice')
  const service = studio(app.store, a.w, { kind: 'service', value: a.auth.value })
  const bytes = Buffer.from('note')
  const input = capture.parse({ ...sample(), files: [file(bytes)] })
  const { digest } = service.beginUpload(input)
  const key = { captureId: input.captureId, digest }
  const send = () =>
    service.uploadChunk({ ...key, file: 0, sequence: 0, chunkDigest: sha(bytes) }, bytes)
  send()
  const pending = service.finalizeUpload(key)
  assert.equal(app.store.db.$client.inTransaction, false)
  a.admin({ action: 'policy', classification: 'synthetic', enabled: false })
  await assert.rejects(pending, { status: 403 })
  a.admin({ action: 'policy', classification: 'synthetic', enabled: true })
  const changed = service.finalizeUpload(key)
  app.store.db.run(sql`UPDATE chunks SET digest=${sha('changed')}`)
  await assert.rejects(changed, { status: 409 })
  app.store.db.run(sql`UPDATE chunks SET digest=${sha(bytes)}`)
  const stale = service.finalizeUpload(key)
  app.store.db.run(sql`UPDATE uploads SET touched=0`)
  service.beginUpload(input)
  send()
  await assert.rejects(stale, { status: 409 })
  assert.equal(service.search('', false).count, 0)
  const root = join(app.dir, 'staging', a.w)
  const { generation } =
    app.store.db.get<{ generation: string }>(sql`SELECT generation FROM uploads`) ?? {}
  assert.ok(generation)
  truncateSync(join(root, generation, '0'), 1)
  await assert.rejects(service.finalizeUpload(key), { status: 409 })
  assert.deepEqual(service.beginUpload(input), { status: 'pending', digest, next: [0] })
  send()
  const result = await service.finalizeUpload(key)
  assert.equal(result.status, 'received')
  await app.restart()
  assert.deepEqual(readdirSync(root), [])
})

for (const method of ['online', 'resumable']) {
  for (const first of ['capture', 'kit']) {
    test('kit deduplication, ' + method + ', ' + first + ' first', async (t) => {
      const app = await fixture(t)
      const a = app.workspace('north', 'alice')
      const b = app.workspace('south', 'bob')
      const bytes = readFileSync(join(editorial, 'kit', 'reference.webm'))
      const info = file(bytes, 'webm')
      const asset = (id: string) =>
        app.store.db.get<{ object: string }>(
          sql`SELECT object FROM kit_assets WHERE workspace='north' AND id=${id}`,
        )?.object
      if (first === 'kit') {
        a.admin(kitCommand)
        await app.restart()
        await a.request('originals/' + asset('reference'), undefined, 404)
      }
      async function save() {
        if (method === 'online') return a.request('captures', upload(sample(), [bytes], [info]))
        const client = studio(app.store, a.w, { kind: 'service', value: a.auth.value })
        const { digest } = client.beginUpload(capture.parse({ ...sample(), files: [info] }))
        const key = { captureId: 'memo', digest }
        client.uploadChunk({ ...key, file: 0, sequence: 0, chunkDigest: info.digest }, bytes)
        await app.restart()
        return a.request('finalize', key)
      }
      const receipt = await save()
      if (first === 'capture') a.admin(kitCommand)
      await app.restart()
      const item = await a.request('captures/' + receipt.id)
      assert.equal(item.files[0].id, asset('reference'))
      assert.equal(item.actor, 'alice')
      assert.equal(app.store.db.all(sql`SELECT * FROM objects`).length, 5)
      assert.equal(readdirSync(join(app.dir, 'originals', a.w)).length, 5)
      assert.deepEqual(await a.request('originals/' + item.files[0].id), bytes)
      assert.ok(asset('bed'))
      await a.request('originals/' + asset('bed'), undefined, 404)
      await b.request('originals/' + item.files[0].id, undefined, 404)
    })
  }
}
