import type { Event, Point } from '../engine/index.ts'
import { sprite } from './art.ts'

// At full lift even the longest shaft clears the far edge of the ring.
export const pegLift = 28

// The ivory and metal illustrations are more side-on than the wooden one.
// Project each cap and stem separately so the domes share a viewing angle
// and the raised pegs still have a tapered tip. Coordinates are socket-relative.
type Crop = [width: number, height: number, top: number]
function pegLayers(material: string, ringSize: number, x: number, cap: Crop, stem: Crop) {
  const project = ([width, height, top]: Crop) =>
    `<use href="#${material}-peg" transform="translate(${x} ${top}) scale(${width} ${height})"/>`
  const tapered = material !== 'wood'
  return {
    ringSize,
    defs: sprite('peg-' + material, 1, 0, 0.5, 1, `id="${material}-peg"`),
    shaft: `
      <ellipse class="contact" cx="4" cy="2" rx="14" ry="9" fill="url(#peg-shadow)"/>
      <g clip-path="url(#socket-mouth)">
        <g class="shaft" clip-path="url(#${tapered ? 'tapered-stem' : 'wood-stem'})">${project(stem)}</g>
      </g>`,
    head: `
      <ellipse cy="-1" rx="11" ry="5" fill="url(#peg-shadow)"/>
      <g clip-path="url(#${tapered ? 'peg-dome' : 'wood-head'})">
        ${project(cap)}
        ${tapered ? '<ellipse cy="-10" rx="12.7" ry="10" fill="url(#peg-bevel)"/>' : ''}
      </g>`,
  }
}

export const woodPeg = pegLayers('wood', 30, 0, [36, 36, -23], [36, 36, -23])
export const goldPeg = pegLayers('bone', 28, -0.3, [54, 53, -21], [46, 24, -12])
export const strayPin = pegLayers('knot', 34, -0.6, [52, 65, -21.5], [52, 22, -10])

// The near edge of the socket stays fixed over the moving shaft. The
// shadow deepens below the board surface, just before the lip hides it.
export function socket(i: number, shaft?: string) {
  const peg = shaft ? `<g id="shaft-${i}">${shaft}</g>` : ''
  return `${sprite('socket', 23)}${peg}<use href="#socket-front"/>`
}

export const pegDefs = `
  ${goldPeg.defs}${woodPeg.defs}${strayPin.defs}
  <clipPath id="wood-head"><rect x="-16" y="-24" width="32" height="24"/></clipPath>
  <clipPath id="peg-dome"><ellipse cy="-10" rx="12.7" ry="10"/></clipPath>
  <clipPath id="wood-stem"><rect x="-12" y="-2.5" width="24" height="16"/></clipPath>
  <clipPath id="tapered-stem">
    <path d="M-12-2.5H12V5H6L3.5 10.7Q0 12-3.5 10.7L-6 5H-12Z"/>
  </clipPath>
  <radialGradient id="peg-bevel" cy=".4" r=".6">
    <stop offset=".78" stop-color="#240c00" stop-opacity="0"/>
    <stop offset="1" stop-color="#240c00" stop-opacity=".68"/>
  </radialGradient>
  <radialGradient id="peg-shadow">
    <stop stop-color="#281000" stop-opacity=".58"/>
    <stop offset="1" stop-color="#281000" stop-opacity="0"/>
  </radialGradient>
  <clipPath id="socket-mouth">
    <rect x="-24" y="-60" width="48" height="60"/>
    <ellipse rx="7.6" ry="6"/>
  </clipPath>
  <linearGradient id="socket-depth" x2="0" y2="1">
    <stop stop-color="#170b04" stop-opacity="0"/>
    <stop offset="1" stop-color="#170b04" stop-opacity=".95"/>
  </linearGradient>
  <linearGradient id="socket-brass">
    <stop stop-color="#673818"/>
    <stop offset=".3" stop-color="#ce944a"/>
    <stop offset=".48" stop-color="#f2ce89"/>
    <stop offset=".78" stop-color="#985d28"/>
    <stop offset="1" stop-color="#45230e"/>
  </linearGradient>
  <g id="socket-front">
    <ellipse cy="2" rx="7.6" ry="4" fill="url(#socket-depth)"/>
    <path d="M-7.6 0A7.6 4.8 0 0 0 7.6 0A7.6 7.6 0 0 1-7.6 0Z"
      fill="url(#socket-brass)" stroke="#291506" stroke-width=".65"/>
  </g>`

// A knot event can also report that no hole was available.
export function placesPeg(e: Event) {
  return (e.type === 'peg' || e.type === 'knot') && e.hole != null
}

function progress(f: number, start: number, end: number) {
  return Math.min(1, Math.max(0, (f - start) / (end - start)))
}

function vibration(f: number, start: number) {
  const t = progress(f, start, 1)
  return Math.sin(t * Math.PI * 4) * (1 - t) ** 2
}

export function placement(f: number, offset?: Point) {
  // Carry the yarn with the raised peg, then lower it straight into the socket.
  const aligned = 0.25
  const seated = 0.74
  const drop = progress(f, offset ? aligned : 0, seated)
  const lift = 1 - drop * drop * (3 - 2 * drop)
  const remaining = (1 - progress(f, 0, offset ? aligned : seated)) ** 2
  return {
    x: (offset?.x ?? 0) * remaining,
    y: (offset?.y ?? 0) * remaining,
    lift,
    pressure: 1 - remaining,
    opacity: Math.min(1, f * 8),
    wave: vibration(f, seated),
  }
}

export function removal(f: number) {
  // Lift clear of the socket before letting the taut spans recoil together.
  const lift = Math.min(1, f / 0.4)
  const released = 0.5
  return {
    x: 0,
    y: 0,
    lift,
    pressure: (1 - progress(f, 0.3, released)) ** 2,
    opacity: Math.min(1, (1 - lift) * 4),
    wave: vibration(f, released),
  }
}
