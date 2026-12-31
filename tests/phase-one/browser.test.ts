import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'
import { fixture, marker } from './fixture.ts'

test('mobile capture, file, triage, promotion, switch, role change and session revocation', async (t) => {
  const { workspace, origin } = await fixture(t)
  const alice = workspace('north', 'alice')
  const bob = workspace('south', 'bob')
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(5000)
  const errors: string[] = []
  page.on('pageerror', (error) => {
    errors.push(error.name)
  })
  page.on('console', (entry) => {
    if (entry.text().includes(marker)) errors.push('marker logged')
  })
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    errors.push('off-origin request')
    return route.abort()
  })
  const label = (name: string) => page.getByLabel(name, { exact: true })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const status = page.getByRole('status')
  const signIn = async (a: typeof alice, actor = a.actor) => {
    await label('Workspace').fill(a.w)
    await label('Login grant file').setInputFiles(a.grant('login', actor).path)
    await button('Sign in').click()
    await page.getByText(a.w + ' · ' + actor, { exact: false }).waitFor()
  }
  await page.goto(origin)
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
  assert.deepEqual(errors, [])
})
