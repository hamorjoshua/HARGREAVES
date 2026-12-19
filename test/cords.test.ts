import test from 'node:test'
import assert from 'node:assert/strict'
import { holes, initial, position, simulateAction, wind, type State } from '../src/engine/index.ts'
import { windNotch } from '../src/engine/geometry.ts'
import { cordPaths, pegMotion, R, slackMotion, snapPaths } from '../src/ui/cords.ts'
import { scale, xy } from '../src/ui/art.ts'
import { winding } from '../src/ui/winding.ts'

// Read the end of each straight span and the circular arc that follows it.
function wraps(s: State, string: number) {
  const path = cordPaths(s)[string]!.d
  return Array.from(path.matchAll(/L([^A]+)A([^L]+)/g), ([, line, arc]) => {
    const [x, y] = line!.split(',').map(Number)
    const [radius, , , large, sweep] = arc!.split(' ').map(Number)
    return { x: x!, y: y!, radius: radius!, large, sweep }
  })
}

test('both knot markers stay centered on their icons through winding and snaps', () => {
  const sample = winding(initial(41))
  for (const offset of [0, 0.7, 6, 8, 7.9]) {
    const s = sample(offset)
    const paths = cordPaths(s)
    const icon = (i: number) => xy(scale(position(i, s.rotation), R))
    s.strings.forEach(({ a, b, intact }, i) => {
      // The live path endpoints are the origins of the SVG markers.
      const path = paths[i]
      if (!intact) return assert.equal(path, undefined)
      assert.ok(path?.d.startsWith('M' + icon(a)))
      assert.ok(path?.d.endsWith(icon(b)))
    })
  }
})

test('simultaneous collinear catches wrap opposite sides, even at zero turn angle', () => {
  const s = initial(1)
  s.pegs = s.pegs.map((_, i) => i === 0 || i === 3)
  s.strings = [{ ...s.strings[0]!, a: 0, b: 6, rest: 2, snap: 3.5 }]
  windNotch(s)
  const arcs = wraps(s, 0)
  assert.deepEqual(
    arcs.map((a) => a.sweep),
    [0, 1],
  )
  for (const [i, hole] of [0, 3].entries()) {
    const center = scale(holes[hole]!, R)
    const { x, y, radius } = arcs[i]!
    assert.equal(radius, 11, 'the yarn hugs the wooden stem inside the overhanging cap')
    assert.ok(Math.abs(Math.hypot(x - center.x, y - center.y) - radius) < 1e-6)
    assert.equal(x < center.x, i === 0)
  }
})

test('the approaching and departing yarn stays on the same side through each contact', () => {
  const sample = winding(initial(41))
  for (const angle of [15.5, 15.8, 16, 97.99, 98]) {
    const arc = wraps(sample(angle / 30), 0)[0]!
    assert.equal(arc.sweep, 1)
    assert.ok(arc.x < holes[11]!.x * R)
    assert.equal(arc.large, 0)
  }
  // Two visible pin edges split the same underlying segment on board 40.
  const crowded = winding(initial(40))
  for (const angle of [42, 43, 44]) {
    assert.deepEqual(
      wraps(crowded(angle / 30), 5).map((a) => a.sweep),
      [0, 0, 1],
    )
  }
})

test('shared wraps separate and plucking holds the pin contacts and rim fixed', () => {
  const s = wind(initial(41), 6).state
  const from = structuredClone(s)
  const radii = [1, 3, 5].map((i) => wraps(s, i)[0]!.radius)
  assert.ok(radii[0]! < radii[1]! && radii[1]! < radii[2]!)
  const rest = cordPaths(s)
  const moving = cordPaths(s, 1, 0.75)
  assert.match(moving[1]!.d, /Q/)
  assert.equal(moving[1]!.d.replace(/Q[^ ]+ /g, 'L'), rest[1]!.d)
  assert.deepEqual(moving[3], rest[3])
  assert.deepEqual(s, from)
})

