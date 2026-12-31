import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'

export function connect(sqlite) {
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('busy_timeout = 1000')
  assert.equal(sqlite.pragma('journal_mode', { simple: true }), 'wal')
  assert.equal(sqlite.pragma('foreign_keys', { simple: true }), 1)
  assert.equal(sqlite.pragma('busy_timeout', { simple: true }), 1000)
  return drizzle(sqlite)
}

export function initialize(db) {
  db.run(sql`CREATE TABLE workspaces (id TEXT PRIMARY KEY)`)
  db.run(sql`CREATE TABLE members (
    actor TEXT NOT NULL, workspace TEXT NOT NULL REFERENCES workspaces(id),
    PRIMARY KEY (actor, workspace)
  )`)
  db.run(sql`CREATE VIRTUAL TABLE records USING fts5(workspace UNINDEXED, body)`)
  db.run(sql`CREATE TABLE jobs (
    id INTEGER PRIMARY KEY, actor TEXT NOT NULL, workspace TEXT NOT NULL REFERENCES workspaces(id),
    state TEXT NOT NULL DEFAULT 'queued', output TEXT
  )`)
}

function isMember(db, actor, workspace) {
  return !!db.get(sql`SELECT 1 FROM members WHERE actor = ${actor} AND workspace = ${workspace}`)
}

export function seed(db, { actor, workspace, body }) {
  db.run(sql`INSERT INTO workspaces VALUES (${workspace})`)
  db.run(sql`INSERT INTO members VALUES (${actor}, ${workspace})`)
  db.run(sql`INSERT INTO records VALUES (${workspace}, ${body})`)
}

export function search(db, actor, workspace) {
  if (!isMember(db, actor, workspace)) return null
  return db.all(sql`SELECT body FROM records WHERE records MATCH 'shared' AND workspace = ${workspace}`)
}

export function enqueue(db, actor, workspace) {
  assert.ok(isMember(db, actor, workspace))
  db.run(sql`INSERT INTO jobs (actor, workspace) VALUES (${actor}, ${workspace})`)
}

export function revoke(db, actor, workspace) {
  const result = db.run(sql`DELETE FROM members WHERE actor = ${actor} AND workspace = ${workspace}`)
  assert.equal(result.changes, 1)
}

export function processJob(db, id) {
  db.transaction(tx => {
    const job = tx.get(sql`SELECT actor, workspace FROM jobs WHERE id = ${id} AND state = 'queued'`)
    assert.ok(job, 'expected a queued job')
    const allowed = isMember(tx, job.actor, job.workspace)
    const state = allowed ? 'succeeded' : 'denied'
    const output = allowed ? 'processed' : null
    tx.run(sql`UPDATE jobs SET state = ${state}, output = ${output} WHERE id = ${id}`)
  }, { behavior: 'immediate' })
}
