import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type Database from 'better-sqlite3'
import { check, MiB } from '../contracts/domain.ts'
import { kitInput, validFormat, type Kit } from '../contracts/editorial.ts'
import type { Store } from '../db/index.ts'
import { authorized, requireIntake } from './access.ts'
import { existingOriginal, recover, storeOriginal, verifyFiles } from './originals.ts'

function readInput(path: string, expected?: number) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = fstatSync(fd)
    const length = stat.size
    check(stat.isFile() && length <= 64 * MiB && (expected === undefined || length === expected))
    const bytes = Buffer.alloc(length)
    let pos = 0
    while (pos < length) {
      const n = readSync(fd, bytes, pos, length - pos, pos)
      check(n)
      pos += n
    }
    check(fstatSync(fd).size === length)
    return bytes
  } finally {
    closeSync(fd)
  }
}

export function insertKit(db: Database.Database, kit: Kit) {
  const { workspace, version, classification, actor, imported, recipe, assets } = kit
  db.prepare('INSERT INTO kits VALUES (?,?,?,?,?,?)').run(
    workspace,
    version,
    classification,
    actor,
    imported,
    JSON.stringify(recipe),
  )
  const insert = db.prepare('INSERT INTO kit_assets VALUES (?,?,?,?,?,?,?)')
  for (const a of assets)
    insert.run(
      workspace,
      version,
      a.id,
      a.object,
      a.classification,
      a.kind,
      JSON.stringify(a.rights),
    )
}

export function importKit(
  store: Store,
  workspace: string,
  manifest: string,
  validateOnly: boolean,
  key: string,
) {
  let writing = false
  try {
    return authorized(
      store,
      { kind: 'operator', value: key },
      workspace,
      validateOnly ? 'validate-kit' : 'kit',
      ({ actor, expires }) => {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(readInput(manifest))
        const input = kitInput.parse(JSON.parse(text))
        const { version, classification, recipe } = input
        check(input.workspace === workspace, 403)
        requireIntake(store, workspace, classification)
        const db = store.db.$client
        check(
          !db.prepare('SELECT 1 FROM kits WHERE workspace=? AND version=?').get(workspace, version),
          409,
        )
        const assets: Kit['assets'] = []
        const formats = new Map<string, string>()
        for (const { file, format, digest, length, ...asset } of input.assets) {
          requireIntake(store, workspace, asset.classification)
          check(validFormat(asset.kind, format))
          check(!formats.has(digest) || formats.get(digest) === format)
          formats.set(digest, format)
          const bytes = readInput(join(dirname(manifest), file), length)
          const info = { format, digest, length }
          verifyFiles([info], [bytes])
          if (validateOnly) existingOriginal(store, workspace, info)
          else {
            writing = true
            assets.push({ ...asset, object: storeOriginal(store, workspace, info, bytes) })
          }
        }
        check(expires > store.now(), 403)
        if (!validateOnly)
          insertKit(db, {
            workspace,
            version,
            classification,
            actor,
            imported: store.now(),
            recipe,
            assets,
          })
        return { version, validateOnly, files: input.assets.length }
      },
    )
  } catch (error) {
    // The transaction rolled back. Collect unreferenced files under the same lock as startup.
    if (writing) recover(store)
    throw error
  }
}
