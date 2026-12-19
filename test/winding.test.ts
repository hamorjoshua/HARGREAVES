import test from 'node:test'
import assert from 'node:assert/strict'
import { C, holes, initial, points, position, simulateAction, wind } from '../src/engine/index.ts'
import { playbackFrames, winding } from '../src/ui/winding.ts'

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

test('a tap winds continuously through every contact up to the first snap', () => {
  const start = initial(41)
  const { events } = wind(start, 11)
  const frames = playbackFrames(start, events)
  assert.deepEqual(frames.map((f) => f.event.type), ['turn', 'wind', 'snap', 'pop', 'wind'])
  const first = frames[1]!
  const drag = winding(start)
  assert.equal(first.event.state.rotation, 8)
  for (let step = 0; step < 240; step++) {
    const tapped = first.sample!(step / 240)
    const dragged = drag(step / 30)
    assert.deepEqual(tapped.strings, dragged.strings)
    assert.deepEqual(tapped.pegs, dragged.pegs)
  }
  assert.deepEqual(first.sample!(1), frames[2]!.previous)
  const resumed = frames.at(-1)!
  assert.deepEqual(resumed.sample!(0), frames[3]!.event.state)
  assert.deepEqual(resumed.sample!(1), events.at(-1)!.state)
})

test('simultaneous snaps share one pause and each popped peg is resolved', () => {
  const start = initial(22)
  const { events, state } = wind(start, 5)
  const frames = playbackFrames(start, events)
  const breaks = frames.filter((f) => f.breaks)
  assert.equal(breaks.length, 1)
  assert.deepEqual(breaks[0]!.breaks, events.filter((e) => e.type === 'snap'))
  assert.equal(breaks[0]!.breaks!.length, 3)
  assert.equal(frames.filter((f) => f.event.type === 'pop').length, 3)
  assert.deepEqual(frames.at(-1)!.event.state, state)
})

test('pulling a wooden peg plays all releases and new catches together', () => {
  const start = initial(41)
  const stage = wind(start, 7)
  const result = simulateAction(start, { type: 'pull', notches: 7, hole: 6 })
  const events = result.events.slice(stage.events.length)
  assert.ok(events.some((e) => e.type === 'release') && events.some((e) => e.type === 'catch'))
  const frames = playbackFrames(stage.state, events)
  assert.equal(frames.length, 1)
  assert.ok(frames[0]!.lifting)
  assert.deepEqual(frames[0]!.event.state, events.at(-1)!.state)
})
