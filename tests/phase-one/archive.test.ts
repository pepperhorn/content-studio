import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { sql } from 'drizzle-orm'
import { runNext } from '../../apps/worker/jobs.ts'
import { connect, type Store } from '../../packages/db/index.ts'
import { capture } from '../../packages/contracts/domain.ts'
import { administer } from '../../packages/core/operator.ts'
import { studio } from '../../packages/core/studio.ts'
import { age, verifyPack } from '../../packages/core/pack.ts'
import { backup, restorePack, restoreBackup } from '../../packages/core/recovery.ts'
import { collect } from '../../packages/core/export.ts'
import { sha } from '../../packages/core/access.ts'
import { child, file, fixture, marker, promotion, sample, upload } from './fixture.ts'

function keys(dir: string) {
  const identity = join(dir, 'identity')
  const recipient = join(dir, 'recipient')
  execFileSync('age-keygen', ['-o', identity], { stdio: 'pipe' })
  writeFileSync(recipient, execFileSync('age-keygen', ['-y', identity]))
  return { identity, recipient }
}
function latest(store: Store) {
  return store.db.get<{ sequence: number; digest: string }>(
    sql`SELECT sequence,digest FROM snapshots WHERE workspace='north' ORDER BY sequence DESC LIMIT 1`,
  )
}
function claim(store: Store, w = 'north', bootstrap = false) {
  const owner = administer(
    store,
    {
      workspace: w,
      actor: 'restorer',
      ...(bootstrap ? { action: 'bootstrap', synthetic: true } : { action: 'claim' }),
    },
    '',
  )
  assert.ok('value' in owner)
  const grant = administer(
    store,
    {
      workspace: w,
      actor: 'restorer',
      action: 'service',
      hours: 1,
      scopes: ['board', 'search', 'read', 'download'],
    },
    owner.value,
  )
  assert.ok('value' in grant)
  return studio(store, w, { kind: 'service', value: grant.value })
}

test('must-not-break: a stale lease completion cannot replace the committed generation', async (t) => {
  const { store, workspace, advance, dir } = await fixture(t)
  const a = workspace('north', 'alice')
  await a.request('captures', sample())
  const job = await a.request('snapshots', { requestId: 'same' }, 202)
  assert.deepEqual(await a.request('snapshots', { requestId: 'same' }, 202), job)
  const other = connect(dir, store.now)
  t.after(() => other.close())
  const committed: { replacement?: ReturnType<typeof latest> } = {}
  await runNext(store, {
    beforeCommit: async () => {
      assert.equal((await a.request('jobs/' + job.id)).state, 'running')
      assert.equal(await runNext(other), false)
      advance(61000)
      await a.request('captures', sample('second', 'after takeover'))
      await runNext(other)
      committed.replacement = latest(other)
      assert.equal(committed.replacement?.sequence, 1)
    },
  })
  const { replacement } = committed
  assert.ok(replacement)
  assert.deepEqual(latest(store), replacement)
  assert.deepEqual(await a.request('jobs/' + job.id), {
    id: job.id,
    state: 'succeeded',
    attempts: 2,
    ...replacement,
  })
  const root = join(dir, 'archives', 'north')
  assert.deepEqual(readdirSync(root), [replacement.digest])
  assert.equal(verifyPack(join(root, replacement.digest)).captures.length, 2)
})

test('interruption preserves latest, retries stop at three and only included verified originals are archived', async (t) => {
  const { store, workspace, advance, dir } = await fixture(t)
  const a = workspace('north', 'alice')
  await a.request('snapshots', { requestId: 'first' }, 202)
  await runNext(store)
  const prior = latest(store)
  assert.ok(prior)
  const memo = await a.request('captures', upload(sample(), [Buffer.from('original')]))
  const job = await a.request('snapshots', { requestId: 'next' }, 202)
  for (let attempt = 1; attempt <= 3; attempt++) {
    await runNext(store, {
      beforeCommit: async () => {
        throw new Error('interrupted')
      },
    })
    assert.deepEqual(latest(store), prior)
    assert.equal((await a.request('captures/' + memo.id)).archived, false)
    assert.equal((await a.request('jobs/' + job.id)).state, attempt === 3 ? 'failed' : 'queued')
    advance(5000)
  }
  assert.equal(await runNext(store), false)
  assert.equal((await a.request('jobs/' + job.id)).attempts, 3)
  await a.request('snapshots', { requestId: 'last' }, 202)
  await runNext(store, {
    beforeCommit: async () => {
      await a.request('captures', sample('later'))
    },
  })
  const final = latest(store)
  assert.equal(final?.sequence, 2)
  assert.equal(verifyPack(join(dir, 'archives', 'north', final.digest)).previous, prior.digest)
  assert.deepEqual(
    (await a.request('search')).items.map((i: { archived: boolean }) => i.archived),
    [false, true],
  )
})

