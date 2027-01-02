import assert from 'node:assert/strict'
import test from 'node:test'
import { mobilePreview } from './mobile.ts'
import { marker, sample } from './fixture.ts'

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

test('snapshot and job status enforce session scope, current role and revocation', async (t) => {
  const { alice, bob, page, signIn, button, label, status } = await mobilePreview(t)
  const role = (role: string) => alice.admin({ action: 'member', actor: 'ed', role })
  role('editor')
  await signIn(alice, 'ed')
  await button('Inbox').click()
  await button('Request snapshot').click()
  await page.getByText('Snapshot · queued').waitFor()
  const id = await label('Snapshot job ID').inputValue()
  role('viewer')
  await button('Request snapshot').click()
  await status.filter({ hasText: 'Access denied' }).waitFor()
  await button('Check status').click()
  await page.getByText('Snapshot · queued · Attempts 0').waitFor()
  role('remove')
  await button('Check status').click()
  await button('Sign in').waitFor()
  await signIn(bob)
  await button('Inbox').click()
  await label('Snapshot job ID').fill(id)
  await button('Check status').click()
  await status.filter({ hasText: 'Not found' }).waitFor()
})

test('mobile viewer opens concept sources, follows history and stays in one workspace', async (t) => {
  const { page, origin, alice, bob, button, signIn } = await mobilePreview(t)
  const folder = 'https://example.org/folders/' + 'a'.repeat(70) + '?view=list&sort=date'
  const note = 'Field notes & sketches\n' + folder + '\nSee (http://example.org/map).'
  const catalog = 'https://example.org/catalog/sails'
  const sail = await alice.request('captures', {
    ...sample('sail', note),
    title: 'Sail sketches',
    url: catalog,
  })
  const mast = await alice.request('captures', sample('mast', 'Measure the mast'))
  const tide = await alice.request('captures', {
    ...sample('tide', 'High tide at noon'),
    title: 'Tide chart',
    url: 'https://example.org/tide',
  })
  const first = await alice.request('promotions', {
    requestId: 'boat',
    sources: [sail.id, mast.id],
    target: { title: 'Paper boat' },
  })
  await alice.request('promotions', {
    requestId: 'sea',
    sources: [tide.id],
    target: { title: 'Open sea' },
  })
  alice.admin({ action: 'member', actor: 'reader', role: 'viewer' })
  await signIn(alice, 'reader')
  await button('Concepts').click()
  const board = page.locator('#board')
  const link = (name: string) => board.getByRole('link', { name, exact: true })
  const boat = link('Paper boat')
  await board.getByText('Paper boat', { exact: true }).waitFor()
  assert.equal(await boat.count(), 1)
  await boat.press('Enter')
  const url = origin + '/?workspace=north&concept=' + first.id
  async function expectBoat() {
    await board.getByRole('heading', { name: 'Paper boat' }).waitFor()
    await board.getByText('Measure the mast').waitFor()
    await link(folder).waitFor()
    assert.equal(page.url(), url)
    assert.deepEqual(await board.locator('article h2').allTextContents(), [
      'Sail sketches',
      'Untitled',
    ])
    assert.equal(await board.getByText('Synthetic', { exact: true }).count(), 1)
    assert.equal(await board.locator('article p').first().textContent(), note)
    for (const href of [folder, 'http://example.org/map', catalog])
      assert.equal(await link(href).getAttribute('href'), href)
    assert.doesNotMatch(await board.innerText(), /High tide/)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await expectBoat()
  await page.goBack()
  await boat.waitFor()
  assert.ok(await boat.evaluate((node) => node === document.activeElement))
  await page.goForward()
  await expectBoat()
  await page.reload()
  await expectBoat()
  await button('Back to concepts').click()
  await link('Open sea').click()
  await board.getByText('High tide at noon').waitFor()
  await link('https://example.org/tide').waitFor()
  assert.doesNotMatch(await board.innerText(), /Sail sketches|Measure the mast/)
  await page.goto(url)
  await expectBoat()
  await button('Back to concepts').press('Enter')
  await boat.waitFor()
  assert.ok(await boat.evaluate((node) => node === document.activeElement))
  await boat.press('Enter')
  await expectBoat()
  await button('Switch or sign out').click()
  await button('Sign in').waitFor()
  await page.goto(url)
  await button('Sign in').waitFor()
  assert.ok(await board.isHidden())
  assert.equal(await board.locator('article').count(), 0)
  await signIn(bob)
  await button('Inbox').click()
  await page.getByText('0 ideas').waitFor()
  await button('Concepts').click()
  await board.getByText(/Promote ideas/).waitFor()
  assert.doesNotMatch(
    await page.locator('body').innerText(),
    /Paper boat|Open sea|Field notes|High tide/,
  )
})

test('concept navigation preserves drafts and recovers from unavailable sources', async (t) => {
  const { page, origin, alice, button, label, signIn } = await mobilePreview(t)
  const first = await alice.request('captures', sample('one', 'North star'))
  const second = await alice.request('captures', sample('two', 'Night sky'))
  await alice.request('promotions', {
    requestId: 'stars',
    sources: [first.id, second.id],
    target: { title: 'Star chart' },
  })
  await signIn(alice)
  await label('Paste a note').fill('Unfinished note')
  await button('Concepts').click()
  const base = origin + '/v1/workspaces/north/'
  const release = Promise.withResolvers<void>()
  await page.route(
    base + 'captures/' + first.id,
    async (route) => {
      await release.promise
      await route.abort()
    },
    { times: 1 },
  )
  try {
    await page.getByRole('link', { name: 'Star chart' }).click()
    await page.getByText('Night sky').waitFor()
    await page.getByText('Loading source…').waitFor()
  } finally {
    release.resolve()
  }
  await page.getByText('This source is unavailable.').waitFor()
  const url = page.url()
  await button('Inbox').click()
  await page.getByText('2 ideas').waitFor()
  await page.goBack()
  await page.getByRole('link', { name: 'Star chart' }).waitFor()
  await page.goForward()
  await page.getByText('2 ideas').waitFor()
  await button('Capture').click()
  assert.equal(await label('Paste a note').inputValue(), 'Unfinished note')
  assert.equal(new URL(page.url()).searchParams.has('concept'), false)
  await page.route(base + 'board', (route) => route.fulfill({ json: [] }), { times: 1 })
  await page.goto(url)
  await page.getByText('This concept is unavailable.').waitFor()
  await button('Back to concepts').click()
  await page.getByRole('link', { name: 'Star chart' }).click()
  await page.getByText('North star').waitFor()
  await button('Concepts').click()
  await page.getByRole('link', { name: 'Star chart' }).waitFor()
  await page.goForward()
  assert.equal(page.url(), url)
  await page.getByText('North star').waitFor()
})

test('note links keep balanced delimiters and leave surrounding prose intact', async (t) => {
  const { page, alice, signIn, button } = await mobilePreview(t)
  const text = [
    'Worded (see http://example.org/c). [https://example.org/e] “https://example.org/f”',
    '(https://example.org/Foo_(bar)), https://example.org/notes[2]; [http://[2001:db8::1]]',
    'https://example.org/a,https://example.org/b;https://example.org/d!',
  ].join('\n')
  const source = await alice.request('captures', sample('sources', text))
  await alice.request('promotions', {
    requestId: 'references',
    sources: [source.id],
    target: { title: 'Reading list' },
  })
  alice.admin({ action: 'member', actor: 'reader', role: 'viewer' })
  await signIn(alice, 'reader')
  await button('Concepts').click()
  await page.getByRole('link', { name: 'Reading list' }).click()
  const note = page.locator('#board article p')
  assert.equal(await note.textContent(), text)
  assert.deepEqual(
    await note.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
    [
      'http://example.org/c',
      'https://example.org/e',
      'https://example.org/f',
      'https://example.org/Foo_(bar)',
      'https://example.org/notes[2]',
      'http://[2001:db8::1]',
      'https://example.org/a',
      'https://example.org/b',
      'https://example.org/d',
    ],
  )
})
