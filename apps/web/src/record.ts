import { MiB, trim } from '../../../packages/contracts/domain.ts'
import { find } from './dom.ts'
import type { Row } from './queue.ts'
import type { setupOffline } from './offline.ts'

export function recordingLimit(bytes: number, incoming: number) {
  const next = bytes + incoming
  return { accept: next <= 64 * MiB, stop: next >= 62 * MiB }
}

export function recorder(staging: ReturnType<typeof setupOffline>, captureId: () => string) {
  const start = find<HTMLButtonElement>('#record')
  const pause = find<HTMLButtonElement>('#pause')
  const stop = find<HTMLButtonElement>('#stop')
  const audio = find<HTMLAudioElement>('#audio')
  const player = find('#player')
  const label = find('#recording')
  const from = find<HTMLInputElement>('#from')
  const to = find<HTMLInputElement>('#to')
  const save = find<HTMLButtonElement>('#save')
  const classification = find<HTMLSelectElement>('[name=classification]')
  const optIn = find<HTMLInputElement>('#opt-in')
  let active: MediaRecorder | undefined
  let original: File | undefined
  let checkpoint: Row | undefined
  let writing = Promise.resolve()
  let end: number | undefined

  function controls(recording: boolean) {
    start.hidden = recording || !!original
    pause.hidden = stop.hidden = !recording
    save.disabled = recording
    classification.inert = optIn.disabled = recording || !!original
    player.hidden = !original
  }
  function release() {
    for (const track of active?.stream.getTracks() ?? []) track.stop()
    active = undefined
  }
  async function begin() {
    const synthetic = classification.value === 'synthetic' && staging.enabled()
    if (!classification.value || (!navigator.onLine && !synthetic)) {
      label.textContent = 'Choose a class first. Offline recording needs synthetic storage.'
      return
    }
    const id = captureId()
    const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((type) =>
      MediaRecorder.isTypeSupported(type),
    )
    if (!mime) throw new Error('No recorder')
    start.disabled = save.disabled = classification.inert = optIn.disabled = true
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (id !== captureId()) {
      for (const track of stream.getTracks()) track.stop()
      return
    }
    let device: MediaRecorder
    try {
      device = new MediaRecorder(stream, { mimeType: mime })
    } catch (error) {
      for (const track of stream.getTracks()) track.stop()
      throw error
    }
    active = device
    const name = 'memo.' + mime.split(/[;/]/)[1]
    const parts: Blob[] = []
    let size = 0,
      limited = false,
      dropped = false,
      failed = false
    const file = () => new File(parts, name, { type: mime })
    function persist(data?: Blob) {
      if (!synthetic) return
      const total = size
      const slice = data
        ? { file: new File([data], name, { type: mime }), sequence: parts.length - 1, total }
        : undefined
      writing = writing
        .then(async () => {
          if (id !== captureId() || device !== active) return
          const saved = await staging.pending.put(
            {
              input: {
                captureId: id,
                classification: 'synthetic',
                title: '',
                text: '',
                url: '',
                files: [],
              },
              files: slice ? [] : [file()],
              state: slice ? 'incomplete' : 'draft',
            },
            slice,
          )
          if (id !== captureId()) await staging.pending.remove(saved)
          else if (active === device) {
            checkpoint = saved
            find('#checkpoint').textContent = total + ' bytes saved locally'
          }
        })
        .catch(() => {
          find('#storage').textContent =
            'Recording storage unavailable. Keep this tab open and download the original.'
          if (device.state !== 'inactive') device.stop()
        })
    }
    device.ondataavailable = (event) => {
      if (active !== device || !event.data.size || dropped) return
      const limit = recordingLimit(size, event.data.size)
      if (limit.accept) {
        size += event.data.size
        parts.push(event.data)
        persist(event.data)
      }
      if (!limit.accept) dropped = true
      if (limit.stop) {
        limited = true
        if (device.state !== 'inactive') device.stop()
      }
    }
    device.onerror = () => {
      failed = true
    }
    device.onstop = async () => {
      if (active !== device) return
      if (size && !failed) persist()
      await writing
      if (active !== device) return
      release()
      if (!size || failed) {
        label.textContent = 'Incomplete recording. Discard and try Upload.'
        pause.hidden = stop.hidden = true
        return
      }
      original = file()
      audio.src = URL.createObjectURL(original)
      const download = find<HTMLAnchorElement>('#download')
      download.href = audio.src
      download.download = name
      label.textContent =
        (limited ? 'File limit reached. Saved portion' : 'Recorded') + ' · ' + size + ' bytes'
      controls(false)
    }
    device.start(1000)
    controls(true)
    label.textContent = 'Recording…'
  }
  start.onclick = () =>
    void begin().catch(() => {
      release()
      controls(false)
      start.disabled = false
      label.textContent = 'Microphone unavailable. Allow access or use Upload.'
    })
  pause.onclick = () => {
    if (active?.state === 'recording') {
      active.pause()
      pause.textContent = 'Resume'
      label.textContent = 'Paused'
    } else if (active?.state === 'paused') {
      active.resume()
      pause.textContent = 'Pause'
      label.textContent = 'Recording…'
    }
  }
  stop.onclick = () => {
    if (active && active.state !== 'inactive') active.stop()
  }
  function edit() {
    if (!original || (!from.value && !to.value)) return
    const result = trim.safeParse({ start: from.valueAsNumber, end: to.valueAsNumber })
    if (!result.success || result.data.end > audio.duration)
      throw new Error('Choose a valid start and end in seconds.')
    return result.data
  }
  find('#preview').onclick = async () => {
    try {
      const range = edit()
      audio.currentTime = range?.start ?? 0
      end = range?.end
      await audio.play()
    } catch {
      label.textContent = 'Check the playback range and try again.'
    }
  }
  audio.ontimeupdate = () => {
    if (end !== undefined && audio.currentTime >= end) {
      audio.pause()
      end = undefined
    }
  }
  window.addEventListener('pagehide', release)
  return {
    file: () => original,
    edit,
    reset(keep: boolean) {
      release()
      original = undefined
      if (checkpoint && !keep) {
        const row = checkpoint
        void writing
          .then(() => staging.pending.remove(row))
          .then(staging.draw)
          .catch(() => {
            find('#storage').textContent = 'Could not remove the local recording.'
          })
      }
      checkpoint = undefined
      audio.pause()
      if (audio.src) URL.revokeObjectURL(audio.src)
      audio.removeAttribute('src')
      end = undefined
      label.textContent = ''
      find('#checkpoint').textContent = ''
      pause.textContent = 'Pause'
      start.disabled = false
      controls(false)
    },
  }
}
