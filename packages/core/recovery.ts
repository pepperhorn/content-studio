import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
  openSync,
  closeSync,
  fsyncSync,
  lstatSync,
} from 'node:fs'
import { basename, dirname, isAbsolute, join } from 'node:path'
import Database from 'better-sqlite3'
import { check, id, fileInfo } from '../contracts/domain.ts'
import { backupVersion, connect, externalDirectory, type Store } from '../db/index.ts'
import { sha } from './access.ts'
import { readOriginal, syncDir, verifyFiles } from './originals.ts'
import { age, keyFile, readPart, seal, verifyPack } from './pack.ts'
import { insertKit } from './kit.ts'
import { collect, collectVersion, recordSnapshot } from './export.ts'
import { index } from './studio.ts'

async function isolated(destination: string, work: (stage: string) => Promise<void>) {
  check(isAbsolute(destination) && !existsSync(destination))
  const parent = externalDirectory(dirname(destination))
  const stage = mkdtempSync(join(parent, '.recovery-'))
  try {
    await work(stage)
    syncDir(stage)
    check(!existsSync(destination))
    renameSync(stage, destination)
    syncDir(parent)
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}
function saveObject(root: string, workspace: string, object: string, bytes: Buffer) {
  const dir = join(root, 'originals', workspace)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  writeFileSync(join(dir, object), bytes, { flag: 'wx', flush: true, mode: 0o600 })
  syncDir(dir)
  syncDir(join(root, 'originals'))
}
function integrity(db: Database.Database) {
  check(db.pragma('integrity_check', { simple: true }) === 'ok')
  check((db.pragma('foreign_key_check') as unknown[]).length === 0)
}
function inactive(db: Database.Database) {
  integrity(db)
  check(
    !db
      .prepare(`SELECT 1 FROM members UNION ALL SELECT 1 FROM credentials
    UNION ALL SELECT 1 FROM snapshot_jobs UNION ALL SELECT 1 FROM policies WHERE enabled=1
    UNION ALL SELECT 1 FROM uploads UNION ALL SELECT 1 FROM chunks LIMIT 1`)
      .get(),
  )
}
function review(store: Store) {
  const db = store.db.$client
  inactive(db)
  db.exec('DELETE FROM inbox')
  for (const w of db.prepare('SELECT id FROM workspaces').pluck().all()) {
    const m = collect(store, id.parse(w))
    for (const o of m.objects) verifyFiles([o], [readOriginal(store, m.workspace, o.id)])
    for (const c of m.captures) index(store, m.workspace, c.id)
  }
  integrity(db)
}
export function restorePack(pack: string, destination: string, identity?: string) {
  return isolated(destination, async (stage) => {
    const m = verifyPack(pack, identity, (w, key, bytes) => saveObject(stage, w, key, bytes))
    const store = connect(stage)
    try {
      store.atomic(() => {
        const db = store.db.$client
        const w = m.workspace
        db.prepare('INSERT INTO workspaces VALUES (?,?)').run(w, +m.synthetic)
        for (const name of m.synthetic ? ['synthetic'] : ['local', 'cloud'])
          db.prepare('INSERT INTO policies VALUES (?,?,0)').run(w, name)
        for (const o of m.objects)
          db.prepare('INSERT INTO objects VALUES (?,?,?,?,?)').run(
            w,
            o.id,
            o.digest,
            o.length,
            o.format,
          )
        if (m.version === 2) for (const kit of m.kits) insertKit(db, kit)
        for (const c of m.captures) {
          const t = c.triage
          db.prepare('INSERT INTO captures VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(
            w,
            c.id,
            c.actor,
            c.captureId,
            c.classification,
            c.title,
            c.text,
            c.url,
            c.digest,
            c.received,
            c.trim ? JSON.stringify(c.trim) : null,
          )
          db.prepare('INSERT INTO triage VALUES (?,?,?,?,?,?)').run(
            w,
            c.id,
            t.revision,
            JSON.stringify(t.tags),
            t.annotation,
            +t.dismissed,
          )
          c.objects.forEach((key, i) => {
            db.prepare('INSERT INTO attachments VALUES (?,?,?,?)').run(w, c.id, i, key)
          })
        }
        for (const c of m.concepts) {
          db.prepare('INSERT INTO concepts VALUES (?,?,?,?,?)').run(
            w,
            c.id,
            c.title,
            c.classification,
            c.revision,
          )
          for (const source of c.sources)
            db.prepare('INSERT INTO sources VALUES (?,?,?)').run(w, c.id, source)
        }
        for (const p of m.promotions)
          db.prepare('INSERT INTO promotions VALUES (?,?,?,?,?,?)').run(
            w,
            p.actor,
            p.requestId,
            p.digest,
            p.concept,
            p.revision,
          )
        for (const a of m.audit)
          db.prepare('INSERT INTO audit VALUES (?,?,?,?,?)').run(
            w,
            a.actor,
            a.operation,
            a.time,
            a.outcome,
          )
        m.lineage.forEach((digest, i) => {
          db.prepare('INSERT INTO snapshots VALUES (?,?,?)').run(w, i + 1, digest)
        })
        recordSnapshot(store, m, basename(pack))
        review(store)
      })
    } finally {
      store.close()
    }
  })
}

function originals(db: Database.Database) {
  return db
    .prepare('SELECT workspace,id,format,length,digest FROM objects')
    .all()
    .map((raw) => {
      const o = fileInfo.extend({ workspace: id, id }).parse(raw)
      return { ...o, name: sha(o.workspace + ':' + o.id) + '.age' }
    })
}
export function backup(
  store: Store,
  destination: string,
  recipient: string,
  progress?: () => number,
) {
  return isolated(destination, async (stage) => {
    keyFile(recipient)
    const scratch = mkdtempSync(join(store.dir, '.backup-'))
    try {
      const path = join(scratch, 'copy.sqlite')
      await store.db.$client.backup(path, progress ? { progress } : undefined)
      const db = new Database(path)
      try {
        backupVersion(db)
        integrity(db)
        // This copy is for isolated recovery. It cannot resume requests or issue access.
        db.exec(`DELETE FROM chunks; DELETE FROM uploads; DELETE FROM credentials;
          DELETE FROM members; DELETE FROM snapshot_jobs; UPDATE policies SET enabled=0; VACUUM;`)
        integrity(db)
        for (const o of originals(db)) {
          const bytes = readOriginal(store, o.workspace, o.id)
          verifyFiles([o], [bytes])
          writeFileSync(join(stage, o.name), seal(bytes, recipient), {
            flag: 'wx',
            flush: true,
            mode: 0o600,
          })
        }
      } finally {
        db.close()
      }
      const output = join(stage, 'studio.sqlite.age')
      age(['-R', keyFile(recipient), '-o', output, path])
      const fd = openSync(output, 'r')
      try {
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
    } finally {
      rmSync(scratch, { recursive: true, force: true })
    }
  })
}
export function restoreBackup(source: string, destination: string, identity: string) {
  return isolated(destination, async (stage) => {
    const path = join(stage, 'studio.sqlite')
    const input = join(source, 'studio.sqlite.age')
    check(lstatSync(input).isFile())
    age(['-d', '-i', keyFile(identity), '-o', path, input])
    const db = new Database(path, { readonly: true })
    try {
      const version = backupVersion(db)
      inactive(db)
      let linked = 0
      for (const w of db.prepare('SELECT id FROM workspaces').pluck().all()) {
        const m = collectVersion(db, id.parse(w), 0, version)
        linked += m.objects.length
      }
      const files = originals(db)
      check(files.length === linked)
      for (const o of files) {
        const bytes = readPart(join(source, o.name), identity)
        verifyFiles([o], [bytes])
        saveObject(stage, o.workspace, o.id, bytes)
      }
    } finally {
      db.close()
    }
    const store = connect(stage)
    try {
      store.atomic(() => review(store))
    } finally {
      store.close()
    }
  })
}
