import {
  canonical,
  capture,
  MiB,
  type Capture,
  type Class,
  type Receipt,
  type UploadStatus,
} from '../../../packages/contracts/domain.ts'

export type Profile = {
  actor: string
  workspace: string
  role: string
  classes: Class[]
  expires: number
}
export type RequestStudio = (path: string, body?: unknown) => Promise<unknown>
type Pending = { input: Capture; files: File[]; state: 'pending' | 'incomplete' | 'draft' }
export type Row = Pending & { workspace: string; actor: string; size: number; id: string }

export function eligible(p: Profile) {
  return (
    p.expires > Date.now() &&
    ['editor', 'owner'].includes(p.role) &&
    p.classes.includes('synthetic')
  )
}
export async function digest(blob: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('studio-queue', 1)
    req.onupgradeneeded = () => {
      const rows = req.result.createObjectStore('pending', {
        keyPath: ['workspace', 'actor', 'id'],
      })
      rows.createIndex('owner', ['workspace', 'actor'])
      rows.createIndex('size', 'size')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(new Error('Storage unavailable. Use online upload.'))
  })
}
async function transaction(mode: IDBTransactionMode, work: (rows: IDBObjectStore) => void) {
  const db = await open()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pending', mode, { durability: 'strict' })
      tx.oncomplete = () => resolve()
      tx.onabort = () =>
        reject(new Error('Storage unavailable or full. Keep pending data under 128 MiB.'))
      work(tx.objectStore('pending'))
    })
  } finally {
    db.close()
  }
}

export function queue(owner: Profile, request: RequestStudio) {
  const { workspace, actor } = owner
  const key = (id: string) => [workspace, actor, id]
  function checkOwner(row: Row) {
    if (
      row.actor !== actor ||
      row.workspace !== workspace ||
      row.id !== row.input.captureId ||
      row.input.classification !== 'synthetic' ||
      !eligible(owner)
    )
      throw new Error('Sign in to the original synthetic workspace.')
  }
  async function remove(row: Row) {
    checkOwner(row)
    await transaction('readwrite', (rows) => {
      rows.delete(key(row.id))
    })
  }
  return {
    async list() {
      if (!eligible(owner)) return []
      let result: Row[] = []
      await transaction('readonly', (rows) => {
        const query = rows.index('owner').getAll([workspace, actor])
        query.onsuccess = () => {
          result = query.result
        }
      })
      return result
    },
    async put(pending: Pending) {
      const { input, files } = pending
      const size = files.reduce((n, f) => n + f.size, new Blob([JSON.stringify(input)]).size)
      const row = { ...pending, workspace, actor, id: input.captureId, size }
      checkOwner(row)
      // Count only keys across owners. The scan and write share one transaction across tabs.
      await transaction('readwrite', (rows) => {
        const cursor = rows.index('size').openKeyCursor()
        let total = size
        cursor.onsuccess = () => {
          const entry = cursor.result
          if (entry && indexedDB.cmp(entry.primaryKey, key(row.id)) !== 0)
            total += Number(entry.key)
          if (total > 128 * MiB) rows.transaction.abort()
          else if (entry) entry.continue()
          else rows.put(row)
        }
      })
      return row
    },
    remove,
    async replay(row: Row) {
      checkOwner(row)
      if (row.state !== 'pending' || !navigator.onLine)
        throw new Error('Reconnect to retry a complete capture.')
      const profile = (await request('profile')) as Profile
      if (profile.actor !== actor || profile.workspace !== workspace || !eligible(profile))
        throw new Error('Access denied')
      const input = capture.parse(row.input)
      const signature = await digest(new Blob([canonical(input)]))
      const key = { captureId: row.id, digest: signature }
      let result = (await request('uploads', input)) as UploadStatus
      if (result.digest !== signature) throw new Error('Upload metadata changed')
      if (result.status === 'pending') {
        for (const [file, blob] of row.files.entries()) {
          for (let sequence = result.next[file]; sequence * MiB < blob.size; sequence++) {
            const part = blob.slice(
              sequence * MiB,
              (sequence + 1) * MiB,
              'application/octet-stream',
            )
            const params = new URLSearchParams({
              ...key,
              file: String(file),
              sequence: String(sequence),
              chunkDigest: await digest(part),
            })
            await request('chunks?' + params, part)
          }
        }
        result = (await request('finalize', key)) as Receipt
      }
      if (
        result.status !== 'received' ||
        !result.id ||
        result.workspace !== workspace ||
        result.actor !== actor ||
        result.captureId !== row.id ||
        result.digest !== signature
      )
        throw new Error('Missing matching receipt')
      await remove(row)
      return result
    },
  }
}
