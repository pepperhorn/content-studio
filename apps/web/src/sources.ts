import type { Item } from '../../../packages/contracts/domain.ts'
import { element } from './dom.ts'

function reference(text: string) {
  if (!/^https?:\/\//i.test(text) || !URL.canParse(text)) return text
  const link = document.createElement('a')
  link.href = text
  link.textContent = text
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  return link
}

function note(text: string) {
  const paragraph = document.createElement('p')
  let offset = 0
  for (const match of text.matchAll(/\bhttps?:\/\/[^\s<>"']+/gi)) {
    let url = match[0].replace(/[.,;:!?]+$/, '')
    if (text[match.index - 1] === '(' && url.endsWith(')')) url = url.slice(0, -1)
    paragraph.append(text.slice(offset, match.index), reference(url))
    offset = match.index + url.length
  }
  paragraph.append(text.slice(offset))
  return paragraph
}

export async function showSource(card: HTMLElement, load: Promise<Item>) {
  card.className = 'panel'
  card.textContent = 'Loading source…'
  const item = await load.catch(() => null)
  if (!item) {
    card.textContent = 'This source is unavailable.'
    return
  }
  card.replaceChildren(element('h2', item.title || 'Untitled'))
  if (item.text) card.append(note(item.text))
  if (item.url) card.append(element('small', 'Reference URL'), reference(item.url))
}
