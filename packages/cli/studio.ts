import { readFileSync } from 'node:fs'
import { call } from '../contracts/client.ts'

try {
  const response = await call(process.argv[4], JSON.parse(readFileSync(0, 'utf8')))
  console.log(JSON.stringify(response))
  if (response.status !== 200) process.exitCode = 1
} catch {
  console.error('Cannot run command. Check input, grant file and loopback port.')
  process.exitCode = 1
}
