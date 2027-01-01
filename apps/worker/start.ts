import { setTimeout } from 'node:timers/promises'
import { connect } from '../../packages/db/index.ts'
import { runNext } from './jobs.ts'

process.umask(0o077)
const [dir, ...args] = process.argv.slice(2)
const store = connect(dir)
try {
  const recipient = args.find((arg) => arg !== '--once')
  for (;;) {
    const worked = await runNext(store, { recipient })
    if (args.includes('--once')) {
      console.log(JSON.stringify({ worked }))
      break
    }
    if (!worked) await setTimeout(1000)
  }
} finally {
  store.close()
}
