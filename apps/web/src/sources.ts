import type { Item } from '../../../packages/contracts/domain.ts'
import { element } from './dom.ts'

const http = /^https?:\/\//i

function reference(text: string) {
  if (!http.test(text) || !URL.canParse(text)) return text
  const link = document.createElement('a')
  link.href = text
  link.textContent = text
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  return link
}

function noteUrl(text: string, start: number) {
  const closing: string[] = []
  let end = start
  for (; end < text.length; end++) {
    const char = text[end]
    if (/[\s<>"'“”‘’«»|]/.test(char)) break
    if ((char === ',' || char === ';') && http.test(text.slice(end + 1))) break
    if (char === '(') closing.push(')')
    else if (char === '[') closing.push(']')
    else if (char === '{') closing.push('}')
    else if (')]}'.includes(char) && closing.pop() !== char) break
  }
  return text.slice(start, end).replace(/[.,;:!?…]+$/, '')
}

function note(text: string) {
  const paragraph = document.createElement('p')
  let offset = 0
  for (const match of text.matchAll(/\bhttps?:\/\//gi)) {
    if (match.index < offset) continue
    const url = noteUrl(text, match.index)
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
