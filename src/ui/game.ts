import { Session } from './session.ts'
import { cost, winding } from './winding.ts'
import {
  each,
  sprite,
  group,
  scale,
  xy,
  mark,
  radial,
  target,
  svg,
  stats,
  stat,
  prompt,
  btn,
  icon,
  picture,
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
  'Place a peg in a gold hole or use an indigo hole to bend a string at once.',
  'Remove a peg. Strings spring toward a straight line and can catch other pegs along the way.',
  'Each bend earns 1 point. Bends of at least 90° earn 1 extra. Tight strings score double.',
  'Loosen the string at the gate. Each of four uses increases its rest and snap lengths by 0.2.',
]
const instructions = `<h3>Wind the strings</h3>
<p>Bend strings around pegs, then use Draw to score. Drag the ring clockwise or tap a symbol to bring it to the gate at the top.</p>
<p>Your first two notches each turn are free. Each extra notch costs 1 point.</p>
<h3>Place a peg</h3>
<p>Put an ivory peg beside a string to bend it immediately, or in its path to catch it later. Strings can cross safely.</p>
<p>Every eighth turn, a stray peg arrives if there’s room. The countdown below the ring tells you when. A dashed red circle shows where it would land.</p>
<h3>Watch the tension</h3>
<p>Draw scores every intact string. At half tension, a string gains a ×2 tag and its bends pay double.</p>
<p>Thick, pale yarn is close to snapping. A snap pops the peg at the sharpest bend and costs 8 points. Broken strings cannot score or take Slack.</p>
<h3>End of play</h3>
<p>Play for 24 turns or until three strings snap.</p>`
let stage: ReturnType<typeof wind> | undefined
let selected = 0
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
    selected = 0
    gesture = undefined
  },
  experiments: { LINK_PAYMENT: 'Draw +1 per bend on a peg you placed' },
})
const R = 249
const base = sprite('board-pillow', 640)
const dyes = ['#2B4C6F', '#A83832', '#C9962E', '#36726D', '#684366', '#7D6E57']
function render(event?: Event, peek = 0, moving?: State) {
  const forecast = peek && game.preview !== 'off' ? wind(game.state, peek) : undefined
  const full = forecast && game.preview === 'full'
  const totals = event?.state ?? (full ? forecast.state : (stage?.state ?? game.state))
  const s = moving ?? forecast?.state ?? totals
  // Keep the nearest notch highlighted. The drag adds the remaining angle
  // to the dial and wheel together, with the symbols kept upright.
  const rotation = moving ? game.state.rotation + peek : s.rotation
  const active = !event && !peek && !moving && !isTerminal(game.state)
  const catches = forecast?.events.filter((e) => e.type === 'catch').map((e) => e.string) ?? []
  const wheel = `<g transform="rotate(${rotation * 30})">${sprite('ring-wheel', 640)}</g>`
  const strings = s.strings
    .map((c, i) => {
      if (!c.intact) return ''
      const hot = !full && catches.includes(i)
      const drawing = stage?.actions.some((a) => a.type === 'draw')
      const chosen = stage && !event && (drawing || gateString(s) === c)
      const ratio = tension(s, c)
      const width = (hot || chosen ? 7.6 : 5.8) + ratio * 3.8
      const path = pathOf(s, i)
      const pitch = Math.max(4, (length(s, c) * R) / 75)
      const ply = `stroke-dasharray="${pitch * 0.32} ${pitch * 0.68}" stroke-opacity=".45"`
      const stroke = (color: string, w: number, style = '') =>
        `<polyline points="${path}" stroke="${color}" stroke-width="${w}" ${style}/>`
      // Keep each dye visible through the sheen, including during Draw.
      return (
        `<g class="${ratio > 0.8 ? 'warning' : ''}" fill="none" stroke-linejoin="round">` +
        stroke(
          '#28190d',
          width + 3,
          'opacity=".65" transform="translate(0 2)" filter="url(#soft)" style="mix-blend-mode:multiply"',
        ) +
        stroke(dyes[i]!, width) +
        stroke('#ffe6af', width * 0.65, ply) +
        stroke(
          '#fff5dc',
          width * (0.46 - 0.18 * ratio),
          `opacity="${0.24 + ratio * 0.76}" transform="translate(0 -1)"`,
        ) +
        '</g>'
      )
    })
    .join('')
  const stray = !event && !isTerminal(s) ? strayPeg(s) : undefined
  const sockets = holes
    .map((p, i) => {
      const enabled = active && stage?.actions.some((a) => 'hole' in a && a.hole === i)
      const peg = s.pegs[i]
      const pin = !peg && enabled && pinTarget(s, i)
      const used = peg && s.strings.some((c) => c.intact && c.bends.some((b) => b.hole === i))
      // A non-player peg added to a vacant hole is a periodic snag pin.
      const knot =
        (event?.type === 'knot' && event.hole === i) ||
        [...game.history, game.state].some(
          (prev) =>
            !prev.pegs[i] ||
            prev.playerPegs[i] ||
            (prev.nextKnot !== s.nextKnot && s.knots[(s.nextKnot + C.HOLES - 1) % C.HOLES] === i),
        )
      const wood = s.playerPegs[i] ? 'peg-bone' : knot ? 'peg-knot' : 'peg-wood'
      return target(
        scale(p, R),
        enabled ? 'hole-' + i : '',
        (peg ? 'Remove peg ' : pin ? 'Press peg into string at ' : 'Place peg ') + (i + 1),
        (enabled
          ? sprite(pin ? 'hole-pin-target' : 'hole-target', 49)
          : used
            ? sprite('ring-selected', 42)
            : '') +
          (peg ? sprite(wood, 37) : '') +
          (stray?.hole === i && !peg ? sprite('marker-stray-hole', 58) : '') +
          (event?.hole === i && event.type === 'pop' ? sprite('fray', 54) : ''),
      )
    })
    .join('')
  const ring = each(12, (i) => {
    const pos = (i + rotation) % 12
    const n = (12 - pos) % 12
    const word = words[i % 4]!
    const chosen = !moving && selected === n && n !== 0
    const top = pos === 0
    const intact = s.strings.find((c) => c.a === i || c.b === i)!.intact
    const angle = pos * 30
    const faded = !intact && i % 4 === 3
    return target(
      radial(angle, R),
      active && !stage && !top ? 'notch-' + n : '',
      word + ' · ' + n + (n === 1 ? ' notch · ' : ' notches · ') + cost(n) + ' effort',
      (chosen || top ? sprite('ring-target', 87) : '') +
        `<g class="face" opacity="${faded ? 0.45 : 1}">${mark(word, 69, 0, 0, top || chosen ? '-active' : '')}</g>` +
        group(
          radial(angle + 180, 36),
          intact
            ? sprite('socket', 14)
            : `<g transform="rotate(${angle})">${sprite('fray', 37)}</g>`,
        ),
      36,
    )
  })
  const snap =
    event?.type === 'snap' && event.hole != null
      ? group(scale(holes[event.hole]!, R), sprite('fray', 56))
      : ''
  const n = moving ? peek : peek || selected
  const countdown = !stray
    ? ''
    : stray.hole === undefined
      ? 'No room for a stray peg'
      : 'Stray peg ' +
        (stray.turns === 0
          ? 'this turn'
          : 'in ' + stray.turns + (stray.turns === 1 ? ' turn' : ' turns'))
  const ruler =
    '<span class="detents" aria-label="Two free notches, then one point per notch">' +
    each(
      C.POSITIONS - 1,
      (i) => `<i class="${i < C.FREE_NOTCHES ? 'free' : ''} ${i < n ? 'turn' : ''}"></i>`,
    ) +
    '</span>'
  const below =
    `<span class="row">${icon('cw', 18)}${n ? n + ' · ' + (cost(n) ? '−' + cost(n) : 'Free') : C.FREE_NOTCHES + ' free'}</span>${ruler}<span>${countdown}</span>` +
    (full ? '<span class="lengths">' + stringLengths(s) + '</span>' : '')
  const details =
    stats(
      stat('Turn', Math.min(totals.turn, C.TURNS), C.TURNS),
      stat('Score', score(totals), game.target),
      stat('Snaps', totals.snaps, C.SNAP_LIMIT),
    ) +
    `<div class="store"><span>Draw <b>${totals.drawn}</b></span><span>Effort <b>${totals.effort}</b></span><span class="row">Slack <b>${totals.slack}</b><span class="spools">${each(C.SLACK_USES, (i) => picture(i < totals.slack ? 'spool-slack' : 'spool-empty', 18))}</span></span></div>`
  game.display(
    svg(
      '<defs><filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.5"/></filter></defs>' +
        base +
        '<g id="wheel">' +
        wheel +
        '</g><g id="strings">' +
        strings +
        '</g>' +
        sockets +
        '<g id="dial">' +
        ring +
        '</g>' +
        '<g id="badges">' +
        badges(s) +
        '</g>' +
        `<g class="gate"><path d="M-42 -288Q0 -322 42 -288" stroke="#592918" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M-42 -288Q0 -322 42 -288" stroke="#e2a84e" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M-14 -307H14L0 -286Z" stroke="#fff0c9" stroke-linejoin="round" stroke-width="3" fill="#a83423"/></g>` +
        snap,
    ),
    below,
    details,
    event
      ? prompt(eventTitle(event), 'Tap anywhere to skip playback.', '', 'cw')
      : peek || moving
        ? prompt(
            'Turn preview',
            !peek
              ? 'Release to cancel.'
              : full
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
            ? 'Tap a gold hole to place a peg, or an indigo hole to bend a string.'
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
      [
        'Choose a hole to place a peg. Indigo holes bend a string right away.',
        'Remove a peg to release the strings around it.',
        'Score all bends. Tight strings pay double.',
        'Loosen the string at the gate to reduce its tension.',
      ][(gate(s) - selected + 12) % 4]!,
      btn('confirm', icon('cw') + 'Turn', 'primary') + btn('undo', 'Cancel'),
      word,
    )
  }
  return prompt(
    'Turn the ring',
    'Drag clockwise or tap a symbol to bring it to the gate at the top.' +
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
function stringLengths(s: State) {
  return s.strings.map((c) => (c.intact ? length(s, c).toFixed(2) : '×')).join(' · ')
}
function badges(s: State) {
  return s.strings
    .map((c) => (c.intact && tension(s, c) >= C.TIGHT_AT - C.EPS ? doubleBadge(s, c) : ''))
    .join('')
}
// A ×2 tag at the middle of a tight string's longest segment.
function doubleBadge(s: State, c: State['strings'][number]) {
  const pts = points(s, c).map((p) => scale(p, R))
  let best = 0,
    at = { x: 0, y: 0 }
  for (let j = 1; j < pts.length; j++) {
    const a = pts[j - 1]!,
      b = pts[j]!
    const d = Math.hypot(b.x - a.x, b.y - a.y)
    if (d > best) {
      best = d
      at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }
  }
  return group(at, sprite('badge-x2', 54, 0, 0, 34))
}
function pathOf(s: State, i: number) {
  return points(s, s.strings[i]!)
    .map((p) => xy(scale(p, R)))
    .join(' ')
}
// Endpoints follow the rim while intermediate vertices stay on the pegs.
// Both direct manipulation and tap playback use the same positioning.
function wheelMotion(baseRotation: number) {
  const dial = document.querySelector('#dial')!
  const wheel = document.querySelector('#wheel')!
  const faces = dial.querySelectorAll('.face')
  const lines = document.querySelectorAll('#strings polyline')
  const tags = document.querySelector('#badges')!
  const lengths = document.querySelector('.lengths')
  return (s: State) => {
    if (!dial.isConnected) return false
    const degrees = (s.rotation - baseRotation) * 30
    dial.setAttribute('transform', `rotate(${degrees})`)
    wheel.setAttribute('transform', `rotate(${degrees})`)
    faces.forEach((face) => face.setAttribute('transform', `rotate(${-degrees})`))
    let j = 0
    s.strings.forEach((c, i) => {
      if (!c.intact) return
      const path = pathOf(s, i)
      for (let layer = 0; layer < 4; layer++) lines[j++]!.setAttribute('points', path)
    })
    tags.innerHTML = badges(s)
    if (lengths) lengths.textContent = stringLengths(s)
    return true
  }
}
function sweep(previous: State, next: State, duration: number) {
  const move = wheelMotion(next.rotation)
  const start = performance.now()
  function frame(now: number) {
    const f = Math.min(1, (now - start) / duration)
    const rotation = previous.rotation + (next.rotation - previous.rotation) * f
    if (move({ ...(f === 1 ? next : previous), rotation }) && f < 1) requestAnimationFrame(frame)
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
async function turn(n: number, dragged = false) {
  stage = wind(game.state, n)
  selected = 0
  if (!dragged) await playback(stage.events)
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
  if (!gesture?.drag && !stage) render(undefined, show ? Number(k.split('-')[1]) : 0)
}
function beginDrag(start: State) {
  const sample = winding(start)
  let last: State | undefined
  let move: ReturnType<typeof wheelMotion> | undefined
  let notch = -1
  return (offset: number) => {
    const s = sample(offset)
    const n = Math.round(offset)
    // Rebuild targets and peg highlights only at a new notch or engine
    // event. Between them just move the existing SVG elements.
    if (n === notch && s.strings === last?.strings && move?.(s)) return
    render(undefined, n, s)
    move = wheelMotion(start.rotation + n)
    move(s)
    notch = n
    last = s
  }
}
type Gesture = {
  id: number
  x: number
  y: number
  last: number
  offset: number
  drag?: ReturnType<typeof beginDrag>
  frame?: number
}
let gesture: Gesture | undefined
const board = document.getElementById('board')!
// A quick drag can otherwise be interpreted as a fling and suppress the
// next tap on an action button. Leave taps and holds alone.
board.addEventListener(
  'touchmove',
  (e) => {
    if (gesture?.drag && e.cancelable) e.preventDefault()
  },
  { passive: false },
)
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
    offset: 0,
  }
})
document.addEventListener('pointermove', (e) => {
  const g = gesture
  if (!g || g.id !== e.pointerId) return
  const angle = Math.atan2(e.clientY - g.y, e.clientX - g.x)
  const delta = Math.atan2(Math.sin(angle - g.last), Math.cos(angle - g.last))
  g.last = angle
  g.offset = Math.max(0, Math.min(C.POSITIONS - 1, g.offset + (delta * 6) / Math.PI))
  if (!g.drag) {
    // Allow a small amount of movement on a tap. Capture on the stable
    // container because rendering a new notch replaces the SVG itself.
    if (g.offset < 0.09) return
    board.setPointerCapture(e.pointerId)
    g.drag = beginDrag(game.state)
  }
  if (g.frame === undefined)
    g.frame = requestAnimationFrame(() => {
      g.frame = undefined
      if (gesture === g) g.drag!(g.offset)
    })
})
document.addEventListener('pointerup', (e) => {
  const g = gesture
  if (!g || g.id !== e.pointerId) return
  gesture = undefined
  if (g.drag) {
    const n = Math.round(g.offset)
    if (n) void turn(n, true)
    else render()
  }
})
document.addEventListener('pointercancel', (e) => {
  if (gesture?.id === e.pointerId) {
    gesture = undefined
    render()
  }
})
game.init()
