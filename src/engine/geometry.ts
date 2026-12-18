import { C, emit, type Point, type Bend, type Cord, type State, type Event } from './rules.ts'

function polar(i: number, radius: number): Point {
  const theta = i * ((2 * Math.PI) / C.POSITIONS)
  return { x: radius * Math.sin(theta), y: radius * Math.cos(theta) }
}

export const holes = Object.freeze(
  Array.from({ length: C.HOLES }, (_, i) =>
    Object.freeze(i < C.HOLES / 2 ? polar(1 + 2 * i, C.R_IN) : polar(2 * i - C.HOLES, C.R_OUT)),
  ),
)

// A substep grid avoids rounding drift over several revolutions.
const steps = C.SUBSTEPS * C.POSITIONS
const rim = Object.freeze(
  Array.from({ length: steps }, (_, i) => Object.freeze(polar(i / C.SUBSTEPS, 1))),
)

export function position(i: number, rotation = 0): Point {
  const step = ((i + rotation) * C.SUBSTEPS) % steps
  const rounded = Math.round(step)
  return Math.abs(rounded - step) < C.EPS
    ? rim[(rounded + steps) % steps]!
    : polar(step / C.SUBSTEPS, 1)
}

export function distance(a: Point, b: Point) {
  const x = b.x - a.x,
    y = b.y - a.y
  return Math.sqrt(x * x + y * y)
}
export function points(s: State, c: Cord): Point[] {
  return [
    position(c.a, s.rotation),
    ...c.bends.map((b) => holes[b.hole]!),
    position(c.b, s.rotation),
  ]
}
export function length(s: State, c: Cord): number {
  const line = points(s, c)
  let total = 0
  for (let i = 1; i < line.length; i++) total += distance(line[i - 1]!, line[i]!)
  return total
}
export function tension(s: State, c: Cord) {
  return Math.max(0, Math.min(1, (length(s, c) - c.rest) / (c.snap - c.rest)))
}
function turn(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}
function dot(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.x - a.x) + (b.y - a.y) * (c.y - a.y)
}
export function turnAngle(a: Point, b: Point, c: Point): number {
  return Math.atan2(Math.abs(turn(a, b, c)), -dot(b, a, c))
}

export function clear(s: State, hole: number) {
  if (s.pegs[hole]) return false
  const p = holes[hole]!
  for (const c of s.strings) {
    if (!c.intact) continue
    const path = points(s, c)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!,
        b = path[i]!
      const t = Math.min(1, Math.max(0, dot(a, p, b) / dot(a, b, b)))
      const foot = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
      if (distance(p, foot) < C.PEG_CLEARANCE - C.EPS) return false
    }
  }
  return true
}

// Contact means a change of side against the moving segment, including a
// hit exactly at the far boundary. For a straight rotating chord the two
// edges can cross, so taking their convex hull would give false catches.
// A peg placed within PIN_RANGE of exactly one string segment presses into
// that string, which bends around it on the far side. The hole must lie inside
// the segment, not near its ends, and no other peg may sit in the triangle the
// pushed string sweeps.
export function pinTarget(s: State, hole: number) {
  if (s.pegs[hole]) return undefined
  const p = holes[hole]!
  let found: { string: number; index: number; side: number } | undefined
  for (let string = 0; string < s.strings.length; string++) {
    const c = s.strings[string]!
    if (!c.intact) continue
    const path = points(s, c)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!,
        b = path[i]!
      const t = dot(a, p, b) / dot(a, b, b)
      if (t <= 0.05 || t >= 0.95) continue
      const foot = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
      if (distance(p, foot) >= C.PIN_RANGE) continue
      const side = Math.sign(turn(a, p, b))
      if (found || !side) return undefined
      for (let other = 0; other < C.HOLES; other++) {
        if (!s.pegs[other]) continue
        const q = holes[other]!
        if (distance(q, a) <= C.EPS || distance(q, b) <= C.EPS) continue
        const d = [turn(a, p, q), turn(p, b, q), turn(b, a, q)]
        if (d.every((x) => x <= C.EPS) || d.every((x) => x >= -C.EPS)) return undefined
      }
      found = { string, index: i - 1, side }
    }
  }
  return found
}

function catches(pegs: number[], a: Point, b: Point, endA: Point, endB: Point) {
  const hits: Bend[] = []
  const before = distance(a, b) * C.EPS
  const after = distance(endA, endB) * C.EPS
  for (const hole of pegs) {
    const p = holes[hole]!
    if (p === a || p === b) continue
    const from = turn(a, p, b)
    if (Math.abs(from) <= before) continue // already handled on entry
    const side = -Math.sign(from)
    if (side * turn(endA, p, endB) < -after) continue
    if (dot(endA, p, endB) >= 0 && dot(endB, p, endA) >= 0) hits.push({ hole, side })
  }
  // Simultaneous contacts are ordered along the string from a to b.
  if (hits.length > 1)
    hits.sort((x, y) => dot(endA, holes[x.hole]!, endB) - dot(endA, holes[y.hole]!, endB))
  return hits
}

