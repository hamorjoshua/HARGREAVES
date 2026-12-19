import {
  C,
  initial,
  isTerminal,
  score,
  simulateAction,
  successors,
  wind,
  tension,
  type Action,
  type State,
} from '../src/engine/index.ts'

// Each candidate has completed all notches, snap checks, the gate action
// and any knot. Since every turn must wind at least one notch, look one
// forced turn ahead: count the snaps that even the gentlest next turn (one to
// three notches) cannot avoid.
function evaluate(s: State) {
  if (isTerminal(s)) return score(s) - (s.turn <= C.TURNS ? 4 : 0)
  const load = s.strings.reduce((sum, c) => sum + (c.intact ? tension(s, c) : 0), 0)
  let danger = Infinity
  for (let n = 1; n <= C.FREE_NOTCHES; n++) danger = Math.min(danger, wind(s, n).state.snaps - s.snaps)
  return score(s) - 6 * danger - 2 * s.snaps - 0.6 * load + 0.04 * (C.SLACK_USES - s.slack)
}

export function bot(seed: number) {
  let state = initial(seed)
  const actions: Action[] = []
  while (!isTerminal(state)) {
    let best
    for (const move of successors(state)) {
      const rating = evaluate(move.state)
      if (!best || rating > best.rating) best = { ...move, rating }
    }
    actions.push(best!.action)
    state = best!.state
  }
  return { seed, actions, points: score(state) }
}

type Node = { state: State; actions: Action[]; rating: number }

// Use a wider frontier to find routes the one-move bot misses. The
// generator expands only the free turns plus the first paid turn. Winning
// paths are certificates, never claims that the search is exhaustive.
// Leave room for different peg layouts when a spool offers up to six
// variations on the same turn.
export function solve(seed: number, width = 16) {
  let frontier: Node[] = [{ state: initial(seed), actions: [], rating: 0 }]
  let best: Node | undefined
  while (frontier.length) {
    const candidates: Node[] = []
    for (const node of frontier) {
      for (const { state, action } of successors(node.state, C.FREE_NOTCHES + 1)) {
        const child = { state, actions: [...node.actions, action], rating: evaluate(state) }
        if (isTerminal(state)) {
          if (!best || score(state) > score(best.state)) best = child
        } else candidates.push(child)
      }
    }
    frontier = []
    const seen = new Set<string>()
    for (const candidate of candidates.sort((a, b) => b.rating - a.rating)) {
      const key = JSON.stringify(candidate.state)
      if (seen.has(key)) continue
      seen.add(key)
      frontier.push(candidate)
      if (frontier.length >= width) break
    }
  }
  return { seed, actions: best!.actions, points: score(best!.state) }
}

export function replay(seed: number, actions: Action[]) {
  let state = initial(seed)
  for (const action of actions) state = simulateAction(state, action).state
  if (!isTerminal(state)) throw new Error('Incomplete witness')
  return state
}