test('Slack bows just the chosen string, keeping both knots and every contact fixed', () => {
  const { state } = simulateAction(initial(41), { type: 'slack', notches: 5, string: 1 })
  const rest = cordPaths(state)
  const sample = slackMotion(state, 1)
  const moving = sample(0.4)
  assert.match(moving[1]!.d, /Q/)
  assert.match(moving[1]!.d, /A/)
  assert.equal(moving[1]!.d.replace(/Q[^ ]+ /g, 'L'), rest[1]!.d)
  rest.forEach((path, i) => {
    if (i !== 1) assert.deepEqual(moving[i], path)
  })
  assert.deepEqual(sample(0), rest)
  assert.deepEqual(sample(1), rest)
})

test('a pressed peg pushes the yarn to the far side and snapped strings disappear', () => {
  const s = initial(41)
  const pressed = simulateAction(s, { type: 'peg', hole: 8, notches: 4 }).state
  const pin = scale(holes[8]!, R)
  assert.ok(wraps(pressed, 4)[0]!.y < pin.y)
  const snapped = wind(s, 8).state
  assert.equal(cordPaths(snapped)[2], undefined)
})

test('a gold peg carries the pressed string from its relaxed line to the collar', () => {
  const start = initial(41)
  const free = wind(start, 4).state
  const held = simulateAction(start, { type: 'peg', hole: 9, notches: 4 }).state
  const motion = pegMotion(held, free, 9)
  const arc = wraps(held, 1)[0]!
  const pin = scale(holes[9]!, R)
  assert.ok(Math.abs(Math.hypot(arc.x - pin.x, arc.y - (pin.y - 3)) - 11) < 1e-6)
  assert.deepEqual(motion.paths(0, 0), cordPaths(free))
  assert.deepEqual(motion.paths(1, 0), cordPaths(held))
  const halfway = motion.paths(0.5, 0)
  assert.notDeepEqual(halfway[1], cordPaths(held)[1])
  assert.notDeepEqual(halfway[1], cordPaths(free)[1])
  assert.deepEqual(halfway[0], cordPaths(free)[0])
})

test('pulling a shared gold peg releases both strands together', () => {
  const start = simulateAction(initial(41), { type: 'peg', hole: 3, notches: 4 }).state
  const held = wind(start, 3).state
  const free = simulateAction(start, { type: 'pull', hole: 3, notches: 3 }).state
  const motion = pegMotion(held, free, 3)
  const halfway = motion.paths(0.5, 0)
  for (const i of [4, 5]) {
    assert.notDeepEqual(halfway[i], cordPaths(held)[i])
    assert.notDeepEqual(halfway[i], cordPaths(free)[i])
    assert.doesNotMatch(halfway[i]!.d, /NaN|Infinity/)
  }
  assert.deepEqual(motion.paths(0, 0), cordPaths(free))
})

test('a snap splits the wrapped path at the peg and keeps each half tied to its icon', () => {
  const { events } = wind(initial(41), 8)
  const i = events.findIndex((e) => e.type === 'snap')
  const before = events[i - 1]!.state
  const { string, hole } = events[i]!
  const cord = before.strings[string!]!
  const original = cordPaths(before)[string!]!.d
  const halves = snapPaths(before, string!, hole!)
  assert.ok(original.startsWith(halves[0]!))
  assert.equal(halves.join('').match(/A/g)?.length, 2, 'the two earlier wraps remain')
  const pin = scale(holes[hole!]!, R)
  for (const [side, icon] of [cord.a, cord.b].entries()) {
    const path = halves[side]!
    assert.ok(path.startsWith('M' + xy(scale(position(icon, before.rotation), R))))
    const [x, y] = path.split('L').at(-1)!.split(',').map(Number)
    assert.ok(Math.abs(Math.hypot(x! - pin.x, y! - pin.y) - 16) < 1e-6)
    assert.equal(x! < pin.x, side === 0)
  }
})
