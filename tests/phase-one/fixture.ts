import { kitInput } from '../../packages/contracts/editorial.ts'
import assert from 'node:assert/strict'
import { cpSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import type { TestContext } from 'node:test'
import { spawn } from 'node:child_process'
import { sql } from 'drizzle-orm'
import { preview } from '../../apps/web/server.ts'
import { connect } from '../../packages/db/index.ts'
import { administer } from '../../packages/core/operator.ts'
import { operation, type Operation } from '../../packages/contracts/domain.ts'
import { sha } from '../../packages/core/access.ts'

export const marker = 'fixture-omit-' + crypto.randomUUID()
export const sample = (captureId = 'memo', text = 'paper sail', classification = 'synthetic') => ({
  captureId,
  text,
  classification,
})
export const promotion = (id: string) => ({
  requestId: 'promote',
  sources: [id],
  target: { title: 'Sail' },
})
export const file = (bytes: Buffer, format = 'text') => ({
  format,
  length: bytes.length,
  digest: sha(bytes),
})
export function upload(input: object, bytes: Buffer[], files = bytes.map((b) => file(b))) {
  const data = new FormData()
  data.append('metadata', JSON.stringify({ ...input, files }))
  for (const b of bytes) data.append('file', new Blob([new Uint8Array(b)]), 'sample')
  return data
}
export async function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-test-'))
  let now = Date.now()
  let store = connect(dir, () => now)
  const logs: string[] = []
  for (const name of ['log', 'error', 'warn', 'info'] as const) {
    t.mock.method(console, name, (...args: unknown[]) => {
      logs.push(args.join(' '))
    })
  }
  let server = await preview(store)
  t.after(async () => {
    server.closeAllConnections()
    await server[Symbol.asyncDispose]()
    try {
      const audit = store.db.all(sql`SELECT * FROM audit`)
      assert.ok(!JSON.stringify([audit, logs]).includes(marker), 'fixture marker leaked')
    } finally {
      store.close()
      rmSync(dir, { recursive: true })
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const port = String(address.port)
  const origin = 'http://127.0.0.1:' + port
  const base = origin + '/v1/workspaces/'
  function workspace(w: string, actor: string, synthetic = true) {
    const owner = administer(store, { workspace: w, action: 'bootstrap', actor, synthetic }, '')
    assert.ok('value' in owner)
    const ownerKey = owner.value
    function admin(input: object) {
      return administer(store, { workspace: w, ...input }, ownerKey)
    }
    function grant(
      action: 'login' | 'service',
      subject = actor,
      scopes: Operation[] = operation.options,
    ) {
      const issued = admin({
        action,
        actor: subject,
        ...(action === 'service' ? { hours: 24, scopes } : {}),
      })
      assert.ok('value' in issued)
      const path = join(dir, issued.id + '.grant')
      writeFileSync(path, issued.value, { mode: 0o600 })
      return { ...issued, path }
    }
    for (const classification of synthetic ? ['synthetic'] : ['cloud', 'local']) {
      admin({ action: 'policy', classification, enabled: true })
    }
    const auth = grant('service')
    async function request(
      path: string,
      body?: unknown,
      expected = 200,
      value = auth.value,
      target = w,
    ) {
      const headers = new Headers({ authorization: 'Bearer ' + value, connection: 'close' })
      if (body && !(body instanceof FormData)) headers.set('Content-Type', 'application/json')
      const response = await fetch(base + target + '/' + path, {
        headers,
        method: body ? (path.startsWith('captures/') ? 'PATCH' : 'POST') : 'GET',
        body: body instanceof FormData ? body : JSON.stringify(body),
      })
      assert.equal(response.status, expected)
      if (response.headers.get('content-type') === 'application/octet-stream') {
        assert.match(response.headers.get('content-disposition') ?? '', /^attachment/)
        return Buffer.from(await response.arrayBuffer())
      }
      const result = await response.json()
      if (expected >= 400) {
        assert.ok(result.requestId)
        delete result.requestId
      }
      return result
    }
    return { w, actor, ownerKey, auth, admin, grant, request }
  }
  return {
    get store() {
      return store
    },
    async restart() {
      server.closeAllConnections()
      await server[Symbol.asyncDispose]()
      store.close()
      store = connect(dir, () => now)
      server = await preview(store)
      server.listen(Number(port), '127.0.0.1')
      await once(server, 'listening')
    },
    dir,
    origin,
    logs,
    base,
    port,
    workspace,
    advance: (ms: number) => {
      now += ms
    },
  }
}

export async function child(script: string, args: string[], input: string, code = 0) {
  const proc = spawn(process.execPath, [script, ...args])
  let out = '',
    err = ''
  proc.stdout.on('data', (chunk) => {
    out += chunk
  })
  proc.stderr.on('data', (chunk) => {
    err += chunk
  })
  proc.stdin.end(input)
  const [exit] = await once(proc, 'close')
  assert.equal(exit, code)
  assert.ok(!err.includes(marker))
  return out
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
}

export const editorial = resolve('tests/fixtures/phase-one/editorial')
export const kitCommand = {
  action: 'kit',
  workspace: 'north',
  manifest: join(editorial, 'kit', 'kit.json'),
  validateOnly: false,
}
export function kitFixture(dir: string) {
  const folder = join(dir, 'kit')
  cpSync(join(editorial, 'kit'), folder, { recursive: true })
  const manifest = join(folder, 'kit.json')
  const kit = kitInput.parse(JSON.parse(readFileSync(manifest, 'utf8')))
  function save(input: unknown = kit) {
    writeFileSync(manifest, JSON.stringify(input))
    return { ...kitCommand, manifest }
  }
  return { kit, save }
}
