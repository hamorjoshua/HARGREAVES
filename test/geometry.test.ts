import test from 'node:test'
import assert from 'node:assert/strict'
import {
  C,
  initial,
  points,
  position,
  length,
  tension,
  drawValue,
  stringValue,
  pinTarget,
  simulateAction,
  type Event,
  type Cord,
} from '../src/engine/index.ts'
import { clear, windNotch, removePeg } from '../src/engine/geometry.ts'

function diametric(pegs: number[]) {
  const c: Cord = { a: 0, b: 6, rest: 2, snap: 2 * (1 + C.SNAP_MARGIN), bends: [], intact: true }
  const s = initial(1)
  s.strings = [c]
  s.pegs = s.pegs.map((_, i) => pegs.includes(i))
  return { s, c }
}

test('the right side of a vertical diameter catches h0 exactly at 30°', () => {
  const { s, c } = diametric([0])
  assert.deepEqual(position(0), { x: 0, y: 1 })
  windNotch(s)
  assert.deepEqual(c.bends, [{ hole: 0, side: 1 }])
  assert.equal(points(s, c).length, 3)
  assert.ok(Math.abs(length(s, c) - 2) < C.EPS)
  windNotch(s)
  const expected =
    Math.sqrt(1 + C.R_IN ** 2 - Math.sqrt(3) * C.R_IN) +
    Math.sqrt(1 + C.R_IN ** 2 + Math.sqrt(3) * C.R_IN)
  assert.ok(Math.abs(length(s, c) - expected) < C.EPS)
  assert.ok(Math.abs(tension(s, c) - (expected - 2) / (2 * C.SNAP_MARGIN)) < C.EPS)
})

test('the same bend releases when the opposite endpoint reaches 30°', () => {
  const { s, c } = diametric([0])
  s.rotation = 6
  c.bends = [{ hole: 0, side: 1 }]
  const events: Event[] = []
  windNotch(s, events)
  assert.deepEqual(c.bends, [])
  assert.deepEqual(
    events.map((e) => e.type),
    ['release', 'wind'],
  )
  assert.equal(events[0]!.hole, 0)
})

test('simultaneous opposite contacts in the last substep form an S, ordered from a to b', () => {
  const { s, c } = diametric([0, 3])
  windNotch(s)
  assert.deepEqual(c.bends, [
    { hole: 0, side: 1 },
    { hole: 3, side: -1 },
  ])
  windNotch(s)
  assert.deepEqual(c.bends, [
    { hole: 0, side: 1 },
    { hole: 3, side: -1 },
  ])
})

test('both moving ends keep their simultaneous catches on an already bent cord', () => {
  const { s, c } = diametric([1, 2, 4, 5])
  s.rotation = 6
  c.bends = [
    { hole: 1, side: 1 },
    { hole: 4, side: -1 },
  ]
  const events: Event[] = []
  windNotch(s, events)
  assert.deepEqual(
    events.map((e) => e.type),
    ['catch', 'catch', 'wind'],
  )
  assert.deepEqual(c.bends, [
    { hole: 2, side: 1 },
    { hole: 1, side: 1 },
    { hole: 4, side: -1 },
    { hole: 5, side: -1 },
  ])
})

test('a full lap around one peg has exactly one catch and one release', () => {
  const { s, c } = diametric([2])
  const events: Event[] = []
  for (let i = 0; i < C.POSITIONS; i++) windNotch(s, events)
  assert.deepEqual(
    events.filter((e) => e.type !== 'wind').map((e) => [e.type, e.hole, e.state.rotation]),
    [
      ['catch', 2, 5],
      ['release', 2, 11],
    ],
  )
  assert.deepEqual(c.bends, [])
  assert.equal(s.rotation, C.POSITIONS)
  assert.equal(length(s, c), 2)
})

test('pegs outside a rotating chord’s swept area are untouched', () => {
  const { s, c } = diametric([0, 1, 2, 3, 4, 5])
  c.b = 4 // offset cos(60°) = 0.5, greater than the entire inner radius
  for (let i = 0; i < C.POSITIONS; i++) {
    windNotch(s)
    assert.deepEqual(c.bends, [])
  }
})

test('releasing a deep bend catches a shallower peg inside its triangle', () => {
  const { s, c } = diametric([2, 8])
  // h8 (120°) on the right, h2 (150°) at half radius between h8 and q6.
  c.bends = [{ hole: 8, side: -1 }]
  const events: Event[] = []
  removePeg(s, 8, events)
  assert.deepEqual(c.bends, [{ hole: 2, side: -1 }])
  assert.deepEqual(
    events.map((e) => e.type),
    ['release', 'catch'],
  )
  assert.ok(!s.pegs[8] && s.pegs[2])
})

test('clearance includes wrapped segments, ignoring broken strings', () => {
  const { s, c } = diametric([])
  assert.equal(clear(s, 6), false)
  assert.equal(clear(s, 0), true)
  c.intact = false
  assert.equal(clear(s, 6), true)
})

