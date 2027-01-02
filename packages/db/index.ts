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
const migrations = ['001', '002', '003', '004']
function migrate(db: Database.Database, start: number, end: number) {
  for (const number of migrations.slice(start, end))
    db.exec(readFileSync(new URL('./migrations/' + number + '.sql', import.meta.url), 'utf8'))
  db.pragma('user_version = ' + end)
}

// Check the recorded backup schema against its own migrations before opening it for upgrade.
export function backupVersion(db: Database.Database) {
  const version = db.pragma('user_version', { simple: true })
  check(version === 3 || version === 4)
  const expected = new Database(':memory:')
  try {
    migrate(expected, 0, version)
    const schema = (d: Database.Database) =>
      d
        .prepare('SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name,type')
        .pluck()
        .all()
    check(JSON.stringify(schema(db)) === JSON.stringify(schema(expected)))
    return version
  } finally {
    expected.close()
  }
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
      check(typeof version === 'number' && version >= 0 && version <= migrations.length)
      if (version < migrations.length) migrate(sqlite, version, migrations.length)
    })
    return { db, dir, now, atomic, close: () => sqlite.close() }
  } catch (error) {
    sqlite.close()
    throw error
  }
}
export type Store = ReturnType<typeof connect>
