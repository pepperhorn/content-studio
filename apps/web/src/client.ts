import type { Concept, Item, Receipt, Class } from '../../../packages/contracts/domain.ts'

const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector) as T
const login = find<HTMLFormElement>('#login')
const capture = find<HTMLFormElement>('#capture')
const search = find<HTMLFormElement>('#search')
const promote = find<HTMLFormElement>('#promote')
const destination = find<HTMLSelectElement>('#promote select')
const title = find<HTMLInputElement>('#promote input')
const status = find('output')
const names = { synthetic: 'Synthetic', cloud: 'Cloud eligible', local: 'Local only' }
let workspace = new URL(location.href).searchParams.get('workspace') ?? ''
let csrf = '',
  writable = false
let concepts: Concept[] = []

// One document holds one authenticated workspace. Never persist inbox drafts.
const drafts = new Map<
  string,
  { revision: number; tags: string; annotation: string; dismissed: boolean }
>()
const selected = new Set<string>()
const sessionChanges = new BroadcastChannel('studio-session')
function resetSession() {
  find('#studio').hidden = true
  drafts.clear()
  selected.clear()
  csrf = ''
  location.replace('/')
}
sessionChanges.onmessage = () => {
  if (csrf) resetSession()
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
  const headers = new Headers()
  if (path === 'login') headers.set('X-Studio', 'login')
  else if (csrf) headers.set('X-CSRF', csrf)
  if (body && !(body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const response = await fetch(base() + path, {
    method,
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) {
    if (response.status === 401 && csrf) resetSession()
    throw new Error(result.error)
  }
  return result
}
function element(tag: string, text: string) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function renderItem(item: Item) {
  const card = document.createElement('article')
  card.className = 'panel'
  card.append(
    element('small', names[item.classification] + ' · ' + item.actor),
    element('h2', item.title || 'Untitled'),
    element('p', item.text),
    element('p', item.url),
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
async function tab(name: string) {
  report('')
  if (name === 'inbox') await refresh()
  if (name === 'board') {
    concepts = await request('board')
    find('#concepts').replaceChildren(
      ...concepts.map((c) => {
        const card = document.createElement('article')
        card.className = 'panel'
        card.append(
          element('small', names[c.classification]),
          element('h2', c.title),
          element('p', 'Source IDs · ' + c.sources.join(', ')),
        )
        return card
      }),
    )
    if (!concepts.length)
      find('#concepts').append(element('p', 'Promote ideas from the inbox to start a concept.'))
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
    const active = button.dataset.tab === name
    button.toggleAttribute('aria-current', active)
    find('#' + button.dataset.tab).hidden = !active
  }
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
  button.onclick = () => void run(() => tab(String(button.dataset.tab)))
}
submit(login, async (data) => {
  workspace = String(data.get('workspace'))
  const file = data.get('grant')
  if (!(file instanceof File) || file.size !== 43) throw new Error('Choose a login grant file')
  await request('login', { grant: await file.text() })
  sessionChanges.postMessage('login')
  location.replace('/?workspace=' + encodeURIComponent(workspace))
})
find('#switch').onclick = () =>
  void run(async () => {
    await request('logout', {})
    sessionChanges.postMessage('logout')
    resetSession()
  })
submit(search, async () => {
  report('')
  await refresh()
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
const formats: Record<string, string> = {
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
capture.onreset = () => {
  captureId = crypto.randomUUID()
  report('')
}
submit(capture, async (data) => {
  const files = data.getAll('files').filter((f): f is File => f instanceof File && !!f.name)
  if (
    files.length > 4 ||
    files.some((f) => f.size > 64 * 1024 ** 2) ||
    files.reduce((n, f) => n + f.size, 0) > 128 * 1024 ** 2
  )
    throw new Error('File limit exceeded')
  const payload = new FormData()
  const info = []
  report('Syncing…')
  for (const file of files) {
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    info.push({
      length: file.size,
      format: formats[file.name.split('.').pop()?.toLowerCase() ?? ''],
      digest: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''),
    })
    payload.append('file', file, 'original')
  }
  payload.append(
    'metadata',
    JSON.stringify({
      captureId,
      title: data.get('title'),
      text: data.get('text'),
      url: data.get('url'),
      classification: data.get('classification'),
      files: info,
    }),
  )
  const result: Receipt = await request('captures', payload)
  capture.reset()
  report('Received · ' + result.id)
})
if (workspace && /^[a-zA-Z0-9_-]{1,80}$/.test(workspace))
  void run(async () => {
    const profile = await request('profile')
    csrf = profile.csrf
    writable = ['owner', 'editor'].includes(profile.role)
    find('#identity').textContent = workspace + ' · ' + profile.actor + ' (' + profile.role + ')'
    find<HTMLSelectElement>('#capture select').replaceChildren(
      new Option('Choose a class', ''),
      ...profile.classes.map((c: Class) => new Option(names[c], c)),
    )
    login.hidden = true
    find('#studio').hidden = false
    find('[data-tab=capture]').hidden = !writable
    await tab(writable ? 'capture' : 'inbox')
  })
