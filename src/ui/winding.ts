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

// Wind continuously between snaps. The engine still decides every bend,
// including contacts between two paints and ties at the same angle.
export function playbackFrames(start: State, events: Event[]) {
  const frames = []
  for (let i = 0; i < events.length; i++) {
    const previous = events[i - 1]?.state ?? start
    const event = events[i]!
    const first = i
    if (event.type === 'snap') {
      // A simultaneous break has a single pre-snap layout and recoil time.
      while (events[i + 1]?.type === 'snap') i++
      frames.push({ previous, event: events[i]!, breaks: events.slice(first, i + 1) })
      continue
    }
    if (event.state.rotation > previous.rotation) {
      while (i + 1 < events.length) {
        const type = events[i + 1]!.type
        if (type !== 'wind' && type !== 'catch' && type !== 'release') break
        i++
      }
      const run = events.slice(first, i + 1).reverse()
      const end = run[0]!
      const distance = end.state.rotation - previous.rotation
      const sample = (f: number) => {
        const rotation = previous.rotation + distance * f
        const state = run.find((e) => e.state.rotation <= rotation + C.EPS)?.state ?? previous
        return { ...state, rotation }
      }
      frames.push({ previous, event: end, sample })
      continue
    }
    // The engine lists releases and secondary catches one by one, but
    // all strands on a removed peg spring back together.
    const removing = event.type === 'pull' || event.type === 'pop'
    while (removing && events[i + 1]?.state.rotation === event.state.rotation) {
      const next = events[i + 1]!
      if (next.type !== 'release' && next.type !== 'catch') break
      i++
    }
    const lifting = removing && previous.pegs[event.hole!]
    frames.push({ previous, event: { ...event, state: events[i]!.state }, lifting })
  }
  return frames
}
