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
  length,
  tension,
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

test('every spool can loosen any intact string, even with its own string broken', () => {
  const s = initial(8)
  s.pegs.fill(false)
  for (const notches of [1, 5, 9]) {
    const before = structuredClone(s)
    const gateCord = gateString(wind(before, notches).state)
    const broken = before.strings.findIndex((c) => c.a === gateCord.a)
    before.strings[broken]!.intact = false
    before.snaps = 1
    const { actions } = wind(before, notches)
    assert.deepEqual(actions, [
      { type: 'decline', notches },
      ...before.strings.flatMap((c, string) => c.intact ? [{ type: 'slack', notches, string }] : []),
    ])
    for (const action of actions) {
      const { state, events } = simulateAction(before, action)
      const expected = structuredClone(before.strings)
      if (action.type === 'slack') {
        const wound = wind(before, notches).state
        const c = wound.strings[action.string]!
        const give = Math.max(0, length(wound, c) - c.rest)
        expected[action.string]!.rest += give
        expected[action.string]!.snap += give
        assert.equal(tension(state, state.strings[action.string]!), 0)
        assert.equal(events.at(-1)!.string, action.string)
        assert.equal(state.slack, before.slack - 1)
      } else assert.equal(state.slack, before.slack)
      assert.deepEqual(state.strings, expected)
    }
    for (const string of [broken, -1, C.STRINGS, 1.5]) {
      assert.throws(() => simulateAction(before, { type: 'slack', notches, string }), RangeError)
    }
  }
})

test('a spool cannot rescue a string that snapped during the turn', () => {
  const s = initial(41)
  const { actions, events } = wind(s, 9)
  const broken = events.find((e) => e.type === 'snap')!.string!
  assert.ok(actions.some((a) => a.type === 'slack'))
  assert.throws(() => simulateAction(s, { type: 'slack', notches: 9, string: broken }), RangeError)
})

test('Slack returns a string near its snap length to zero tension and its full margin', () => {
  // Find a turn that leaves some string close to snapping, then loosen it.
  for (let seed = 1; seed <= 64; seed++) {
    for (const action of legalActions(initial(seed))) {
      if (action.type !== 'slack') continue
      const before = initial(seed)
      const wound = wind(before, action.notches).state
      const c = wound.strings[action.string]!
      if (tension(wound, c) < 0.5) continue
      const { state } = simulateAction(before, action)
      const after = state.strings[action.string]!
      assert.ok(Math.abs(length(state, after) - after.rest) < 1e-9)
      assert.ok(Math.abs(after.snap - after.rest - (c.snap - c.rest)) < 1e-9)
      assert.equal(tension(state, after), 0)
      return
    }
  }
  assert.fail('No tight string reached a spool')
})

test('gate, effort, slack and knot order', () => {
  const s = initial(8)
  s.pegs.fill(false)
  const { state: a } = simulateAction(s, { type: 'slack', notches: 1, string: 0 })
  assert.equal(gate(a), 11)
  assert.equal(a.slack, C.SLACK_USES - 1)
  const give = length(a, a.strings[0]!) - s.strings[0]!.rest
  assert.ok(give >= 0)
  assert.equal(a.strings[0]!.rest, s.strings[0]!.rest + give)
  assert.equal(a.strings[0]!.snap, s.strings[0]!.snap + give)
  assert.equal(tension(a, a.strings[0]!), 0)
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

test('an empty slack pool leaves only decline, and the Score action needs one intact string anywhere', () => {
  const s = initial(8)
  s.slack = 0
  assert.deepEqual(wind(s, 1).actions, [{ type: 'decline', notches: 1 }])
  assert.throws(() => simulateAction(s, { type: 'slack', notches: 1, string: 0 }), RangeError)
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
