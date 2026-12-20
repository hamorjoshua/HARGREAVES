import { random, shuffle } from './random.ts'
import {
  C,
  copy,
  emit,
  type Action,
  type Cord,
  type Event,
  type Flags,
  type State,
} from './rules.ts'
import {
  clear,
  distance,
  length,
  points,
  position,
  removePeg,
  tension,
  turnAngle,
  windNotch,
  pinTarget,
} from './geometry.ts'
export {
  C,
  type Action,
  type Bend,
  type Cord,
  type Event,
  type Flags,
  type Point,
  type State,
} from './rules.ts'
export { holes, length, pinTarget, points, position, tension } from './geometry.ts'

const indices = () => Array.from({ length: C.POSITIONS }, (_, i) => i)

function matching(s: State): Cord[] {
  for (;;) {
    const order = shuffle(s, indices())
    const result: Cord[] = []
    for (let i = 0; i < order.length; i += 2) {
      const a = order[i]!,
        b = order[i + 1]!
      const d = Math.abs(a - b)
      if (Math.min(d, C.POSITIONS - d) < C.MIN_SPAN) break
      const rest = distance(position(a), position(b))
      result.push({ a, b, rest, snap: rest * (1 + C.SNAP_MARGIN), bends: [], intact: true })
    }
    if (result.length === C.STRINGS) return result
  }
}

export function initial(seed: number, flags: Flags = {}): State {
  const s: State = {
    seed: seed >>> 0,
    rng: seed >>> 0,
    flags: { ...C.FLAGS, ...flags },
    pegs: Array<boolean>(C.HOLES).fill(false),
    playerPegs: Array<boolean>(C.HOLES).fill(false),
    rotation: 0,
    turn: 1,
    drawn: 0,
    effort: 0,
    snaps: 0,
    slack: C.SLACK_USES,
    strings: [],
    knots: [],
    nextKnot: 0,
  }
  do s.strings = matching(s)
  while (indices().filter((hole) => clear(s, hole)).length < C.START_PEGS)
  for (let i = 0; i < C.START_PEGS; i++) {
    let hole: number
    do hole = Math.floor(random(s) * C.HOLES)
    while (!clear(s, hole))
    s.pegs[hole] = true
  }
  s.knots = shuffle(s, indices())
  return s
}

export function gate(s: State) {
  return (C.POSITIONS - (s.rotation % C.POSITIONS)) % C.POSITIONS
}

export function gateString(s: State) {
  const i = gate(s)
  return s.strings.find((c) => c.a === i || c.b === i)!
}

// The Score action counts bends on every intact string.
export function drawValue(s: State) {
  return s.strings.reduce((sum, c) => sum + stringValue(s, c), 0)
}

// A string's bends, doubled once its tension reaches TIGHT_AT.
export function stringValue(s: State, c: Cord) {
  if (!c.intact) return 0
  const path = points(s, c)
  const multiplier = tension(s, c) >= C.TIGHT_AT - C.EPS ? C.TIGHT_MULTIPLIER : 1
  return multiplier * c.bends.reduce((sum, { hole }, i) => {
    const angle = turnAngle(path[i]!, path[i + 1]!, path[i + 2]!)
    return (
      sum +
      C.DRAW_BASE +
      (angle >= Math.PI / 2 - C.EPS ? C.DEEP_BONUS : 0) +
      (s.flags.LINK_PAYMENT && s.playerPegs[hole] ? 1 : 0)
    )
  }, 0)
}

function sharpest(s: State, c: Cord) {
  const path = points(s, c)
  let best = -1,
    max = -1
  c.bends.forEach(({ hole }, i) => {
    const angle = turnAngle(path[i]!, path[i + 1]!, path[i + 2]!)
    if (angle > max + C.EPS || (Math.abs(angle - max) <= C.EPS && hole < best)) {
      best = hole
      max = angle
    }
  })
  return best
}

function snapCheck(s: State, events?: Event[]) {
  for (;;) {
    const broken = s.strings.flatMap((c, string) =>
      c.intact && length(s, c) > c.snap + C.EPS ? [{ string, hole: sharpest(s, c) }] : [],
    )
    if (!broken.length) return
    // Select all popped pegs against the same pre-snap position.
    for (const { string, hole } of broken) {
      const c = s.strings[string]!
      c.intact = false
      c.bends = []
      s.snaps++
      emit(events, s, 'snap', { string, hole })
    }
    const popped = new Set(broken.map((b) => b.hole))
    for (const h of popped) s.pegs[h] = s.playerPegs[h] = false
    for (const hole of popped) removePeg(s, hole, events, 'pop')
  }
}

