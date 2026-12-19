import { C, wind, type Event, type State } from '../engine/index.ts'

export const cost = (n: number) => Math.max(0, n - C.FREE_NOTCHES) * C.EFFORT_COST

// Every shorter turn follows the same contacts. Sample a single sweep in
// either direction so reversing a drag can undo catches and even snaps.
export function winding(start: State, onSnap?: (previous: State, event: Event) => void) {
  const { events } = wind(start, C.POSITIONS - 1)
  const snaps = events.flatMap((event, i) =>
    event.type === 'snap' ? [{ previous: events[i - 1]!.state, event }] : [],
  )
  let last = start.rotation
  events.reverse()
  return (offset: number): State => {
    const rotation = start.rotation + offset
    // A fast drag may cross several breaks before the next paint.
    for (const { previous, event } of snaps) {
      const at = event.state.rotation
      if (last + C.EPS < at && at <= rotation + C.EPS) onSnap?.(previous, event)
    }
    last = rotation
    // Several contacts, snaps and peg removals can share one angle.
    const { state } = events.find((e) => e.state.rotation <= rotation + C.EPS)!
    return { ...state, rotation, effort: start.effort + cost(Math.round(offset)) }
  }
}
