import test from 'node:test'
import assert from 'node:assert/strict'
import { C, holes, initial, points, position, simulateAction, wind } from '../src/engine/index.ts'
import { winding } from '../src/ui/winding.ts'

test('the dial moves between notches and bends stay anchored at the contact angle', () => {
  const start = initial(41)
  const sample = winding(start)
  const cord = start.strings[0]!
  const path = (offset: number) => {
    const s = sample(offset)
    return points(s, s.strings[0]!)
  }
  assert.deepEqual(path(0.25), [position(cord.a, 0.25), position(cord.b, 0.25)])
  // On board 41 the first chord catches the outer peg 16° into the turn.
  for (const offset of [16 / 30, 0.75, 1.5]) {
    assert.deepEqual(path(offset), [position(cord.a, offset), holes[11], position(cord.b, offset)])
  }
  assert.equal(path(3.5).includes(holes[11]!), false)
  assert.equal(path(1.5).includes(holes[11]!), true)
  assert.equal(path(0.5).length, 2)
  assert.deepEqual(start, initial(41))
})

test('scrubbing in both directions matches a real turn at every notch, including snaps', () => {
  const first = initial(41)
  const later = simulateAction(first, { type: 'draw', notches: 2 }).state
  for (const start of [first, later]) {
    const sample = winding(start)
    for (let n = C.POSITIONS - 1; n > 0; n--) {
      assert.deepEqual(sample(n), wind(start, n).state)
    }
    assert.deepEqual(sample(0), start)
  }
  const sample = winding(first)
  assert.equal(sample(8.1).snaps, 1)
  assert.equal(sample(7.9).snaps, 0)
  assert.equal(sample(2.49).effort, 0)
  assert.equal(sample(2.51).effort, 1)
})

test('a drag plays every break once per forward crossing, including simultaneous snaps', () => {
  const seen: number[] = []
  const sample = winding(initial(22), (before, event) => {
    assert.equal(event.type, 'snap')
    assert.equal(before.rotation, event.state.rotation)
    assert.ok(before.strings[event.string!]!.intact)
    assert.ok(!event.state.strings[event.string!]!.intact)
    seen.push(event.string!)
  })
  sample(4.9)
  assert.deepEqual(seen, [])
  sample(5)
  sample(5.2)
  sample(4.8)
  assert.deepEqual(seen, [0, 3, 5])
  sample(5.3)
  assert.deepEqual(seen, [0, 3, 5, 0, 3, 5])
})
