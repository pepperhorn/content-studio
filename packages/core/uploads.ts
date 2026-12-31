import { randomUUID } from 'node:crypto'
import { hasPrefix, appendChunk, type Chunk, type Snapshot } from './staging.ts'
import { sql } from 'drizzle-orm'
import {
  canonical,
  check,
  MiB,
  type Capture,
  type ChunkKey,
  type Receipt,
  type UploadKey,
  type UploadStatus,
} from '../contracts/domain.ts'
import type { Store } from '../db/index.ts'
import { requireIntake, sha } from './access.ts'

const online = new WeakMap<Store, Map<string, number>>()
export function expireUploads(store: Store) {
  store.db.run(sql`DELETE FROM uploads WHERE touched<=${store.now() - 86400000}`)
}

function capacity(store: Store, w: string, extra: number) {
  const reserved = store.db.get<{ total: number }>(
    sql`SELECT coalesce(sum(reserved),0) AS total FROM uploads WHERE workspace=${w}`,
  )
  check(reserved && reserved.total + (online.get(store)?.get(w) ?? 0) + extra <= 512 * MiB, 429)
}

export function reserveOnline(store: Store, w: string) {
  expireUploads(store)
  capacity(store, w, 128 * MiB)
  const active = online.get(store) ?? new Map<string, number>()
  online.set(store, active)
  active.set(w, (active.get(w) ?? 0) + 128 * MiB)
  return () => active.set(w, (active.get(w) ?? 0) - 128 * MiB)
}

// Each call runs under the capture authorization transaction and its SQLite write lock.
export function uploads(store: Store, w: string, actor: string) {
  const { db } = store
  const key = (captureId: string) =>
    sql`workspace=${w} AND actor=${actor} AND capture_id=${captureId}`
  function prior({ captureId, digest }: UploadKey): Receipt | undefined {
    const row = db.get<{ id: string; digest: string }>(
      sql`SELECT id,digest FROM captures WHERE ${key(captureId)}`,
    )
    if (!row) return
    check(row.digest === digest, 409)
    return { workspace: w, actor, captureId, id: row.id, digest, status: 'received' }
  }
  function staged({ captureId, digest }: UploadKey) {
    const row = db.get<{ generation: string; digest: string; metadata: string }>(
      sql`SELECT generation,digest,metadata FROM uploads WHERE ${key(captureId)}`,
    )
    if (!row) return
    check(row.digest === digest, 409)
    db.run(sql`UPDATE uploads SET touched=${store.now()} WHERE ${key(captureId)}`)
    const input: Capture = JSON.parse(row.metadata)
    return { input, generation: row.generation }
  }
  function next(captureId: string, file: number) {
    return (
      db.get<{ n: number }>(
        sql`SELECT count(*) AS n FROM chunks WHERE ${key(captureId)} AND file=${file}`,
      )?.n ?? 0
    )
  }
  function synthetic() {
    requireIntake(store, w, 'synthetic')
    expireUploads(store)
  }
  return {
    prior,
    clear(k: UploadKey) {
      expireUploads(store)
      if (staged(k)) db.run(sql`DELETE FROM uploads WHERE ${key(k.captureId)}`)
    },
    begin(input: Capture): UploadStatus {
      check(input.classification === 'synthetic', 403)
      synthetic()
      const { captureId, files } = input
      const digest = sha(canonical(input))
      const k = { captureId, digest }
      const received = prior(k)
      if (received) return received
      const stage = staged(k)
      if (stage) {
        const positions = files.map((_, file) => next(captureId, file))
        if (
          positions.every((n, file) =>
            hasPrefix(store, w, stage.generation, file, Math.min(n * MiB, files[file].length)),
          )
        )
          return { status: 'pending', digest, next: positions }
        db.run(sql`DELETE FROM uploads WHERE ${key(captureId)}`)
      }
      const metadata = JSON.stringify(input)
      const reserved = files.reduce((n, f) => n + f.length, Buffer.byteLength(metadata))
      capacity(store, w, reserved)
      db.run(
        sql`INSERT INTO uploads VALUES (${w},${actor},${captureId},${randomUUID()},${digest},${metadata},${reserved},${store.now()})`,
      )
      return { status: 'pending', digest, next: files.map(() => 0) }
    },
    chunk(k: ChunkKey, bytes: Buffer) {
      synthetic()
      const { captureId, file, sequence, chunkDigest } = k
      const stage = staged(k)
      check(stage, 404)
      const { input, generation } = stage
      const descriptor = input.files[file]
      check(
        descriptor &&
          bytes.length > 0 &&
          bytes.length === Math.min(MiB, descriptor.length - sequence * MiB),
      )
      check(sha(bytes) === chunkDigest)
      const position = next(captureId, file)
      check(sequence <= position, 409)
      if (sequence === position) {
        appendChunk(store, w, generation, file, sequence, bytes)
        db.run(
          sql`INSERT INTO chunks VALUES (${w},${actor},${captureId},${file},${sequence},${chunkDigest},${bytes.length})`,
        )
      } else {
        check(
          db.get(
            sql`SELECT 1 FROM chunks WHERE ${key(captureId)} AND file=${file} AND sequence=${sequence} AND digest=${chunkDigest}`,
          ),
          409,
        )
      }
      return { next: Math.max(position, sequence + 1) }
    },
    snapshot(k: UploadKey): Snapshot | Receipt {
      synthetic()
      const received = prior(k)
      if (received) return received
      const stage = staged(k)
      check(stage, 404)
      const chunks = stage.input.files.map((f, file) => {
        const rows = db.all<Chunk>(
          sql`SELECT sequence,length,digest FROM chunks WHERE ${key(k.captureId)} AND file=${file} ORDER BY sequence`,
        )
        check(
          rows.length === Math.ceil(f.length / MiB) && rows.every((r, i) => r.sequence === i),
          409,
        )
        return rows
      })
      return { ...stage, chunks }
    },
  }
}
