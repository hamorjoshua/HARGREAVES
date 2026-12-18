const glyphs: Record<string, string> = {
  undo: 'icons-tools-undo',
  restart: 'icons-tools-restart',
  help: 'icons-tools-help',
  settings: 'icons-tools-settings',
  close: 'icons-tools-close',
  hand: 'spool-slack',
  cw: 'dir-cw',
  ccw: 'dir-ccw',
  round: 'spool-slack',
  eye: 'icons-tools-help',
  check: 'tick',
  Draw: 'icons-gate-draw',
  Peg: 'icons-gate-peg',
  Pull: 'icons-gate-pull',
  Slack: 'icons-gate-slack',
}
export function art(id: string) {
  return './art/' + id + '.webp'
}
export function picture(id: string, width: number, cls = '', alt = '') {
  return `<img class="illustration ${cls}" src="${art(id)}" alt="${alt}" width="${width}" height="${width}" draggable="false" />`
}
export function icon(key: string, size = 24, variant = '') {
  return picture((glyphs[key] ?? 'emblem') + variant, size, 'stamp')
}
export function sprite(id: string, size: number, x = 0, y = 0, height = size, extra = '') {
  return `<image href="${art(id)}" x="${x - size / 2}" y="${y - height / 2}" width="${size}" height="${height}" ${extra}/>`
}
export function mark(name: string, size: number, x = 0, y = 0, variant = '') {
  return sprite(glyphs[name]! + variant, size, x, y)
}
export type Point = { x: number; y: number }
export const radial = (angle: number, r: number) => ({
  x: r * Math.sin((angle * Math.PI) / 180),
  y: -r * Math.cos((angle * Math.PI) / 180),
})
export const scale = (p: Point, r: number) => ({ x: p.x * r, y: -p.y * r })
export const xy = (p: Point) => p.x + ',' + p.y
export const group = (p: Point, body: string, extra = '') =>
  `<g transform="translate(${xy(p)})" ${extra}>${body}</g>`
export const each = (n: number, fn: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => fn(i)).join('')
export const svg = (body: string) =>
  `<svg id="field" viewBox="-320 -320 640 640" aria-label="Game board">${body}</svg>`
export function target(p: Point, key: string, label: string, body: string, r = 24) {
  // Recompute on resize so the transparent target stays at least 44 CSS pixels across.
  const hit = Math.max(
    r,
    (22.5 * 640) / (document.getElementById('board')!.getBoundingClientRect().width || 320),
  )
  return group(
    p,
    body + (key ? `<circle r="${hit}" fill="transparent" class="hit"/>` : ''),
    key ? `data-key="${key}" aria-label="${label}" role="button" tabindex="0" class="target"` : '',
  )
}
export const actionKey = (words: string[]) =>
  `<div class="legend">${words.map((word, i) => `<button data-key="info-${i}" aria-label="About ${word}">${icon(word, 46)}${word}</button>`).join('')}</div>`
export const btn = (key: string, title: string, cls = '') =>
  `<button class="${cls}" data-key="${key}">${title}</button>`
export const stat = (label: string, value: number | string, total?: string | number, detail = '') =>
  `<div><span class="label">${label}</span><strong>${value}</strong>${total != null ? `<small> / ${total}</small>` : ''}${detail}</div>`
export const stats = (...items: string[]) => '<div class="stats">' + items.join('') + '</div>'
export const prompt = (title: string, message: string, buttons = '', glyph = 'hand') =>
  `<div class="prompt"><div class="message">${icon(glyph, 48)}<div><h3>${title}</h3><p>${message}</p></div></div>${buttons ? `<div class="choices">${buttons}</div>` : ''}</div>`
