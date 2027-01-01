import Database from 'better-sqlite3'
import { sha } from '../../packages/core/access.ts'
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
    user_version: 3,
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

test('upgrade a populated v1 preview and reopen v3 without changing its receipt', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-upgrade-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const old = new Database(join(dir, 'studio.sqlite'))
  const digest = sha(JSON.stringify(['Idea', 'paper sail', '', 'synthetic', []]))
  try {
    old.exec(readFileSync(new URL('../../packages/db/migrations/001.sql', import.meta.url), 'utf8'))
    old.exec(`
      PRAGMA user_version=1;
      INSERT INTO workspaces VALUES ('north',1);
      INSERT INTO policies VALUES ('north','synthetic',1);
      INSERT INTO members VALUES ('north','alice','owner');
    `)
    old
      .prepare(
        "INSERT INTO captures VALUES ('north','first','alice','memo','synthetic','Idea','paper sail','',?,42)",
      )
      .run(digest)
    old.exec(`
      INSERT INTO triage(workspace,capture,annotation) VALUES ('north','first','kept');
      INSERT INTO inbox VALUES ('north','first','paper sail');
    `)
  } finally {
    old.close()
  }
  for (let pass = 0; pass < 2; pass++) {
    const store = connect(dir)
    const db = store.db.$client
    try {
      assert.equal(db.pragma('user_version', { simple: true }), 3)
      assert.deepEqual(
        db
          .prepare(`SELECT c.id,c.actor,c.capture_id,c.digest,c.trim,t.annotation
        FROM captures c JOIN triage t ON t.workspace=c.workspace AND t.capture=c.id`)
          .all(),
        [
          {
            id: 'first',
            actor: 'alice',
            capture_id: 'memo',
            digest,
            trim: null,
            annotation: 'kept',
          },
        ],
      )
      assert.deepEqual(db.prepare("SELECT capture FROM inbox WHERE inbox MATCH 'sail'").all(), [
        { capture: 'first' },
      ])
      assert.throws(
        () =>
          db.exec(
            "INSERT INTO uploads VALUES ('north','missing','memo','generation','digest','{}',1,0)",
          ),
        /FOREIGN KEY/,
      )
      assert.deepEqual(db.pragma('foreign_key_check'), [])
    } finally {
      store.close()
    }
  }
})

test('upgrade a populated v2 capture without changing trim or its digest', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-upgrade-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const old = new Database(join(dir, 'studio.sqlite'))
  const trim = JSON.stringify({ start: 0.1, end: 0.5 })
  const digest = sha('fixture receipt')
  try {
    for (const file of ['001', '002'])
      old.exec(
        readFileSync(
          new URL('../../packages/db/migrations/' + file + '.sql', import.meta.url),
          'utf8',
        ),
      )
    old.exec(`PRAGMA user_version=2;
      INSERT INTO workspaces VALUES ('north',1);
      INSERT INTO policies VALUES ('north','synthetic',1);`)
    old
      .prepare(
        "INSERT INTO captures VALUES ('north','memo','alice','memo','synthetic','Idea','paper sail','',?,42,?)",
      )
      .run(digest, trim)
    old.exec("INSERT INTO triage(workspace,capture) VALUES ('north','memo')")
  } finally {
    old.close()
  }
  const store = connect(dir)
  t.after(() => store.close())
  assert.deepEqual(store.db.get(sql`SELECT trim,digest FROM captures`), { trim, digest })
  assert.equal(store.db.all(sql`SELECT * FROM archived`).length, 0)
})
