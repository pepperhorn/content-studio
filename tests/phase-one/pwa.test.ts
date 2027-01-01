import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright'
import { sql } from 'drizzle-orm'
import { MiB, type Receipt } from '../../packages/contracts/domain.ts'
import { sha } from '../../packages/core/access.ts'
import { recordingLimit } from '../../apps/web/src/record.ts'
import { child } from './fixture.ts'
import { connect } from '../../packages/db/index.ts'
import { studio } from '../../packages/core/studio.ts'
import { collect } from '../../packages/core/export.ts'
import { verifyPack } from '../../packages/core/pack.ts'
import { mobilePreview } from './mobile.ts'

function memo() {
  const out = Buffer.alloc(MiB + 44)
  out.write('RIFF')
  out.writeUInt32LE(out.length - 8, 4)
  out.write('WAVEfmt ', 8)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(1, 22)
  out.writeUInt32LE(16000, 24)
  out.writeUInt32LE(32000, 28)
  out.writeUInt16LE(2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(out.length - 44, 40)
  return out
}
async function pending(page: Page) {
  return page.evaluate(async () => {
    if (!(await indexedDB.databases()).some((d) => d.name === 'studio-queue')) return []
    return new Promise<{ state: string; size: number; id: string; digest: string }[]>(
      (resolve, reject) => {
        const req = indexedDB.open('studio-queue')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const rows = req.result.transaction('pending').objectStore('pending').getAll()
          rows.onsuccess = () =>
            resolve(
              rows.result.map((row) => ({
                state: row.state,
                id: row.id,
                size: row.files[0]?.size,
                digest: row.input.files[0]?.digest,
              })),
            )
          req.result.close()
        }
      },
    )
  })
}

