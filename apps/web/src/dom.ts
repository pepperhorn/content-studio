export const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector) as T

export function element(tag: string, text: string) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
