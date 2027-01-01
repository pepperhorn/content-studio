import { openapi } from '../../packages/contracts/openapi.ts'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { z } from 'zod'
import { sweepStaging } from '../../packages/core/staging.ts'
import { expireUploads } from '../../packages/core/uploads.ts'
import {
  chunkKey,
  snapshot,
  uploadKey,
  capture,
  check,
  Fault,
  id,
  promote,
  search,
  triage,
} from '../../packages/contracts/domain.ts'
import { exchange, sha, type Credential } from '../../packages/core/access.ts'
import { recover } from '../../packages/core/originals.ts'
import { studio } from '../../packages/core/studio.ts'
import type { Store } from '../../packages/db/index.ts'
import { chunk, json, upload } from './body.ts'

const login = z.strictObject({ grant: z.string().length(43) })
const cookieName = 'studio_session'
const csrf = (value: string) => sha('csrf:' + value)
function sessionCookie(req: IncomingMessage) {
  return req.headers.cookie
    ?.split(/;\s*/)
    .find((c) => c.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1)
}
function credentials(req: IncomingMessage): Credential {
  const bearer = req.headers.authorization
  if (bearer !== undefined) {
    check(/^Bearer [\w-]{43}$/.test(bearer), 401)
    return { kind: 'service', value: bearer.slice(7) }
  }
  const value = sessionCookie(req)
  check(value, 401)
  return { kind: 'session', value }
}
async function api(store: Store, req: IncomingMessage, res: ServerResponse, url: URL) {
  const [, version, collection, workspace, route, resource, extra] = url.pathname.split('/')
  check(version === 'v1' && collection === 'workspaces' && extra === undefined, 404)
  const w = id.parse(workspace)
  const method = req.method
  const action = method + ' ' + route
  if (resource !== undefined)
    check(['GET captures', 'PATCH captures', 'GET originals', 'GET jobs'].includes(action), 404)
  if (action === 'POST login') {
    check(req.headers.origin === url.origin && req.headers['x-studio'] === 'login', 403)
    const { grant } = login.parse(await json(req))
    const session = exchange(store, w, grant, sessionCookie(req))
    res.setHeader(
      'Set-Cookie',
      cookieName + '=' + session.value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800',
    )
    return { id: session.id, expires: session.expires }
  }
  const auth = credentials(req)
  if (auth.kind === 'session') {
    const binding = req.headers['x-csrf']
    if (method !== 'GET') check(req.headers.origin === url.origin && binding, 403)
    // The UI also sends its profile binding on reads to detect a replaced cookie.
    if (binding) check(binding === csrf(auth.value), 401)
  }
  const app = studio(store, w, auth)
  switch (action) {
    case 'GET profile':
      return { ...app.profile(), csrf: csrf(auth.value) }
    case 'POST logout': {
      const result = app.logout()
      res.setHeader('Set-Cookie', cookieName + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
      return result
    }
    case 'POST captures':
      app.preflight()
      return upload(req, store, w, (metadata, files) => app.capture(capture.parse(metadata), files))
    case 'POST uploads':
      return app.beginUpload(capture.parse(await json(req)))
    case 'POST chunks': {
      app.preflight()
      const params = Object.fromEntries(url.searchParams)
      const key = chunkKey.parse({
        ...params,
        file: Number(params.file),
        sequence: Number(params.sequence),
      })
      return app.uploadChunk(key, await chunk(req))
    }
    case 'POST finalize':
      return app.finalizeUpload(uploadKey.parse(await json(req)))
    case 'GET captures':
      return app.read(id.parse(resource))
    case 'GET search': {
      const { q, dismissed } = search.parse({
        q: url.searchParams.get('q') ?? '',
        dismissed: z.stringbool().parse(url.searchParams.get('dismissed') ?? 'false'),
      })
      return app.search(q, dismissed)
    }
    case 'GET originals': {
      const bytes = app.download(id.parse(resource))
      res.setHeader('Content-Disposition', 'attachment; filename="original.bin"')
      res.setHeader('Content-Type', 'application/octet-stream')
      return bytes
    }
    case 'PATCH captures':
      return app.triage(id.parse(resource), triage.parse(await json(req)))
    case 'POST promotions':
      return app.promote(promote.parse(await json(req)))
    case 'POST snapshots':
      res.statusCode = 202
      return app.snapshot(snapshot.parse(await json(req)).requestId)
    case 'GET jobs':
      return app.job(id.parse(resource))
    case 'GET board':
      return app.board()
    default:
      throw new Fault(404)
  }
}

const staticFiles = new Map([
  ['/manifest.webmanifest', 'application/manifest+json'],
  ['/studio-192.png', 'image/png'],
  ['/studio-512.png', 'image/png'],
  ['/sw.js', 'text/javascript'],
])
function asset(path: string) {
  return readFileSync(new URL('./dist/client' + path, import.meta.url))
}
function worker() {
  const scripts = readdirSync(new URL('./dist/client/_astro/', import.meta.url))
    .filter((name) => name.endsWith('.js'))
    .map((name) => '/_astro/' + name)
  const assets = [
    '/',
    ...scripts,
    ...Array.from(staticFiles.keys()).filter((path) => path !== '/sw.js'),
  ]
  const source = asset('/sw.js').toString()
  const pages = readdirSync(new URL('./dist/server/chunks/', import.meta.url))
  const shell =
    'studio-shell-' +
    sha(source + JSON.stringify([assets, pages]) + asset('/manifest.webmanifest').toString())
  return (
    'const assets=' + JSON.stringify(assets) + ',shell=' + JSON.stringify(shell) + ';\n' + source
  )
}
export async function preview(store: Store) {
  recover(store)
  expireUploads(store)
  sweepStaging(store)
  const { handler } = await import(new URL('./dist/server/entry.mjs', import.meta.url).href)
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    )
    try {
      const host = '127.0.0.1:' + req.socket.localPort
      check(req.headers.host === host, 403)
      const origin = 'http://' + host
      const url = new URL(req.url ?? '/', origin)
      check(url.origin === origin && (!req.headers.origin || req.headers.origin === origin), 403)
      const type = staticFiles.get(url.pathname)
      if (req.method === 'GET' && type) {
        res.setHeader('Content-Type', type)
        res.end(url.pathname === '/sw.js' ? worker() : asset(url.pathname))
        return
      }
      if (req.method === 'POST' && url.pathname === '/share') {
        res.writeHead(303, { Location: '/?share=lost' }).end()
        return
      }
      if (req.method === 'GET' && url.pathname === '/') {
        req.url = '/'
        await handler(req, res, () => {
          res.writeHead(404).end()
        })
        return
      }
      if (req.method === 'GET' && /^\/_astro\/[\w.-]+\.js$/.test(url.pathname)) {
        res.setHeader('Content-Type', 'text/javascript')
        res.end(asset(url.pathname))
        return
      }
      const result =
        req.method === 'GET' && url.pathname === '/v1/openapi.json'
          ? openapi
          : await api(store, req, res, url)
      if (Buffer.isBuffer(result)) res.end(result)
      else {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(result))
      }
    } catch (e) {
      const fault = e instanceof Fault ? e : new Fault(e instanceof z.ZodError ? 400 : 500)
      if (!res.headersSent) {
        res.writeHead(fault.status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: fault.message, requestId: randomUUID() }))
      } else res.destroy()
    }
  })
  const cleanup = setInterval(() => {
    try {
      expireUploads(store)
      sweepStaging(store)
    } catch {
      console.warn('Staging cleanup failed. Retrying in one minute.')
    }
  }, 60000).unref()
  server.once('close', () => clearInterval(cleanup))
  return server
}
