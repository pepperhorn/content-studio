import assert from 'node:assert/strict'
import { once } from 'node:events'
import Database from 'better-sqlite3'
import { connect, processJob } from './service.mjs'

const sqlite = new Database(process.argv[2], { fileMustExist: true })
try {
  const db = connect(sqlite)
  processJob(db, 1)
  process.send('committed')
  const [command] = await Promise.race([once(process, 'message'), once(process, 'disconnect')])
  if (command === 'next') processJob(db, 2)
} finally {
  sqlite.close()
  assert.equal(sqlite.open, false)
  if (process.connected) process.disconnect()
}
