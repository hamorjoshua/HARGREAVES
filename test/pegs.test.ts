import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/engine/index.ts'
import { goldPeg, woodPeg, strayPin, placesPeg, placement } from '../src/ui/pegs.ts'

test('every peg has a shaft behind the socket lip and a separate head above the yarn', () => {
  for (const peg of [woodPeg, goldPeg, strayPin]) {
    assert.match(peg.shaft, /clip-path="url\(#socket-mouth\)"/)
    const ref = peg.shaft.match(/href="(#[^"]+)"/)?.[1]
    assert.ok(ref && peg.head.includes(`href="${ref}"`))
    assert.match(peg.head, /clip-path=/)
  }
})

test('stray pegs get the same placement animation unless there is no room', () => {
  const state = initial(41)
  assert.ok(placesPeg({ type: 'peg', state, hole: 0 }))
  assert.ok(placesPeg({ type: 'knot', state, hole: 0 }))
  assert.ok(!placesPeg({ type: 'knot', state }))
  assert.ok(!placesPeg({ type: 'pop', state, hole: 0 }))
})

test('the peg finishes carrying the yarn before descending straight into its socket', () => {
  for (const offset of [undefined, { x: -43, y: 14 }, { x: 12, y: -31 }]) {
    let lift = 1
    let descending = false
    for (let frame = 0; frame <= 60; frame++) {
      const pose = placement(frame / 60, offset)
      assert.ok(pose.lift <= lift)
      lift = pose.lift
      if (lift > 0 && lift < 1) descending = true
      if (lift < 1) {
        assert.ok(pose.x === 0 && pose.y === 0)
        if (offset) assert.equal(pose.pressure, 1)
      } else if (offset) {
        assert.ok(Math.abs(pose.x - offset.x * (1 - pose.pressure)) < 1e-8)
        assert.ok(Math.abs(pose.y - offset.y * (1 - pose.pressure)) < 1e-8)
      }
    }
    assert.ok(descending)
    assert.equal(lift, 0)
    assert.equal(placement(1, offset).opacity, 1)
  }
})