test('must-not-break: offline reload, restart, failed finalize and lost receipt yield one verified memo', async (t) => {
  const { app, origin, page, alice, bob, button, label, status, signIn } = await mobilePreview(
    t,
    true,
  )
  const bytes = memo()
  await signIn(alice)
  await page.locator('#opt-in').check()
  const context = page.context()
  await context.setOffline(true)
  await page.getByText('Offline · synthetic only').waitFor()
  await label('Title').fill('Blue memo')
  await label('Upload files').setInputFiles({
    name: 'memo.wav',
    mimeType: 'audio/wav',
    buffer: bytes,
  })
  await page.getByRole('combobox', { name: 'Classification' }).selectOption('synthetic')
  await button('Save to inbox').click()
  await button('Retry').waitFor()
  const staged = await pending(page)
  assert.equal(staged[0].digest, sha(bytes))
  await page.reload()
  await button('Retry').waitFor()
  assert.equal(await page.evaluate(() => navigator.onLine), false)
  assert.deepEqual(await pending(page), staged)
  assert.equal((await alice.request('search')).count, 0)
  await context.setOffline(false)
  const endpoint = origin + '/v1/workspaces/north/'
  const sequences: number[] = []
  await page.route(endpoint + 'chunks?*', async (route) => {
    const n = Number(new URL(route.request().url()).searchParams.get('sequence'))
    sequences.push(n)
    if (sequences.length === 2) return route.abort()
    await route.continue()
  })
  await button('Retry').click()
  await status.filter({ hasText: 'Failed' }).waitFor()
  assert.deepEqual(sequences, [0, 1])
  assert.equal(app.store.db.all(sql`SELECT 1 FROM chunks`).length, 1)
  await app.restart()
  await page.reload()
  await button('Switch or sign out').click()
  alice.admin({ action: 'member', actor: 'sam', role: 'editor' })
  for (const [owner, actor] of [
    [alice, 'sam'],
    [bob, 'bob'],
  ] as const) {
    await signIn(owner, actor)
    await page.reload()
    await button('Save to inbox').waitFor()
    assert.equal(await button('Retry').count(), 0)
    assert.ok(!(await page.locator('body').innerText()).includes('Blue memo'))
    await button('Switch or sign out').click()
  }
  await signIn(alice)
  const finalize = endpoint + 'finalize'
  let key: object = {}
  await page.route(
    finalize,
    async (route) => {
      key = route.request().postDataJSON()
      alice.admin({ action: 'policy', classification: 'synthetic', enabled: false })
      await route.continue()
    },
    { times: 1 },
  )
  await button('Retry').click()
  await status.filter({ hasText: 'Access denied' }).waitFor()
  assert.deepEqual(sequences, [0, 1, 1])
  assert.deepEqual(await pending(page), staged)
  assert.equal((await alice.request('search')).count, 0)
  alice.admin({ action: 'policy', classification: 'synthetic', enabled: true })
  let committed: Receipt | undefined
  await page.route(
    finalize,
    async (route) => {
      const response = await route.fetch()
      assert.equal(response.status(), 200)
      committed = await response.json()
      await route.abort()
    },
    { times: 1 },
  )
  await button('Retry').click()
  await status.filter({ hasText: 'Failed · Failed to fetch' }).waitFor()
  assert.deepEqual(await pending(page), staged)
  assert.ok(committed)
  await page.reload()
  const [recovered] = await Promise.all([
    page.waitForResponse(endpoint + 'uploads'),
    button('Retry').click(),
  ])
  await status.filter({ hasText: 'Received' }).waitFor()
  assert.deepEqual(await recovered.json(), committed)
  assert.deepEqual(await pending(page), [])
  for (let i = 0; i < 2; i++) assert.deepEqual(await alice.request('finalize', key), committed)
  const result = await alice.request('search?q=Blue')
  assert.equal(result.count, 1)
  const original = result.items[0].files[0]
  assert.equal(original.digest, sha(bytes))
  assert.deepEqual(await alice.request('originals/' + original.id), bytes)
  assert.deepEqual(readdirSync(join(app.dir, 'originals', 'north')), [original.id])
  assert.equal(app.store.db.all(sql`SELECT 1 FROM captures`).length, 1)
  assert.deepEqual(await bob.request('search?q=Blue'), { count: 0, items: [] })
  await bob.request('captures/' + committed.id, undefined, 404)
  await bob.request('originals/' + original.id, undefined, 404)
  await button('Inbox').click()
  await label('Select idea').check()
  await label('New concept title').fill('Blue concept')
  await button('Promote').click()
  await page.getByText('Blue concept', { exact: true }).waitFor()
  assert.equal((await alice.request('board')).length, 1)
  assert.deepEqual(await bob.request('board'), [])
  await button('Inbox').click()
  await button('Request snapshot').click()
  await page.getByText('Snapshot · queued').waitFor()
  const jobId = await label('Snapshot job ID').inputValue()
  await bob.request('jobs/' + jobId, undefined, 404)
  assert.deepEqual(await child('apps/worker/start.ts', [app.dir, '--once'], ''), [{ worked: true }])
  await button('Check status').click()
  await page.getByText('Snapshot · succeeded', { exact: false }).waitFor()
  await page.locator('#results').getByText('Archived', { exact: false }).waitFor()
  const job = await alice.request('jobs/' + jobId)
  assert.equal(job.sequence, 1)
  const pack = join(app.dir, 'archives', 'north', job.digest)
  const manifest = verifyPack(pack)
  const target = join(app.dir, 'clean')
  await child('packages/cli/recovery.ts', ['restore-pack', pack, target], '')
  const restored = connect(target)
  t.after(() => restored.close())
  const after = collect(restored, 'north')
  for (const key of ['captures', 'objects', 'concepts', 'promotions', 'audit'] as const)
    assert.deepEqual(after[key], manifest[key])
  assert.equal(restored.db.all(sql`SELECT * FROM members`).length, 0)
  for (const workspace of ['north', 'south']) {
    const run = async (input: object, owner?: string) =>
      (
        await child(
          'packages/cli/operator.ts',
          [
            target,
            JSON.stringify({ workspace, actor: 'operator', ...input }),
            ...(owner ? [owner] : []),
          ],
          '',
        )
      )[0].file
    const owner = await run(
      workspace === 'north' ? { action: 'claim' } : { action: 'bootstrap', synthetic: true },
    )
    const grant = await run(
      { action: 'service', hours: 1, scopes: ['search', 'board', 'read', 'download'] },
      owner,
    )
    const service = studio(restored, workspace, {
      kind: 'service',
      value: readFileSync(grant, 'utf8'),
    })
    const a = workspace === 'north' ? alice : bob
    assert.deepEqual(service.search('Blue', false), await a.request('search?q=Blue'))
    assert.deepEqual(service.board(), await a.request('board'))
    if (workspace === 'north') assert.deepEqual(service.download(original.id), bytes)
    else {
      assert.throws(() => service.read(result.items[0].id), { status: 404 })
      assert.throws(() => service.download(original.id), { status: 404 })
    }
  }
})