test('an obtuse turn earns the deep bonus', () => {
  const { s, c } = diametric([9])
  c.b = 4
  c.bends = [{ hole: 9, side: 1 }]
  // q0 -> h9 goes down, h9 -> q4 goes right and up. Slack keeps it below TIGHT_AT.
  c.snap = 100
  assert.ok(tension(s, c) < C.TIGHT_AT)
  assert.equal(stringValue(s, c), C.DRAW_BASE + C.DEEP_BONUS)
})

test('a tight string pays its bends multiplied', () => {
  const { s, c } = diametric([9])
  c.b = 4
  c.bends = [{ hole: 9, side: 1 }]
  c.rest = length(s, c) - 0.5
  c.snap = length(s, c) + 0.5
  assert.ok(Math.abs(tension(s, c) - 0.5) < C.EPS)
  assert.equal(stringValue(s, c), C.TIGHT_MULTIPLIER * (C.DRAW_BASE + C.DEEP_BONUS))
  c.rest = length(s, c) - 0.4
  assert.equal(stringValue(s, c), C.DRAW_BASE + C.DEEP_BONUS)
})

test('Draw scores every intact string, and a snapped string scores nothing', () => {
  const { s, c } = diametric([9])
  c.b = 4
  c.bends = [{ hole: 9, side: 1 }]
  c.snap = 100
  const twin: Cord = { ...c, a: 6, b: 10, bends: [{ hole: 9, side: 1 }] }
  s.strings.push(twin)
  assert.equal(drawValue(s), stringValue(s, c) + stringValue(s, twin))
  twin.intact = false
  assert.equal(drawValue(s), stringValue(s, c))
})

test('two catches 0.073° apart in one substep are resolved in sweep order', () => {
  // The ray h0→h6 meets the unit circle at -7.38962°. Its endpoint
  // q11 therefore reaches h6 after 22.61038°. The ray h7→h8 has
  // x = .7 sin(60°), so q4 reaches it after 60° - asin(.7 sin(60°))
  // = 22.68348°. Both events are inside the same 22°–23° interval.
  const { s, c } = diametric([0, 6, 7, 8])
  c.a = 11
  c.b = 4
  c.bends = [
    { hole: 0, side: 1 },
    { hole: 7, side: -1 },
  ]
  const events: Event[] = []
  windNotch(s, events)
  const caught = events.filter((e) => e.type === 'catch')
  assert.deepEqual(
    caught.map((e) => e.hole),
    [6, 8],
  )
  assert.ok(caught[0]!.state.rotation < caught[1]!.state.rotation)
  assert.deepEqual(c.bends, [
    { hole: 6, side: 1 },
    { hole: 0, side: 1 },
    { hole: 7, side: -1 },
    { hole: 8, side: -1 },
  ])
})

test('Pull catches a peg exactly on the new straight segment', () => {
  const { s, c } = diametric([6, 8])
  c.bends = [{ hole: 8, side: -1 }]
  removePeg(s, 8)
  assert.deepEqual(c.bends, [{ hole: 6, side: -1 }])
})

test('Pull collapses consecutive visits to the same peg into one support', () => {
  const { s, c } = diametric([0, 7])
  c.bends = [
    { hole: 0, side: 1 },
    { hole: 7, side: 1 },
    { hole: 0, side: -1 },
  ]
  removePeg(s, 7)
  assert.deepEqual(c.bends, [{ hole: 0, side: -1 }])
})

test('link payment applies only to player-placed bends when enabled', () => {
  const { s, c } = diametric([0])
  c.bends = [{ hole: 0, side: -1 }]
  c.snap = 100
  const base = drawValue(s)
  s.flags.LINK_PAYMENT = true
  assert.equal(drawValue(s), base)
  s.playerPegs[0] = true
  assert.equal(drawValue(s), base + 1)
  removePeg(s, 0)
  assert.equal(s.playerPegs[0], false)
})

test('a peg pressed beside a string bends it on the far side', () => {
  // h0 sits at 30°, radius R_IN: 0.175 to the right of the vertical diameter.
  const { s, c } = diametric([])
  s.rotation = 11
  s.turn = 1
  const { state, events } = simulateAction(s, { type: 'peg', hole: 0, notches: 1 })
  const pinned = state.strings[0]!
  assert.equal(pinned.bends.length, 1)
  assert.equal(pinned.bends[0]!.hole, 0)
  const h0 = { x: C.R_IN * Math.sin(Math.PI / 6), y: C.R_IN * Math.cos(Math.PI / 6) }
  const expected = Math.hypot(h0.x, 1 - h0.y) + Math.hypot(h0.x, 1 + h0.y)
  assert.ok(Math.abs(length(state, pinned) - expected) < 1e-9)
  assert.ok(state.playerPegs[0])
  assert.equal(events.find((e) => e.type === 'peg')!.string, 0)
  assert.equal(c.bends.length, 0, 'input state unchanged')
})

test('a pin is refused when another peg lies in the pushed triangle', () => {
  const { s } = diametric([6])
  assert.equal(pinTarget(s, 0), undefined)
  const { s: open } = diametric([])
  assert.deepEqual(pinTarget(open, 0), { string: 0, index: 0, side: pinTarget(open, 0)!.side })
  assert.equal(pinTarget(open, 7), undefined, 'h7 is too far from the string')
})
