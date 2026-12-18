import test from 'node:test'
import assert from 'node:assert/strict'
import {
  C,
  initial,
  gate,
  gateString,
  simulateAction,
  legalActions,
  isTerminal,
  score,
  successors,
  wind,
  strayPeg,
} from '../src/engine/index.ts'

test('deals use valid matchings, three distinct pegs and a reproducible knot order', () => {
  for (let seed = 1; seed <= 32; seed++) {
    const s = initial(seed)
    assert.deepEqual(s, initial(seed))
    assert.equal(new Set(s.strings.flatMap((c) => [c.a, c.b])).size, C.POSITIONS)
    for (const c of s.strings) {
      const d = Math.abs(c.a - c.b)
      assert.ok(Math.min(d, C.POSITIONS - d) >= C.MIN_SPAN)
    }
    assert.equal(s.pegs.filter(Boolean).length, C.START_PEGS)
    assert.equal(new Set(s.knots).size, C.HOLES)
  }
})

test('legalActions enumerates every decline and all solver moves, preserving the input', () => {
  for (const seed of [1, 7, 13]) {
    const s = initial(seed)
    const before = structuredClone(s)
    const actions = legalActions(s)
    assert.deepEqual(
      actions.filter((a) => a.type === 'decline').map((a) => a.notches),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    )
    const options = [...successors(s)]
    assert.deepEqual(
      actions,
      options.map((o) => o.action),
    )
    for (const option of options) {
      const { state, events } = simulateAction(s, option.action)
      assert.deepEqual(state, option.state)
      assert.deepEqual(state, JSON.parse(JSON.stringify(state)))
      assert.deepEqual({ state, events }, simulateAction(s, option.action))
    }
    assert.deepEqual(s, before)
  }
})

test('invalid turns, mismatched gate actions, and nonexistent peg targets are rejected', () => {
  const s = initial(1)
  for (const notches of [0, -1, 12, 1.5, NaN]) {
    assert.throws(() => simulateAction(s, { type: 'decline', notches }), RangeError)
  }
  assert.throws(() => simulateAction(s, { type: 'draw', notches: 1 }), RangeError)
  assert.throws(() => simulateAction(s, { type: 'pull', notches: 3, hole: -1 }), RangeError)
})

test('gate, effort, slack and knot order', () => {
  const s = initial(8)
  s.pegs.fill(false)
  const { state: a } = simulateAction(s, { type: 'slack', notches: 1 })
  assert.equal(gate(a), 11)
  assert.equal(a.slack, C.SLACK_USES - 1)
  const old = s.strings[a.strings.indexOf(gateString(a))]!
  assert.equal(gateString(a).snap, old.snap + C.SLACK_UNIT)
  assert.equal(gateString(a).rest, old.rest + C.SLACK_UNIT)
  let b = simulateAction(a, { type: 'decline', notches: 4 }).state
  assert.equal(b.effort, (4 - C.FREE_NOTCHES) * C.EFFORT_COST)
  while (b.turn % C.KNOT_EVERY !== 0) b = simulateAction(b, { type: 'decline', notches: 1 }).state
  b.pegs.fill(false)
  const { state: d, events } = simulateAction(b, { type: 'decline', notches: 1 })
  assert.equal(d.pegs.filter(Boolean).length, 1)
  assert.equal(d.pegs[events.at(-1)!.hole!], true)
  assert.deepEqual(
    events.map((e) => e.type),
    ['turn', 'wind', 'decline', 'knot'],
  )
})

test('all over-limit strings snap before a shared peg pops, then end is checked', () => {
  const s = initial(1)
  s.pegs.fill(false)
  s.pegs[0] = true
  s.rotation = 3
  // Force an exact concurrent overload on one shared bend.
  s.strings = Array.from({ length: C.SNAP_LIMIT }, () => ({
    a: 10,
    b: 4,
    rest: 2,
    snap: 2.01,
    intact: true,
    bends: [{ hole: 0, side: 1 }],
  }))
  const { state, events } = simulateAction(s, { type: 'decline', notches: 1 })
  assert.equal(state.snaps, 3)
  assert.equal(state.pegs[0], false)
  assert.deepEqual(
    events.map((e) => e.type),
    ['turn', 'wind', 'snap', 'snap', 'snap', 'pop', 'decline', 'end'],
  )
  assert.deepEqual(
    events.filter((e) => e.type === 'snap').map((e) => e.string),
    [0, 1, 2],
  )
  assert.equal(isTerminal(state), true)
  assert.deepEqual(legalActions(state), [])
})

