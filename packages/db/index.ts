import { mkdirSync, realpathSync, readFileSync } from 'node:fs'
import { isAbsolute, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { check } from '../contracts/domain.ts'

const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)))
export function externalDirectory(directory: string) {
  check(isAbsolute(directory))
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const dir = realpathSync(directory)
  check(dir !== root && !dir.startsWith(root + sep))
  return dir
}
export function connect(directory: string, now: () => number = Date.now) {
  const dir = externalDirectory(directory)
  const sqlite = new Database(join(dir, 'studio.sqlite'))
  try {
    sqlite.pragma('busy_timeout = 3000')
    check(sqlite.pragma('journal_mode = WAL', { simple: true }) === 'wal')
    sqlite.pragma('foreign_keys = ON')
    sqlite.pragma('synchronous = FULL')
    const db = drizzle(sqlite)
    const atomic = <T>(work: () => T) => db.transaction(work, { behavior: 'immediate' })
    atomic(() => {
      const version = sqlite.pragma('user_version', { simple: true })
      check(version === 0 || version === 1 || version === 2 || version === 3)
      if (version === 0) {
        sqlite.exec(readFileSync(new URL('./migrations/001.sql', import.meta.url), 'utf8'))
      }
      if (version < 2) {
        sqlite.exec(readFileSync(new URL('./migrations/002.sql', import.meta.url), 'utf8'))
      }
      if (version < 3) {
        sqlite.exec(readFileSync(new URL('./migrations/003.sql', import.meta.url), 'utf8'))
        sqlite.pragma('user_version = 3')
      }
    })
    return { db, dir, now, atomic, close: () => sqlite.close() }
  } catch (error) {
    sqlite.close()
    throw error
  }
}
export type Store = ReturnType<typeof connect>
