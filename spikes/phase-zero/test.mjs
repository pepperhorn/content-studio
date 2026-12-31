import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { sql } from 'drizzle-orm'
import { handler } from './dist/server/entry.mjs'
import { connect, enqueue, initialize, revoke, search, seed } from './service.mjs'

const fixtures = [
  { actor: 'one', workspace: 'a', body: 'shared amber' },
  { actor: 'two', workspace: 'b', body: 'shared violet' },
]

function checkClientFiles() {
  for (const entry of readdirSync('dist/client', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    assert.doesNotMatch(readFileSync(path, 'utf8'), /amber|violet/, path)
  }
}

async function checkHttp(resources, db) {
  let nextSubject
  const server = createServer((req, res) => {
    const subject = nextSubject
    nextSubject = undefined
    return handler(req, res, () => res.end(), {
      subject,
      search: (actor, workspace) => search(db, actor, workspace),
    })
  })
  resources.defer(async () => {
    const closed = server[Symbol.asyncDispose]()
    server.closeAllConnections()
    await closed
    assert.equal(server.listening, false)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = `http://127.0.0.1:${server.address().port}/`

  async function request(subject, workspace, status, body, options = {}) {
    nextSubject = subject
    const response = await fetch(`${url}?workspace=${workspace}`, {
      redirect: 'error', signal: AbortSignal.timeout(5000), ...options,
    })
    const html = await response.text()
    assert.equal(response.status, status)
    if (status === 200) {
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
      assert.equal(html, `<!DOCTYPE html><html lang="en"><head><title>Fixture</title></head><body><p>${body}</p></body></html>`)
    } else {
      assert.equal(html, '')
    }
    assert.doesNotMatch(JSON.stringify([...response.headers]), /amber|violet/)
    const header = options.headers?.['x-user']
    console.log(subject ?? 'anonymous', workspace, header ? 'x-user=' + header : '', status, body ?? 'empty')
  }

  await request(undefined, 'a', 401)
  await request(undefined, 'a', 401, null, { headers: { 'x-user': 'one' } })
  const forged = {
    method: 'POST', headers: { cookie: 'subject=one', 'content-type': 'application/json' },
    body: JSON.stringify({ subject: 'one' }),
  }
  await request(undefined, 'a&subject=one', 401, null, forged)

  for (const owner of fixtures) {
    const subject = owner.actor
    const other = fixtures.find(fixture => fixture.actor !== subject)
    assert.deepEqual(search(db, subject, owner.workspace), [{ body: owner.body }])
    assert.equal(search(db, subject, other.workspace), null)
    await request(subject, owner.workspace, 200, owner.body)
    await request(subject, other.workspace, 403)
    await request(subject, owner.workspace, 401, null, { headers: { 'x-user': other.actor } })
  }
  await request('two', 'a&subject=one', 403, null, forged)
}

const failure = new Error('controlled failure between jobs')

async function run(failBetweenJobs) {
  await using resources = new AsyncDisposableStack()
  const dir = mkdtempSync(join(tmpdir(), 'studio-phase-zero-'))
  resources.defer(() => {
    rmSync(dir, { recursive: true })
    assert.equal(existsSync(dir), false)
  })
  const file = join(dir, 'probe.db')
  const sqlite = new Database(file)
  resources.defer(() => {
    sqlite.close()
    assert.equal(sqlite.open, false)
  })
  const db = connect(sqlite)
  initialize(db)
  assert.throws(
    () => db.run(sql`INSERT INTO members VALUES ('one', 'missing')`),
    error => error.cause?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY',
  )
  for (const fixture of fixtures) seed(db, fixture)
  const matches = db.all(sql`SELECT workspace, body FROM records WHERE records MATCH 'shared' ORDER BY workspace`)
  assert.deepEqual(matches, fixtures.map(({ workspace, body }) => ({ workspace, body })))
  console.log('WAL, foreign keys, 1000 ms busy timeout and both FTS5 matches verified')
  await checkHttp(resources, db)

  const { actor, workspace } = fixtures[0]
  enqueue(db, actor, workspace)
  enqueue(db, actor, workspace)
  const jobs = () => db.all(sql`SELECT id, actor, workspace, state, output FROM jobs ORDER BY id`)
  const queued = { actor, workspace, state: 'queued', output: null }
  const first = { id: 1, actor, workspace, state: 'succeeded', output: 'processed' }
  assert.deepEqual(jobs(), [{ id: 1, ...queued }, { id: 2, ...queued }])

  const child = fork('./worker.mjs', [file], { timeout: 10000, killSignal: 'SIGKILL' })
  const exited = once(child, 'exit')
  resources.defer(async () => {
    if (child.connected) child.send('stop')
    assert.deepEqual(await exited, [0, null])
  })
  const [message] = await Promise.race([once(child, 'message'), exited])
  assert.equal(message, 'committed')
  assert.deepEqual(jobs(), [first, { id: 2, ...queued }])
  if (failBetweenJobs) throw failure

  revoke(db, actor, workspace)
  assert.equal(sqlite.inTransaction, false)
  assert.equal(search(db, actor, workspace), null)
  child.send('next')
  assert.deepEqual(await exited, [0, null])
  assert.deepEqual(jobs(), [first, { id: 2, actor, workspace, state: 'denied', output: null }])
  console.log('job 1 succeeded, membership revoked, job 2 denied without output, worker exited 0')
}

checkClientFiles()
await run(false)
console.log('success cleanup verified')
await assert.rejects(run(true), error => error === failure)
console.log('controlled failure cleanup verified')