function release(bends: Bend[], a: Point, b: Point, previous?: { a: Point; b: Point }): Bend[] {
  const removed: Bend[] = []
  for (let i = 0; i < bends.length;) {
    const bend = bends[i]!
    const left = i === 0 ? a : holes[bends[i - 1]!.hole]!
    const right = i === bends.length - 1 ? b : holes[bends[i + 1]!.hole]!
    const p = holes[bend.hole]!
    if (p === right) {
      // Pulling the peg between two visits can put both visits next to
      // each other. Keep just the one supporting the outward turn.
      const after = i + 2 < bends.length ? holes[bends[i + 2]!.hole]! : b
      const wrongSide = turn(left, p, after) * bend.side < 0
      removed.push(...bends.splice(wrongSide ? i : i + 1, 1))
      continue
    }
    // Match the distance tolerance in catches(). A cross product scales
    // with segment length, including at subdivided simultaneous contacts.
    const tolerance = distance(left, right) * C.EPS
    const signed = turn(left, p, right) * bend.side
    // A just-caught peg lies exactly on the line but presses against its
    // new side. An existing bend approaching that line has gone slack.
    let atLimit = false
    if (previous && Math.abs(signed) <= tolerance) {
      const from = i === 0 ? previous.a : left
      const to = i === bends.length - 1 ? previous.b : right
      atLimit = turn(from, p, to) * bend.side > distance(from, to) * C.EPS
    }
    if (signed < -tolerance || atLimit) {
      removed.push(...bends.splice(i, 1))
      // A change to either adjacent segment can free another peg.
      i = Math.max(0, i - 1)
    } else i++
  }
  return removed
}

function sweep(s: State, pegs: number[], from: number, to: number, events?: Event[]) {
  const changes: { string: number; bends: Bend[]; caught: Bend[]; freed: Bend[] }[] = []
  for (let string = 0; string < s.strings.length; string++) {
    const c = s.strings[string]!
    if (!c.intact) continue
    const a = position(c.a, from),
      b = position(c.b, from)
    const nextA = position(c.a, to),
      nextB = position(c.b, to)
    const first = c.bends[0],
      last = c.bends.at(-1)
    const left = first ? holes[first.hole]! : b
    const right = last ? holes[last.hole]! : a
    const front = catches(pegs, a, left, nextA, first ? left : nextB)
    const back = last ? catches(pegs, right, b, right, nextB) : []
    const bends = [...front, ...c.bends, ...back]
    const freed = release(bends, nextA, nextB, { a, b })
    const count = front.length + back.length + freed.length
    if (!count) continue
    // Split before mutating any string. Collinear contacts on a diameter
    // occur at the same instant and cannot be separated by subdivision.
    const simultaneous =
      !first &&
      front.length === 2 &&
      front.every((hit) => Math.abs(turn(nextA, holes[hit.hole]!, nextB)) < C.EPS)
    if (count > 1 && !simultaneous && (to - from) * ((2 * Math.PI) / C.POSITIONS) > C.EPS) {
      const mid = (from + to) / 2
      sweep(s, pegs, from, mid, events)
      sweep(s, pegs, mid, to, events)
      return
    }
    changes.push({ string, bends, caught: [...front, ...back], freed })
  }
  s.rotation = to
  for (const { string, bends, caught, freed } of changes) {
    s.strings[string]!.bends = bends
    for (const bend of caught) emit(events, s, 'catch', { string, hole: bend.hole })
    for (const bend of freed) emit(events, s, 'release', { string, hole: bend.hole })
  }
}

// Advanced separately from snap resolution to test bare winding geometry.
export function windNotch(s: State, events?: Event[]) {
  const start = s.rotation
  const pegs = s.pegs.flatMap((present, i) => (present ? [i] : []))
  if (pegs.length) {
    for (let step = 1; step <= C.SUBSTEPS; step++) {
      sweep(s, pegs, s.rotation, start + step / C.SUBSTEPS, events)
    }
  } else s.rotation++
  emit(events, s, 'wind')
}

// A released string contracts around the convex boundary of the pegs
// inside its old triangle. Recurse on the two sides of the deepest peg.
function contract(a: Point, b: Point, side: number, candidates: number[]): Bend[] {
  if (a === b) return []
  const boundary = C.EPS * distance(a, b)
  let best = -1,
    depth = boundary
  for (const i of candidates) {
    const d = side * turn(a, holes[i]!, b)
    if (d > depth) {
      best = i
      depth = d
    }
  }
  if (best < 0) {
    // The last straight segment may just reach a peg on its boundary.
    return candidates
      .filter((i) => {
        const p = holes[i]!
        return Math.abs(turn(a, p, b)) <= boundary && dot(a, p, b) > 0 && dot(b, p, a) > 0
      })
      .sort((i, j) => dot(a, holes[i]!, b) - dot(a, holes[j]!, b))
      .map((hole) => ({ hole, side }))
  }
  const p = holes[best]!
  return [
    ...contract(a, p, side, candidates),
    { hole: best, side },
    ...contract(p, b, side, candidates),
  ]
}

export function removePeg(s: State, hole: number, events?: Event[], cause?: 'pull' | 'pop') {
  s.pegs[hole] = s.playerPegs[hole] = false
  if (cause) emit(events, s, cause, { hole })
  s.strings.forEach((c, string) => {
    if (!c.intact) return
    for (
      let i = c.bends.findIndex((b) => b.hole === hole);
      i >= 0;
      i = c.bends.findIndex((b) => b.hole === hole)
    ) {
      const path = points(s, c)
      const a = path[i]!,
        p = path[i + 1]!,
        b = path[i + 2]!
      const side = c.bends[i]!.side
      const candidates = s.pegs.flatMap((present, j) => {
        const q = holes[j]!
        return present &&
          q !== a &&
          q !== b &&
          side * turn(a, p, q) >= -C.EPS &&
          side * turn(p, b, q) >= -C.EPS &&
          side * turn(b, a, q) >= -C.EPS
          ? [j]
          : []
      })
      const caught = contract(a, b, side, candidates)
      c.bends.splice(i, 1, ...caught)
      emit(events, s, 'release', { string, hole })
      for (const bend of caught) emit(events, s, 'catch', { string, hole: bend.hole })
    }
    const freed = release(c.bends, position(c.a, s.rotation), position(c.b, s.rotation))
    for (const bend of freed) emit(events, s, 'release', { string, hole: bend.hole })
  })
}