function choices(s: State, notches: number): Action[] {
  const actions: Action[] = [{ type: 'decline', notches }]
  switch (gate(s) % 4) {
    case 0:
      for (let hole = 0; hole < C.HOLES; hole++)
        if (clear(s, hole) || pinTarget(s, hole)) actions.push({ type: 'peg', hole, notches })
      break
    case 1:
      s.pegs.forEach((p, hole) => {
        if (p) actions.push({ type: 'pull', hole, notches })
      })
      break
    case 2:
      if (s.strings.some((c) => c.intact)) actions.push({ type: 'draw', notches })
      break
    case 3:
      if (s.slack > 0) {
        s.strings.forEach((c, string) => {
          if (c.intact) actions.push({ type: 'slack', notches, string })
        })
      }
      break
  }
  return actions
}

export function isTerminal(s: State) {
  return s.snaps >= C.SNAP_LIMIT || s.turn > C.TURNS
}

// During play show what the intact bonus would contribute if play ended now.
export function score(s: State) {
  return s.drawn - s.effort - C.SNAP_COST * s.snaps
}

function advance(s: State, events?: Event[]) {
  windNotch(s, events)
  snapCheck(s, events)
}

export function legalActions(state: State) {
  if (isTerminal(state)) return []
  const s = copy(state)
  const legal: Action[] = []
  for (let n = 1; n < C.POSITIONS; n++) {
    advance(s)
    legal.push(...choices(s, n))
  }
  return legal
}

export function wind(state: State, notches: number) {
  if (isTerminal(state) || !Number.isInteger(notches) || notches <= 0 || notches >= C.POSITIONS) {
    throw new RangeError('Illegal turn')
  }
  const s = copy(state)
  const events: Event[] = []
  const cost = Math.max(0, notches - C.FREE_NOTCHES) * C.EFFORT_COST
  s.effort += cost
  emit(events, s, 'turn', { points: -cost || 0 })
  for (let n = 0; n < notches; n++) advance(s, events)
  return { state: s, events, actions: choices(s, notches) }
}

// When the next stray peg arrives (0 = at the end of this turn) and the hole
// it would take on the current board, if any.
export function strayPeg(s: State): { turns: number; hole: number | undefined } {
  const turns = (C.KNOT_EVERY - (s.turn % C.KNOT_EVERY)) % C.KNOT_EVERY
  for (let i = 0; i < C.HOLES; i++) {
    const hole = s.knots[(s.nextKnot + i) % C.HOLES]!
    if (clear(s, hole)) return { turns, hole }
  }
  return { turns, hole: undefined }
}

function knot(s: State, events?: Event[]) {
  for (let i = 0; i < C.HOLES; i++) {
    const hole = s.knots[s.nextKnot]!
    s.nextKnot = (s.nextKnot + 1) % C.HOLES
    if (clear(s, hole)) {
      s.pegs[hole] = true
      emit(events, s, 'knot', { hole })
      return
    }
  }
  emit(events, s, 'knot')
}

function finish(s: State, action: Action, events?: Event[]) {
  switch (action.type) {
    case 'peg': {
      const pin = pinTarget(s, action.hole)
      s.pegs[action.hole] = s.playerPegs[action.hole] = true
      if (pin) s.strings[pin.string]!.bends.splice(pin.index, 0, { hole: action.hole, side: pin.side })
      emit(events, s, 'peg', { hole: action.hole, ...(pin && { string: pin.string }) })
      if (pin) snapCheck(s, events)
      break
    }
    case 'pull':
      removePeg(s, action.hole, events, 'pull')
      break
    case 'draw': {
      const points = drawValue(s)
      s.drawn += points
      emit(events, s, 'draw', { points })
      break
    }
    case 'slack': {
      // Pay out yarn until the string rests at its current length. Its snap
      // length moves by the same amount, so it regains its full margin.
      const c = s.strings[action.string]!
      const give = Math.max(0, length(s, c) - c.rest)
      c.rest += give
      c.snap += give
      s.slack--
      emit(events, s, 'slack', { string: action.string })
      break
    }
    case 'decline':
      emit(events, s, 'decline')
  }
  if (s.turn % C.KNOT_EVERY === 0) knot(s, events)
  s.turn++
  if (isTerminal(s)) emit(events, s, 'end', { points: score(s) })
}

export function simulateAction(state: State, action: Action) {
  const { state: s, events, actions } = wind(state, action.notches)
  if (
    !actions.some(
      (a) =>
        a.type === action.type &&
        (!('hole' in a) || ('hole' in action && a.hole === action.hole)) &&
        (a.type !== 'slack' || (action.type === 'slack' && a.string === action.string)),
    )
  ) {
    throw new RangeError('Illegal gate action')
  }
  finish(s, action, events)
  return { state: s, events }
}

// Equivalent to mapping simulateAction over legalActions. Share the common
// rotation prefixes and omit playback frames when expanding a search node.
export function* successors(state: State, maxNotches = C.POSITIONS - 1) {
  if (isTerminal(state)) return
  const s = copy(state)
  for (let n = 1; n < C.POSITIONS && n <= maxNotches; n++) {
    if (n > C.FREE_NOTCHES) s.effort += C.EFFORT_COST
    advance(s)
    for (const action of choices(s, n)) {
      const next = copy(s)
      finish(next, action)
      yield { state: next, action }
    }
  }
}
