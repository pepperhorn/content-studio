import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync, readdirSync } from 'node:fs'
import { basename, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { check } from '../contracts/domain.ts'
import { sha } from './access.ts'
import { verifyFiles } from './originals.ts'
import { validate, type Manifest } from './manifest.ts'
import type { ArchiveStore } from '../adapters/archive.ts'

export function keyFile(path: string) {
  const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)))
  const file = realpathSync(path)
  check(!file.startsWith(root + sep) && lstatSync(file).isFile())
  return file
}
export function age(args: string[], input?: Buffer) {
  return execFileSync('age', args, {
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 128 * 1024 ** 2,
  })
}
export function seal(bytes: Buffer, recipient: string) {
  return age(['-R', keyFile(recipient)], bytes)
}
export function readPart(path: string, identity?: string) {
  check(lstatSync(path).isFile())
  return identity ? age(['-d', '-i', keyFile(identity), path]) : readFileSync(path)
}
export async function writePack(
  m: Manifest,
  root: string,
  target: ArchiveStore,
  recipient: string | undefined,
  guard: () => void,
) {
  check(m.synthetic || recipient)
  const manifest = Buffer.from(JSON.stringify(m))
  const digest = sha(manifest)
  const put = async (key: string, bytes: Buffer) => {
    const body = recipient ? seal(bytes, recipient) : bytes
    guard()
    await target.put(m.workspace, digest + '/' + key + (recipient ? '.age' : ''), body)
  }
  for (const o of m.objects) {
    const bytes = readFileSync(join(root, 'originals', m.workspace, o.id))
    verifyFiles([o], [bytes])
    await put(o.path, bytes)
  }
  await put('manifest.json', manifest)
  return digest
}

export function verifyPack(
  path: string,
  identity?: string,
  save?: (workspace: string, id: string, bytes: Buffer) => void,
) {
  const suffix = identity ? '.age' : ''
  const name = 'manifest.json' + suffix
  const bytes = readPart(join(path, name), identity)
  check(basename(path) === sha(bytes))
  const m = validate(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
  check((m.synthetic || identity) && !m.omissions.length)
  const files = readdirSync(path)
  check(files.length === (m.objects.length ? 2 : 1))
  if (m.objects.length) {
    const objects = join(path, 'objects')
    check(lstatSync(objects).isDirectory() && readdirSync(objects).length === m.objects.length)
  }
  for (const o of m.objects) {
    const data = readPart(join(path, o.path + suffix), identity)
    verifyFiles([o], [data])
    save?.(m.workspace, o.id, data)
  }
  return m
}
