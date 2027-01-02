import { recorder } from './record.ts'
import {
  setupOffline,
  offlineProfile,
  signOut,
  signedOut,
  revokeOnReconnect,
  changeSession,
  remember,
  lastWorkspace,
  forgetTab,
} from './offline.ts'
import { digest, type Profile } from './queue.ts'
import { takeShare, review, fallback } from './share.ts'
import {
  capture as schema,
  type Capture,
  type Concept,
  type Item,
  receipt,
  type Class,
} from '../../../packages/contracts/domain.ts'

import { element, find } from './dom.ts'
import { showSource } from './sources.ts'
const login = find<HTMLFormElement>('#login')
const capture = find<HTMLFormElement>('#intake')
const search = find<HTMLFormElement>('#search')
const promote = find<HTMLFormElement>('#promote')
const destination = find<HTMLSelectElement>('#promote select')
const title = find<HTMLInputElement>('#promote input')
const status = find('output')
const names = { synthetic: 'Synthetic', cloud: 'Cloud eligible', local: 'Local only' }
const params = new URL(location.href).searchParams
const shareId = params.get('share')
let workspace = params.get('workspace') ?? (shareId ? lastWorkspace() : null) ?? ''
let offlineSession = false
let profile: Profile
let staging: ReturnType<typeof setupOffline>
function notice(message: string) {
  find('#notice').hidden = false
  find('#notice').textContent = message
}
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker
    .register('/sw.js')
    .catch(() => notice('Offline shell unavailable. Use online Paste or Upload.'))
}
function connection() {
  find('#connection').textContent = navigator.onLine ? 'Online capture' : 'Offline · synthetic only'
}
connection()
window.addEventListener('offline', connection)
window.addEventListener('online', connection)

let csrf = '',
  writable = false
let concepts: Concept[] = []

// One document holds one authenticated workspace. Never persist inbox drafts.
const drafts = new Map<
  string,
  { revision: number; tags: string; annotation: string; dismissed: boolean }
>()
const selected = new Set<string>()
const sessionRequests = new AbortController()
const sessionChanges = new BroadcastChannel('studio-session')
function resetSession() {
  find('#studio').hidden = true
  sessionRequests.abort()
  captureId = crypto.randomUUID()
  recording?.reset(true)
  find('#pending').replaceChildren()
  find('#results').replaceChildren()
  cards.replaceChildren()
  boardTitle.textContent = 'Concepts'
  capture.onreset = null
  capture.reset()
  report('')
  drafts.clear()
  selected.clear()
  csrf = ''
  forgetTab()
  location.replace('/')
}
sessionChanges.onmessage = () => {
  if (csrf || offlineSession) resetSession()
}