for (const cause of [
  'removed',
  'downgraded',
  'revoked',
  'expired',
  'disabled',
  'before publication',
]) {
  test('authorization rechecked for queued snapshot: ' + cause, async (t) => {
    const { store, workspace, advance, dir } = await fixture(t)
    const a = workspace('north', 'alice')
    const b = workspace('south', 'bob')
    await a.request('captures', sample())
    const role = (role: string) => a.admin({ action: 'member', actor: 'editor', role })
    role('editor')
    const auth = a.grant('service', 'editor', ['snapshot', 'job'])
    const request = { requestId: 'request' }
    const job = await a.request('snapshots', request, 202, auth.value)
    await b.request('jobs/' + job.id, undefined, 404)
    await a.request(
      'jobs/' + job.id,
      undefined,
      403,
      a.grant('service', 'editor', ['snapshot']).value,
    )
    await a.request('snapshots', request, 403, a.grant('service', 'editor', ['job']).value)
    const disable = () => a.admin({ action: 'policy', classification: 'synthetic', enabled: false })
    switch (cause) {
      case 'removed':
        role('remove')
        break
      case 'downgraded':
        role('viewer')
        break
      case 'revoked':
        a.admin({ action: 'revoke', id: auth.id })
        break
      case 'expired':
        advance(24 * 3600_000)
        break
      case 'disabled':
        disable()
        break
    }
    await runNext(store, {
      beforeCommit: async () => {
        if (cause === 'before publication') disable()
      },
    })
    assert.equal(
      (await a.request('jobs/' + job.id, undefined, 200, a.grant('service').value)).state,
      'failed',
    )
    assert.equal(latest(store), undefined)
    assert.ok(!existsSync(join(dir, 'archives')))
    await a.request(
      'snapshots',
      request,
      ['removed', 'revoked', 'expired'].includes(cause) ? 401 : 403,
      auth.value,
    )
  })
}

test('offline verifier and staged restore reject incomplete, damaged or unsupported packs', async (t) => {
  const { store, workspace, dir } = await fixture(t)
  const a = workspace('north', 'alice')
  await a.request('captures', upload(sample(), [Buffer.from('original')]))
  await a.request('uploads', sample('pending', marker))
  await a.request('snapshots', { requestId: 'export' }, 202)
  await runNext(store)
  const pointer = latest(store)
  assert.ok(pointer)
  const path = join(dir, 'archives', 'north', pointer.digest)
  const m = verifyPack(path)
  assert.ok(!JSON.stringify(m).includes(marker))
  assert.deepEqual(await child('packages/cli/verify.ts', [path], ''), [
    { sequence: 1, captures: 1, objects: 1 },
  ])
  async function reject(pack: string) {
    const destination = join(dir, 'blank')
    assert.throws(() => verifyPack(pack))
    await assert.rejects(restorePack(pack, destination))
    assert.ok(!existsSync(destination))
  }
  for (const change of [
    { version: 2 },
    { deletions: [] },
    { sequence: 2 },
    { objects: [] },
    { captures: [] },
    { objects: [{ ...m.objects[0], path: 'wrong' }] },
  ]) {
    const data = JSON.stringify({ ...m, ...change })
    const pack = join(dir, sha(data))
    mkdirSync(pack)
    cpSync(join(path, 'objects'), join(pack, 'objects'), { recursive: true })
    writeFileSync(join(pack, 'manifest.json'), data)
    await reject(pack)
  }
  const original = join(path, m.objects[0].path)
  writeFileSync(original, 'modified')
  await reject(path)
  assert.throws(() =>
    execFileSync(process.execPath, ['packages/cli/verify.ts', path], { stdio: 'pipe' }),
  )
  unlinkSync(original)
  await reject(path)
})

