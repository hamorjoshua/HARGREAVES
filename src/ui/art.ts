export const ink = '#192e35',
  paper = '#f8f6ee',
  white = '#fffef8',
  gold = '#ffca50',
  mint = '#50c6af',
  violet = '#ae9aeb',
  danger = '#e1553d'
export const colors = [gold, mint, violet]
const glyphs: Record<string, string> = {
  Harvest:
    '<path d="M2 12h20c-.6 5-4 8-10 8S2.6 17 2 12ZM12 12V8C9 9 6 7 6 4c3 0 6 1 6 4 0-4 2.5-6 6-6 0 3-2 6-6 6M9 21h6"/>',
  Set: '<path d="M3 15v5h18v-5M12 2v13m-5-5 5 5 5-5"/>',
  Lift: '<path d="M3 15v5h18v-5M12 16V3M7 8l5-5 5 5"/>',
  Shift: '<path d="M3 8h18l-5-5m5 13H3l5 5"/>',
  Peg: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8m-4-4v8"/>',
  Pull: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  Draw: '<path d="m12 2 3.1 6.4 7 .9-5 5 .9 7-6-3.2-6 3.2.9-7-5-5 7-.9Z"/>',
  Slack: '<path d="M2 12c3-14 7-10 10 0s7 14 10 0"/>',
  Build: '<path d="M3 12h18v8H3zM12 12v8M7 12V5h10v7"/>',
  Clear: '<path d="m2 14 11-11 8 8-10 10H9zM7 9l8 8m-4 4h11"/>',
  Deliver: '<path d="m2 7 10-5 10 5v10l-10 5-10-5ZM2 7l10 5 10-5m-10 5v10M7 4.5l10 5V13"/>',
  help: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  settings:
    '<path d="m10 2-.7 2.5-2 1.2-2.6-.6-2 3.5 1.8 2v2.8l-1.8 2 2 3.5 2.6-.6 2 1.2L10 22h4l.7-2.5 2-1.2 2.6.6 2-3.5-1.8-2v-2.8l1.8-2-2-3.5-2.6.6-2-1.2L14 2Z"/><circle cx="12" cy="12" r="3.5"/>',
  undo: '<path d="m8 4-6 6 6 6M3 10h12q6 0 6 6v3"/>',
  restart: '<path d="M4 9a8.5 8.5 0 1 1-.25 5M3.5 3v6H10"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  hand: '<path d="M9 12V5a1.75 1.75 0 0 1 3.5 0v5-1a1.65 1.65 0 0 1 3.3 0v1.5a1.55 1.55 0 0 1 3.1.1V12a1.5 1.5 0 0 1 3 .2v3.3q0 4-3 6.5H10l-7-7c-1.5-2 .5-4 2.5-2.5L9 15zM4 5H2m3-4 1 1m-1 6-2 1"/>',
  round: '<path d="M5 6a9 9 0 0 1 15 2l1 3m0-6v6h-6M19 18a9 9 0 0 1-15-2l-1-3m0 6v-6h6"/>',
  strain: '<path d="M12 3 2 21h20ZM12 10v4m0 3v.2"/>',
  tilt: '<path d="M2 14 22 6M12 13l-4 7h8Z"/>',
  right: '<path d="M3 12h18m-7-7 7 7-7 7"/>',
  cw: '<path d="M21 11a9 9 0 1 0-3 8M21 4v7h-7"/>',
  ccw: '<path d="M3 11a9 9 0 1 1 3 8M3 4v7h7"/>',
  cloud: '<path d="M7 19a5 5 0 1 1 0-10 6 6 0 0 1 12 2 4 4 0 1 1 0 8Z"/>',
  rider: '<circle cx="12" cy="7" r="4"/><path d="M4 21c0-12 16-12 16 0Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  low: '<path d="M2 5l10 14L22 5Z" fill="' + gold + '"/>',
  eye: '<path d="M2 12Q12 -3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
}
export function icon(name: string, size = 20, x = 0, y = 0) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" x="${x}" y="${y}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]}</svg>`
}
export function mark(name: string, size: number, x = 0, y = 0) {
  return icon(name, size, x - size / 2, y - size / 2)
}
export const piece = (k: number, size = [14, 19, 24][k - 1]) =>
  `<i class="piece" style="width:${size}px;background:${colors[k - 1]}"></i>`
export type Point = { x: number; y: number }
export const radial = (angle: number, r: number) => ({
  x: r * Math.sin((angle * Math.PI) / 180),
  y: -r * Math.cos((angle * Math.PI) / 180),
})
export const scale = (p: Point, r: number) => ({ x: p.x * r, y: -p.y * r })
export const xy = (p: Point) => p.x + ',' + p.y
export const group = (p: Point, body: string, extra = '') =>
  `<g transform="translate(${xy(p)})" ${extra}>${body}</g>`
export const disc = (
  r: number,
  fill = 'none',
  stroke = 'none',
  width = 2,
  x = 0,
  y = 0,
  extra = '',
) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" ${extra}/>`
export const line = (a: Point, b: Point, color = ink, width = 2, extra = '') =>
  `<path d="M${xy(a)} L${xy(b)}" stroke="${color}" stroke-width="${width}" ${extra}/>`
export const each = (n: number, fn: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => fn(i)).join('')
export const ticks = (
  n: number,
  outer: number,
  short: number,
  long: number,
  major = 5,
  color = ink,
) =>
  each(
    n,
    (i) =>
      `<path transform="rotate(${(360 * i) / n})" d="M0 -${outer}v${i % major ? short : long}" stroke="${color}" stroke-width="${i % major ? 1.25 : 2}"/>`,
  )
export const svg = (body: string) =>
  `<svg id="field" viewBox="-320 -320 640 640" aria-label="Game board">${body}</svg>`
export function target(p: Point, key: string, label: string, body: string, r = 24) {
  const hit = Math.max(
    r,
    (22.5 * 640) / (document.getElementById('board')!.getBoundingClientRect().width || 320),
  )
  return group(
    p,
    body + (key ? disc(hit, 'transparent', 'none', 0, 0, 0, 'class="hit"') : ''),
    key ? `data-key="${key}" aria-label="${label}" role="button" tabindex="0" class="target"` : '',
  )
}

export const actionKey = (words: string[]) =>
  `<div class="legend">${words.map((word, i) => `<button data-key="info-${i}">${icon(word, 23)}${word}</button>`).join('')}</div>`
export const btn = (key: string, title: string, cls = '') =>
  `<button class="${cls}" data-key="${key}">${title}</button>`
export const stat = (label: string, value: number | string, total?: string | number, glyph = '') =>
  `<div><span class="label">${glyph ? icon(glyph, 17) : ''}${label}</span><strong>${value}</strong>${total != null ? `<small> / ${total}</small>` : ''}</div>`
export const stats = (...items: string[]) => '<div class="stats">' + items.join('') + '</div>'
export const prompt = (title: string, message: string, buttons = '', glyph = 'hand') =>
  `<div class="prompt"><div class="message"><span>${icon(glyph, 24)}</span><div><h3>${title}</h3><p>${message}</p></div></div>${buttons ? `<div class="choices">${buttons}</div>` : ''}</div>`