const base = () => '/v1/workspaces/' + encodeURIComponent(workspace) + '/'
function report(message: string, error = false) {
  status.textContent = message
  status.dataset.error = String(error)
}
async function run(work: () => Promise<void>) {
  try {
    await work()
  } catch (e) {
    report('Failed · ' + (e instanceof Error ? e.message : 'Try again'), true)
  }
}
function submit(form: HTMLFormElement, work: (form: FormData) => Promise<void>) {
  form.onsubmit = (event) => {
    event.preventDefault()
    if (form.inert) return
    form.inert = true
    void run(() => work(new FormData(form))).finally(() => {
      form.inert = false
    })
  }
}
async function request(path: string, body?: unknown, method = body ? 'POST' : 'GET') {
  if (offlineSession && path !== 'profile') {
    if (!navigator.onLine) throw new Error('Reconnect to sign in.')
    await request('profile')
  }
  const headers = new Headers()
  if (path === 'login') headers.set('X-Studio', 'login')
  else if (csrf) headers.set('X-CSRF', csrf)
  if (body && !(body instanceof FormData || body instanceof Blob))
    headers.set('Content-Type', 'application/json')
  const response = await fetch(base() + path, {
    method,
    signal: sessionRequests.signal,
    headers,
    body: body instanceof FormData || body instanceof Blob ? body : JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) {
    if (
      ((response.status === 401 || response.status === 403) && offlineSession) ||
      (response.status === 401 && csrf)
    )
      resetSession()
    throw new Error(result.error)
  }
  if (offlineSession && path === 'profile') {
    if (result.workspace !== profile.workspace || result.actor !== profile.actor) {
      resetSession()
      throw new Error('Sign in to the original workspace.')
    }
    csrf = result.csrf
    offlineSession = false
  }
  return result
}
function renderItem(item: Item) {
  const card = document.createElement('article')
  card.className = 'panel'
  card.append(
    element(
      'small',
      names[item.classification] + ' · ' + item.actor + (item.archived ? ' · Archived' : ''),
    ),
    element('h2', item.title || 'Untitled'),
    element('p', item.text),
    element('p', item.url),
  )
  if (item.trim)
    card.append(
      element(
        'p',
        'Working trim · ' + item.trim.start + '–' + item.trim.end + ' s · original preserved',
      ),
    )
  for (const file of item.files) {
    const link = document.createElement('a')
    link.textContent =
      'Download ' + file.format + ' · ' + file.length + ' bytes · ' + names[file.classification]
    link.href = base() + 'originals/' + file.id
    card.append(link)
  }
  if (!writable) {
    card.append(element('p', item.tags.join(', ')), element('p', item.annotation))
    return card
  }
  const form = document.createElement('form')
  form.method = 'post'
  form.innerHTML = `<label>Tags<input name="tags" placeholder="Separate with commas"></label>
    <label>Annotation<textarea name="annotation"></textarea></label>
    <label><input name="dismissed" type="checkbox"> Dismissed</label>
    <div class="row"><label><input name="source" type="checkbox"> Select idea</label><button>Save edits</button></div>`
  const draft = drafts.get(item.id)
  const revision = draft?.revision ?? item.revision
  const tags = form.elements.namedItem('tags') as HTMLInputElement
  tags.value = draft?.tags ?? item.tags.join(', ')
  const annotation = form.querySelector('textarea') as HTMLTextAreaElement
  annotation.value = draft?.annotation ?? item.annotation
  const dismissed = form.elements.namedItem('dismissed') as HTMLInputElement
  dismissed.checked = draft?.dismissed ?? item.dismissed
  const source = form.elements.namedItem('source') as HTMLInputElement
  source.value = item.id
  source.checked = selected.has(item.id)
  form.oninput = (event) => {
    if (event.target === source) {
      if (source.checked) selected.add(item.id)
      else selected.delete(item.id)
      return
    }
    drafts.set(item.id, {
      revision,
      tags: tags.value,
      annotation: annotation.value,
      dismissed: dismissed.checked,
    })
  }
  submit(form, async (data) => {
    const submitted = drafts.get(item.id)
    await request(
      'captures/' + item.id,
      {
        revision,
        tags: String(data.get('tags'))
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        annotation: data.get('annotation'),
        dismissed: data.has('dismissed'),
      },
      'PATCH',
    )
    if (drafts.get(item.id) === submitted) drafts.delete(item.id)
    await refresh()
    report('Edits saved')
  })
  card.append(form)
  return card
}
let refreshVersion = 0
async function refresh() {
  const version = ++refreshVersion
  const query = new FormData(search)
  const params = new URLSearchParams({
    q: String(query.get('q')),
    dismissed: String(query.has('dismissed')),
  })
  const total = find('#total')
  const results = find('#results')
  total.textContent = 'Loading ideas…'
  results.replaceChildren()
  promote.hidden = true
  const [matches, board]: [{ count: number; items: Item[] }, Concept[]] = await Promise.all([
    request('search?' + params),
    request('board'),
  ]).catch((error) => {
    if (version === refreshVersion) total.textContent = 'Could not load ideas'
    throw error
  })
  if (version !== refreshVersion) return
  total.textContent = matches.count === 1 ? '1 idea' : matches.count + ' ideas'
  results.replaceChildren(...matches.items.map(renderItem))
  concepts = board
  destination.replaceChildren(
    new Option('New concept', ''),
    ...concepts.map((c) => new Option(c.title, c.id)),
  )
  title.disabled = false
  promote.hidden = !writable
}
destination.onchange = () => {
  title.disabled = !!destination.value
}
const back = find<HTMLButtonElement>('#back')
const boardTitle = find('#board h1')
const cards = find('#concepts')
let boardVersion = 0

function conceptCard(concept: Concept) {
  const card = document.createElement('article')
  card.className = 'panel'
  const link = document.createElement('a')
  link.textContent = concept.title
  link.href = '/?' + new URLSearchParams({ workspace, concept: concept.id })
  link.onclick = (event) => {
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return
    event.preventDefault()
    history.replaceState({ tab: 'board', returnTo: concept.id }, '')
    history.pushState({ fromBoard: true }, '', link.href)
    void run(() => tab('board', concept.id))
  }
  const heading = document.createElement('h2')
  heading.append(link)
  const count = concept.sources.length
  card.append(
    element('small', names[concept.classification]),
    heading,
    element('p', count === 1 ? '1 source' : count + ' sources'),
  )
  return card
}

async function showBoard(id: string | null, version: number) {
  back.hidden = id === null
  boardTitle.textContent = id === null ? 'Concepts' : 'Loading concept…'
  cards.replaceChildren()
  if (id !== null) back.focus()
  else cards.append(element('p', 'Loading concepts…'))
  const board: Concept[] | null = await request('board').catch(() => null)
  if (version !== boardVersion || sessionRequests.signal.aborted) return
  if (!board) {
    boardTitle.textContent = 'Could not load concepts'
    cards.replaceChildren(element('p', 'Check your connection and select Concepts to try again.'))
    return
  }
  if (id === null) {
    cards.replaceChildren(...board.map(conceptCard))
    const returnTo = history.state?.returnTo
    if (returnTo) {
      const index = board.findIndex((concept) => concept.id === returnTo)
      cards.children[index]?.querySelector('a')?.focus()
    }
    if (!board.length)
      cards.append(element('p', 'Promote ideas from the inbox to start a concept.'))
    return
  }
  const concept = board.find((c) => c.id === id)
  if (!concept) {
    boardTitle.textContent = 'This concept is unavailable.'
    return
  }
  boardTitle.textContent = concept.title
  cards.append(element('small', names[concept.classification]))
  for (const source of concept.sources) {
    const card = document.createElement('article')
    cards.append(card)
    void showSource(card, request('captures/' + encodeURIComponent(source)))
  }
}

async function tab(name: string, id: string | null = null) {
  report('')
  const version = ++boardVersion
  const url = new URL(location.href)
  if (
    id === null &&
    (url.searchParams.has('concept') || (history.state && history.state.tab !== name))
  ) {
    const returnTo = name === 'board' ? url.searchParams.get('concept') : null
    url.searchParams.delete('concept')
    history.replaceState({ tab: name, returnTo }, '', url)
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
    const active = button.dataset.tab === name
    button.toggleAttribute('aria-current', active)
    find('#' + button.dataset.tab).hidden = !active
  }
  if (name === 'board') return showBoard(id, version)
  cards.replaceChildren()
  boardTitle.textContent = 'Concepts'
  if (name === 'inbox') await refresh()
}
function restoreTab() {
  const id = new URL(location.href).searchParams.get('concept')
  if (id !== null || history.state?.tab === 'board') return tab('board', id)
  return tab(writable && history.state?.tab !== 'inbox' ? 'capture' : 'inbox')
}
function openTab(name: string) {
  if (name === 'board' && history.state?.fromBoard) history.back()
  else void run(() => tab(name))
}
back.onclick = () => openTab('board')
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
  button.onclick = () => openTab(String(button.dataset.tab))
}
submit(login, async (data) => {
  workspace = String(data.get('workspace'))
  const file = data.get('grant')
  if (!(file instanceof File) || file.size !== 43) throw new Error('Choose a login grant file')
  await changeSession(async () => {
    await request('login', { grant: await file.text() })
    remember(workspace)
  })
  sessionChanges.postMessage('login')
  location.replace('/?workspace=' + encodeURIComponent(workspace))
})
find('#switch').onclick = () => {
  signOut(workspace)
  if (!signedOut() && csrf) {
    void fetch(base() + 'logout', {
      method: 'POST',
      headers: { 'X-CSRF': csrf },
      keepalive: true,
    }).catch(() => {})
  }
  sessionChanges.postMessage('logout')
  resetSession()
}
function finishSignOut() {
  if (signedOut())
    void revokeOnReconnect().catch(() =>
      notice('Signed out locally. Reconnect to finish signing out on the server.'),
    )
}
window.addEventListener('online', finishSignOut)
window.addEventListener('pageshow', (event) => {
  if (event.persisted && signedOut()) resetSession()
})
submit(search, async () => {
  report('')
  await refresh()
})
const snapshotButton = find<HTMLButtonElement>('#snapshot')
const jobField = find<HTMLInputElement>('#job input')
const archiveStatus = find('#archive-status')
let snapshotRequest = crypto.randomUUID()
snapshotButton.onclick = () =>
  void run(async () => {
    snapshotButton.disabled = true
    try {
      const job = await request('snapshots', { requestId: snapshotRequest })
      snapshotRequest = crypto.randomUUID()
      jobField.value = job.id
      archiveStatus.textContent = 'Snapshot · ' + job.state
    } finally {
      snapshotButton.disabled = false
    }
  })
