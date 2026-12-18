import { bot, solve } from './solver.ts'
import { boards, targets } from '../src/engine/boards.ts'
import { C } from '../src/engine/index.ts'

const count = Number(process.argv[2] ?? 128)
if (!Number.isSafeInteger(count) || count <= 0) throw new Error('Specify a positive seed count')
// Targets are calibrated against a short-horizon planner (beam width 3).
// The one-move bot never sees a peg's delayed value, so it understates play.
const planner = (seed: number) => solve(seed, 3)
const runs = Array.from({ length: count }, (_, i) => planner(i + 1))
const offered = boards.map((seed) => runs[seed - 1] ?? planner(seed))
const pct = (n: number) => (100 * n).toFixed(1) + '%'
console.log('Planner calibration, seeds 1–' + count + ', snap margin ' + pct(C.SNAP_MARGIN))
console.table(
  ['Lesson', 'Standard', 'Distinction'].map((target, i) => ({
    target,
    points: targets[i]!,
    population: pct(runs.filter((r) => r.points >= targets[i]!).length / runs.length),
    offered: pct(offered.filter((r) => r.points >= targets[i]!).length / offered.length),
  })),
)
const dist: Record<number, number> = {}
for (const run of runs) dist[run.points] = (dist[run.points] ?? 0) + 1
console.log('Score histogram', dist)
console.log('Early finishes', runs.filter((r) => r.actions.length < C.TURNS).length, 'of', count)
const bots = Array.from({ length: count }, (_, i) => bot(i + 1).points).sort((a, b) => a - b)
console.log('One-move bot median', bots[Math.floor((bots.length - 1) / 2)])
