// The server prepends the built asset list and cache name.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(shell).then((cache) => cache.addAll(assets)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('studio-shell-') && key !== shell) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

const fieldLimits = new Map([
  ['title', 512],
  ['text', 65536],
  ['url', 4096],
])
const shareLimit = 129 * 1024 ** 2

// Inspect browser-generated multipart framing before asking formData() to decode fields.
// A single-byte decoder preserves byte offsets. Only headers and a boundary tail carry over.
function partGuard(type) {
  const match = /^multipart\/form-data;\s*boundary="?([^";\r\n]{1,70})"?$/i.exec(type)
  if (!match) throw new Error('Expected multipart share')
  const marker = '\r\n--' + match[1]
  const decoder = new TextDecoder('latin1')
  let tail = '\r\n',
    remaining = 0,
    headers = false,
    done = false
  const fields = new Set()
  let files = 0
  return (bytes) => {
    if (done) return
    tail += decoder.decode(bytes)
    while (true) {
      if (headers) {
        if (tail.startsWith('--')) {
          done = true
          return
        }
        const end = tail.indexOf('\r\n\r\n')
        if (end === -1 && tail.length <= 8192) return
        if (end === -1 || end > 8192) throw new Error('Invalid share header')
        const header = tail.slice(0, end)
        const name = /;\s*name="([^"]+)"/i.exec(header)?.[1]
        if (name === 'files' && /;\s*filename="/i.test(header)) {
          if (++files > 4) throw new Error('Too many files')
          remaining = 64 * 1024 ** 2
        } else {
          if (!fieldLimits.has(name) || fields.has(name)) throw new Error('Unexpected field')
          fields.add(name)
          remaining = fieldLimits.get(name)
        }
        tail = tail.slice(end + 4)
        headers = false
      }
      const next = tail.indexOf(marker)
      const length = next === -1 ? Math.max(0, tail.length - marker.length + 1) : next
      remaining -= length
      if (remaining < 0) throw new Error('Oversized share field')
      if (next === -1) {
        tail = tail.slice(length)
        return
      }
      tail = tail.slice(next + marker.length)
      headers = true
    }
  }
}

async function readShare(request, limit = shareLimit) {
  const type = request.headers.get('content-type')
  if (Number(request.headers.get('content-length')) > limit) throw new Error('Share too large')
  const inspect = partGuard(type)
  const parts = []
  let size = 0
  for await (const part of request.body) {
    size += part.byteLength
    if (size > limit) throw new Error('Share too large')
    inspect(part)
    parts.push(part)
  }
  const data = await new Response(new Blob(parts), { headers: { 'Content-Type': type } }).formData()
  for (const [key, limit] of fieldLimits) {
    const value = data.get(key) ?? ''
    if (typeof value !== 'string' || new TextEncoder().encode(value).length > limit)
      throw new Error('Invalid share field')
  }
  return data
}

const shares = new Map()
async function review(request) {
  const expires = Date.now() + 900000
  try {
    const data = await readShare(request)
    const files = data.getAll('files')
    if (
      files.length > 4 ||
      files.some((f) => !(f instanceof File) || f.size > 64 * 1024 ** 2) ||
      files.reduce((n, f) => n + f.size, 0) > 128 * 1024 ** 2
    )
      return Response.redirect('/?share=lost', 303)
    const id = crypto.randomUUID()
    shares.set(id, {
      expires,
      title: data.get('title') ?? '',
      text: data.get('text') ?? '',
      url: data.get('url') ?? '',
      files,
    })
    setTimeout(() => shares.delete(id), Math.max(0, expires - Date.now()))
    return Response.redirect('/?share=' + id, 303)
  } catch {
    return Response.redirect('/?share=lost', 303)
  }
}
self.addEventListener('message', (event) => {
  const id = event.data?.share
  const payload = shares.get(id)
  shares.delete(id)
  event.ports[0]?.postMessage(payload?.expires > Date.now() ? payload : null)
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.method === 'POST' && url.pathname === '/share') {
    event.respondWith(review(request))
  } else if (request.method === 'GET' && assets.includes(url.pathname)) {
    event.respondWith(
      caches.open(shell).then(async (cache) => (await cache.match(url.pathname)) ?? fetch(request)),
    )
  }
})
