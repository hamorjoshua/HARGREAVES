import { holes, type State } from '../engine/index.ts'
import { dyes, each, scale, xy } from './art.ts'
import { R, snapPaths } from './cords.ts'

function layer(body: string) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.innerHTML = body
  return g
}

// Sample the curves once. The loose tip whips sideways as it retreats,
// leaving the rest of the yarn on its original route around the pegs.
function recoil(path: SVGPathElement, side: number) {
  const length = path.getTotalLength()
  const count = Math.ceil(length / 5)
  const step = length / count
  const points = Array.from({ length: count + 1 }, (_, i) => path.getPointAtLength(step * i))
  return (t: number) => {
    const remaining = 38 + (length - 38) * (1 - t) ** 2
    const flick = side * 17 * Math.sin(4 * Math.PI * t) * (1 - t)
    let d = 'M' + xy(points[0]!)
    for (let i = 1; i <= count; i++) {
      const a = points[i - 1]!
      const b = points[i]!
      const distance = Math.min(remaining, step * i)
      const fraction = distance / step - (i - 1)
      const dx = b.x - a.x
      const dy = b.y - a.y
      const bend = (flick / step) * Math.max(0, 1 - (remaining - distance) / 90) ** 2
      d += 'L' + xy({ x: a.x + fraction * dx - bend * dy, y: a.y + fraction * dy + bend * dx })
      if (distance >= remaining) break
    }
    path.setAttribute('d', d)
  }
}

function burst(color: string) {
  const rays = each(9, (i) => {
    const r = 32 + ((i * 13) % 19)
    return `<g transform="rotate(${i * 40 + 7})">
      <path d="M-3 15L0 ${r}L3 15Z" fill="#fff5cf" stroke="#753214" stroke-linejoin="round" stroke-width="1.4"/>
      <path d="M6 25q7 4 5 12" fill="none" stroke="${color}" stroke-width="2.5"/>
    </g>`
  })
  return layer(rays)
}

export function snapEffect(previous: State, string: number, hole: number) {
  const color = dyes[string]!
  const paths = snapPaths(previous, string, hole)
  const yarn = layer(`
    <defs>
      <marker id="loose${string}" markerUnits="userSpaceOnUse" orient="auto"
        markerWidth="36" markerHeight="28" viewBox="-8 -14 36 28">
        <path d="M-2 0Q7 -7 16 -6M0 0Q8 4 19 1M-2 1Q4 7 13 9"
          fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>
      </marker>
      ${paths.map((d, i) => `<path id="half${string}-${i}" d="${d}"/>`).join('')}
    </defs>
    ${each(2, (i) => `<g fill="none" stroke-linejoin="round">
      <use href="#half${string}-${i}" stroke="#381707" stroke-width="10" opacity=".38" transform="translate(0 1)"/>
      <use href="#half${string}-${i}" stroke="${color}" stroke-width="7" marker-end="url(#loose${string})"/>
      <use href="#half${string}-${i}" stroke="#ffe6af" stroke-width="4" stroke-dasharray="2 4" opacity=".55"/>
      <use href="#half${string}-${i}" stroke="#fff5dc" stroke-width="2" transform="translate(0 -1)" opacity=".42"/>
    </g>`)}`)
  const knots = layer(
    each(2, (i) =>
      `<use fill="none" href="#half${string}-${i}" marker-start="url(#tie${string})"/>`,
    ),
  )
  const center = scale(holes[hole]!, R)
  const flash = burst(color)
  let dial: SVGGElement
  let fade = 1
  let ends: ReturnType<typeof recoil>[] | undefined

  // The wheel can keep turning during a drag. Carry the loose halves with
  // the icons, but keep the burst centered on the stationary socket.
  function rotate(rotation: number) {
    const transform = `rotate(${(rotation - previous.rotation) * 30})`
    yarn.setAttribute('transform', transform)
    knots.setAttribute('transform', transform)
  }
  return {
    rotate,
    mount(rotation: number) {
      document.getElementById('strings')!.after(yarn)
      dial = document.querySelector<SVGGElement>('#dial')!
      dial.before(flash)
      dial.after(knots)
      dial.style.setProperty(`--fray-${string}`, String(1 - fade))
      ends ??= Array.from(yarn.querySelectorAll<SVGPathElement>('defs > path'), (path, i) =>
        recoil(path, i ? -1 : 1),
      )
      rotate(rotation)
    },
    update(f: number) {
      const t = Math.min(1, f / 0.85)
      for (const end of ends!) end(t)
      fade = Math.max(0, Math.min(1, (0.9 - f) / 0.2))
      yarn.style.opacity = knots.style.opacity = String(fade)
      dial.style.setProperty(`--fray-${string}`, String(1 - fade))
      const pop = Math.min(1, f / 0.72)
      const size = 0.4 + 1.15 * (1 - (1 - pop) ** 3)
      flash.setAttribute('transform', `translate(${xy(center)}) scale(${size})`)
      flash.style.opacity = String(1 - pop ** 2)
      if (f === 1) {
        yarn.remove()
        knots.remove()
        flash.remove()
      }
    },
  }
}
