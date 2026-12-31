import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { chromium } from 'playwright'
import { fixture, marker, sample } from './fixture.ts'

async function mobilePreview(t: TestContext) {
  const { workspace, origin } = await fixture(t)
  const alice = workspace('north', 'alice')
  const bob = workspace('south', 'bob')
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    serviceWorkers: 'block',
  })
  context.setDefaultTimeout(5000)
  const page = await context.newPage()
  const errors: string[] = []
  context.on('weberror', (event) => {
    errors.push(event.error().name)
  })
  context.on('console', (entry) => {
    if (entry.text().includes(marker)) errors.push('marker logged')
  })
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    errors.push('off-origin request')
    return route.abort()
  })
  const label = (name: string) => page.getByLabel(name, { exact: true })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const status = page.getByRole('status')
  const signIn = async (a: typeof alice, actor = a.actor, tab = page) => {
    await tab.getByLabel('Workspace', { exact: true }).fill(a.w)
    await tab.getByLabel('Login grant file').setInputFiles(a.grant('login', actor).path)
    await tab.getByRole('button', { name: 'Sign in' }).click()
    await tab.getByText(a.w + ' · ' + actor, { exact: false }).waitFor()
  }
  t.after(() => assert.deepEqual(errors, []))
  await page.goto(origin)
  return { page, origin, alice, bob, label, button, status, signIn }
}

