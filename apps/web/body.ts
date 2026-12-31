import type { IncomingMessage } from 'node:http'
import { isUtf8 } from 'node:buffer'
import busboy from 'busboy'
import { Fault, check, MiB } from '../../packages/contracts/domain.ts'

function length(req: IncomingMessage, max: number) {
  const n = Number(req.headers['content-length'])
  check(Number.isSafeInteger(n) && n > 0)
  check(n <= max, 413)
}
function parse(text: string) {
  try {
    return JSON.parse(text)
  } catch {
    throw new Fault(400)
  }
}
export async function json(req: IncomingMessage) {
  check(req.headers['content-type'] === 'application/json')
  length(req, MiB)
  return readJson(req)
}
export async function readJson(stream: AsyncIterable<Buffer>) {
  const parts: Buffer[] = []
  let total = 0
  for await (const part of stream) {
    total += part.byteLength
    check(total <= MiB, 413)
    parts.push(part)
  }
  const bytes = Buffer.concat(parts)
  check(isUtf8(bytes))
  return parse(bytes.toString())
}

// Reserve one maximum-size upload until verification and commit finish.
const active = new Map<string, number>()
export async function upload<T>(
  req: IncomingMessage,
  w: string,
  commit: (metadata: unknown, files: Buffer[]) => T,
) {
  if (req.headers['content-type'] === 'application/json') return commit(await json(req), [])
  check(req.headers['content-type']?.startsWith('multipart/form-data;'))
  length(req, 129 * MiB)
  const count = active.get(w) ?? 0
  check(count < 4, 429)
  active.set(w, count + 1)
  try {
    const { metadata, files } = await multipart(req)
    return commit(parse(metadata), files)
  } finally {
    const remaining = (active.get(w) ?? 1) - 1
    if (remaining) active.set(w, remaining)
    else active.delete(w)
  }
}
function multipart(req: IncomingMessage) {
  return new Promise<{ metadata: string; files: Buffer[] }>((resolve, reject) => {
    let reader: busboy.Busboy
    try {
      reader = busboy({
        headers: req.headers,
        limits: { files: 4, fields: 1, fieldSize: MiB, fileSize: 64 * MiB + 1 },
      })
    } catch {
      return reject(new Fault(400))
    }
    let metadata = '',
      invalid = false,
      total = 0
    const parts: Buffer[][] = []
    const fail = () => reject(new Fault(400))
    req.once('aborted', fail)
    reader.on('error', fail)
    reader.on('filesLimit', () => {
      invalid = true
    })
    reader.on('fieldsLimit', () => {
      invalid = true
    })
    reader.on('field', (name, value, info) => {
      if (name !== 'metadata' || info.valueTruncated || value.includes('\ufffd')) invalid = true
      metadata = value
    })
    reader.on('file', (name, stream) => {
      if (name !== 'file') invalid = true
      const chunks: Buffer[] = []
      parts.push(chunks)
      stream.on('limit', () => {
        invalid = true
      })
      stream.on('error', fail)
      stream.on('data', (b: Buffer) => {
        total += b.length
        if (total > 128 * MiB) invalid = true
        if (!invalid) chunks.push(b)
      })
    })
    reader.on('close', () => {
      if (invalid) fail()
      else resolve({ metadata, files: parts.map((chunks) => Buffer.concat(chunks)) })
    })
    req.pipe(reader)
  })
}
