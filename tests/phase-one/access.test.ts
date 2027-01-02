import { administer } from '../../packages/core/operator.ts'
import { sql } from 'drizzle-orm'
import assert from 'node:assert/strict'
import test from 'node:test'
import { kitCommand, fixture, sample, promotion, child, file, marker } from './fixture.ts'

test('login is single-use, sessions expire and require origin and CSRF, headers never assign identity', async (t) => {
  const { origin, base, workspace, advance } = await fixture(t)
  const a = workspace('north', 'alice')
  const headers = {
    'Content-Type': 'application/json',
    origin,
    'X-Studio': 'login',
    'X-User': 'other',
  }
  const url = base + 'north/'
  assert.equal((await fetch(url + 'search', { headers })).status, 401)
  const exchange = (grant: string) =>
    fetch(url + 'login', { method: 'POST', headers, body: JSON.stringify({ grant }) })
  const expired = a.grant('login')
  advance(300_000)
  assert.equal((await exchange(expired.value)).status, 401)
  const login = a.grant('login')
  const session = await exchange(login.value)
  assert.equal(session.status, 200)
  assert.equal((await exchange(login.value)).status, 401)
  const cookie = session.headers.get('set-cookie')?.split(';')[0] ?? ''
  const profile = await (await fetch(url + 'profile', { headers: { cookie } })).json()
  assert.equal(profile.actor, 'alice')
  const save = (origin: string, csrf: string) =>
    fetch(url + 'captures', {
      method: 'POST',
      headers: { ...headers, cookie, origin, 'X-CSRF': csrf },
      body: JSON.stringify(sample()),
    })
  assert.equal((await save('https://example.invalid', profile.csrf)).status, 403)
  assert.equal((await save(origin, '')).status, 403)
  assert.equal((await save(origin, profile.csrf)).status, 200)
  advance(8 * 3600_000)
  assert.equal((await save(origin, profile.csrf)).status, 401)
  advance(16 * 3600_000)
  await a.request('search', undefined, 401)
})

test('read roles, current membership, grant scopes, rotation and revocation', async (t) => {
  const { workspace } = await fixture(t)
  const a = workspace('north', 'alice')
  const receipt = await a.request('captures', sample())
  const member = (role: string) => a.admin({ action: 'member', actor: 'sam', role })
  member('editor')
  const edit = a.grant('service', 'sam')
  const second = await a.request('captures', sample(), 200, edit.value)
  assert.notEqual(second.id, receipt.id)
  await a.request('promotions', promotion(receipt.id), 200, edit.value)
  for (const role of ['viewer', 'reviewer', 'publisher']) {
    member(role)
    await a.request('search', undefined, 200, edit.value)
    await a.request('captures', sample(), 403, edit.value)
    await a.request('promotions', promotion(receipt.id), 403, edit.value)
    await a.request(
      'captures/' + receipt.id,
      { tags: [], annotation: '', dismissed: true, revision: 1 },
      403,
      edit.value,
    )
  }
  member('remove')
  await a.request('search', undefined, 401, edit.value)
  const scoped = a.grant('service', 'alice', ['search'])
  await a.request('search', undefined, 200, scoped.value)
  await a.request('captures', sample(), 403, scoped.value)
  await a.request('promotions', promotion(receipt.id), 403, scoped.value)
  await a.request('board', undefined, 403, scoped.value)
  const rotated = a.grant('service')
  a.admin({ action: 'revoke', id: scoped.id })
  await a.request('search', undefined, 401, scoped.value)
  await a.request('search', undefined, 200, rotated.value)
  assert.throws(() => a.admin({ action: 'service', actor: 'alice', hours: 25, scopes: ['search'] }))
})

