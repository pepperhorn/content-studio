export const fallback = 'Sign in and share again, or use Paste or Upload.'
type Share = { title: string; text: string; url: string; files: File[]; expires: number }
export async function takeShare(id: string): Promise<Share | null> {
  const worker = navigator.serviceWorker?.controller
  if (!worker) return null
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    const timer = setTimeout(() => {
      port1.close()
      resolve(null)
    }, 3000)
    port1.onmessage = (event) => {
      clearTimeout(timer)
      port1.close()
      resolve(event.data)
    }
    worker.postMessage({ share: id }, [port2])
  })
}

export function review(form: HTMLFormElement, share: Share) {
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement
  field('title').value = share.title
  field('text').value = share.text
  field('url').value =
    share.url || (share.text + ' ' + share.title).match(/https?:\/\/[^\s]+/i)?.[0] || ''
  const files = new DataTransfer()
  for (const file of share.files) files.items.add(file)
  field('files').files = files.files
}
