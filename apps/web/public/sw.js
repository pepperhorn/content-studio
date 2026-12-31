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

const shares = new Map()
async function review(request) {
  const expires = Date.now() + 900000
  try {
    if (Number(request.headers.get('content-length')) > 129 * 1024 ** 2)
      return Response.redirect('/?share=lost', 303)
    const data = await request.formData()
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