submit(find<HTMLFormElement>('#job'), async (data) => {
  archiveStatus.textContent = ''
  const job = await request('jobs/' + encodeURIComponent(String(data.get('job'))))
  archiveStatus.textContent =
    'Snapshot · ' +
    job.state +
    ' · Attempts ' +
    job.attempts +
    (job.sequence ? ' · Sequence ' + job.sequence : '')
  if (job.state === 'succeeded') await refresh()
})
let lastPromotion = '',
  requestId = ''
submit(promote, async (data) => {
  const sources = [...document.querySelectorAll<HTMLInputElement>('[name=source]:checked')].map(
    (s) => s.value,
  )
  if (!sources.length) throw new Error('Select at least one idea')
  const existing = concepts.find((c) => c.id === destination.value)
  const target = existing
    ? { conceptId: existing.id, revision: existing.revision }
    : { title: data.get('title') }
  const signature = JSON.stringify([sources, target])
  if (lastPromotion !== signature) requestId = crypto.randomUUID()
  lastPromotion = signature
  await request('promotions', { requestId, sources, target })
  for (const id of sources) selected.delete(id)
  lastPromotion = ''
  promote.reset()
  await tab('board')
  report('Promoted to concept')
})
const formats: Record<string, Capture['files'][number]['format']> = {
  txt: 'text',
  md: 'text',
  jpg: 'jpeg',
  jpeg: 'jpeg',
  png: 'png',
  pdf: 'pdf',
  mp3: 'mp3',
  wav: 'wav',
  webm: 'webm',
  mp4: 'mp4',
  m4a: 'mp4',
  ogg: 'ogg',
  oga: 'ogg',
}
let captureId = crypto.randomUUID()
let recording: ReturnType<typeof recorder>
let keepPending = false
let expires = 0
let expiryTimer = 0
function expired() {
  if (!expires || Date.now() < expires) return false
  capture.reset()
  notice('Share expired. ' + fallback)
  return true
}
document.addEventListener('visibilitychange', expired)
window.addEventListener('pagehide', () => {
  if (expires) {
    expires = 0
    capture.reset()
  }
})
capture.onreset = () => {
  recording.reset(keepPending)
  keepPending = false
  find('#recorder').hidden = false
  captureId = crypto.randomUUID()
  if (expires && new URL(location.href).searchParams.has('share'))
    history.replaceState(history.state, '', '/?workspace=' + encodeURIComponent(workspace))
  clearTimeout(expiryTimer)
  expires = 0
  find('#heading').textContent = 'Save an idea'
  find('#review').hidden = true
  find('#review').textContent = ''
  find('#save').textContent = 'Save to inbox'
  report('')
}

