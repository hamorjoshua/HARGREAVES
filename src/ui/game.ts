import { Session } from './session.ts'
import {
  ink,
  white,
  danger,
  gold,
  mint,
  disc,
  each,
  group,
  mark,
  scale,
  xy,
  ticks,
  line,
  radial,
  target,
  svg,
  icon,
  btn,
  stats,
  stat,
  prompt,
} from './art.ts'
import {
  C,
  gate,
  gateString,
  pinTarget,
  strayPeg,
  points,
  length,
  holes,
  score,
  isTerminal,
  drawValue,
  simulateAction,
  wind,
  tension,
  type Action,
  type State,
  type Event,
} from '../engine/index.ts'

const words = ['Peg', 'Pull', 'Draw', 'Slack']
const guide = [
  'Place a peg in a highlighted hole. A hole right beside a string presses into it and bends it at once.',
  'Remove a peg. Strings spring toward a straight line and can catch other pegs along the way.',
  'Score every intact string: 1 per bend, 1 extra for every bend of at least 90°, doubled on a tight string.',
  'Loosen the string at the gate. Each of four uses increases its rest and snap lengths by 0.2.',
]
const instructions = `<p><b>Wind strings onto pegs, then Draw to score.</b> Drag the ring clockwise or tap a symbol to bring it to the top gate. The first two notches of each turn are free. Each extra notch costs 1 point.</p>
<p>Strings wind around pegs and get thicker under tension. Draw scores the bends on every intact string, and a string past half its tension pays double. A string that stretches too far snaps and pops its sharpest peg. Crossing strings are safe. Your own pegs are how strings gain bends: press one beside a string to bend it now, or set one where a string will sweep. A stray peg appears every eighth turn if there’s room. The line under the ring counts down to it, and a dashed red circle marks its hole. A string at half tension or more carries a ×2 tag.</p>
<p>Play 24 turns or until three strings snap. Each snap costs 8 points. A snapped string stops scoring and can no longer take Slack.</p>`
let stage: ReturnType<typeof wind> | undefined
let selected = 0,
  drag = 0
const game = new Session({
  name: 'Chords',
  words,
  guide,
  instructions,
  render,
  key,
  hold,
  pending: () => !!(stage || selected),
  clear: () => {
    stage = undefined
    selected = drag = 0
  },
  experiments: { LINK_PAYMENT: 'Draw +1 per bend on a peg you placed' },
})
const R = 249
const base =
  disc(281, '#c9bcec', ink, 3) +
  disc(272, 'none', ink, 1.5) +
  disc(216, '#f1edf7', ink, 2.5) +
  disc(206, 'none', '#a49bb7', 1.3) +
  [C.R_IN, C.R_OUT]
    .map((r) => disc(R * r, 'none', '#a49bb7', 1.5, 0, 0, 'stroke-dasharray="5 6"'))
    .join('') +
  each(6, (i) => line(radial(i * 30, 206), radial(i * 30 + 180, 206), '#d9d3e1', 1.1))
const trim =
  ticks(120, 268, 7, 13) +
  each(12, (i) => group(radial(30 * i + 15, 242), disc(4.6, white, ink, 1.5)))