async function postShare(page: Page, text: string, title = '', file = false, url = '') {
  await Promise.all([
    page.waitForEvent('framenavigated'),
    page.evaluate(
      (fields) => {
        const form = document.createElement('form')
        form.action = '/share'
        form.method = 'POST'
        form.enctype = 'multipart/form-data'
        for (const [name, value] of Object.entries(fields)) {
          const input = document.createElement('input')
          if (typeof value === 'boolean') {
            if (!value) continue
            const transfer = new DataTransfer()
            transfer.items.add(new File(['Shared sample'], 'shared.txt', { type: 'text/plain' }))
            input.type = 'file'
            input.files = transfer.files
          } else input.value = value
          input.name = name
          form.append(input)
        }
        document.body.append(form)
        form.submit()
      },
      { text, title, files: file, url },
    ),
  ])
}
async function staticCache(page: Page) {
  return page.evaluate(async () => {
    const contents = []
    for (const key of await caches.keys()) {
      const cache = await caches.open(key)
      for (const req of await cache.keys()) {
        const response = await cache.match(req)
        if (!response) throw new Error('Missing cache entry')
        const hash = await crypto.subtle.digest('SHA-256', await response.arrayBuffer())
        contents.push([req.url, Array.from(new Uint8Array(hash))])
      }
    }
    return contents
  })
}
test('multipart shares stay transient until confirmation, including links, files, expiry and recovery', async (t) => {
  const { app, page, alice, button, label, status, signIn, origin } = await mobilePreview(t, true)
  const manifest = await (await page.request.get(origin + '/manifest.webmanifest')).json()
  assert.equal(manifest.share_target.action, '/share')
  assert.equal(manifest.share_target.enctype, 'multipart/form-data')
  assert.equal(manifest.share_target.method, 'POST')
  await postShare(page, 'Signed out')
  await page.getByText(/share again/).waitFor()
  await signIn(alice)
  const initial = await staticCache(page)
  assert.ok(initial.length >= 5)
  assert.ok(initial.every(([url]) => !String(url).includes('/v1/') && !String(url).includes('?')))
  let count = 0
  async function unchanged() {
    assert.equal((await alice.request('search')).count, count)
    assert.deepEqual(app.store.db.all(sql`SELECT 1 FROM uploads`), [])
    assert.deepEqual(await pending(page), [])
    assert.deepEqual(await staticCache(page), initial)
  }
  await postShare(page, 'Lost on reload')
  await button('Confirm share').waitFor()
  await page.reload()
  await page.getByText(/share again/).waitFor()
  assert.equal(await label('Paste a note').inputValue(), '')
  await unchanged()
  await postShare(page, 'Discard me')
  await button('Discard').click()
  assert.equal(await label('Paste a note').inputValue(), '')
  await unchanged()
  await page.clock.install()
  await postShare(page, 'Expire me')
  await button('Confirm share').waitFor()
  await page.clock.fastForward(901000)
  await page.clock.setSystemTime(new Date())
  await page.getByText(/Share expired/).waitFor()
  assert.equal(await label('Paste a note').inputValue(), '')
  await unchanged()
  await page.goto(origin + '/?share=lost')
  await page.getByText(/share again/).waitFor()
  for (const [text, title, file, url, expected] of [
    ['Shared note', 'Review', false, '', ''],
    ['See https://example.invalid/link', '', false, '', 'https://example.invalid/link'],
    ['', '', true, '', ''],
    ['', 'https://example.invalid/title', false, '', 'https://example.invalid/title'],
    ['', 'URL', false, 'https://example.invalid/url', 'https://example.invalid/url'],
  ] as const) {
    await postShare(page, text, title, file, url)
    await button('Confirm share').waitFor()
    assert.equal(await label('Paste a note').inputValue(), text)
    assert.equal(await label('Title').inputValue(), title)
    assert.equal(await label('Reference URL').inputValue(), expected)
    if (file) await page.getByText(/shared.txt/).waitFor()
    await page.locator('#opt-in').check()
    await page.getByRole('combobox', { name: 'Classification' }).selectOption('synthetic')
    await unchanged()
    const [response] = await Promise.all([
      page.waitForResponse(origin + '/v1/workspaces/north/uploads'),
      button('Confirm share').click(),
    ])
    await status.filter({ hasText: 'Received' }).waitFor()
    const receipt = await alice.request('uploads', response.request().postDataJSON())
    assert.equal(receipt.status, 'received')
    const item = await alice.request('captures/' + receipt.id)
    assert.equal(item.text, text)
    assert.equal(item.url, expected)
    if (file)
      assert.deepEqual(
        await alice.request('originals/' + item.files[0].id),
        Buffer.from('Shared sample'),
      )
    count++
    await unchanged()
  }
})