for (const mode of ['cli', 'mcp']) {
  test(
    mode + ' uses scoped HTTP for two actors, replays, role changes and revoked grants',
    async (t) => {
      const { workspace, port } = await fixture(t)
      const north = workspace('north', 'alice')
      const south = workspace('south', 'bob')
      const bytes = Buffer.from('paper sail')
      for (const a of [north, south]) {
        const call = async (
          name: string,
          input: object,
          status = 200,
          w = a.w,
          auth = a.auth,
          files: string[] = [],
        ) => {
          const args = { workspace: w, input, ...(files.length ? { bytes: files } : {}) }
          const params = [auth.path, port]
          if (mode === 'cli') {
            const [response] = await child(
              'packages/cli/studio.ts',
              [...params, name],
              JSON.stringify(args),
              status < 400 ? 0 : 1,
            )
            assert.equal(response.status, status)
            return response.result
          }
          const lines = ['initialize', 'notifications/initialized', 'tools/list', 'tools/call'].map(
            (method, i) =>
              JSON.stringify({
                jsonrpc: '2.0',
                method,
                id: i === 1 ? undefined : i,
                params: i === 3 ? { name, arguments: args } : {},
              }),
          )
          const [init, list, call] = await child('packages/mcp/server.ts', params, lines.join('\n'))
          assert.ok(init.result.capabilities.tools)
          assert.equal(list.result.tools.length, 5)
          assert.equal(call.result.isError, status >= 400)
          const response = JSON.parse(call.result.content[0].text)
          assert.equal(response.status, status)
          return response.result
        }
        const input = { ...sample('sample', marker), files: [file(bytes)] }
        const save = () =>
          call('capture_create', input, 200, a.w, a.auth, [bytes.toString('base64')])
        const receipt = await save()
        assert.equal(receipt.actor, a.actor)
        assert.deepEqual(await save(), receipt)
        const result = await call('workspace_search', { q: marker })
        assert.equal(result.count, 1)
        assert.equal(result.items[0].id, receipt.id)
        const concept = await call('concept_promote', promotion(receipt.id))
        assert.equal(concept.revision, 1)
        const request = { requestId: 'snapshot' }
        const job = await call('archive_export', request, 202)
        assert.equal(job.state, 'queued')
        assert.deepEqual(await call('job_get', { id: job.id }), job)
        if (a === south) continue
        const operations = [
          ['archive_export', request],
          ['job_get', { id: job.id }],
          ['capture_create', sample()],
          ['workspace_search', {}],
          ['concept_promote', promotion(receipt.id)],
        ] as const
        a.admin({ action: 'member', actor: 'reader', role: 'viewer' })
        const reader = a.grant('service', 'reader')
        a.admin({ action: 'revoke', id: a.auth.id })
        for (const [name, payload] of operations) {
          await call(name, payload, 403, south.w, reader)
          await call(
            name,
            payload,
            name === 'workspace_search' || name === 'job_get' ? 200 : 403,
            a.w,
            reader,
          )
          await call(name, payload, 401)
        }
      }
    },
  )
}

test('kit requires a current owner operator even with all legacy or forged service scopes', async (t) => {
  const { store, workspace } = await fixture(t)
  const a = workspace('north', 'alice')
  const b = workspace('south', 'bob')
  const second = a.admin({ action: 'member', actor: 'other', role: 'owner' })
  assert.ok('value' in second)
  for (const validateOnly of [true, false]) {
    const run = (key: string) => administer(store, { ...kitCommand, validateOnly }, key)
    assert.throws(() => run(b.ownerKey), { status: 403 })
    assert.throws(() => run(a.auth.value), { status: 401 })
    assert.throws(() => run(a.grant('login').value), { status: 401 })
    store.db.run(sql`UPDATE credentials SET scopes='["kit"]' WHERE id=${a.auth.id}`)
    assert.throws(() => run(a.auth.value), { status: 401 })
    for (const role of ['editor', 'publisher', 'reviewer', 'viewer'])
      store.atomic(() => {
        store.db.run(sql`UPDATE members SET role=${role} WHERE actor='other'`)
        assert.throws(() => run(second.value), { status: 403 })
      })
    a.admin({ action: 'policy', classification: 'synthetic', enabled: false })
    assert.throws(() => run(a.ownerKey), { status: 403 })
  }
  assert.deepEqual(store.db.all(sql`SELECT * FROM kits`), [])
})
