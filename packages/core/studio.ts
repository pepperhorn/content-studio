import { removeStage, stamp, verifyStage } from './staging.ts'
import { uploads } from './uploads.ts'
import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { Store } from '../db/index.ts'
import {
  authorized,
  snapshotPolicy,
  type Credential,
  requireIntake,
  revoke,
  sha,
} from './access.ts'
import { attach, load, verifyFiles } from './originals.ts'
import {
  canonical,
  job,
  type ChunkKey,
  type UploadKey,
  check,
  type Capture,
  type Class,
  type Item,
  type Promotion,
  type Receipt,
  type Triage,
} from '../contracts/domain.ts'

type Head = { id: string; title: string; classification: Class; revision: number }
const restriction: Record<Class, number> = { synthetic: 0, cloud: 1, local: 2 }
function concept(store: Store, w: string, id: string) {
  const result = store.db.get<Head>(sql`SELECT id,title,classification,revision FROM concepts
    WHERE workspace=${w} AND id=${id}`)
  check(result, 404)
  return result
}
function item(store: Store, w: string, id: string): Item {
  const row = store.db.get<
    Omit<Item, 'files' | 'tags' | 'dismissed' | 'trim' | 'archived'> & {
      archived: number
      trim: string | null
      tags: string
      dismissed: number
    }
  >(sql`
    SELECT EXISTS(SELECT 1 FROM archived WHERE workspace=c.workspace AND capture=c.id) AS archived,
      c.trim,c.id,c.actor,c.title,c.body AS text,c.url,c.classification,t.revision,t.tags,t.annotation,t.dismissed
    FROM captures c JOIN triage t ON c.workspace=t.workspace AND c.id=t.capture
    WHERE c.workspace=${w} AND c.id=${id}`)
  check(row, 404)
  const files = store.db.all<
    Item['files'][number]
  >(sql`SELECT o.id,o.format,o.length,o.digest,o.classification
    FROM attachments a JOIN classified_objects o ON o.workspace=a.workspace AND o.id=a.object
    WHERE a.workspace=${w} AND a.capture=${id} ORDER BY a.position`)
  const { trim, ...data } = row
  return {
    ...data,
    archived: !!data.archived,
    ...(trim ? { trim: JSON.parse(trim) } : {}),
    tags: JSON.parse(row.tags),
    dismissed: !!row.dismissed,
    files,
  }
}
export function index(store: Store, w: string, id: string) {
  const c = item(store, w, id)
  const content = [c.title, c.text, c.url, c.annotation, ...c.tags].join('\n')
  store.db.run(sql`DELETE FROM inbox WHERE workspace=${w} AND capture=${id}`)
  store.db.run(sql`INSERT INTO inbox VALUES (${w},${id},${content})`)
}

