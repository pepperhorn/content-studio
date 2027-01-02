import { isUtf8 } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import {
  closeSync,
  fsyncSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { check, type Capture } from '../contracts/domain.ts'
import type { Store } from '../db/index.ts'
import { sha } from './access.ts'

type FileInfo = Capture['files'][number]
function matches(format: FileInfo['format'], bytes: Buffer) {
  const at = (s: string, i = 0) => bytes.subarray(i, i + s.length).equals(Buffer.from(s, 'latin1'))
  const n = bytes.length
  switch (format) {
    case 'text':
      return isUtf8(bytes) && !bytes.includes(0) && !/<\/?[a-z!][^<>]*>/i.test(bytes.toString())
    case 'png':
      return n >= 45 && at('\x89PNG\r\n\x1a\n') && at('IHDR', 12) && at('IEND', n - 8)
    case 'jpeg':
      return n > 4 && at('\xff\xd8\xff') && at('\xff\xd9', n - 2)
    case 'pdf':
      return at('%PDF-') && bytes.subarray(-1024).includes('%%EOF')
    case 'ogg':
      return n >= 27 && at('OggS\x00') && n >= 27 + bytes[26]
    case 'wav':
      return (
        n >= 44 && at('RIFF') && bytes.readUInt32LE(4) + 8 === n && at('WAVE', 8) && at('fmt ', 12)
      )
    case 'mp3': {
      let i = 0
      if (at('ID3') && n >= 10) i = 10 + bytes.subarray(6, 10).reduce((v, b) => 128 * v + b, 0)
      return n >= i + 4 && bytes[i] === 255 && (bytes[i + 1] & 0xe6) === 0xe2 && bytes[i + 2] < 240
    }
    case 'webm':
      return at('\x1a\x45\xdf\xa3') && bytes.subarray(4, 4096).includes('webm')
    case 'mp4':
      return n >= 16 && at('ftyp', 4) && bytes.readUInt32BE() >= 16 && bytes.readUInt32BE() <= n
  }
}
export function verifyFiles(files: FileInfo[], bytes: Buffer[]) {
  check(files.length === bytes.length)
  files.forEach((f, i) => {
    check(bytes[i].length === f.length && sha(bytes[i]) === f.digest && matches(f.format, bytes[i]))
  })
}

export function syncDir(dir: string) {
  const fd = openSync(dir, 'r')
  try {
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
}
const path = (store: Store, w: string) => join(store.dir, 'originals', w)
export function load(store: Store, w: string, id: string) {
  check(store.db.get(sql`SELECT 1 FROM attachments WHERE workspace=${w} AND object=${id}`), 404)
  return readOriginal(store, w, id)
}

// Internal integrity check. Callers serving a download must authorize a specific link first.
export function readOriginal(store: Store, w: string, id: string) {
  const file = store.db.get<FileInfo>(sql`SELECT digest,length,format FROM objects
    WHERE workspace=${w} AND id=${id}`)
  check(file, 404)
  const bytes = readFileSync(join(path(store, w), id))
  check(bytes.length === file.length && sha(bytes) === file.digest, 500)
  return bytes
}

// Called only while holding the SQLite write lock, including during recovery.
export function attach(
  store: Store,
  w: string,
  capture: string,
  position: number,
  file: FileInfo,
  source: Buffer | string,
) {
  const id = storeOriginal(store, w, file, source)
  store.db.run(sql`INSERT INTO attachments VALUES (${w},${capture},${position},${id})`)
}

export function existingOriginal(store: Store, w: string, file: FileInfo, verify = true) {
  const prior = store.db.get<{ id: string; format: string }>(
    sql`SELECT id,format FROM objects WHERE workspace=${w} AND digest=${file.digest}`,
  )
  if (prior) {
    check(prior.format === file.format)
    if (verify) readOriginal(store, w, prior.id)
    return prior.id
  }
}

export function storeOriginal(store: Store, w: string, file: FileInfo, source: Buffer | string) {
  const prior = existingOriginal(store, w, file, Buffer.isBuffer(source))
  if (prior) return prior
  const id = randomUUID()
  const dir = path(store, w)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (typeof source === 'string') linkSync(source, join(dir, id))
  else writeFileSync(join(dir, id), source, { flag: 'wx', flush: true, mode: 0o600 })
  syncDir(dir)
  syncDir(join(store.dir, 'originals'))
  syncDir(store.dir)
  store.db.run(
    sql`INSERT INTO objects VALUES (${w},${id},${file.digest},${file.length},${file.format})`,
  )
  return id
}
export function recover(store: Store) {
  store.atomic(() => {
    for (const { id: w } of store.db.all<{ id: string }>(sql`SELECT id FROM workspaces`)) {
      const dir = path(store, w)
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      for (const id of readdirSync(dir)) {
        if (
          /^[a-f0-9-]{36}$/.test(id) &&
          !store.db.get(sql`SELECT 1 FROM objects WHERE workspace=${w} AND id=${id}`)
        ) {
          unlinkSync(join(dir, id))
        }
      }
    }
  })
}