function bounded(files: File[]) {
  return (
    files.length <= 4 &&
    files.every((f) => f instanceof File && f.size <= 64 * 1024 ** 2) &&
    files.reduce((n, f) => n + f.size, 0) <= 128 * 1024 ** 2
  )
}
async function showShare(id: string) {
  history.replaceState(null, '', '/?share=lost&workspace=' + encodeURIComponent(workspace))
  const share = await takeShare(id)
  if (!share || !writable || !bounded(share.files)) {
    notice(fallback)
    return
  }
  expires = share.expires
  if (expired()) return
  expiryTimer = window.setTimeout(expired, expires - Date.now())
  find('#recorder').hidden = true
  try {
    review(capture, share)
  } catch {
    capture.reset()
    notice(fallback)
    return
  }
  find('#heading').textContent = 'Review share'
  find('#review').hidden = false
  find('#review').textContent =
    'Check ' +
    workspace +
    ' · ' +
    profile.actor +
    ' and choose a class. Expires in 15 minutes or on reload. ' +
    share.files.map((f) => f.name + ' · ' + f.size + ' bytes').join(', ')
  find('#save').textContent = 'Confirm share'
}
submit(capture, async (data) => {
  if (expired()) return
  const id = captureId
  const files = data.getAll('files').filter((f): f is File => f instanceof File && !!f.name)
  const original = recording.file()
  if (original) files.unshift(original)
  if (!bounded(files)) throw new Error('File limit exceeded')
  const stage = staging.enabled() && data.get('classification') === 'synthetic'
  if (!navigator.onLine && !stage)
    throw new Error('Reconnect or enable synthetic storage before going offline.')
  const info = []
  for (const file of files) {
    const format = formats[file.name.split('.').pop()?.toLowerCase() ?? '']
    if (!format) throw new Error('Unsupported file. Use Upload with a supported extension.')
    info.push({ length: file.size, format, digest: await digest(file) })
  }
  const parsed = schema.safeParse({
    captureId: id,
    title: data.get('title'),
    text: data.get('text'),
    url: data.get('url'),
    classification: data.get('classification'),
    files: info,
    trim: recording.edit(),
  })
  if (!parsed.success || !profile.classes.includes(parsed.data.classification))
    throw new Error('Check content, file sizes and classification.')
  if (id !== captureId || expired()) return
  if (stage) {
    const row = await staging.pending.put({ input: parsed.data, files, state: 'pending' })
    keepPending = true
    capture.reset()
    report('Pending · saved on device')
    await staging.draw()
    if (navigator.onLine) await staging.sync(row)
    return
  }
  const payload = new FormData()
  for (const file of files) payload.append('file', file, 'original')
  payload.append('metadata', JSON.stringify(parsed.data))
  report('Syncing…')
  const result = receipt.parse(await request('captures', payload))
  capture.reset()
  report('Received · ' + result.id)
})
async function start() {
  if (signedOut() || !workspace || !/^[a-zA-Z0-9_-]{1,80}$/.test(workspace)) {
    finishSignOut()
    if (shareId) {
      void takeShare(shareId)
      notice(fallback)
    }
    return
  }
  if (!navigator.onLine) {
    const saved = offlineProfile(workspace)
    if (!saved) {
      notice('Reconnect to sign in. ' + fallback)
      return
    }
    offlineSession = true
    profile = saved
  } else {
    try {
      const current = await request('profile')
      csrf = current.csrf
      const { actor, role, classes, expires } = current
      profile = { workspace, actor, role, classes, expires }
    } catch (e) {
      forgetTab()
      if (shareId) {
        void takeShare(shareId)
        notice(fallback)
      }
      throw e
    }
  }
  if (signedOut() || sessionRequests.signal.aborted) return
  window.setTimeout(resetSession, Math.max(0, profile.expires - Date.now()))
  writable = ['owner', 'editor'].includes(profile.role)
  find('#identity').textContent = workspace + ' · ' + profile.actor + ' (' + profile.role + ')'
  find<HTMLSelectElement>('#capture select').replaceChildren(
    new Option('Choose a class', ''),
    ...profile.classes.map((c: Class) => new Option(names[c], c)),
  )
  login.hidden = true
  find('#studio').hidden = false
  find('[data-tab=capture]').hidden = !writable
  snapshotButton.hidden = !writable
  staging = setupOffline(profile, request, report)
  recording = recorder(staging, () => captureId)
  window.addEventListener('popstate', () => void run(restoreTab))
  if (!shareId && (params.has('concept') || history.state?.returnTo)) return restoreTab()
  await tab(writable ? 'capture' : 'inbox')
  if (shareId) {
    capture.inert = true
    try {
      await showShare(shareId)
    } finally {
      capture.inert = false
    }
  }
}
void run(start)