const cost = (n: number) => Math.max(0, n - C.FREE_NOTCHES) * C.EFFORT_COST
function render(event?: Event, peek = 0) {
  const forecast = peek && game.preview !== 'off' ? wind(game.state, peek) : undefined
  const full = forecast && game.preview === 'full'
  const s = event?.state ?? (full ? forecast.state : (stage?.state ?? game.state))
  const offset = peek && !full ? peek : 0
  const active = !event && !peek && !isTerminal(game.state)
  const catches = forecast?.events.filter((e) => e.type === 'catch').map((e) => e.string) ?? []
  const plate = base + `<g transform="rotate(${(s.rotation + offset) * 30})">${trim}</g>`
  const strings = s.strings
    .map((c, i) => {
      if (!c.intact) return ''
      const hot = !full && catches.includes(i)
      const drawing = stage?.actions.some((a) => a.type === 'draw') && gate(s) % 4 === 2
      const chosen = stage && !event && (drawing || gateString(s) === c)
      const ratio = tension(s, c)
      const tight = ratio >= C.TIGHT_AT - C.EPS
      // Tension keeps its color while a Draw is staged, so tight strings stay legible.
      const color =
        ratio > 0.78
          ? danger
          : hot
            ? '#7347ad'
            : tight
              ? '#3a2c55'
              : chosen && !drawing
                ? ink
                : '#685f7b'
      const path = pathOf(s, i)
      return `<polyline points="${path}" fill="none" stroke="${white}" stroke-width="${5 + ratio * 5}" stroke-linejoin="round"/>
 <polyline points="${path}" fill="none" stroke="${color}" stroke-width="${(hot || chosen ? 4.5 : 2.8) + ratio * 5}" stroke-linejoin="round"/>`
    })
    .join('')
  // Drawn above the pegs so no peg hides a tag.
  const badges = s.strings
    .map((c) => (c.intact && tension(s, c) >= C.TIGHT_AT - C.EPS ? doubleBadge(s, c) : ''))
    .join('')
  const stray = !event && !isTerminal(s) ? strayPeg(s) : undefined
  const sockets = (foreground: boolean) =>
    holes
      .map((p, i) => {
        const enabled = !!(active && stage?.actions.some((a) => 'hole' in a && a.hole === i))
        const used = s.strings.some((c) => c.bends.some((b) => b.hole === i))
        const peg = s.pegs[i]
        const front = event?.hole === i
        if (!!(enabled || peg || front) !== foreground) return ''
        return target(
          scale(p, R),
          enabled ? 'hole-' + i : '',
          (peg ? 'Remove peg ' : pinTarget(s, i) ? 'Press peg into string at ' : 'Place peg ') + (i + 1),
          (enabled || front
            ? disc(
                23,
                front && event?.type === 'snap'
                  ? danger
                  : enabled && !peg && pinTarget(s, i)
                    ? '#b9a3e3' // presses into a string
                    : gold,
                ink,
                2,
              )
            : '') +
            (stray?.hole === i && !peg && foreground === false
              ? disc(17, 'none', danger, 2, 0, 0, 'stroke-dasharray="4 4"')
              : '') +
            (peg
              ? disc(15, s.flags.LINK_PAYMENT && s.playerPegs[i] ? mint : gold, ink, 2.5) +
                disc(used ? 7 : 4, ink) +
                (used ? disc(20, 'none', ink, 1.7) : '')
              : enabled
                ? mark('plus', 27)
                : disc(9, '#c8bfda', ink, 1.5) + disc(4, ink)),
          21,
        )
      })
      .join('')
  const ring = each(12, (i) => {
    const pos = (i + s.rotation + offset) % 12
    const n = (12 - pos) % 12
    const word = words[i % 4]!
    const chosen = selected === n && n !== 0
    const top = pos === 0
    const intact = s.strings.find((c) => c.a === i || c.b === i)!.intact
    const angle = pos * 30
    const faded = !intact && i % 4 === 3
    return target(
      radial(angle, R),
      active && !stage && !top ? 'notch-' + n : '',
      word + ' · ' + n + (n === 1 ? ' notch · ' : ' notches · ') + cost(n) + ' effort',
      (chosen ? disc(42, gold, ink, 2) : '') +
        disc(
          36,
          top ? gold : chosen ? '#ffecb8' : faded ? '#e3dfeb' : white,
          ink,
          2.5,
          0,
          0,
          top ? '' : 'class="bowl"',
        ) +
        `<g opacity="${faded ? 0.4 : 1}">${mark(word, 32)}</g>` +
        group(
          radial(angle + 180, 34),
          intact ? disc(5, ink, white, 1.5) : disc(6, white, danger, 2),
        ),
      36,
    )
  })
  const snap =
    event?.type === 'snap'
      ? group(scale(holes[event.hole!]!, R), disc(26, danger, ink, 2) + mark('close', 32))
      : ''
  const pointer = `<path d="M-14 -310H14L0 -291Z" stroke-linejoin="round" stroke="${ink}" stroke-width="2.6" fill="${gold}"/>`
  const below = full
    ? s.strings.map((c) => (c.intact ? length(s, c).toFixed(2) : '×')).join('  ·  ')
    : peek || selected
      ? notches(peek || selected)
      : `<span class="row">${icon('cw')} Clockwise</span><span class="divider"></span>${C.FREE_NOTCHES} free notches<span class="divider"></span>${
          !stray
            ? ''
            : stray.hole !== undefined
              ? 'Stray peg ' + (stray.turns === 0 ? 'this turn' : 'in ' + stray.turns + (stray.turns === 1 ? ' turn' : ' turns'))
              : 'No room for a stray peg'
        }`
  const details =
    stats(
      stat('Turn', Math.min(s.turn, C.TURNS), C.TURNS, 'round'),
      stat('Score', score(s), game.target, 'Draw'),
      stat('Snaps', s.snaps, C.SNAP_LIMIT, 'strain'),
    ) +
    `<div class="store"><span class="row">${icon('Draw')} Draw <b>${s.drawn}</b></span><span>Effort <b>${s.effort}</b></span><span class="row">${icon('Slack')} Slack <b>${s.slack}</b></span></div>`
  game.display(
    svg(
      plate +
        sockets(false) +
        '<g id="strings">' +
        strings +
        '</g>' +
        sockets(true) +
        badges +
        '<g id="dial">' +
        ring +
        '</g>' +
        pointer +
        snap,
    ),
    below,
    details,
    event
      ? prompt(eventTitle(event), 'Tap anywhere to skip playback.', '', 'cw')
      : peek
        ? prompt(
            'Turn preview',
            full
              ? notches(peek) + ' · String lengths below the ring.'
              : forecast
                ? new Set(catches).size + ' strings catch.'
                : 'Release to turn the ring.',
            '',
            'eye',
          )
        : controls(s),
  )
}
function notches(n: number) {
  return (
    n +
    ' notch' +
    (n === 1 ? '' : 'es') +
    ' · ' +
    (cost(n) ? 'Costs ' + cost(n) + ' point' + (cost(n) === 1 ? '' : 's') : 'Free turn')
  )
}
function controls(s: State) {
  if (stage) {
    const word = words[gate(s) % 4]!,
      a = stage.actions[1]
    if (!a)
      return prompt(
        word,
        !gateString(s).intact && gate(s) % 4 === 3
          ? 'This string has snapped.'
          : word === 'Slack'
            ? 'No slack left.'
            : 'No legal target available.',
        btn('decline', 'Continue', 'primary'),
        word,
      )
    const value = drawValue(s)
    const text =
      a.type === 'draw'
        ? 'Score ' + value + ' point' + (value === 1 ? '' : 's') + ' across every intact string.'
        : a.type === 'slack'
          ? 'Loosen the highlighted string.'
          : a.type === 'peg'
            ? 'Tap a gold hole to place a peg, or a purple hole to press one into a string.'
            : 'Tap a peg to remove it.'
    return prompt(
      word,
      text,
      (a.type === 'draw' || a.type === 'slack'
        ? btn('accept', word + (a.type === 'draw' ? ' +' + value : ''), 'primary')
        : '') + btn('decline', 'Decline'),
      word,
    )
  }
  if (selected) {
    const word = words[(gate(s) - selected + 12) % 4]!
    return prompt(
      'Turn to ' + word,
      guide[(gate(s) - selected + 12) % 4]!,
      btn('confirm', icon('cw') + 'Turn', 'primary') + btn('undo', 'Cancel'),
      word,
    )
  }
  return prompt(
    'Turn the ring',
    'Drag clockwise or tap a symbol to bring it to the top gate.' +
      (s.turn % C.KNOT_EVERY === 0 ? ' A peg arrives this turn.' : ''),
    '',
    'cw',
  )
}
function eventTitle(e: Event) {
  switch (e.type) {
    case 'snap':
      return 'A string snapped'
    case 'pop':
      return 'Peg popped'
    case 'catch':
      return 'String caught'
    case 'release':
      return 'String released'
    case 'draw':
      return 'Draw · +' + e.points
    case 'wind':
      return 'Winding strings'
    case 'knot':
      return e.hole === undefined ? 'No room for a knot' : 'A knot appeared'
    default:
      return e.type[0]!.toUpperCase() + e.type.slice(1)
  }
}
// A ×2 tag at the middle of a tight string's longest segment.
function doubleBadge(s: State, c: State['strings'][number]) {
  const pts = points(s, c).map((p) => scale(p, R))
  let best = 0, at = { x: 0, y: 0 }
  for (let j = 1; j < pts.length; j++) {
    const a = pts[j - 1]!, b = pts[j]!
    const d = Math.hypot(b.x - a.x, b.y - a.y)
    if (d > best) { best = d; at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  }
  return group(
    at,
    `<rect x="-24" y="-15" width="48" height="30" rx="15" fill="${gold}" stroke="${ink}" stroke-width="2.4"/>` +
      `<text y="7.5" font-size="21" font-weight="700" text-anchor="middle" fill="${ink}">×2</text>`,
  )
}
function pathOf(s: State, i: number) {
  return points(s, s.strings[i]!)
    .map((p) => xy(scale(p, R)))
    .join(' ')
}
// The pegs stay fixed. Only move the endpoints between two engine events.
function sweep(previous: State, next: State, duration: number) {
  const g = document.querySelector('#dial')!
  const lines = document.querySelectorAll('#strings polyline')
  const start = performance.now()
  function frame(now: number) {
    if (!g.isConnected) return
    const f = Math.min(1, (now - start) / duration)
    const rotation = previous.rotation + (next.rotation - previous.rotation) * f
    const state = { ...(f === 1 ? next : previous), rotation }
    g.setAttribute('transform', 'rotate(' + (rotation - next.rotation) * 30 + ')')
    let j = 0
    state.strings.forEach((c, i) => {
      if (!c.intact) return
      const path = pathOf(state, i)
      lines[j++]!.setAttribute('points', path)
      lines[j++]!.setAttribute('points', path)
    })
    if (f < 1) requestAnimationFrame(frame)
  }
  frame(start)
}
async function playback(events: Event[]) {
  let previous = events[0]?.type === 'turn' ? game.state : stage!.state
  await game.play(events, (e) => {
    const ms =
      (
        {
          wind: 146,
          catch: 95,
          release: 90,
          snap: 440,
          pop: 270,
          knot: 360,
          draw: 300,
          peg: 225,
          pull: 200,
          slack: 250,
        } as Record<string, number>
      )[e.type] ?? 0
    if (ms) {
      render(e)
      if (e.state.rotation > previous.rotation)
        sweep(previous, e.state, ms * (game.prefs.speed + 1))
    }
    previous = e.state
    return ms
  })
}
async function turn(n: number) {
  stage = wind(game.state, n)
  selected = 0
  await playback(stage.events)
  render()
}
async function act(a: Action) {
  const result = simulateAction(game.state, a)
  await playback(result.events.slice(stage!.events.length))
  game.commit(result.state)
}
function key(k: string) {
  if (stage) {
    const a = stage.actions
    if (k === 'decline') return act(a[0]!)
    if (k === 'accept') return act(a[1]!)
    const choice = a.find((v) => 'hole' in v && k === 'hole-' + v.hole)
    if (choice) return act(choice)
  } else if (k === 'confirm') return turn(selected)
  else if (k.startsWith('notch-')) {
    const n = Number(k.split('-')[1])
    if (n === selected) return turn(n)
    selected = n
    render()
  }
}
function hold(k: string, show: boolean) {
  if (!gesture?.moved && !stage) render(undefined, show ? Number(k.split('-')[1]) : 0)
}
type Gesture = { id: number; x: number; y: number; last: number; total: number; moved: boolean }
let gesture: Gesture | undefined
document.addEventListener('pointerdown', (e) => {
  if (stage || game.playing || gesture || isTerminal(game.state) || !e.isPrimary || e.button !== 0)
    return
  const field = (e.target as Element).closest('#field')
  if (!field) return
  const box = field.getBoundingClientRect(),
    x = box.left + box.width / 2,
    y = box.top + box.height / 2
  if (Math.hypot(e.clientX - x, e.clientY - y) < box.width * 0.3) return
  gesture = {
    id: e.pointerId,
    x,
    y,
    last: Math.atan2(e.clientY - y, e.clientX - x),
    total: 0,
    moved: false,
  }
})
document.addEventListener('pointermove', (e) => {
  const g = gesture
  if (!g || g.id !== e.pointerId) return
  const angle = Math.atan2(e.clientY - g.y, e.clientX - g.x)
  g.total += Math.atan2(Math.sin(angle - g.last), Math.cos(angle - g.last))
  g.last = angle
  if (Math.abs(g.total) > 0.09) g.moved = true
  const n = Math.max(0, Math.min(11, Math.round((g.total * 6) / Math.PI)))
  if (g.moved && n !== drag) {
    drag = n
    render(undefined, n)
  }
})
document.addEventListener('pointerup', (e) => {
  if (!gesture || gesture.id !== e.pointerId) return
  const moved = gesture.moved
  gesture = undefined
  if (moved) {
    const n = drag
    drag = 0
    if (n) void turn(n)
    else render()
  }
})
document.addEventListener('pointercancel', () => {
  if (gesture) {
    gesture = undefined
    drag = 0
    render()
  }
})
game.init()
