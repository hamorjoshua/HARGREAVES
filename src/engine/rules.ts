export const C = {
  POSITIONS: 12,
  STRINGS: 6,
  HOLES: 12,
  R_IN: 0.35,
  R_OUT: 0.7,
  MIN_SPAN: 4,
  SNAP_MARGIN: 0.75,
  SUBSTEPS: 30,
  START_PEGS: 3,
  PEG_CLEARANCE: 0.05,
  PIN_RANGE: 0.18, // a peg this close to one string segment presses into it
  FREE_NOTCHES: 2,
  EFFORT_COST: 1,
  KNOT_EVERY: 8,
  TURNS: 24,
  SNAP_LIMIT: 3,
  DRAW_BASE: 1,
  DEEP_BONUS: 1,
  SLACK_USES: 2, // each use returns one string to zero tension
  SNAP_COST: 16,
  TIGHT_AT: 0.5, // tension at which a string's bends pay TIGHT_MULTIPLIER times
  TIGHT_MULTIPLIER: 2,
  EPS: 1e-9, // distance for contact and roundoff at geometric boundaries
  FLAGS: {
    PREVIEW: 'off',
    LINK_PAYMENT: false,
    NO_CROSSING: false,
    MAJORITY: false,
    ENCLOSURE: false,
    RESTRING: false,
    COUNTER_TURN: false,
  },
} as const

export interface Flags {
  PREVIEW?: 'off' | 'partial' | 'full'
  LINK_PAYMENT?: boolean
  // Reserved until their scoring and timing rules are specified.
  NO_CROSSING?: false
  MAJORITY?: false
  ENCLOSURE?: false
  RESTRING?: false
  COUNTER_TURN?: false
}

export interface Point {
  x: number
  y: number
}
export interface Bend {
  hole: number
  side: number
}
export interface Cord {
  a: number
  b: number
  rest: number
  snap: number
  bends: Bend[]
  intact: boolean
}

export interface State {
  seed: number
  rng: number
  flags: Flags
  rotation: number
  turn: number
  drawn: number
  effort: number
  snaps: number
  slack: number
  strings: Cord[]
  pegs: boolean[]
  playerPegs: boolean[]
  knots: number[]
  nextKnot: number
}

export type Action = { notches: number } & (
  | { type: 'peg'; hole: number }
  | { type: 'pull'; hole: number }
  | { type: 'draw' }
  | { type: 'slack'; string: number }
  | { type: 'decline' }
)

export type Event = {
  type: Action['type'] | 'turn' | 'wind' | 'snap' | 'pop' | 'catch' | 'release' | 'knot' | 'end'
  state: State
  string?: number
  hole?: number
  points?: number
}

export function copy(s: State): State {
  return {
    ...s,
    pegs: [...s.pegs],
    flags: { ...s.flags },
    playerPegs: [...s.playerPegs],
    knots: [...s.knots],
    strings: s.strings.map((c) => ({ ...c, bends: c.bends.map((b) => ({ ...b })) })),
  }
}

export function emit(
  events: Event[] | undefined,
  s: State,
  type: Event['type'],
  data: Partial<Pick<Event, 'hole' | 'string' | 'points'>> = {},
) {
  events?.push({ type, state: copy(s), ...data })
}
