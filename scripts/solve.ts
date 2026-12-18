import { solve, replay } from './solver.ts'
import { score } from '../src/engine/index.ts'
import { boards } from '../src/engine/boards.ts'
const seed = Number(process.argv[2] ?? boards[0])
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
  throw new Error('Specify a 32-bit seed')
const result = solve(seed)
const verified = replay(seed, result.actions)
console.log('Seed', seed, 'score', score(verified), 'snaps', verified.snaps)
console.table(result.actions)