test('encrypted pack, B2 eligibility and clean recovery preserve provenance, trim and classification', async (t) => {
  const { store, workspace, dir, logs } = await fixture(t)
  const { identity, recipient } = keys(dir)
  const a = workspace('north', 'alice', false)
  const cloud = await a.request(
    'captures',
    upload(sample('cloud', 'open', 'cloud'), [Buffer.from('eligible')]),
  )
  const audio = Buffer.alloc(44)
  audio.write('RIFF')
  audio.writeUInt32LE(36, 4)
  audio.write('WAVEfmt ', 8)
  const save = (key: string, classification: string) =>
    a.request(
      'captures',
      upload(
        {
          ...sample(key, 'restricted memo', classification),
          url: 'https://example.invalid/reference',
          trim: { start: 0.1, end: 0.5 },
        },
        [audio],
        [file(audio, 'wav')],
      ),
    )
  const local = await save('local', 'local')
  const shared = await save('shared', 'cloud')
  const edit = { tags: ['restricted'], annotation: 'only here', dismissed: true, revision: 1 }
  const item = await a.request('captures/' + local.id, edit)
  const mixed = await a.request('promotions', {
    ...promotion(local.id),
    sources: [cloud.id, local.id],
    target: { title: 'mixed title' },
  })
  await a.request('promotions', { ...promotion(cloud.id), requestId: 'allowed' })
  const sent = new Map<string, Buffer>()
  const b2 = {
    workspace: a.w,
    privateBucket: 'private-fixture',
    enabled: false,
    allowArchive: true,
    async putObject({ Key, Bucket, Body }: { Key: string; Bucket: string; Body: Buffer }) {
      assert.equal(Bucket, 'private-fixture')
      sent.set(Key, Body)
    },
  }
  await a.request('snapshots', { requestId: 'disabled' }, 202)
  await runNext(store, { recipient, b2 })
  assert.equal(sent.size, 0)
  b2.enabled = true
  await a.request('snapshots', { requestId: 'enabled' }, 202)
  await runNext(store, { recipient, b2 })
  assert.equal(sent.size, 2)
  const remote = Array.from(sent, ([key, body]) => [
    key,
    age(['-d', '-i', identity], body).toString(),
  ])
  const projection = JSON.parse(remote[1][1])
  assert.equal(projection.captures.length, 1)
  assert.equal(projection.captures[0].id, cloud.id)
  assert.deepEqual(projection.concepts[0].sources, [cloud.id])
  assert.equal(remote[0][1], 'eligible')
  assert.deepEqual(projection.omissions[0], { reason: 'restricted', count: 5 })
  assert.equal(projection.omissions[1].reason, 'audit')
  assert.ok(projection.omissions[1].count > 0)
  for (const value of [
    marker,
    local.id,
    shared.id,
    mixed.id,
    item.files[0].id,
    sha(audio),
    'restricted memo',
    'only here',
    'mixed title',
  ])
    assert.ok(!JSON.stringify([remote, logs]).includes(value))
  const pointer = latest(store)
  assert.equal(pointer?.sequence, 2)
  const path = join(dir, 'archives', a.w, pointer.digest)
  assert.deepEqual(readdirSync(path).sort(), ['manifest.json.age', 'objects'])
  assert.ok(readdirSync(join(path, 'objects')).every((p) => p.endsWith('.age')))
  assert.throws(() => verifyPack(path))
  const m = verifyPack(path, identity)
  assert.ok(!JSON.stringify(m).includes(marker))
  assert.equal(m.captures.length, 3)
  assert.equal(m.objects.length, 2)
  assert.equal(m.concepts[0].classification, 'local')
  assert.equal(m.objects.find((o) => o.digest === sha(audio))?.classification, 'local')
  const destination = join(dir, 'restored')
  await restorePack(path, destination, identity)
  const restored = connect(destination)
  t.after(() => restored.close())
  const actual = collect(restored, a.w)
  for (const key of ['captures', 'objects', 'concepts', 'promotions', 'audit'] as const)
    assert.deepEqual(actual[key], m[key])
  assert.equal(restored.db.all(sql`SELECT * FROM credentials`).length, 0)
  const owner = claim(restored)
  assert.throws(() => claim(restored))
  assert.deepEqual(
    owner.search('restricted', true),
    await a.request('search?q=restricted&dismissed=true'),
  )
  assert.deepEqual(owner.search('', false), await a.request('search'))
  assert.deepEqual(owner.board(), await a.request('board'))
  assert.deepEqual(owner.download(item.files[0].id), audio)
  const other = claim(restored, 'south', true)
  assert.equal(other.search('restricted', true).count, 0)
  assert.throws(() => other.read(local.id), { status: 404 })
  assert.throws(() => other.download(item.files[0].id), { status: 404 })
  assert.deepEqual(other.board(), [])
})

