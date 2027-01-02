import type Database from 'better-sqlite3'
import type { Store } from '../db/index.ts'
import { check } from '../contracts/domain.ts'
import { validate, type Manifest } from './manifest.ts'

// Called in a single SQLite snapshot. Only committed captures have triage rows.
export function collect(store: Store, w: string) {
  return collectVersion(store.db.$client, w, store.now(), 4)
}

export function collectVersion(db: Database.Database, w: string, created: number, version: 3 | 4) {
  const rows = <T>(query: string) => db.prepare(query).all(w) as T[]
  const workspace = db.prepare('SELECT synthetic FROM workspaces WHERE id=?').get(w) as {
    synthetic: number
  }
  const synthetic = !!workspace.synthetic
  const lineage = rows<{ digest: string; sequence: number }>(
    'SELECT sequence,digest FROM snapshots WHERE workspace=? ORDER BY sequence',
  ).map((row, i) => {
    check(row.sequence === i + 1)
    return row.digest
  })
  const captures = rows<{
    id: string
    trim: string | null
    tags: string
    dismissed: number
    annotation: string
    revision: number
  }>(`
    SELECT c.id,c.actor,c.capture_id AS captureId,c.classification,c.title,c.body AS text,c.url,c.trim,c.received,c.digest,
      t.tags,t.annotation,t.dismissed,t.revision FROM captures c LEFT JOIN triage t ON t.workspace=c.workspace AND t.capture=c.id
      WHERE c.workspace=? ORDER BY c.rowid`).map(
    ({ trim, tags, annotation, dismissed, revision, ...c }) => ({
      ...c,
      trim: trim ? JSON.parse(trim) : null,
      triage: { tags: JSON.parse(tags), annotation, dismissed: !!dismissed, revision },
      objects: db
        .prepare('SELECT object FROM attachments WHERE workspace=? AND capture=? ORDER BY position')
        .pluck()
        .all(w, c.id),
    }),
  )
  const concepts = rows<{ id: string }>(
    'SELECT id,title,classification,revision FROM concepts WHERE workspace=? ORDER BY rowid',
  ).map((c) => ({
    ...c,
    sources: db
      .prepare('SELECT capture FROM sources WHERE workspace=? AND concept=? ORDER BY rowid')
      .pluck()
      .all(w, c.id),
  }))
  const kits = () =>
    rows<{ version: string; recipe: string }>(
      'SELECT workspace,version,classification,actor,imported,recipe FROM kits WHERE workspace=? ORDER BY rowid',
    ).map(({ recipe, ...kit }) => ({
      ...kit,
      recipe: JSON.parse(recipe),
      assets: db
        .prepare(
          'SELECT id,object,classification,kind,rights FROM kit_assets WHERE workspace=? AND version=? ORDER BY rowid',
        )
        .all(w, kit.version)
        .map((row) => {
          const { rights, ...asset } = row as { rights: string }
          return { ...asset, rights: JSON.parse(rights) }
        }),
    }))
  return validate({
    ...(version === 3 ? { version: 1 } : { version: 2, kits: kits() }),
    workspace: w,
    synthetic,
    created,
    sequence: lineage.length + 1,
    lineage,
    previous: lineage.at(-1) ?? null,
    rights: 'unassessed',
    allowedUse: 'recovery',
    omissions: [],
    captures,
    concepts,
    objects: rows(
      `SELECT id,digest,length,format,classification,'objects/'||digest AS path FROM classified_objects WHERE workspace=? ORDER BY id`,
    ),
    promotions:
      rows(`SELECT p.actor,p.request_id AS requestId,p.digest,p.concept,p.revision,c.classification
      FROM promotions p JOIN concepts c ON p.workspace=c.workspace AND p.concept=c.id WHERE p.workspace=? ORDER BY p.rowid`),
    audit: rows<object>(
      `SELECT actor,operation,time,outcome FROM audit WHERE workspace=? ORDER BY rowid`,
    ).map((row) => ({ ...row, classification: synthetic ? 'synthetic' : 'local' })),
  })
}
export function recordSnapshot(store: Store, m: Manifest, digest: string) {
  const db = store.db.$client
  db.prepare('INSERT INTO snapshots VALUES (?,?,?)').run(m.workspace, m.sequence, digest)
  const mark = db.prepare('INSERT OR IGNORE INTO archived VALUES (?,?)')
  for (const c of m.captures) mark.run(m.workspace, c.id)
}
