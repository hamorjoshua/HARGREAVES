import test from 'node:test'
import assert from 'node:assert/strict'
import { boards, targets } from '../src/engine/boards.ts'
import { C, score } from '../src/engine/index.ts'
import { solve, replay } from '../scripts/solver.ts'

test('every offered board has a replayable, full-length Standard win', () => {
  assert.ok(boards.length > 0)
  assert.equal(boards.length, new Set(boards).size)
  for (const seed of boards) {
    const solution = solve(seed)
    const final = replay(seed, solution.actions)
    assert.equal(solution.points, score(final))
    assert.equal(solution.actions.length, C.TURNS)
    assert.ok(score(final) >= targets[1]!, 'Unverified seed ' + seed)
  }
})