export function studio(store: Store, w: string, auth: Credential) {
  const { db } = store
  function status(id: string) {
    const row = db.get(
      sql`SELECT id,state,attempts,sequence,digest FROM snapshot_jobs WHERE workspace=${w} AND id=${id}`,
    )
    check(row, 404)
    return job.parse(row)
  }
  function commit(actor: string, input: Capture, sources: (Buffer | string)[]): Receipt {
    const { captureId, classification, title, text, url, files, trim } = input
    const digest = sha(canonical(input))
    const pending = uploads(store, w, actor)
    const key = { captureId, digest }
    const prior = pending.prior(key)
    if (prior) return prior
    pending.clear(key)
    const id = randomUUID()
    db.run(sql`INSERT INTO captures (workspace,id,actor,capture_id,classification,title,body,url,digest,received,trim)
      VALUES (${w},${id},${actor},${captureId},${classification},${title},${text},${url},${digest},${store.now()},${trim ? JSON.stringify(trim) : null})`)
    files.forEach((f, i) => {
      attach(store, w, id, i, f, sources[i])
    })
    db.run(sql`INSERT INTO triage (workspace,capture) VALUES (${w},${id})`)
    index(store, w, id)
    return { workspace: w, actor, captureId, id, digest, status: 'received' }
  }
  return {
    snapshot: (requestId: string) =>
      authorized(store, auth, w, 'snapshot', (p) => {
        snapshotPolicy(store, w)
        const prior = db.get<{ id: string }>(
          sql`SELECT id FROM snapshot_jobs WHERE workspace=${w} AND actor=${p.actor} AND request_id=${requestId}`,
        )
        if (prior) return status(prior.id)
        const id = randomUUID()
        db.run(sql`INSERT INTO snapshot_jobs(workspace,id,actor,credential,request_id,available)
        VALUES (${w},${id},${p.actor},${p.id},${requestId},${store.now()})`)
        return status(id)
      }),
    job: (id: string) => authorized(store, auth, w, 'job', () => status(id)),
    profile: () =>
      authorized(store, auth, w, 'profile', (p) => ({
        actor: p.actor,
        workspace: w,
        role: p.role,
        expires: p.expires,
        classes: db
          .all<{ classification: Class }>(sql`SELECT classification FROM policies
        WHERE workspace=${w} AND enabled=1`)
          .map((row) => row.classification),
      })),
    logout: () =>
      authorized(store, auth, w, 'logout', (p) => {
        revoke(store, w, p.id)
        return { ok: true }
      }),
    preflight: () => authorized(store, auth, w, 'preflight', () => undefined),
    capture: (input: Capture, bytes: Buffer[]) =>
      authorized(store, auth, w, 'capture', ({ actor }) => {
        requireIntake(store, w, input.classification)
        verifyFiles(input.files, bytes)
        return commit(actor, input, bytes)
      }),
    beginUpload: (input: Capture) =>
      authorized(store, auth, w, 'capture', ({ actor }) => uploads(store, w, actor).begin(input)),
    uploadChunk: (key: ChunkKey, bytes: Buffer) =>
      authorized(store, auth, w, 'capture', ({ actor }) =>
        uploads(store, w, actor).chunk(key, bytes),
      ),
    async finalizeUpload(key: UploadKey): Promise<Receipt> {
      const start = authorized(store, auth, w, 'preflight', ({ actor }) => ({
        actor,
        plan: uploads(store, w, actor).snapshot(key),
      }))
      const { plan } = start
      if ('status' in plan) return plan
      const verified = await verifyStage(store, w, plan)
      const result = authorized(store, auth, w, 'capture', ({ actor }) => {
        check(actor === start.actor, 403)
        const pending = uploads(store, w, actor)
        const current = pending.snapshot(key)
        if ('status' in current) return current
        check(
          current.generation === plan.generation &&
            JSON.stringify(current.chunks) === JSON.stringify(plan.chunks),
          409,
        )
        check(
          current.input.classification === 'synthetic' &&
            sha(canonical(current.input)) === key.digest,
          409,
        )
        if (!verified || verified.some((file) => stamp(file.path) !== file.stamp)) {
          pending.clear(key)
          return
        }
        return commit(
          actor,
          current.input,
          verified.map((file) => file.path),
        )
      })
      // Cleanup follows commit. Startup and periodic recovery handle a crash here.
      removeStage(store, w, plan.generation)
      check(result, 409)
      return result
    },
    search: (q: string, dismissed: boolean) =>
      authorized(store, auth, w, 'search', () => {
        const match = q.trim()
          ? sql` AND inbox MATCH ${'"' + q.trim().replaceAll('"', '""') + '"'}`
          : sql.empty()
        const hits = db.all<{ capture: string }>(sql`SELECT t.capture FROM triage t
        JOIN inbox ON t.workspace=inbox.workspace AND t.capture=inbox.capture
        WHERE t.workspace=${w} AND t.dismissed=${+dismissed}${match} ORDER BY t.rowid DESC`)
        return { count: hits.length, items: hits.map((row) => item(store, w, row.capture)) }
      }),
    read: (id: string) => authorized(store, auth, w, 'read', () => item(store, w, id)),
    download: (id: string) => authorized(store, auth, w, 'download', () => load(store, w, id)),
    triage: (id: string, input: Triage) =>
      authorized(store, auth, w, 'triage', () => {
        check(item(store, w, id).revision === input.revision, 409)
        db.run(sql`UPDATE triage SET revision=revision+1, tags=${JSON.stringify(input.tags)},
        annotation=${input.annotation},dismissed=${+input.dismissed} WHERE workspace=${w} AND capture=${id}`)
        index(store, w, id)
        return item(store, w, id)
      }),
    promote: (input: Promotion) =>
      authorized(store, auth, w, 'promote', ({ actor }) => {
        const { requestId, sources, target } = input
        const digest = sha(JSON.stringify(input))
        const prior = db.get<{
          digest: string
          concept: string
          revision: number
        }>(sql`SELECT digest,concept,revision
        FROM promotions WHERE workspace=${w} AND actor=${actor} AND request_id=${requestId}`)
        if (prior) {
          check(prior.digest === digest, 409)
          return { id: prior.concept, revision: prior.revision }
        }
        const classes = sources.map((id) => item(store, w, id).classification)
        const existing = 'conceptId' in target ? concept(store, w, target.conceptId) : null
        if (existing) classes.push(existing.classification)
        const classification = classes.reduce((a, b) => (restriction[a] >= restriction[b] ? a : b))
        const id = existing?.id ?? randomUUID()
        const revision = (existing?.revision ?? 0) + 1
        if ('conceptId' in target) {
          check(existing?.revision === target.revision, 409)
          db.run(sql`UPDATE concepts SET revision=${revision},classification=${classification}
          WHERE workspace=${w} AND id=${id}`)
        } else
          db.run(sql`INSERT INTO concepts VALUES (${w},${id},${target.title},${classification},1)`)
        for (const source of sources) {
          db.run(sql`INSERT INTO sources VALUES (${w},${id},${source}) ON CONFLICT DO NOTHING`)
        }
        db.run(
          sql`INSERT INTO promotions VALUES (${w},${actor},${requestId},${digest},${id},${revision})`,
        )
        return { id, revision }
      }),
    board: () =>
      authorized(store, auth, w, 'board', () =>
        db
          .all<Head>(sql`SELECT id,title,classification,revision
      FROM concepts WHERE workspace=${w} ORDER BY rowid DESC`)
          .map((c) => ({
            ...c,
            sources: db
              .all<{ capture: string }>(sql`SELECT capture FROM sources WHERE workspace=${w}
          AND concept=${c.id} ORDER BY rowid`)
              .map((row) => row.capture),
          })),
      ),
  }
}
