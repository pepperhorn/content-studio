import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { existsSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { sql } from 'drizzle-orm'
import { readJson } from '../../apps/web/body.ts'
import { recover } from '../../packages/core/originals.ts'
import { capture, MiB, type Concept } from '../../packages/contracts/domain.ts'
import {
  child,
  kitCommand,
  kitFixture,
  fixture,
  file,
  sample,
  promotion,
  upload,
  marker,
} from './fixture.ts'

test('JSON reads stop at the first chunk over one MiB', async () => {
  const value = Buffer.from('{"text":"café"}')
  const padding = Buffer.alloc(MiB - value.length, 32)
  assert.deepEqual(await readJson(Readable.from([value, padding])), { text: 'café' })
  async function* overLimit() {
    yield value
    yield padding
    yield Buffer.from(' ')
    assert.fail('reader continued after exceeding the byte limit')
  }
  await assert.rejects(readJson(overLimit()), { status: 413 })
})

test('must-not-break: two owner views, missing and foreign IDs, exact scoped counts', async (t) => {
  const { workspace, base, origin } = await fixture(t)
  const spec = await (await fetch(origin + '/v1/openapi.json')).json()
  assert.equal(Object.keys(spec.paths).length, 14)
  assert.equal((await fetch(base + 'north/fixture-login', { method: 'POST' })).status, 401)
  for (const classification of ['synthetic', 'cloud', 'local']) {
    const a = workspace('north-' + classification, 'alice', classification === 'synthetic')
    const b = workspace('south-' + classification, 'bob', classification === 'synthetic')
    const bytes = Buffer.from('same fixture')
    await a.request('fixture-login', {}, 404)
    const note = (color: string) => upload(sample('memo', 'shared ' + color, classification), [bytes])
    const receipt = await a.request('captures', note('amber'))
    assert.equal(receipt.status, 'received')
    assert.equal(receipt.actor, 'alice')
    assert.equal(receipt.workspace, a.w)
    assert.equal(receipt.captureId, 'memo')
    assert.deepEqual(await a.request('captures', note('amber')), receipt)
    assert.deepEqual(await b.request('search?q=shared'), { count: 0, items: [] })
    const second = await b.request('captures', note('violet'))
    const firstFile = (await a.request('captures/' + receipt.id)).files[0].id
    const otherFile = (await b.request('captures/' + second.id)).files[0].id
    assert.notEqual(firstFile, otherFile)
    assert.equal((await fetch(base + a.w + '/originals/' + firstFile)).status, 401)
    for (const [owner, foreign, item, object, color, other] of [
      [a, b, second.id, otherFile, 'amber', 'violet'],
      [b, a, receipt.id, firstFile, 'violet', 'amber'],
    ] as const) {
      const result = await owner.request('search?q=shared')
      assert.equal(result.count, 1)
      assert.equal(result.items[0].text, 'shared ' + color)
      assert.deepEqual(await owner.request('search?q=' + other), { count: 0, items: [] })
      for (const [prefix, id] of [
        ['captures/', item],
        ['originals/', object],
      ]) {
        const missing = await owner.request(prefix + 'missing', undefined, 404)
        assert.deepEqual(missing, { error: 'Not found' })
        assert.deepEqual(await owner.request(prefix + id, undefined, 404), missing)
      }
      await owner.request('promotions', promotion(item), 404)
      await owner.request('search', undefined, 403, owner.auth.value, foreign.w)
      assert.deepEqual(await owner.request('originals/' + result.items[0].files[0].id), bytes)
    }
  }
})
test('validate bytes, formats, UTF-8 limits, inert links and audit redaction before intake', async (t) => {
  const { workspace, store, dir } = await fixture(t)
  const a = workspace('a', 'alice')
  const bytes = Buffer.from(marker)
  const input = sample('bounded', marker)
  const info = file(bytes)
  for (const change of [
    { classification: undefined },
    { classification: 'unknown' },
    { text: '<b>example</b>' },
    { url: 'file:///example' },
    { title: 'é'.repeat(257) },
    { text: 'x'.repeat(65537) },
    { url: 'https://example.invalid/' + 'x'.repeat(4096) },
  ]) {
    await a.request('captures', { ...input, ...change }, 400)
  }
  for (const data of [
    upload(input, [bytes], [{ ...info, length: 1 }]),
    upload(input, [bytes], [{ ...info, format: 'jpeg' }]),
    upload(input, [bytes], [{ ...info, digest: '0'.repeat(64) }]),
    upload(input, [Buffer.from([255])]),
    upload(input, Array(5).fill(bytes)),
    upload(input, [Buffer.from('<p>sample</p>')]),
  ]) {
    await a.request('captures', data, 400)
  }
  const full = { ...info, length: 64 * MiB }
  assert.ok(
    capture.safeParse({ ...input, title: 'é'.repeat(256), text: 'x'.repeat(65536), files: [full, full] })
      .success,
  )
  for (const files of [[full, full, info], [{ ...full, length: 64 * MiB + 1 }]]) {
    assert.ok(!capture.safeParse({ ...input, files }).success)
    await a.request('captures', { ...input, files }, 400)
  }
  await a.request('captures', { ...input, classification: 'local' }, 403)
  assert.throws(() => a.admin({ action: 'policy', classification: 'local', enabled: true }))
  assert.equal((await a.request('search')).count, 0)
  const valid = { ...input, url: 'https://example.invalid/path' }
  const receipt = await a.request('captures', upload(valid, [bytes]))
  await a.request('captures', upload(valid, [Buffer.from('different')]), 409)
  await a.request('captures', upload({ ...valid, title: 'new' }, [bytes]), 409)
  assert.equal((await a.request('search')).count, 1)
  const dirName = join(dir, 'originals', 'a')
  const orphan = join(dirName, randomUUID())
  writeFileSync(orphan, 'unused')
  recover(store)
  assert.equal(existsSync(orphan), false)
  assert.equal(readdirSync(dirName).length, 1)
  const row = await a.request('captures/' + receipt.id)
  assert.deepEqual(await a.request('originals/' + row.files[0].id), bytes)
  const audit = JSON.stringify(store.db.all(sql`SELECT * FROM audit`))
  assert.ok(!audit.includes(a.auth.value) && !audit.includes('example.invalid'))
  assert.equal(
    store.db.all(sql`SELECT * FROM audit WHERE operation='capture' AND outcome=200`).length,
    1,
  )
  assert.ok(audit.includes('alice') && audit.includes('409'))
})
test('promotion uses the strictest source or existing concept regardless of order', async (t) => {
  const { workspace } = await fixture(t)
  const synthetic = workspace('examples', 'alice')
  const demo = await synthetic.request('captures', sample())
  await synthetic.request('promotions', promotion(demo.id))
  assert.equal((await synthetic.request('board'))[0].classification, 'synthetic')

  const a = workspace('policy', 'alice', false)
  const cloud = await a.request('captures', sample('cloud', 'fixture', 'cloud'))
  const local = await a.request('captures', sample('local', 'fixture', 'local'))
  const create = async (sources: string[], expected: string) => {
    const result = await a.request('promotions', {
      requestId: randomUUID(),
      sources,
      target: { title: 'Fixture' },
    })
    const concept = (await a.request('board')).find((c: Concept) => c.id === result.id)
    assert.equal(concept.classification, expected)
    assert.deepEqual(concept.sources, sources)
    return result
  }
  await create([cloud.id, local.id], 'local')
  await create([local.id, cloud.id], 'local')
  await create([cloud.id], 'cloud')
  const existing = await create([local.id], 'local')
  await a.request('promotions', {
    requestId: 'append',
    sources: [cloud.id],
    target: { conceptId: existing.id, revision: existing.revision },
  })
  const updated = (await a.request('board')).find((c: Concept) => c.id === existing.id)
  assert.equal(updated.classification, 'local')
  assert.equal(updated.revision, 2)
})

test('triage, dismissal, provenance, mixed classification, policy disable and stale revisions', async (t) => {
  const { workspace, store } = await fixture(t)
  const a = workspace('private-policy', 'alice', false)
  const bytes = Buffer.from('synthetic data')
  const note = (c: string) => upload(sample(c, 'fixture', c), [bytes])
  await a.request('captures', sample(), 403)
  const cloud = await a.request('captures', note('cloud'))
  const local = await a.request('captures', note('local'))
  const path = 'captures/' + cloud.id
  assert.equal((await a.request(path)).files[0].classification, 'local')
  const edit = { revision: 1, tags: ['review'], annotation: 'lighthouse', dismissed: true }
  assert.equal((await a.request(path, edit)).revision, 2)
  await a.request(path, { ...edit, annotation: 'different' }, 409)
  assert.equal((await a.request('search?q=review')).count, 0)
  assert.equal((await a.request('search?q=lighthouse&dismissed=true')).count, 1)
  await a.request(path, { ...edit, revision: 2, dismissed: false })
  assert.equal((await a.request('search?q=review')).count, 1)
  const first = await a.request('promotions', promotion(cloud.id))
  const add = { requestId: 'add', sources: [local.id], target: { conceptId: first.id, revision: 1 } }
  const second = await a.request('promotions', add)
  assert.equal(second.revision, 2)
  assert.deepEqual(await a.request('promotions', add), second)
  assert.deepEqual(await a.request('promotions', promotion(cloud.id)), first)
  await a.request('promotions', { ...add, requestId: 'stale' }, 409)
  await a.request('promotions', { ...add, sources: [cloud.id] }, 409)
  await a.request('promotions', {
    ...promotion(local.id),
    requestId: 'another',
    sources: [cloud.id, local.id],
  })
  const concepts = await a.request('board')
  assert.equal(concepts.length, 2)
  for (const c of concepts) {
    assert.equal(c.classification, 'local')
    assert.deepEqual(c.sources, [cloud.id, local.id])
  }
  assert.deepEqual(store.db.all(sql`SELECT classification FROM classified_objects`), [
    { classification: 'local' },
  ])
  assert.equal(
    store.db.all(sql`SELECT * FROM classified_sources WHERE classification='local'`).length,
    4,
  )
  a.admin({ action: 'policy', classification: 'local', enabled: false })
  await a.request('captures', note('local'), 403)
  await a.request('captures', sample('new', 'new', 'local'), 403)
  assert.equal((await a.request('search')).count, 2)
  assert.equal((await a.request('captures/' + local.id)).classification, 'local')
})

test('operator validates and imports while preview is live, captures and concepts reopen', async (t) => {
  const app = await fixture(t)
  const a = app.workspace('north', 'alice')
  const owner = join(app.dir, 'owner.grant')
  writeFileSync(owner, a.ownerKey, { mode: 0o600 })
  const run = async (validateOnly: boolean) => {
    const result = await child(
      'packages/cli/operator.ts',
      [app.dir, JSON.stringify({ ...kitCommand, validateOnly }), owner],
      '',
    )
    assert.deepEqual(result, [{ version: 'fixture-v1', files: 5, validateOnly }])
  }
  await run(true)
  await app.restart()
  assert.deepEqual(app.store.db.all(sql`SELECT * FROM kits`), [])
  assert.deepEqual(readdirSync(join(app.dir, 'originals', 'north')), [])
  await run(false)
  assert.throws(() => a.admin(kitCommand), { status: 409 })
  const source = await a.request('captures', sample())
  const concept = await a.request('promotions', promotion(source.id))
  await app.restart()
  const [card] = await a.request('board')
  assert.equal(card.id, concept.id)
  assert.deepEqual(card.sources, [source.id])
  assert.equal((await a.request('captures/' + source.id)).text, 'paper sail')
  assert.equal(app.store.db.all(sql`SELECT * FROM kit_assets`).length, 5)
})

test('kit validation and failed publication leave no originals, even on last-file failure', async (t) => {
  const app = await fixture(t)
  const a = app.workspace('north', 'alice')
  const { kit, save } = kitFixture(app.dir)
  const command = save()
  const malformed = Buffer.from(JSON.stringify(kit))
  malformed[malformed.indexOf(kit.assets[0].rights.source)] = 0xff
  writeFileSync(command.manifest, malformed)
  for (const validateOnly of [true, false])
    assert.throws(() => a.admin({ ...command, validateOnly }))
  const last = kit.assets[4]
  const change = (fields: object) => ({
    ...kit,
    assets: [...kit.assets.slice(0, 4), { ...last, ...fields }],
  })
  for (const bad of [
    { ...kit, workspace: 'south' },
    { ...kit, classification: 'local' },
    { ...kit, recipe: { ...kit.recipe, required: ['missing'] } },
    { ...kit, recipe: { ...kit.recipe, required: ['reference'] } },
    change({ classification: 'cloud' }),
    change({ id: 'sting' }),
    change({ file: '../part.png' }),
    change({ length: 64 * MiB + 1 }),
    change({ length: last.length - 1 }),
    change({ format: 'jpeg' }),
    change({ digest: '0'.repeat(64) }),
    change({ rights: { ...last.rights, source: ' ' } }),
    change({ rights: { ...last.rights, permittedUse: 'any' } }),
  ]) {
    for (const validateOnly of [true, false])
      assert.throws(() => a.admin({ ...save(bad), validateOnly }))
    assert.deepEqual(app.store.db.all(sql`SELECT * FROM objects`), [])
    assert.deepEqual(app.store.db.all(sql`SELECT * FROM kits`), [])
  }
  assert.deepEqual(readdirSync(join(app.dir, 'originals', 'north')), [])
  await app.restart()
  assert.deepEqual(readdirSync(join(app.dir, 'originals', 'north')), [])
  a.admin(save())
  a.admin(save({ ...kit, version: 'fixture-v2' }))
  assert.equal(app.store.db.all(sql`SELECT * FROM kits`).length, 2)
  assert.equal(app.store.db.all(sql`SELECT * FROM objects`).length, 5)
})
