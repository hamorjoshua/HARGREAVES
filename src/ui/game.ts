import { Session } from './session.ts'
import { cordPaths, pegMotion, R } from './cords.ts'
import { cost, winding } from './winding.ts'
import {
  each,
  sprite,
  group,
  scale,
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
const base = sprite('board-pillow', 640)
// The socket lip hides the tip. The shaft sits behind the yarn and the
// overhanging head sits in front of it, both cut from the same illustration.
const pegDefs = `
  ${sprite('peg-bone', 45, 0, -5, 45, 'id="gold-peg"')}
  ${sprite('peg-wood', 36, 0, -5, 36, 'id="wood-peg"')}
  <clipPath id="socket-mouth">
    <rect x="-24" y="-60" width="48" height="60"/>
    <ellipse rx="7" ry="6"/>
  </clipPath>
  <clipPath id="gold-head"><rect x="-24" y="-28" width="48" height="23"/></clipPath>
  <clipPath id="wood-head"><rect x="-24" y="-28" width="48" height="28"/></clipPath>`
function pegLayers(material: 'gold' | 'wood') {
  return {
    ringSize: material === 'gold' ? 28 : 30,
    shaft: `
      <ellipse cx="4" cy="1" rx="10" ry="6" fill="#301606" opacity=".38" filter="url(#soft)"/>
      <g clip-path="url(#socket-mouth)"><use class="shaft" href="#${material}-peg"/></g>`,
    head: `
      <ellipse cx="1" cy="-10" rx="10" ry="5" fill="#301606" opacity=".35" filter="url(#soft)"/>
      <use href="#${material}-peg" clip-path="url(#${material}-head)"/>`,
  }
}
const goldPeg = pegLayers('gold')
const woodPeg = pegLayers('wood')
const strayPin = { ringSize: 34, shaft: '', head: sprite('peg-knot', 37) }

function pegAt(s: State, i: number, event?: Event) {
  if (s.playerPegs[i]) return goldPeg
  // A non-player peg added to a vacant hole is a periodic snag pin.
  const knot =
    (event?.type === 'knot' && event.hole === i) ||
    [...game.history, game.state].some(
      (prev) =>
        !prev.pegs[i] ||
        prev.playerPegs[i] ||
        (prev.nextKnot !== s.nextKnot && s.knots[(s.nextKnot + C.HOLES - 1) % C.HOLES] === i),
    )
  return knot ? strayPin : woodPeg
}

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
  const paths = cordPaths(s)
  const strings = s.strings
    .map((c, i) => {
      if (!c.intact) return ''
      const hot = !full && catches.includes(i)
      const drawing = stage?.actions.some((a) => a.type === 'draw')
      const chosen = stage && !event && (drawing || gateString(s) === c)
      const width = hot || chosen ? 7.6 : 5.8
      // One continuous path keeps the shadow, dye, ply and sheen aligned.
      const ref = `href="#cord${i}"`
      return (
        `<g fill="none" style="--base:${width}px">` +
        `<defs><path id="cord${i}" d="${paths[i]!.d}" pathLength="75"/></defs>` +
        `<g class="yarn" style="${yarnStyle(s, i)}">` +
        `<use ${ref} class="shadow" stroke="#28190d" transform="translate(0 2)" filter="url(#soft)"/>` +
        `<use ${ref} stroke="${dyes[i]}"/>` +
        `<use ${ref} class="ply" stroke="#ffe6af" stroke-dasharray=".32 .68" stroke-opacity=".45"/>` +
        `<use ${ref} class="sheen" stroke="#fff5dc" transform="translate(0 -1)"/>` +
        '</g></g>'
      )
    })
    .join('')
  const stray = !event && !isTerminal(s) ? strayPeg(s) : undefined
  let underlays = ''
  const sockets = holes
    .map((p, i) => {
      const enabled = active && stage?.actions.some((a) => 'hole' in a && a.hole === i)
      const peg = s.pegs[i]
      const pin = !peg && enabled && pinTarget(s, i)
      let piece = ''
      if (peg) {
        const { shaft, head, ringSize } = pegAt(s, i, event)
        // Keep the removal target behind the yarn so the wrap stays visible.
        const used = s.strings.some((c) => c.intact && c.bends.some((b) => b.hole === i))
        const movingPeg = event?.hole === i && ['peg', 'pull', 'pop'].includes(event.type)
        if ((enabled || used) && !movingPeg) {
          const ring = enabled ? sprite('hole-target', 49) : sprite('ring-selected', ringSize)
          underlays += group(scale(p, R), ring)
        }
        if (shaft) {
          underlays += group(scale(p, R), sprite('socket', 23) + `<g id="shaft-${i}">${shaft}</g>`)
        }
        piece = `<g id="head-${i}">${head}</g>`
      }
      return target(
        scale(p, R),
        enabled ? 'hole-' + i : '',
        (peg ? 'Remove peg ' : pin ? 'Press peg into string at ' : 'Place peg ') + (i + 1),
        (enabled && !peg ? sprite(pin ? 'hole-pin-target' : 'hole-target', 49) : '') +
          piece +
          (stray?.hole === i && !peg ? sprite('marker-stray-hole', 58) : '') +
          (event?.hole === i && event.type === 'pop'
            ? `<g id="fray">${sprite('fray', 54)}</g>`
            : ''),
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
      `<defs><filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.5"/></filter>${pegDefs}</defs>` +
        base +
        '<g id="wheel">' +
        wheel +
        '</g>' +
        underlays +
        '<g id="strings">' +
        strings +
        '</g>' +
        sockets +
        '<g id="dial">' +
        ring +
        '</g>' +
        '<g id="badges">' +
        badges(s, paths) +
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
function yarnStyle(s: State, i: number) {
  const ratio = tension(s, s.strings[i]!)
  return `--tension:${ratio};--pulse:${ratio > 0.8 ? 'taut' : 'none'}`
}
function badges(s: State, paths: ReturnType<typeof cordPaths>) {
  return paths
    .map((path, i) =>
      path && tension(s, s.strings[i]!) >= C.TIGHT_AT - C.EPS
        ? group(path.badge, sprite('badge-x2', 54, 0, 0, 34))
        : '',
    )
    .join('')
}
// Both direct manipulation and tap playback use the same positioning.
function wheelMotion(baseRotation: number) {
  const dial = document.querySelector('#dial')!
  const wheel = document.querySelector('#wheel')!
  const faces = dial.querySelectorAll('.face')
  const lines = document.querySelectorAll('#strings path')
  const yarn = document.querySelectorAll('#strings .yarn')
  const tags = document.querySelector('#badges')!
  const lengths = document.querySelector('.lengths')
  return (s: State, paths = cordPaths(s)) => {
    if (!dial.isConnected) return false
    const degrees = (s.rotation - baseRotation) * 30
    dial.setAttribute('transform', `rotate(${degrees})`)
    wheel.setAttribute('transform', `rotate(${degrees})`)
    faces.forEach((face) => face.setAttribute('transform', `rotate(${-degrees})`))
    let j = 0
    paths.forEach((path, i) => {
      if (!path) return
      lines[j]!.setAttribute('d', path.d)
      yarn[j++]!.setAttribute('style', yarnStyle(s, i))
    })
    tags.innerHTML = badges(s, paths)
    if (lengths) lengths.textContent = stringLengths(s)
    return true
  }
}

function animate(ms: number, update: (fraction: number) => boolean) {
  const duration = ms * (game.prefs.speed + 1)
  const start = performance.now()
  function frame(now: number) {
    const f = Math.min(1, Math.max(0, (now - start) / duration))
    if (update(f) && f < 1) requestAnimationFrame(frame)
  }
  frame(start)
}

function sweep(previous: State, next: State, ms: number) {
  const move = wheelMotion(next.rotation)
  animate(ms, (f) => {
    const rotation = previous.rotation + (next.rotation - previous.rotation) * f
    return move({ ...(f === 1 ? next : previous), rotation })
  })
}

function pluck(s: State, string: number, ms: number) {
  const move = wheelMotion(s.rotation)
  const tight = tension(s, s.strings[string]!)
  animate(ms, (f) => {
    const wave = Math.sin(f * Math.PI * (5 + 3 * tight)) * (1 - f) ** 3
    return move(s, cordPaths(s, string, wave))
  })
}

function movePeg(previous: State, e: Event, ms: number) {
  const placing = e.type === 'peg'
  const held = placing ? e.state : previous
  const free = placing ? previous : e.state
  const hole = e.hole!
  render({ ...e, state: held })
  const motion = pegMotion(held, free, hole)
  const offset = placing && e.string != null ? motion.offsets[e.string] : undefined
  const base = document.getElementById('shaft-' + hole)!
  const stem = base.querySelector('.shaft')!
  const cap = document.getElementById('head-' + hole)!
  const fray = document.getElementById('fray')
  const move = wheelMotion(held.rotation)
  animate(ms, (f) => {
    if (!base.isConnected) return false
    // Lift clear of the socket before letting the taut spans recoil together.
    const lift = placing ? Math.max(0, 1 - f / 0.5) : Math.min(1, f / 0.4)
    const recoil = Math.min(1, Math.max(0, (f - 0.3) / 0.2))
    const pressure = placing ? 1 - lift ** 2 : (1 - recoil) ** 2
    const x = (offset?.x ?? 0) * (1 - pressure)
    const y = (offset?.y ?? 0) * (1 - pressure)
    base.setAttribute('transform', `translate(${x} ${y})`)
    stem.setAttribute('transform', `translate(0 ${-18 * lift})`)
    cap.setAttribute('transform', `translate(${x} ${y - 18 * lift})`)
    const opacity = String(Math.min(1, (1 - lift) * 4))
    base.setAttribute('opacity', opacity)
    cap.setAttribute('opacity', opacity)
    fray?.setAttribute('opacity', String(lift))
    const t = Math.max(0, 2 * f - 1)
    const wave = Math.sin(t * Math.PI * 4) * (1 - t) ** 2
    return move(pressure === 0 ? free : held, motion.paths(pressure, wave))
  })
}

// The engine reports releases one string at a time. Animate a gold peg
// leaving the board and all of its strands recoiling in the same frame.
function playbackFrames(start: State, events: Event[]) {
  const frames = []
  for (let i = 0; i < events.length; i++) {
    const previous = events[i - 1]?.state ?? start
    const event = events[i]!
    const lifting =
      (event.type === 'pull' || event.type === 'pop') && previous.playerPegs[event.hole!]
    while (lifting && events[i + 1]?.state.rotation === event.state.rotation) {
      const next = events[i + 1]!
      if (next.type !== 'release' && next.type !== 'catch') break
      i++
    }
    frames.push({ previous, event: { ...event, state: events[i]!.state }, lifting })
  }
  return frames
}

async function playback(events: Event[]) {
  const start = events[0]?.type === 'turn' ? game.state : stage!.state
  await game.play(playbackFrames(start, events), ({ previous, event: e, lifting }) => {
    if (e.type === 'peg' || lifting) {
      const ms = e.type === 'pop' ? 270 : 380
      movePeg(previous, e, ms)
      return ms
    }
    const rotating = e.state.rotation > previous.rotation
    const released = !rotating && e.type === 'release' && !e.state.pegs[e.hole!]
    const ms =
      (
        {
          wind: 146,
          catch: 95,
          release: released ? 280 : 90,
          snap: 440,
          pop: 270,
          knot: 360,
          draw: 300,
          pull: 200,
          slack: 250,
        } as Record<string, number>
      )[e.type] ?? 0
    if (ms) {
      render(e)
      if (rotating) sweep(previous, e.state, ms)
      else if (e.string != null && released) pluck(e.state, e.string, ms)
    }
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
  if (!g || g.id !== e.pointerId || !e.buttons || game.playing) return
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

async function settle(g: Gesture) {
  if (gesture !== g) return
  const n = Math.round(g.offset)
  const distance = g.offset - n
  if (Math.abs(distance) > 0.01) {
    // Follow the same reversible sweep through any last catch or snap.
    await game.play([g], () => {
      const ms = 70 + 160 * Math.abs(distance)
      animate(ms, (f) => {
        if (gesture !== g || !game.playing) return false
        g.drag!(n + distance * (1 - f) ** 3)
        return true
      })
      return ms
    })
  }
  gesture = undefined
  if (n) void turn(n, true)
  else render()
}

document.addEventListener('pointerup', (e) => {
  const g = gesture
  if (!g || g.id !== e.pointerId || game.playing) return
  if (!g.drag) gesture = undefined
  // Let the drag's own click finish before enabling tap-to-skip playback.
  else requestAnimationFrame(() => settle(g))
})
document.addEventListener('pointercancel', (e) => {
  if (gesture?.id === e.pointerId) {
    gesture = undefined
    render()
  }
})
game.init()
