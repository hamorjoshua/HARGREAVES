// Interface symbols share a line weight. The illustrated pieces stay on the board and in the key.
const paths: Record<string, string> = {
  undo: 'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12h-1',
  restart: 'M3 4v6h6M3.5 10a8.7 8.7 0 1 1 1.2 7',
  help: 'M12 6C9.5 4 6 3 2 4.2v15C6 18 9.5 19 12 21c2.5-2 6-3 10-1.8v-15C18 3 14.5 4 12 6v15',
  settings:
    'M3 7h4m6 0h8M3 17h9m6 0h3M7 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0m5 10a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  close: 'M6 6l12 12M18 6 6 18',
  cw: 'M21 4v6h-6m5.5-.5a8.6 8.6 0 1 0-1.2 7.5',
}
function symbol(name: string, size = 22) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" class="symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}
export const brand = `<svg class="brand" viewBox="0 0 48 48" width="48" height="48" fill="none" aria-hidden="true"><g transform="rotate(-32 24 22)" fill="currentColor"><rect x="9" y="5" width="30" height="5" rx="2.5"/><rect x="9" y="34" width="30" height="5" rx="2.5"/><path d="M13 12h22v19H13Z"/><path d="m13 17 22-4m-22 9 22-4m-22 9 22-4m-22 9 22-4" stroke="var(--sky)" stroke-width="1.6"/></g><path d="M6 42c10 0 10-6 15-6s4 6 11 6h11" stroke="var(--ink)" stroke-linecap="round" stroke-width="2.8"/></svg>`

const glyphs: Record<string, string> = {
  Score: 'icons-gate-draw',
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
export function icon(key: string, size = 24) {
  return paths[key] ? symbol(key, size) : picture(glyphs[key]!, size, 'stamp')
}
export function sprite(id: string, size: number, x = 0, y = 0, height = size, extra = '') {
  return `<image href="${art(id)}" x="${x - size / 2}" y="${y - height / 2}" width="${size}" height="${height}" ${extra}/>`
}
export function mark(name: string, size: number, x = 0, y = 0, variant = '') {
  return sprite(glyphs[name]! + variant, size, x, y)
}

export const dyes = ['#2B4C6F', '#A83832', '#C9962E', '#36726D', '#684366', '#7D6E57']

// Both ends use the same knot. SVG turns it toward the first or last
// span, including while a peg moves or the wheel is between notches.
const tieArt = `
  <g id="tie" transform="rotate(90)" fill="none">
    <circle r="34" stroke="#291606" stroke-opacity=".85" stroke-width="7"/>
    <circle r="34" stroke="currentColor" stroke-width="5"/>
    <circle r="34" stroke="#ffe6af" stroke-opacity=".45" stroke-width="3" stroke-dasharray="1.6 3.74"/>
    <circle r="32.8" stroke="#fff5dc" stroke-opacity=".36" stroke-width="1"/>
    <g stroke-linecap="round" stroke-linejoin="round">
      <path d="M-6 34C6 34 6 44 13 43" stroke="#291606" stroke-width="6"/>
      <path d="M-6 34C6 34 6 44 13 43" stroke="currentColor" stroke-width="4.5"/>
      <path d="M4 36Q8 42 13 42" stroke="#ffe6af" stroke-opacity=".6" stroke-width="1.3" stroke-dasharray="2 2"/>
      <path d="M0 34V44" stroke="currentColor" stroke-width="6"/>
      <path d="M-5 33Q-1 41 5 39" stroke="#291606" stroke-width="7"/>
      <path d="M-5 33Q-1 41 5 39" stroke="currentColor" stroke-width="5"/>
      <path d="M-4 32Q0 39 5 38" stroke="#fff5dc" stroke-width="1.5" opacity=".5"/>
      <path d="M-4 40Q3 40 5 33" stroke="#291606" stroke-width="7"/>
      <path d="M-4 40Q3 40 5 33" stroke="currentColor" stroke-width="5"/>
      <path d="M-4 39Q2 39 4 33" stroke="#fff5dc" stroke-width="1.5" opacity=".55"/>
    </g>
  </g>`
export const tieDefs =
  tieArt +
  `<marker id="tie-light" markerUnits="userSpaceOnUse" orient="auto-start-reverse"
      markerWidth="112" markerHeight="112" viewBox="-56 -56 112 112">
    <g fill="none" stroke="#fff3b4" stroke-linecap="round">
      <circle r="34" stroke-width="18"/>
      <path d="M-5 36Q0 42 5 36M0 39Q6 44 13 43" stroke-width="14" transform="rotate(90)"/>
    </g>
  </marker>` +
  dyes
    .map(
      (dye, i) => `<marker id="tie${i}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"
        markerWidth="96" markerHeight="96" viewBox="-48 -48 96 96">
        <use href="#tie" color="${dye}"/>
      </marker>`,
    )
    .join('')

// Reuse the live path above the dial, painting only its two markers.
export function cordTies(i: number) {
  return `<use href="#cord${i}" fill="none" marker-start="url(#tie${i})" marker-end="url(#tie${i})"/>`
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
  if (!key) return group(p, body)
  // Recompute on resize so the transparent target stays at least 44 CSS pixels across.
  const hit = Math.max(
    r,
    (22.5 * 640) / (document.getElementById('board')!.getBoundingClientRect().width || 320),
  )
  return group(
    p,
    body + `<circle r="${hit}" fill="transparent" class="hit"/>`,
    `data-key="${key}" aria-label="${label}" role="button" tabindex="0" class="target"`,
  )
}
export const btn = (key: string, title: string, cls = '', disabled = false) =>
  `<button class="${cls}" data-key="${key}"${disabled ? ' disabled' : ''}>${title}</button>`
export const stat = (label: string, value: number | string, total?: string | number, detail = '') =>
  `<div><span class="label">${label}</span><strong>${value}</strong>${total != null ? `<small> / ${total}</small>` : ''}${detail}</div>`
export const stats = (...items: string[]) => '<div class="stats">' + items.join('') + '</div>'
export function prompt(title: string, message: string, buttons = '', glyph = 'hand') {
  // Only show an action medallion when the player is resolving that action.
  const action = glyphs[glyph]?.startsWith('icons-')
  return `<div class="prompt"><div class="message"><h3>${action ? icon(glyph, 32) : ''}${title}</h3><p>${message}</p></div>${buttons ? `<div class="choices">${buttons}</div>` : ''}</div>`
}
