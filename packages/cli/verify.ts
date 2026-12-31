import { verifyPack } from '../core/pack.ts'
try {
  const [path, identity] = process.argv.slice(2)
  const { sequence, captures, objects } = verifyPack(path, identity)
  console.log(JSON.stringify({ sequence, captures: captures.length, objects: objects.length }))
} catch {
  console.error('Pack verification failed.')
  process.exitCode = 1
}