test('mobile capture, file, triage, promotion, switch, role change and session revocation', async (t) => {
  const { page, origin, alice, bob, label, button, status, signIn } = await mobilePreview(t)
  await label('Workspace').fill(bob.w)
  await label('Login grant file').setInputFiles(alice.grant('login').path)
  await button('Sign in').click()
  await status.filter({ hasText: 'Access denied' }).waitFor()
  for (const a of [alice, bob]) {
    await signIn(a)
    if (a === bob) {
      await button('Inbox').click()
      await page.getByText('0 ideas').waitFor()
      assert.ok(!(await page.locator('body').innerText()).includes(marker))
      await button('Capture').click()
    }
    const text = 'shared ' + a.actor
    await label('Paste a note').fill(text)
    await page.getByRole('combobox', { name: 'Classification' }).selectOption('synthetic')
    await label('Upload files').setInputFiles({
      name: 'memo.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    })
    await button('Save to inbox').click()
    await status.filter({ hasText: 'Received' }).waitFor()
    await button('Inbox').click()
    if (a === alice) {
      await label('Annotation').fill('Original note')
      await button('Save edits').click()
      await status.filter({ hasText: 'Edits saved' }).waitFor()
      await page.reload()
      await button('Inbox').click()
      assert.equal(await label('Annotation').inputValue(), 'Original note')
    }
    await label('Search inbox').fill('shared')
    // The unfiltered inbox already shows the same count and item as the search.
    const release = Promise.withResolvers<void>()
    const query = origin + '/v1/workspaces/' + a.w + '/search?*'
    await page.route(
      query,
      async (route) => {
        await release.promise
        await route.continue()
      },
      { times: 1 },
    )
    try {
      await Promise.all([page.waitForRequest(query), button('Search').click()])
      assert.equal(await label('Annotation').isVisible(), false)
      assert.equal(await page.getByText('1 idea').isVisible(), false)
      assert.equal(await button('Promote').isVisible(), false)
    } finally {
      release.resolve()
    }
    await page.getByText('1 idea').waitFor()
    await page.getByText(text, { exact: true }).waitFor()
    if (a === alice) {
      assert.equal(await label('Annotation').inputValue(), 'Original note')
      await label('Annotation').fill(marker)
      await label('Tags').fill('blue, wind')
      await label('Dismissed').check()
      await button('Save edits').click()
      await page.getByText('0 ideas').waitFor()
      await page.reload()
      await button('Inbox').click()
      await label('Search inbox').fill('shared')
      await label('Dismissed only').check()
      await button('Search').click()
      await page.getByText('1 idea').waitFor()
      assert.ok((await label('Annotation').inputValue()) === marker)
      assert.equal(await label('Tags').inputValue(), 'blue, wind')
      assert.ok(await label('Dismissed').isChecked())
      await label('Dismissed').uncheck()
      await button('Save edits').click()
      await page.getByText('0 ideas').waitFor()
      await label('Dismissed only').uncheck()
      await button('Search').click()
      await page.getByText('1 idea').waitFor()
      assert.ok((await label('Annotation').inputValue()) === marker)
      assert.equal(await label('Dismissed').isChecked(), false)
    }
    await label('Select idea').check()
    await label('New concept title').fill('Idea by ' + a.actor)
    await button('Promote').click()
    await page.getByText('Idea by ' + a.actor, { exact: true }).waitFor()
    await page.reload()
    await button('Concepts').click()
    await page.getByText('Idea by ' + a.actor, { exact: true }).waitFor()
    assert.equal(await page.locator('#concepts article').count(), 1)
    await button('Switch or sign out').click()
    await button('Sign in').waitFor()
  }
  alice.admin({ action: 'member', actor: 'reader', role: 'editor' })
  await signIn(alice, 'reader')
  alice.admin({ action: 'member', actor: 'reader', role: 'viewer' })
  await label('Paste a note').fill('restricted')
  await page.getByRole('combobox', { name: 'Classification' }).selectOption('synthetic')
  await button('Save to inbox').click()
  await status.filter({ hasText: 'Access denied' }).waitFor()
  await button('Inbox').click()
  await label('Select idea').check()
  await label('New concept title').fill('restricted')
  await button('Promote').click()
  await status.filter({ hasText: 'Access denied' }).waitFor()
  function revokeSession() {
    const list = alice.admin({ action: 'list' })
    assert.ok('credentials' in list && list.credentials)
    const session = list.credentials.find((c) => c.kind === 'session')
    assert.ok(session)
    alice.admin({ action: 'revoke', id: session.id })
  }
  revokeSession()
  await button('Search').click()
  await button('Sign in').waitFor()
  await signIn(alice)
  await label('Paste a note').fill('after revocation')
  await page.getByRole('combobox', { name: 'Classification' }).selectOption('synthetic')
  revokeSession()
  await button('Save to inbox').click()
  await button('Sign in').waitFor()
  await signIn(alice)
  await button('Inbox').click()
  await label('Select idea').check()
  await label('New concept title').fill('after revocation')
  revokeSession()
  await button('Promote').click()
  await button('Sign in').waitFor()
  assert.equal((await alice.request('board')).length, 1)
  assert.equal((await alice.request('search')).count, 1)
})

test('saving one card preserves another draft, selection and original revision', async (t) => {
  const { page, origin, alice, bob, label, button, status, signIn } = await mobilePreview(t)
  const saved = await alice.request('captures', sample('a', 'First idea'))
  const second = await alice.request('captures', sample('b', 'Second idea'))
  await signIn(alice)
  await button('Inbox').click()
  const first = page.locator('article').filter({ hasText: 'First idea' })
  const other = page.locator('article').filter({ hasText: 'Second idea' })
  const annotation = other.getByLabel('Annotation')
  const tags = other.getByLabel('Tags')
  const selection = other.getByLabel('Select idea')
  await annotation.fill('Unsaved note')
  await tags.fill('wind, blue')
  await selection.check()
  await other.getByLabel('Dismissed').check()
  await first.getByLabel('Annotation').fill('Saved note')
  await first.getByRole('button', { name: 'Save edits' }).click()
  await status.filter({ hasText: 'Edits saved' }).waitFor()
  async function expectDraft() {
    assert.equal(await annotation.inputValue(), 'Unsaved note')
    assert.equal(await tags.inputValue(), 'wind, blue')
    assert.ok(await selection.isChecked())
    assert.ok(await other.getByLabel('Dismissed').isChecked())
  }
  await expectDraft()
  assert.equal((await alice.request('captures/' + saved.id)).annotation, 'Saved note')
  const path = 'captures/' + second.id
  const stored = await alice.request(path)
  assert.equal(stored.annotation, '')
  assert.equal(stored.revision, 1)
  await label('Search inbox').fill('First')
  await button('Search').click()
  await page.getByText('1 idea').waitFor()
  await alice.request(path, { revision: 1, annotation: 'Newer edit', tags: [], dismissed: false })
  await label('Search inbox').fill('')
  await button('Search').click()
  await page.getByText('2 ideas').waitFor()
  await expectDraft()
  await other.getByRole('button', { name: 'Save edits' }).click()
  await status.filter({ hasText: 'Conflict' }).waitFor()
  await expectDraft()
  assert.equal((await alice.request(path)).annotation, 'Newer edit')

  await button('Switch or sign out').click()
  alice.admin({ action: 'member', actor: 'sam', role: 'editor' })
  await signIn(alice, 'sam')
  await button('Inbox').click()
  assert.equal(await annotation.inputValue(), 'Newer edit')
  assert.equal(await tags.inputValue(), '')
  assert.equal(await selection.isChecked(), false)
  assert.equal(await other.getByLabel('Dismissed').isChecked(), false)

  await annotation.fill('Another draft')
  const next = await page.context().newPage()
  await next.goto(origin)
  await signIn(bob, bob.actor, next)
  await button('Sign in').waitFor()
  assert.equal(await annotation.count(), 0)
  const list = alice.admin({ action: 'list' })
  assert.ok('credentials' in list && list.credentials)
  assert.equal(list.credentials.filter((c) => c.kind === 'session').length, 0)
})

test('replacing a member session resets a tab even without a UI notification', async (t) => {
  const { page, origin, alice, label, button, signIn } = await mobilePreview(t)
  alice.admin({ action: 'member', actor: 'sam', role: 'editor' })
  await alice.request('captures', sample())
  await signIn(alice)
  await button('Inbox').click()
  await label('Annotation').fill('Local draft')
  await label('Select idea').check()

  // The REST client shares the browser cookie jar but sends no tab notification.
  const base = origin + '/v1/workspaces/north/'
  const login = await page.request.post(base + 'login', {
    headers: { Origin: origin, 'X-Studio': 'login' },
    data: { grant: alice.grant('login', 'sam').value },
  })
  assert.equal(login.status(), 200)
  const list = alice.admin({ action: 'list' })
  assert.ok('credentials' in list && list.credentials)
  assert.deepEqual(
    list.credentials.filter((c) => c.kind === 'session').map((c) => c.actor),
    ['sam'],
  )
  const [response] = await Promise.all([
    page.waitForResponse(base + 'board'),
    button('Concepts').click(),
  ])
  assert.equal(response.status(), 401)
  await button('Sign in').waitFor()
  await page.goto(origin + '/?workspace=north')
  await page.getByText('north · sam', { exact: false }).waitFor()
  await button('Inbox').click()
  assert.equal(await label('Annotation').inputValue(), '')
  assert.equal(await label('Select idea').isChecked(), false)
})
