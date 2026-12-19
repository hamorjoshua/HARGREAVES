import { C, holes, points, type Cord, type Point, type State } from '../engine/index.ts'
import { scale, xy } from './art.ts'

export const R = 249
const sockets = holes.map((p) => scale(p, R))
// The yarn wraps the stem at the socket. Gold collars sit slightly higher.
const wood = sockets.map((center, hole) => ({ center, hole, radius: 11 }))
const gold = wood.map(({ center: { x, y }, ...pin }) => ({ ...pin, center: { x, y: y - 3 } }))
type Pin = (typeof wood)[number]
const layerSpacing = 5
const maxLift = 13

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

function obstruction(a: Guide, b: Guide, pegs: Pin[]) {
  const { from, to } = tangent(a, b)
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  let deepest: number = C.EPS
  let hit: Guide | undefined
  for (const { hole, center, radius } of pegs) {
    if (hole === a.hole || hole === b.hole) continue
    const along = (center.x - from.x) * dx + (center.y - from.y) * dy
    if (along <= 0 || along >= length * length) continue
    const side = b.sides[hole]!
    const depth = radius + (side * cross(from, to, center)) / length
    if (depth > deepest) {
      hit = { center, hole, radius: side * radius, sides: b.sides }
      deepest = depth
    }
  }
  return hit
}

// The rules use point pegs. The yarn meets the edge of a visible pin a
// little earlier and leaves it a little later. Split at the deepest obstacle
// and recheck both tangents, without adding any bends to the game state.
function routeAroundPins(guides: Guide[], pegs: Pin[]) {
  for (let i = 1; i < guides.length; i++) {
    const hit = obstruction(guides[i - 1]!, guides[i]!, pegs)
    if (hit) {
      guides.splice(i, 0, hit)
      i--
    }
  }
}

function route(s: State, c: Cord, pins: Pin[]): Guide[] {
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
    const sides = sockets.map((p) => {
      const d = cross(before[i - 1]!, before[i]!, p)
      return -Math.sign(Math.abs(d) > C.EPS ? d : cross(after[i - 1]!, after[i]!, p))
    })
    guides.push({
      center: bend ? pins[bend.hole]!.center : path[i]!,
      radius: bend ? bend.side * pins[bend.hole]!.radius : 0,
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
      const overlap = Math.min(1, Math.max(0, 1 - gap / 0.3), half / 0.1, wrap.half / 0.1)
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
    // Compare the tangent directions at the collar. Their centres can
    // double back during a pull even after the yarn itself runs straight.
    const forward =
      (a.x - g.center.x) * (b.x - g.center.x) + (a.y - g.center.y) * (b.y - g.center.y)
    if (forward > 0 && cross(g.center, a, b) * g.radius > 0) {
      next.sides = sockets.map((p, h) =>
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

function boardPins(s: State) {
  return wood.map((pin, i) => (s.playerPegs[i] ? gold[i]! : pin))
}

function layout(s: State) {
  const pins = boardPins(s)
  const layers: Wrap[][] = pins.map(() => [])
  const pegs = pins.filter((pin) => s.pegs[pin.hole])
  return s.strings.map((c) => {
    if (!c.intact) return undefined
    const guides = route(s, c, pins)
    routeAroundPins(guides, pegs)
    spaceWraps(guides, layers)
    // Moving outward can lift the strand off one pin or into another.
    straighten(guides)
    routeAroundPins(guides, pegs)
    return guides
  })
}

export function cordPaths(s: State, pluck?: number, wave = 0) {
  return layout(s).map((guides, i) => guides && shape(guides, i === pluck ? wave : 0))
}

// Let the loosened spans bow once, then settle back onto the same pegs.
// Only the selected cord changes shape during the release.
export function slackMotion(s: State, string: number) {
  const guides = layout(s)
  const rest = guides.map((path) => path && shape(path, 0))
  return (f: number) => {
    if (f <= 0 || f >= 1) return rest
    const bow = 1.25 * Math.sin(Math.PI * (1 - (1 - f) ** 1.5)) ** 2
    const paths = rest.slice()
    paths[string] = shape(guides[string]!, bow)
    return paths
  }
}

// Let go of the wrap at the break. Trace each half from its icon to its
// last contact with that peg, keeping the other wraps exactly as drawn.
export function snapPaths(s: State, string: number, hole: number) {
  let guides = layout(s)[string]!
  // A neighbouring strand can lift the yarn clear of a visual support.
  if (!guides.some((g) => g.hole === hole)) {
    guides = route(s, s.strings[string]!, boardPins(s))
  }
  const cut = guides.findIndex((g) => g.hole === hole)
  const back = guides.slice(cut).reverse().map((g) => ({ ...g, radius: -g.radius }))
  return [shape(guides.slice(0, cut + 1), 0).d, shape(back, 0).d]
}

// Start the press where the side of the collar first touches the relaxed
// strand. Pulling reverses this motion independently for each affected cord.
function contactOffset(guides: Guide[], i: number) {
  const pin = guides[i]!
  const a = guides[i - 1]!
  const b = guides[i + 1]!
  if (a.center === b.center) return { x: 0, y: 0 }
  const { from, to } = tangent(a, b)
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  const left = Math.hypot(a.center.x - pin.center.x, a.center.y - pin.center.y)
  const right = Math.hypot(b.center.x - pin.center.x, b.center.y - pin.center.y)
  const t = left / (left + right)
  return {
    x: from.x + dx * t + (dy * pin.radius) / length - pin.center.x,
    y: from.y + dy * t - (dx * pin.radius) / length - pin.center.y,
  }
}

export function pegMotion(held: State, free: State, hole: number) {
  const loose = layout(free)
  const obstacles = boardPins(free).filter((pin) => free.pegs[pin.hole])
  const cords = layout(held).map((guides) => {
    if (!guides) return
    const i = guides.findIndex((g) => g.hole === hole)
    if (i < 0) return { guides }
    return { guides, i, offset: contactOffset(guides, i) }
  })
  return {
    offsets: cords.map((c) => c?.offset),
    paths(pressure: number, wave: number) {
      return cords.map((cord, j) => {
        if (!cord) return
        const { guides, i, offset } = cord
        if (pressure === 0) return shape(loose[j]!, offset ? wave : 0)
        if (!offset || pressure === 1) return shape(guides, offset ? wave : 0)
        const g = guides[i]!
        const x = g.center.x + offset.x * (1 - pressure)
        const y = g.center.y + offset.y * (1 - pressure)
        // A released bend can meet another pin before it reaches the
        // straight line. Hand over to the contracted path at contact.
        // Allow for layered wraps on the neighbouring pins. Once the
        // two tangent angles exceed 45 degrees the bend can fold over.
        const tooClose = (p: Guide) =>
          Math.hypot(p.center.x - x, p.center.y - y) <= Math.SQRT2 * Math.abs(p.radius - g.radius)
        if (
          tooClose(guides[i - 1]!) ||
          tooClose(guides[i + 1]!) ||
          obstacles.some(
            (p) => Math.hypot(p.center.x - x, p.center.y - y) < p.radius + Math.abs(g.radius),
          )
        ) {
          return shape(loose[j]!, 0)
        }
        const moving = guides.map((g) => ({ ...g }))
        moving[i] = { ...g, center: { x, y } }
        straighten(moving)
        if (moving.some((b, index) => index > 0 && obstruction(moving[index - 1]!, b, obstacles))) {
          return shape(loose[j]!, 0)
        }
        return shape(moving, 0)
      })
    },
  }
}
