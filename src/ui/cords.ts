import { C, holes, points, type Cord, type Point, type State } from '../engine/index.ts'
import { scale, xy } from './art.ts'

export const R = 249
const pins = holes.map((p) => scale(p, R))
// The wood cap is 28 units across. Allow room for the yarn and leave
// space between adjacent pins even when both carry several layers.
const pinRadius = 16
const layerSpacing = 8
const maxLift = 22

// Signed radii pick the common tangent. A rim endpoint is a circle of radius
// zero. Flipping the engine's y-axis puts a positive bend on the (-dy, dx) side.
type Guide = { center: Point; radius: number; hole?: number; sides: number[] }
type Span = { from: Point; to: Point }

function tangent(a: Guide, b: Guide): Span {
  const dx = b.center.x - a.center.x
  const dy = b.center.y - a.center.y
  const squared = dx * dx + dy * dy
  const offset = a.radius - b.radius
  const run = Math.sqrt(squared - offset * offset)
  const nx = (dx * offset - dy * run) / squared
  const ny = (dy * offset + dx * run) / squared
  const touch = (g: Guide) => ({
    x: g.center.x + nx * g.radius,
    y: g.center.y + ny * g.radius,
  })
  return { from: touch(a), to: touch(b) }
}

function cross(a: Point, b: Point, p: Point) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
}

// The rules use point pegs. The yarn meets the edge of a visible pin a
// little earlier and leaves it a little later. Split at the deepest obstacle
// and recheck both tangents, without adding any bends to the game state.
function routeAroundPins(guides: Guide[], pegs: number[]) {
  for (let i = 1; i < guides.length; i++) {
    const a = guides[i - 1]!
    const b = guides[i]!
    const { from, to } = tangent(a, b)
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = Math.hypot(dx, dy)
    let deepest: number = C.EPS
    let hit: Guide | undefined
    for (const hole of pegs) {
      if (hole === a.hole || hole === b.hole) continue
      const center = pins[hole]!
      const along = (center.x - from.x) * dx + (center.y - from.y) * dy
      if (along <= 0 || along >= length * length) continue

      const side = b.sides[hole]!
      const depth = pinRadius + (side * cross(from, to, center)) / length
      if (depth > deepest) {
        hit = { center, hole, radius: side * pinRadius, sides: b.sides }
        deepest = depth
      }
    }
    if (hit) {
      guides.splice(i, 0, hit)
      i--
    }
  }
}

function route(s: State, c: Cord): Guide[] {
  // Use the side at the last engine substep until a catch is recorded.
  // A free pin exactly on that line has just been released. All visual
  // subdivisions of the same game segment must agree on its side.
  const rotation = Math.floor(s.rotation * C.SUBSTEPS + C.EPS) / C.SUBSTEPS
  const projected = (rotation: number) => points({ ...s, rotation }, c).map((p) => scale(p, R))
  const path = projected(s.rotation)
  const before = projected(rotation)
  const after = projected(rotation + 1 / C.SUBSTEPS)
  const guides: Guide[] = [{ center: path[0]!, radius: 0, sides: [] }]
  for (let i = 1; i < path.length; i++) {
    const bend = c.bends[i - 1]
    const sides = pins.map((p) => {
      const d = cross(before[i - 1]!, before[i]!, p)
      return -Math.sign(Math.abs(d) > C.EPS ? d : cross(after[i - 1]!, after[i]!, p))
    })
    guides.push({
      center: path[i]!,
      radius: bend ? bend.side * pinRadius : 0,
      hole: bend?.hole,
      sides,
    })
  }
  return guides
}

type Wrap = { angle: number; half: number; lift: number }

// Separate overlapping arcs on a shared pin. Feather the spacing as two
// strands start to touch so the outside strand doesn't jump to a new radius.
function spaceWraps(guides: Guide[], layers: Wrap[][]) {
  const spans = guides.slice(1).map((b, i) => tangent(guides[i]!, b))
  for (let i = 1; i < guides.length - 1; i++) {
    const g = guides[i]!
    const a = spans[i - 1]!.to
    const b = spans[i]!.from
    const start = Math.atan2(a.y - g.center.y, a.x - g.center.x)
    const end = Math.atan2(b.y - g.center.y, b.x - g.center.x)
    const side = Math.sign(g.radius)
    const half = ((side * (start - end) + Math.PI * 2) % (Math.PI * 2)) / 2
    const angle = start - side * half
    const wraps = layers[g.hole!]!
    let lift = 0
    for (const wrap of wraps) {
      const gap = Math.acos(Math.cos(angle - wrap.angle)) - half - wrap.half
      const overlap = Math.min(1, Math.max(0, 1 - gap / 0.5), half / 0.1, wrap.half / 0.1)
      lift = Math.max(lift, (wrap.lift + layerSpacing) * overlap)
    }
    lift = Math.min(maxLift, lift)
    wraps.push({ angle, half, lift })
    g.radius += side * lift
  }
}

// An outer strand can lift a tangent completely clear of the next pin.
// Drop that support once the yarn straightens, before it turns back on itself.
function straighten(guides: Guide[]) {
  for (let i = 1; i < guides.length - 1; i++) {
    const g = guides[i]!
    const prev = guides[i - 1]!
    const next = guides[i + 1]!
    const a = tangent(prev, g).to
    const b = tangent(g, next).from
    const forward =
      (g.center.x - prev.center.x) * (next.center.x - g.center.x) +
      (g.center.y - prev.center.y) * (next.center.y - g.center.y)
    if (forward > 0 && cross(g.center, a, b) * g.radius > 0) {
      next.sides = pins.map((p, h) =>
        h === g.hole ? Math.sign(g.radius) : -Math.sign(cross(prev.center, next.center, p)),
      )
      guides.splice(i, 1)
      i = Math.max(0, i - 2)
    }
  }
}

function shape(guides: Guide[], wave: number) {
  let d = 'M' + xy(guides[0]!.center)
  let longest = 0
  let badge = { x: 0, y: 0 }
  let last = guides[0]!.center
  const flex = wave * 0.032
  for (let i = 1; i < guides.length; i++) {
    const g = guides[i - 1]!
    const { from, to } = tangent(g, guides[i]!)
    if (g.radius) {
      const r = Math.abs(g.radius)
      const large = cross(g.center, last, from) * g.radius > 0 ? 1 : 0
      d += `A${r} ${r} 0 ${large} ${g.radius < 0 ? 1 : 0} ${xy(from)}`
    }
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = Math.hypot(dx, dy)
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
    // Vibrate across each span, keeping both tangent contacts anchored.
    if (wave) d += `Q${middle.x - dy * flex},${middle.y + dx * flex} `
    else d += 'L'
    d += xy(to)
    last = to
    if (length > longest) {
      longest = length
      badge = { x: middle.x - (dy * flex) / 2, y: middle.y + (dx * flex) / 2 }
    }
  }
  return { d, badge }
}

export function cordPaths(s: State, pluck?: number, wave = 0) {
  const layers: Wrap[][] = pins.map(() => [])
  const pegs = s.pegs.flatMap((present, i) => (present ? [i] : []))
  return s.strings.map((c, i) => {
    if (!c.intact) return undefined
    const guides = route(s, c)
    routeAroundPins(guides, pegs)
    spaceWraps(guides, layers)
    // Moving outward can lift the strand off one pin or into another.
    straighten(guides)
    routeAroundPins(guides, pegs)
    return shape(guides, i === pluck ? wave : 0)
  })
}