test('microphone pause, resume, working trim, verified original and interruption', async (t) => {
  const { page, alice, label, button, signIn, status } = await mobilePreview(t, true)
  await signIn(alice)
  const classification = page.getByRole('combobox', { name: 'Classification' })
  await classification.selectOption('synthetic')
  await page.locator('#opt-in').check()
  await page.context().setOffline(true)
  await button('Record').click()
  await page.getByText('Recording…').waitFor()
  async function chunk(min = 0) {
    await page.waitForFunction(
      (min) => Number.parseInt(document.querySelector('#checkpoint')?.textContent ?? '', 10) > min,
      min,
    )
    assert.equal((await pending(page))[0].state, 'incomplete')
  }
  await chunk()
  await button('Pause').click()
  await page.getByText('Paused').waitFor()
  await button('Resume').click()
  await page.getByText('Recording…').waitFor()
  await chunk(Number.parseInt(await page.locator('#checkpoint').innerText(), 10))
  await button('Stop').click()
  await page.getByText(/Recorded ·/).waitFor()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download').click(),
  ])
  const original = readFileSync(await download.path())
  await label('Start').fill('0.1')
  await label('End').fill('0.5')
  await button('Preview trim').click()
  await page.waitForFunction(() => {
    const audio = document.querySelector('audio')
    return audio?.paused && audio.currentTime >= 0.5
  })
  await button('Save to inbox').click()
  await button('Retry').waitFor()
  assert.equal((await pending(page))[0].size, original.length)
  await page.context().setOffline(false)
  await button('Retry').click()
  await status.filter({ hasText: 'Received' }).waitFor()
  const { items } = await alice.request('search')
  assert.deepEqual(items[0].trim, { start: 0.1, end: 0.5 })
  assert.deepEqual(await alice.request('originals/' + items[0].files[0].id), original)
  await classification.selectOption('synthetic')
  await button('Record').click()
  await chunk()
  await page.reload()
  await page.getByText(/Incomplete · recording interrupted/).waitFor()
  assert.equal(await button('Retry').count(), 0)
  const [partial] = await Promise.all([
    page.waitForEvent('download'),
    button('Download recording').click(),
  ])
  assert.ok(readFileSync(await partial.path()).length > 0)
  await button('Discard local copy').click()
  await page.locator('#pending article').waitFor({ state: 'detached' })
  assert.deepEqual(await pending(page), [])
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new Error('Unavailable')
    }
  })
  await classification.selectOption('synthetic')
  await button('Record').click()
  await page.getByText(/Microphone unavailable/).waitFor()
  assert.ok(await label('Upload files').isEnabled())
})
test('recording stops with 2 MiB headroom and drops an oversized delayed slice', () => {
  assert.deepEqual(recordingLimit(61 * MiB, MiB), { stop: true, accept: true })
  assert.deepEqual(recordingLimit(61 * MiB, 4 * MiB), { stop: true, accept: false })
})

