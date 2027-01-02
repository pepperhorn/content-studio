import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { check, Fault } from '../../packages/contracts/domain.ts'
import { audit, requireIntake, requireSnapshot } from '../../packages/core/access.ts'
import { collect, recordSnapshot } from '../../packages/core/export.ts'
import { cloudProjection } from '../../packages/core/manifest.ts'
import { syncDir } from '../../packages/core/originals.ts'
import { writePack } from '../../packages/core/pack.ts'
import { b2Archive, localArchive, type B2 } from '../../packages/adapters/archive.ts'
import type { Store } from '../../packages/db/index.ts'

const lease = 60_000
type Claim = { workspace: string; id: string; actor: string; credential: string; attempts: number }
function claim(store: Store) {
  const { db } = store
  return store.atomic(() => {
    const now = store.now()
    db.run(
      sql`UPDATE snapshot_jobs SET state='failed' WHERE state='running' AND available<=${now} AND attempts=3`,
    )
    return db.get<Claim>(sql`UPDATE snapshot_jobs SET state='running',attempts=attempts+1,available=${now + lease}
      WHERE rowid=(SELECT j.rowid FROM snapshot_jobs j WHERE j.available<=${now} AND
      (j.state='running' OR (j.state='queued' AND NOT EXISTS
        (SELECT 1 FROM snapshot_jobs active WHERE active.workspace=j.workspace AND active.state='running')))
      ORDER BY j.available,j.rowid LIMIT 1)
      RETURNING workspace,id,actor,credential,attempts`)
  })
}

export async function runNext(
  store: Store,
  options: {
    recipient?: string
    b2?: B2
    beforeRemote?: () => void
    beforeCommit?: () => Promise<void>
  } = {},
) {
  const job = claim(store)
  if (!job) return false
  const { workspace: w, id, actor, credential, attempts } = job
  const { db } = store
  const current = () =>
    sql`workspace=${w} AND id=${id} AND state='running' AND attempts=${attempts} AND available>${store.now()}`
  function renew() {
    check(
      db.run(sql`UPDATE snapshot_jobs SET available=${store.now() + lease} WHERE ${current()}`)
        .changes,
      409,
    )
    requireSnapshot(store, w, actor, credential)
  }
  let stage: string | undefined
  try {
    const guard = () => store.atomic(renew)
    guard()
    // Keep the writer available while reading a consistent WAL snapshot.
    const m = db.transaction(() => collect(store, w), { behavior: 'deferred' })
    guard()
    stage = mkdtempSync(join(store.dir, '.snapshot-'))
    const digest = await writePack(m, store.dir, localArchive(stage), options.recipient, guard)
    const pack = join(stage, w, digest)
    if (m.objects.length) syncDir(join(pack, 'objects'))
    syncDir(pack)
    const remote = options.b2
    if (!m.synthetic && remote?.enabled && remote.allowArchive && remote.workspace === w) {
      const projection = cloudProjection(m)
      options.beforeRemote?.()
      const checkRemote = () =>
        store.atomic(() => {
          renew()
          requireIntake(store, w, 'cloud')
          // A concurrent promotion or deduplicated upload may tighten a class.
          for (const o of projection.objects)
            check(
              db.get(
                sql`SELECT 1 FROM classified_objects WHERE workspace=${w} AND id=${o.id} AND classification='cloud'`,
              ),
              403,
            )
          for (const c of projection.concepts)
            check(
              db.get(
                sql`SELECT 1 FROM concepts WHERE workspace=${w} AND id=${c.id} AND classification='cloud'`,
              ),
              403,
            )
        })
      await writePack(projection, store.dir, b2Archive(remote), options.recipient, checkRemote)
    }
    await options.beforeCommit?.()
    store.atomic(() => {
      renew()
      const root = join(store.dir, 'archives', w)
      mkdirSync(root, { recursive: true, mode: 0o700 })
      renameSync(pack, join(root, digest))
      syncDir(root)
      syncDir(join(store.dir, 'archives'))
      syncDir(store.dir)
      recordSnapshot(store, m, digest)
      check(
        db.run(sql`UPDATE snapshot_jobs SET state='succeeded',sequence=${m.sequence},digest=${digest}
        WHERE ${current()}`).changes,
        409,
      )
      audit(store, w, actor, 'archive', 200)
    })
  } catch (error) {
    store.atomic(() => {
      const denied = error instanceof Fault && error.status === 403
      const state = denied || attempts === 3 ? 'failed' : 'queued'
      const next = store.now() + 1000 * attempts + Math.floor(Math.random() * 500)
      if (
        db.run(sql`UPDATE snapshot_jobs SET state=${state},available=${next} WHERE ${current()}`)
          .changes
      )
        audit(store, w, actor, 'archive', denied ? 403 : 500)
    })
  } finally {
    if (stage) rmSync(stage, { recursive: true, force: true })
  }
  return true
}
