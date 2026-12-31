import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { sql } from 'drizzle-orm'
import { connect } from '../../packages/db/index.ts'
import { child } from './fixture.ts'

test('operator bootstrap persists, migrations reopen and enforce workspace foreign keys', async (t) => {
  assert.throws(() => connect(process.cwd()))
  const root = mkdtempSync(join(tmpdir(), 'studio-migrate-'))
  const dir = join(root, 'data')
  t.after(() => rmSync(root, { recursive: true }))
  for (const workspace of ['north', 'south']) {
    const run = async (input: object, owner?: string) =>
      (
        await child(
          'packages/cli/operator.ts',
          [dir, JSON.stringify({ workspace, ...input }), ...(owner ? [owner] : [])],
          '',
        )
      )[0]
    const owner = await run({ action: 'bootstrap', actor: 'owner', synthetic: true })
    await run({ action: 'policy', classification: 'synthetic', enabled: true }, owner.file)
    await run({ action: 'member', actor: 'ed', role: 'editor' }, owner.file)
    const login = await run({ action: 'login', actor: 'ed' }, owner.file)
    assert.ok(login.file.startsWith(dir + '.grants/'))
    const list = await run({ action: 'list' }, owner.file)
    assert.equal(list.credentials.length, 2)
    assert.ok(!JSON.stringify(list).includes(readFileSync(login.file, 'utf8')))
    await run({ action: 'revoke', id: login.id }, owner.file)
    assert.equal((await run({ action: 'list' }, owner.file)).credentials.length, 1)
  }
  const store = connect(dir)
  t.after(() => store.close())
  const db = store.db.$client
  for (const [key, value] of Object.entries({
    foreign_keys: 1,
    user_version: 2,
    busy_timeout: 3000,
    journal_mode: 'wal',
    integrity_check: 'ok',
  })) {
    assert.equal(db.pragma(key, { simple: true }), value)
  }
  assert.deepEqual(db.pragma('foreign_key_check'), [])
  assert.equal(store.db.all(sql`SELECT * FROM workspaces`).length, 2)
  assert.throws(
    () => db.exec("INSERT INTO triage (workspace,capture) VALUES ('north','absent')"),
    /FOREIGN KEY/,
  )
  assert.throws(() => db.exec("INSERT INTO members VALUES ('south','nobody','invalid')"), /CHECK/)
})
