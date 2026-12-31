import { find } from './dom.ts'
import { eligible, queue, type Profile, type RequestStudio, type Row } from './queue.ts'

const binding = 'studio-offline'
const current = 'studio-workspace'
const barrier = 'studio-signout'
const revoked = ':revoked'
export function signedOut() {
  try {
    return localStorage.getItem(barrier)
  } catch {
    return null
  }
}
export function forgetTab() {
  try {
    sessionStorage.removeItem(binding)
  } catch {
    /* Storage may be disabled. */
  }
}
export function signOut(workspace: string) {
  try {
    localStorage.removeItem(current)
    localStorage.setItem(barrier, workspace)
  } catch {
    /* Online intake still works with browser storage disabled. */
  }
}
// Serialize session changes across tabs so a delayed logout cannot revoke a new login.
export function changeSession(work: () => Promise<void>) {
  return navigator.locks ? navigator.locks.request('studio-session', work) : work()
}
export function revokeOnReconnect() {
  return changeSession(async () => {
    const w = signedOut()
    if (!w || w === revoked || !navigator.onLine) return
    const path = '/v1/workspaces/' + encodeURIComponent(w) + '/'
    const response = await fetch(path + 'profile')
    if (response.ok) {
      const { csrf } = await response.json()
      if (signedOut() !== w) return
      const result = await fetch(path + 'logout', { method: 'POST', headers: { 'X-CSRF': csrf } })
      if (!result.ok && result.status !== 401) return
    } else if (response.status !== 401) return
    if (signedOut() === w) localStorage.setItem(barrier, revoked)
  })
}
export function lastWorkspace() {
  try {
    return localStorage.getItem(current)
  } catch {
    return null
  }
}
export function remember(workspace: string) {
  try {
    sessionStorage.removeItem(binding)
    localStorage.setItem(current, workspace)
    localStorage.removeItem(barrier)
  } catch {
    /* Storage is optional for online intake. */
  }
}
export function offlineProfile(workspace: string): Profile | null {
  try {
    const value = sessionStorage.getItem(binding)
    if (!value || lastWorkspace() !== workspace) return null
    const p: Profile = JSON.parse(value)
    return p.workspace === workspace && eligible(p) ? p : null
  } catch {
    return null
  }
}

export function setupOffline(
  profile: Profile,
  request: RequestStudio,
  report: (message: string, error?: boolean) => void,
) {
  const panel = find<HTMLElement>('#offline')
  const toggle = find<HTMLInputElement>('#opt-in')
  const storage = find<HTMLElement>('#storage')
  const list = find<HTMLElement>('#pending')
  const pending = queue(profile, request)
  const busy = new Set<string>()
  const messages = new Map<string, string>()
  function warn() {
    storage.textContent = 'Storage unavailable or full. Use online upload.'
  }
  async function draw() {
    try {
      const rows = await pending.list()
      list.replaceChildren(
        ...rows.map((row) => {
          const card = document.createElement('article')
          card.className = 'panel'
          const name = document.createElement('strong')
          name.textContent =
            row.input.title || row.files[0]?.name || row.input.text || row.input.url || 'Recording'
          const status = document.createElement('p')
          const incomplete = row.state === 'incomplete'
          status.textContent =
            messages.get(row.id) ??
            (incomplete
              ? 'Incomplete · recording interrupted'
              : row.state === 'draft'
                ? 'Recording · download to finish via Upload'
                : 'Pending · saved on device')
          const actions = document.createElement('div')
          actions.className = 'row'
          function action(label: string, run: () => Promise<void>) {
            const button = document.createElement('button')
            button.textContent = label
            button.disabled = busy.has(row.id)
            button.onclick = () => void run()
            actions.append(button)
          }
          if (row.state === 'pending') action('Retry', () => sync(row))
          else
            action('Download recording', async () => {
              try {
                const file = await pending.recording(row)
                const a = document.createElement('a')
                a.download = file.name
                a.href = URL.createObjectURL(file)
                a.click()
                setTimeout(() => URL.revokeObjectURL(a.href), 1000)
              } catch {
                warn()
              }
            })
          action('Discard local copy', async () => {
            try {
              await pending.remove(row)
              await draw()
            } catch {
              warn()
            }
          })
          card.append(name, status, actions)
          return card
        }),
      )
    } catch {
      warn()
    }
  }
  async function sync(row: Row) {
    if (busy.has(row.id)) return
    busy.add(row.id)
    messages.set(row.id, 'Syncing…')
    report('Syncing…')
    await draw()
    try {
      const receipt = await pending.replay(row)
      messages.delete(row.id)
      report('Received · ' + receipt.id)
    } catch (e) {
      const message = 'Failed · ' + (e instanceof Error ? e.message : 'Retry when connected')
      messages.set(row.id, message)
      report(message, true)
    } finally {
      busy.delete(row.id)
      await draw()
    }
  }
  if (eligible(profile)) {
    panel.hidden = false
    find('#owner').textContent = profile.actor + ' in ' + profile.workspace
    toggle.checked = offlineProfile(profile.workspace)?.actor === profile.actor
    if (!toggle.checked) forgetTab()
    storage.textContent =
      '128 MiB per browser profile. The browser may evict pending items. Keep this tab open for offline reload.'
    toggle.onchange = () => {
      try {
        if (toggle.checked) {
          if (!eligible(profile) || lastWorkspace() !== profile.workspace) throw new Error()
          sessionStorage.setItem(binding, JSON.stringify({ ...profile, classes: ['synthetic'] }))
        } else sessionStorage.removeItem(binding)
      } catch {
        toggle.checked = false
        warn()
      }
    }
    void draw()
    void navigator.storage
      ?.estimate()
      .then(({ quota, usage }) => {
        if (quota !== undefined && usage !== undefined && quota - usage < 128 * 1024 ** 2)
          storage.textContent =
            'Low storage. Pending items may be evicted. Retry or discard before recording.'
      })
      .catch(warn)
  }
  return { pending, draw, sync, enabled: () => toggle.checked && eligible(profile) }
}
