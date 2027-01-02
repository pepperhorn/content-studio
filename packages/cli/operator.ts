import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connect, externalDirectory } from '../db/index.ts'
import { administer, command } from '../core/operator.ts'

process.umask(0o077)
try {
  const [dir, input, owner] = process.argv.slice(2)
  const c = command.parse(JSON.parse(input))
  const store = connect(dir)
  try {
    const key = c.action === 'bootstrap' || c.action === 'claim' ? '' : readFileSync(owner, 'utf8')
    const output =
      c.action === 'kit'
        ? administer(store, c, key)
        : store.atomic(() => {
            const result = administer(store, c, key)
            if (!('value' in result)) return result
            const directory = externalDirectory(store.dir + '.grants')
            const file = join(directory, result.id + '.grant')
            writeFileSync(file, result.value, { flag: 'wx', mode: 0o600, flush: true })
            return { id: result.id, file }
          })
    console.log(JSON.stringify(output))
  } finally {
    store.close()
  }
} catch {
  console.error('Operator command failed. Check directory, request, owner file and membership.')
  process.exitCode = 1
}
