import {
  closeSync,
  existsSync,
  fsyncSync,
  ftruncateSync,
  mkdirSync,
  openSync,
  readdirSync,
  rmSync,
  statSync,
  writeSync,
} from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { check, MiB, type Capture } from '../contracts/domain.ts'
import type { Store } from '../db/index.ts'
import { sha } from './access.ts'
import { load, syncDir, verifyFiles } from './originals.ts'

export type Chunk = { sequence: number; length: number; digest: string }
export type Snapshot = { generation: string; input: Capture; chunks: Chunk[][] }
const directory = (store: Store, w: string, generation: string) =>
  join(store.dir, 'staging', w, generation)

// SQLite owns the acknowledged prefix. A crash before COMMIT may leave an extra tail.
// Write only at the next acknowledged offset, replacing that tail on retry.
export function appendChunk(
  store: Store,
  w: string,
  generation: string,
  file: number,
  sequence: number,
  bytes: Buffer,
) {
  const dir = directory(store, w, generation)
  const path = join(dir, String(file))
  const offset = sequence * MiB
  if (!offset) mkdirSync(dir, { recursive: true, mode: 0o700 })
  const fd = openSync(path, offset ? 'r+' : 'w', 0o600)
  try {
    let written = 0
    while (written < bytes.length) {
      const n = writeSync(fd, bytes, written, bytes.length - written, offset + written)
      check(n > 0, 500)
      written += n
    }
    ftruncateSync(fd, offset + written)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  if (!offset) {
    syncDir(dir)
    syncDir(join(store.dir, 'staging', w))
    syncDir(join(store.dir, 'staging'))
    syncDir(store.dir)
  }
}

export function hasPrefix(
  store: Store,
  w: string,
  generation: string,
  file: number,
  expected: number,
) {
  const path = join(directory(store, w, generation), String(file))
  return (statSync(path, { throwIfNoEntry: false })?.size ?? 0) >= expected
}

export function stamp(path: string) {
  const stat = statSync(path, { bigint: true, throwIfNoEntry: false })
  return stat && [stat.dev, stat.ino, stat.size, stat.mtimeNs].join(':')
}
export type VerifiedFile = { path: string; stamp: string }

// One bounded file at a time outside SQLite. A missing or damaged prefix must be restaged.
export async function verifyStage(store: Store, w: string, snapshot: Snapshot) {
  const verified: VerifiedFile[] = []
  for (const [file, descriptor] of snapshot.input.files.entries()) {
    const path = join(directory(store, w, snapshot.generation), String(file))
    const before = stamp(path)
    if (!before) return
    const bytes = await readFile(path).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (!bytes || bytes.length !== descriptor.length || stamp(path) !== before) return
    for (const { sequence, length, digest } of snapshot.chunks[file]) {
      const offset = sequence * MiB
      const part = bytes.subarray(offset, offset + MiB)
      if (part.length !== length || sha(part) !== digest) return
    }
    verifyFiles([descriptor], [bytes])
    const prior = store.db.get<{ id: string }>(
      sql`SELECT id FROM objects WHERE workspace=${w} AND digest=${descriptor.digest}`,
    )
    if (prior) load(store, w, prior.id)
    verified.push({ path, stamp: before })
  }
  return verified
}

export function removeStage(store: Store, w: string, generation: string) {
  rmSync(directory(store, w, generation), { recursive: true, force: true })
}

// Upload generations are server-issued and never reused. Collect only retired generations.
export function sweepStaging(store: Store) {
  const root = join(store.dir, 'staging')
  if (!existsSync(root)) return
  for (const workspace of readdirSync(root, { withFileTypes: true })) {
    if (!workspace.isDirectory()) continue
    const w = workspace.name
    for (const dir of readdirSync(join(root, w), { withFileTypes: true })) {
      if (!dir.isDirectory() || !/^[0-9a-f-]{36}$/.test(dir.name)) continue
      if (!store.db.get(sql`SELECT 1 FROM uploads WHERE workspace=${w} AND generation=${dir.name}`))
        removeStage(store, w, dir.name)
    }
  }
}
