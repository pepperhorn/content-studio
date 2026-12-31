import { statSync } from 'node:fs'
import { join } from 'node:path'
import { check } from '../contracts/domain.ts'
import { connect } from '../db/index.ts'
import { backup, restoreBackup, restorePack } from '../core/recovery.ts'
process.umask(0o077)
try {
  const [action, source, destination, key] = process.argv.slice(2)
  switch (action) {
    case 'backup': {
      check(statSync(join(source, 'studio.sqlite')).isFile())
      const store = connect(source)
      try {
        await backup(store, destination, key)
      } finally {
        store.close()
      }
      break
    }
    case 'restore-backup':
      await restoreBackup(source, destination, key)
      break
    case 'restore-pack':
      await restorePack(source, destination, key)
      break
    default:
      throw new Error()
  }
  console.log(JSON.stringify({ ok: true }))
} catch {
  console.error('Recovery command failed. Check source, new destination, version and age key file.')
  process.exitCode = 1
}