test('Local Only and Cloud Eligible remain online only, storage and quota warnings preserve input', async (t) => {
  const { app, alice, page, button, signIn, label, status } = await mobilePreview(t, true)
  const privatePolicy = app.workspace('policy', 'owner', false)
  await signIn(privatePolicy)
  const classification = page.getByRole('combobox', { name: 'Classification' })
  assert.equal(await page.locator('#opt-in').isVisible(), false)
  for (const kind of ['local', 'cloud']) {
    await page.context().setOffline(true)
    await label('Paste a note').fill('Only synthetic fixtures')
    await classification.selectOption(kind)
    await button('Record').click()
    await page.getByText(/Offline recording needs/).waitFor()
    await button('Save to inbox').click()
    await status.filter({ hasText: 'Reconnect' }).waitFor()
    assert.deepEqual(await pending(page), [])
    await page.context().setOffline(false)
    await button('Save to inbox').click()
    await status.filter({ hasText: 'Received' }).waitFor()
    assert.deepEqual(await pending(page), [])
  }
  assert.equal((await privatePolicy.request('search')).count, 2)
  await button('Switch or sign out').click()
  await signIn(alice)
  await page.locator('#opt-in').check()
  await label('Paste a note').fill('Retain until saved')
  await classification.selectOption('synthetic')
  await page.locator('[name=files]').evaluate((input: HTMLInputElement) => {
    const files = new DataTransfer()
    const part = new Blob([new Uint8Array(64 * 1024 ** 2)])
    for (const name of ['one.wav', 'two.wav']) files.items.add(new File([part], name))
    input.files = files.files
  })
  await button('Save to inbox').click()
  await status.filter({ hasText: '128 MiB' }).waitFor()
  assert.deepEqual(await pending(page), [])
  await label('Upload files').setInputFiles([])
  await page.evaluate(() => {
    indexedDB.open = () => {
      throw new Error('Storage unavailable')
    }
  })
  await button('Save to inbox').click()
  await status.filter({ hasText: 'Storage unavailable' }).waitFor()
  assert.equal(await label('Paste a note').inputValue(), 'Retain until saved')
  assert.equal((await alice.request('search')).count, 0)
})

test('recorder finalizes at the margin with a delayed synthetic slice', async (t) => {
  const { page, alice, signIn, button } = await mobilePreview(t, true)
  await signIn(alice)
  await page.getByRole('combobox', { name: 'Classification' }).selectOption('synthetic')
  // A delayed dataavailable event exercises the stop path without hours of capture.
  await page.evaluate((size) => {
    const start = MediaRecorder.prototype.start
    MediaRecorder.prototype.start = function () {
      start.call(this, 1000)
      const data = new Blob([new Uint8Array(size)], { type: this.mimeType })
      this.dispatchEvent(new BlobEvent('dataavailable', { data }))
    }
  }, 62 * MiB)
  await button('Record').click()
  await page.getByText(/File limit reached/).waitFor()
  assert.ok(await button('Save to inbox').isEnabled())
  assert.equal(await button('Stop').isVisible(), false)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download').click(),
  ])
  const length = readFileSync(await download.path()).length
  assert.ok(length >= 62 * MiB && length <= 64 * MiB)
  assert.deepEqual(await pending(page), [])
  await button('Discard').click()
})

