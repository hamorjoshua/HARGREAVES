import { C, wind, type State } from '../engine/index.ts'

export const cost = (n: number) => Math.max(0, n - C.FREE_NOTCHES) * C.EFFORT_COST

// Every shorter turn follows the same contacts. Sample a single sweep in
// either direction so reversing a drag can undo catches and even snaps.
export function winding(start: State) {
  const { events } = wind(start, C.POSITIONS - 1)
  events.reverse()
  return (offset: number): State => {
    const rotation = start.rotation + offset
    // Several contacts, snaps and peg removals can share one angle.
    const { state } = events.find((e) => e.state.rotation <= rotation + C.EPS)!
    return { ...state, rotation, effort: start.effort + cost(Math.round(offset)) }
  }
}
