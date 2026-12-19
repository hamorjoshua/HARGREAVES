import type { Event, Point } from '../engine/index.ts'
import { sprite } from './art.ts'

// Cut both layers from the same illustration. The shaft passes behind
// the yarn and into the socket, while the head overhangs the yarn.
function pegLayers(material: string, size: number, headBottom: number, ringSize: number) {
  return {
    ringSize,
    defs: `
      ${sprite('peg-' + material, size, 0, -5, size, `id="${material}-peg"`)}
      <clipPath id="${material}-head"><rect x="-24" y="-28" width="48" height="${28 + headBottom}"/></clipPath>`,
    shaft: `
      <ellipse cx="4" cy="1" rx="10" ry="6" fill="#301606" opacity=".38" filter="url(#soft)"/>
      <g clip-path="url(#socket-mouth)"><use class="shaft" href="#${material}-peg"/></g>`,
    head: `
      <ellipse cx="1" cy="-10" rx="10" ry="5" fill="#301606" opacity=".35" filter="url(#soft)"/>
      <use href="#${material}-peg" clip-path="url(#${material}-head)"/>`,
  }
}

export const goldPeg = pegLayers('bone', 45, -5, 28)
export const woodPeg = pegLayers('wood', 36, 0, 30)
export const strayPin = pegLayers('knot', 42, -10, 34)
export const pegDefs = `
  ${goldPeg.defs}${woodPeg.defs}${strayPin.defs}
  <clipPath id="socket-mouth">
    <rect x="-24" y="-60" width="48" height="60"/>
    <ellipse rx="7" ry="6"/>
  </clipPath>`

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
  const aligned = 0.3
  const seated = 0.6
  const lift = 1 - progress(f, offset ? aligned : 0, seated)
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