test('must-not-break: offline sign-out hides the queue through reload and reconnect until login', async (t) => {
  const { page, alice, label, button, signIn, origin, status } = await mobilePreview(t, true)
  await signIn(alice)
  await page.locator('#opt-in').check()
  await page.context().setOffline(true)
  await label('Title').fill('Waiting memo')
  await page.getByRole('combobox', { name: 'Classification' }).selectOption('synthetic')
  await button('Save to inbox').click()
  await button('Retry').waitFor()
  const queued = await pending(page)
  await label('Paste a note').fill('Unsaved draft')
  await button('Switch or sign out').click()
  assert.equal(await page.locator('#studio').isVisible(), false)
  await button('Sign in').waitFor()
  async function locked() {
    await button('Sign in').waitFor()
    assert.equal(await button('Retry').count(), 0)
    assert.equal(await label('Paste a note').inputValue(), '')
    assert.equal(await page.evaluate(() => sessionStorage.getItem('studio-offline')), null)
    assert.ok(!(await page.locator('body').innerText()).includes('Waiting memo'))
    assert.deepEqual(await pending(page), queued)
  }
  await page.reload()
  await locked()
  await page.goto(origin + '/?workspace=north')
  await locked()
  const logout = page.waitForResponse(origin + '/v1/workspaces/north/logout')
  await page.context().setOffline(false)
  assert.equal((await logout).status(), 200)
  await page.reload()
  await locked()
  const list = alice.admin({ action: 'list' })
  assert.ok('credentials' in list && !list.credentials?.some((c) => c.kind === 'session'))
  await signIn(alice)
  await button('Retry').click()
  await status.filter({ hasText: 'Received' }).waitFor()
  assert.deepEqual(await pending(page), [])
  assert.equal((await alice.request('search')).count, 1)
})

test('share review rejects oversized decoded fields before displaying a draft', async (t) => {
  const { page, alice, button, signIn } = await mobilePreview(t, true)
  await signIn(alice)
  for (const [text, title, url] of [
    ['', 'é'.repeat(257), ''],
    ['s'.repeat(65537), '', ''],
    ['', '', 'https://example.invalid/' + 'a'.repeat(4096)],
  ]) {
    await postShare(page, text, title, false, url)
    await page.waitForLoadState()
    await page.locator('#studio').waitFor()
    await page.locator('#intake:not([inert])').waitFor()
    assert.equal(await button('Confirm share').count(), 0)
    await page.getByText(/share again/).waitFor()
    assert.deepEqual(await pending(page), [])
  }
})

// Executed in the installed worker, where the browser constructs the multipart boundary.
type ShareBody = Pick<Request, 'headers' | 'body'>
declare function readShare(request: ShareBody, limit?: number): Promise<FormData>
test('worker accepts headerless shares and bounds declared and streamed bytes before decoding', async (t) => {
  const { page } = await mobilePreview(t, true)
  const worker = page.context().serviceWorkers()[0]
  const results = await worker.evaluate(async () => {
    const form = new FormData()
    form.append('title', 'é'.repeat(256))
    form.append('text', 'Shared note')
    form.append('files', new File(['fixture'], 'example.txt'))
    const request = () =>
      new Request(new URL('/share', self.location.href), { method: 'POST', body: form })
    const valid = request()
    const raw = new Uint8Array(await valid.arrayBuffer())
    const body = new ReadableStream<Uint8Array<ArrayBuffer>>({
      start(controller) {
        for (let i = 0; i < raw.length; i += 7) controller.enqueue(raw.slice(i, i + 7))
        controller.close()
      },
    })
    const data = await readShare({ headers: valid.headers, body })
    const declared = request()
    // Browser Request headers may filter Content-Length. Use a detached Headers fixture.
    const headers = new Headers(declared.headers)
    headers.set('content-length', String(129 * 1024 ** 2 + 1))
    const oversized = { headers, body: declared.body }
    const failure = async (req: ShareBody, limit?: number) => {
      try {
        await readShare(req, limit)
        return 'accepted'
      } catch (e) {
        return (e as Error).message
      }
    }
    return [
      valid.headers.has('content-length'),
      data.get('text'),
      (data.get('files') as File).name,
      await failure(oversized),
      await failure(request(), 128),
    ]
  })
  assert.deepEqual(results, [
    false,
    'Shared note',
    'example.txt',
    'Share too large',
    'Share too large',
  ])
})