test('the last turn includes gate action, knot and final scoring', () => {
  const s = initial(3)
  s.turn = C.TURNS
  s.pegs.fill(false)
  s.drawn = 7
  s.effort = 1
  const preview = wind(s, 4)
  const peg = preview.actions.find((a) => a.type === 'peg')!
  const { state, events } = simulateAction(s, peg)
  assert.equal(isTerminal(state), true)
  assert.deepEqual(
    events.slice(-3).map((e) => e.type),
    ['peg', 'knot', 'end'],
  )
  assert.equal(score(state), 7 - 1 - (4 - C.FREE_NOTCHES) * C.EFFORT_COST - C.SNAP_COST * state.snaps)
  assert.throws(() => simulateAction(state, { type: 'decline', notches: 1 }), RangeError)
})

test('a snapped cord pops the lowest-index peg in a symmetric tie and relieves survivors', () => {
  const s = initial(1)
  s.pegs.fill(false)
  s.pegs[0] = s.pegs[3] = true
  // A diameter initially at 30° forms equal and opposite turns at h0
  // and h3 when carried to 60°. Here h3 is first along the cord.
  s.strings = [
    {
      a: 7,
      b: 1,
      rest: 2,
      snap: 2.01,
      intact: true,
      bends: [
        { hole: 3, side: 1 },
        { hole: 0, side: -1 },
      ],
    },
    {
      a: 1,
      b: 7,
      rest: 2,
      snap: 3,
      intact: true,
      bends: [
        { hole: 0, side: 1 },
        { hole: 3, side: -1 },
      ],
    },
    { a: 11, b: 5, rest: 2, snap: 3, intact: true, bends: [] },
  ]
  const { state, events } = wind(s, 1)
  assert.deepEqual(
    events.filter((e) => e.type === 'pop').map((e) => e.hole),
    [0],
  )
  assert.equal(state.strings[0]!.intact, false)
  assert.equal(state.strings[1]!.intact, true)
  assert.deepEqual(state.strings[1]!.bends, [{ hole: 3, side: -1 }])
  assert.equal(state.pegs[3], true)
})

test('no knot is added if all holes are occupied or lie against strings', () => {
  const s = initial(1)
  s.turn = C.KNOT_EVERY
  s.pegs.fill(false)
  // Six diameters cover all angles used by the holes.
  s.strings = Array.from({ length: C.STRINGS }, (_, i) => ({
    a: i,
    b: i + 6,
    rest: 2,
    snap: 3,
    intact: true,
    bends: [],
  }))
  const { state, events } = simulateAction(s, { type: 'decline', notches: 1 })
  assert.equal(state.nextKnot, 0)
  assert.equal(events.at(-1)!.type, 'knot')
  assert.equal(events.at(-1)!.hole, undefined)
  assert.equal(state.pegs.some(Boolean), false)
})

test('an empty slack pool leaves only decline, and Draw needs one intact string anywhere', () => {
  const s = initial(8)
  s.slack = 0
  assert.deepEqual(wind(s, 1).actions, [{ type: 'decline', notches: 1 }])
  const c = s.strings.find((c) => c.a === 10 || c.b === 10)!
  c.intact = false
  s.snaps = 1
  assert.deepEqual(
    wind(s, 2).actions.map((a) => a.type),
    ['decline', 'draw'],
  )
  for (const other of s.strings) other.intact = false
  assert.deepEqual(wind(s, 2).actions, [{ type: 'decline', notches: 2 }])
})

test('strayPeg counts down to the knot turn and names the hole the knot takes', () => {
  let s = initial(5)
  for (let t = 1; t < C.KNOT_EVERY; t++) {
    assert.equal(strayPeg(s).turns, C.KNOT_EVERY - t)
    s = simulateAction(s, { type: 'decline', notches: 1 }).state
  }
  const { turns, hole } = strayPeg(s)
  assert.equal(turns, 0)
  const { events } = simulateAction(s, { type: 'decline', notches: 1 })
  // Winding can change which holes are clear, so compare against the board the knot saw.
  const knot = events.find((e) => e.type === 'knot')!
  const atKnot = events[events.indexOf(knot) - 1]!.state
  assert.equal(knot.hole, strayPeg({ ...atKnot, turn: s.turn }).hole)
  assert.ok(hole === undefined || typeof hole === 'number')
})