test('SQLite online backup with a concurrent writer restores paired encrypted originals', async (t) => {
  const { store, workspace, dir } = await fixture(t)
  const { identity, recipient } = keys(dir)
  const a = workspace('north', 'alice', false)
  const bytes = Buffer.from('private fixture original')
  const saved = await a.request('captures', upload(sample('one', 'memo', 'local'), [bytes]))
  const writer = connect(dir)
  t.after(() => writer.close())
  const app = studio(writer, 'north', { kind: 'service', value: a.auth.value })
  const dest = join(dir, 'backup')
  let wrote = false
  await backup(store, dest, recipient, () => {
    if (!wrote) {
      const extra = Buffer.from('concurrent')
      app.capture(capture.parse({ ...sample('two', 'new memo', 'local'), files: [file(extra)] }), [
        extra,
      ])
      wrote = true
    }
    return 2
  })
  assert.ok(wrote)
  assert.equal(app.search('', false).count, 2)
  const parts = readdirSync(dest)
  for (const name of parts) {
    assert.match(name, /\.age$/)
    const raw = readFileSync(join(dest, name))
    assert.ok(raw.toString('ascii', 0, 32).startsWith('age-encryption.org/v1'))
    assert.ok(!raw.includes(bytes))
  }
  const target = join(dir, 'recovered')
  await restoreBackup(dest, target, identity)
  const restored = connect(target)
  t.after(() => restored.close())
  const owner = claim(restored)
  const result = owner.search('memo', false)
  assert.equal(result.count, parts.length - 1)
  assert.equal(result.count, 2)
  for (const c of result.items)
    assert.deepEqual(owner.download(c.files[0].id), app.download(c.files[0].id))
  assert.equal(owner.read(saved.id).classification, 'local')
  await assert.rejects(restoreBackup(dest, target, identity))
  const object = parts.find((name) => name !== 'studio.sqlite.age')
  assert.ok(object)
  unlinkSync(join(dest, object))
  const blank = join(dir, 'blank')
  await assert.rejects(restoreBackup(dest, blank, identity))
  assert.ok(!existsSync(blank))
})

test('B2 retry rechecks policy between original and manifest, private export needs a recipient', async (t) => {
  const { store, workspace, dir, advance, logs } = await fixture(t)
  const a = workspace('north', 'alice', false)
  const { recipient } = keys(dir)
  await a.request('captures', upload(sample('memo', 'open', 'cloud'), [Buffer.from('text')]))
  const job = await a.request('snapshots', { requestId: 'retry' }, 202)
  const writes: string[] = []
  const b2 = {
    workspace: a.w,
    privateBucket: 'fixture',
    enabled: true,
    allowArchive: true,
    async putObject({ Key }: { Key: string }) {
      writes.push(Key)
      if (writes.length === 1) throw new Error(marker)
      a.admin({ action: 'policy', classification: 'cloud', enabled: false })
    },
  }
  await runNext(store, { b2 })
  assert.deepEqual(writes, [])
  assert.equal(latest(store), undefined)
  assert.ok(!existsSync(join(dir, 'archives')))
  advance(5000)
  await runNext(store, { b2, recipient })
  assert.equal((await a.request('jobs/' + job.id)).state, 'queued')
  advance(5000)
  await runNext(store, { b2, recipient })
  assert.equal((await a.request('jobs/' + job.id)).state, 'failed')
  assert.equal(writes.length, 2)
  for (const key of writes) assert.match(key, /\/objects\//)
  assert.equal(latest(store), undefined)
  assert.ok(!logs.join('').includes(marker))
})
