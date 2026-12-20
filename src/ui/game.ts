import { Session } from './session.ts'
import { cordPaths, pegMotion, slackMotion, R } from './cords.ts'
import {
  goldPeg,
  woodPeg,
  strayPin,
  pegDefs,
  pegLift,
  socket,
  placesPeg,
  placement,
  removal,
} from './pegs.ts'
import { snapEffect } from './snap.ts'
import { cost, playbackFrames, winding } from './winding.ts'
import {
  each,
  sprite,
  group,
  scale,
  mark,
  dyes,
  tieDefs,
  cordTies,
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
  position,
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

const words = ['Peg', 'Pull', 'Score', 'Slack']
const guide = [
  'Place a peg in a gold hole or use an indigo hole to bend a string at once.',
  'Remove a peg. Strings spring toward a straight line and can catch other pegs along the way.',
  'Each bend earns 1 point. Bends of at least 90° earn 1 extra. Tight strings score double.',
  'Land on a spool, tap an intact string, then press Confirm Slack to loosen it. You have two uses. Each returns a string to zero tension, which also ends its ×2 tag.',
]
const instructions = `<h3>Wind the strings</h3>
<p>Drag the ring clockwise or tap a symbol to bring it to the gate at the top. Bend strings around pegs, then land on a star to score.</p>
<p>Your first two notches each turn are free. Each extra notch costs 1 point.</p>
<h3>Place a peg</h3>
<p>Put an ivory peg beside a string to bend it immediately, or in its path to catch it later. Strings can cross safely.</p>
<p>Every eighth turn, a stray peg arrives if there’s room. The countdown tells you when. A dashed red circle shows where it would land.</p>
<h3>Watch the tension</h3>
<p>The Score action counts bends on every intact string. At half tension, a string gains a ×2 tag and its bends pay double.</p>
<p>Thick, pale yarn is close to snapping. A snap pops the peg at the sharpest bend and costs ${C.SNAP_COST} points. Broken strings cannot score or take Slack.</p>
<h3>End of play</h3>
<p>Play for 24 turns or until three strings snap.</p>`
let stage: ReturnType<typeof wind> | undefined
let pendingSlack: Extract<Action, { type: 'slack' }> | undefined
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
    pendingSlack = undefined
    selected = 0
    gesture = undefined
  },
  experiments: { LINK_PAYMENT: 'Score +1 per bend on a peg you placed' },
})
// Keep the large illustrations outside the redrawn SVG. The browser can
// rotate the wheel as a single cached layer while the yarn changes.
const board = document.getElementById('board')!
board.innerHTML =
  `<div class="bed">${picture('board-pillow', 640)}${picture('ring-wheel', 640, 'wheel')}</div>` +
  '<div id="pieces"></div>'
const wheel = board.querySelector<HTMLImageElement>('.wheel')!
function rotateWheel(rotation: number) {
  wheel.style.transform = `rotate(${rotation * 30}deg)`
}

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

type PlaybackEvent = Event & { breakCount?: number }

function render(event?: PlaybackEvent, peek = 0, moving?: State) {
  const forecast = !event && peek && game.preview !== 'off' ? wind(game.state, peek) : undefined
  const full = forecast && game.preview === 'full'
  const totals = event?.state ?? (full ? forecast.state : (stage?.state ?? game.state))
  const s = moving ?? forecast?.state ?? totals
  // Keep the nearest notch highlighted. The drag adds the remaining angle
  // to the dial and wheel together, with the symbols kept upright.
  const rotation = moving ? game.state.rotation + peek : s.rotation
  const active = !event && !peek && !moving && !isTerminal(game.state)
  const catches = forecast?.events.filter((e) => e.type === 'catch').map((e) => e.string) ?? []
  rotateWheel(s.rotation)
  const paths = cordPaths(s)
  const spool = !!stage && gate(s) % 4 === 3
  const choosingSlack = active && stage?.actions[1]?.type === 'slack'
  const showSlack = choosingSlack || event?.type === 'slack'
  const scoring = stage?.actions[1]?.type === 'draw'
  const strings = s.strings
    .map((c, i) => {
      if (!c.intact) return ''
      const hot = !full && catches.includes(i)
      const chosen = stage && !event && (scoring || (!spool && gateString(s) === c))
      const width = hot || chosen ? 7.6 : 5.8
      // One continuous path keeps the shadow, dye, ply and sheen aligned.
      const ref = `href="#cord${i}"`
      return (
        `<g fill="none" style="--base:${width}px">` +
        `<defs><path id="cord${i}" d="${paths[i]!.d}" pathLength="75"/></defs>` +
        `<g class="yarn" style="${yarnStyle(tension(s, c))}">` +
        `<use ${ref} class="shadow" stroke="#28190d" transform="translate(0 2)"/>` +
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
      const peg = s.pegs[i] ? pegAt(s, i, event) : undefined
      const pin = !peg && enabled && pinTarget(s, i)
      if (peg) {
        // Keep the removal target behind the yarn so the wrap stays visible.
        const used = s.strings.some((c) => c.intact && c.bends.some((b) => b.hole === i))
        const movingPeg =
          event?.hole === i && (placesPeg(event) || event.type === 'pull' || event.type === 'pop')
        if ((enabled || used || moving) && !movingPeg) {
          const ring = enabled ? sprite('hole-target', 49) : sprite('ring-selected', peg.ringSize)
          const highlight = moving ? `data-wrap="${i}" display="${used ? 'inline' : 'none'}"` : ''
          underlays += group(scale(p, R), ring, highlight)
        }
      }
      underlays += group(scale(p, R), socket(i, peg?.shaft))
      return target(
        scale(p, R),
        enabled ? 'hole-' + i : '',
        (peg ? 'Remove peg ' : pin ? 'Press peg into string at ' : 'Place peg ') + (i + 1),
        (enabled && !peg ? sprite(pin ? 'hole-pin-target' : 'hole-target', 49) : '') +
          (peg ? `<g id="head-${i}">${peg.head}</g>` : '') +
          (stray?.hole === i && !peg ? sprite('marker-stray-hole', 58) : '') +
          (event?.hole === i && event.type === 'pop'
            ? `<g id="fray">${sprite('fray', 54)}</g>`
            : ''),
      )
    })
    .join('')
  // Keep the gate's gold rim behind the selection around the top knot.
  if (showSlack) underlays += group(radial(0, R), sprite('ring-target', 93))
  const ring = each(12, (i) => {
    const pos = (i + rotation) % 12
    const n = (12 - pos) % 12
    const word = words[i % 4]!
    const chosen = !moving && selected === n && n !== 0
    const top = pos === 0
    const string = s.strings.findIndex((c) => c.a === i || c.b === i)
    const intact = s.strings[string]!.intact
    const angle = pos * 30
    const frayed = `var(--fray-${string}, 1)`
    const opacity = word === 'Slack' && s.slack === 0 ? 0.45 : 1
    return target(
      radial(angle, R),
      active && !stage && !top ? 'notch-' + n : '',
      word + ' · ' + n + (n === 1 ? ' notch · ' : ' notches · ') + cost(n) + ' effort',
      (chosen || (top && !showSlack) ? sprite('ring-target', 93) : '') +
        `<g class="face" style="opacity:${opacity}">${mark(word, 69, 0, 0, top || chosen ? '-active' : '')}</g>` +
        // Keep taps on the medallion from reaching the hidden end of a string.
        (choosingSlack ? '<circle r="28" class="hit" fill="transparent"/>' : '') +
        (intact
          ? ''
          : group(
              radial(angle + 180, 36),
              `<g style="opacity:${frayed}" transform="rotate(${angle})">${sprite('fray', 37)}</g>`,
            )),
      40,
    )
  })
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
  const below = `<span class="row">${icon('cw', 18)}${n ? n + ' · ' + (cost(n) ? '−' + cost(n) : 'Free') : C.FREE_NOTCHES + ' free'}</span>${ruler}<span>${countdown}</span>`
  const details =
    stats(
      stat('Turn', Math.min(totals.turn, C.TURNS), C.TURNS),
      stat('Score', score(totals), game.target),
      stat('Snaps', totals.snaps, C.SNAP_LIMIT),
    ) +
    `<div class="store"><span>Earned <b>${totals.drawn}</b></span><span>Effort <b>${totals.effort}</b></span><span class="row">Slack <b>${totals.slack}</b><span class="spools">${each(C.SLACK_USES, (i) => picture(i < totals.slack ? 'spool-slack' : 'spool-empty', 18))}</span></span></div>`
  game.display(
    svg(
      `<defs>${pegDefs}${tieDefs}</defs>` +
        underlays +
        (choosingSlack ? slackTargets(s, paths) : '') +
        (event?.type === 'slack'
          ? `<use class="loosened" fill="none" href="#cord${event.string}"/>`
          : '') +
        '<g id="strings">' +
        strings +
        '</g>' +
        sockets +
        '<g id="dial">' +
        ring +
        '</g>' +
        paths.map((path, i) => path && cordTies(i)).join('') +
        '<g id="badges">' +
        badges(s, paths) +
        '</g>' +
        `<g class="gate"><path d="M-42 -288Q0 -322 42 -288" stroke="#592918" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M-42 -288Q0 -322 42 -288" stroke="#e2a84e" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M-14 -307H14L0 -286Z" stroke="#fff0c9" stroke-linejoin="round" stroke-width="3" fill="#a83423"/></g>`,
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
                ? notches(peek) +
                  '<br>Lengths <span class="lengths">' +
                  stringLengths(s) +
                  '</span>'
                : forecast
                  ? new Set(catches).size + ' strings catch.'
                  : 'Release to turn the ring.',
            '',
            'eye',
          )
        : controls(s),
  )
  // Keep a live snap through drag redraws and settling. Reversing the
  // wheel restores the whole string and drops its temporary halves.
  for (const [i, effect] of snaps) {
    if ((moving || (!event && stage)) && !s.strings[i]!.intact) effect.mount(s.rotation)
    else snaps.delete(i)
  }
}

function slackEnds(s: State, i: number) {
  const { a, b } = s.strings[i]!
  const clock = (end: number) => (end + s.rotation) % 12 || 12
  return `${clock(a)} to ${clock(b)} o’clock`
}

// Wide touch targets sit behind every narrower stroke. Near a crossing
// a tap on the yarn wins over a neighbouring string's touch margin.
function slackTargets(s: State, paths: ReturnType<typeof cordPaths>) {
  const layers = [36, 14, 5].map((width, layer) =>
    paths
      .map((path, i) => {
        if (!path) return ''
        const label = `Select string ${i + 1} from ${slackEnds(s, i)}`
        const access =
          layer === 0
            ? `role="button" tabindex="0" aria-label="${label}" aria-pressed="${pendingSlack?.string === i}"`
            : 'aria-hidden="true"'
        return `<path data-key="string-${i}" ${access} d="${path.d}" stroke-width="${width}"
          vector-effect="non-scaling-stroke"/><use href="#cord${i}"/>`
      })
      .join(''),
  )
  // Both end loops activate the same strand. Keep a single keyboard stop.
  const loops = s.strings.map(({ a, b, intact }, i) => {
    if (!intact) return ''
    return [a, b].map((end) => {
      const { x, y } = scale(position(end, s.rotation), R)
      return `<circle data-key="string-${i}" aria-hidden="true" cx="${x}" cy="${y}" r="34"
        stroke-width="24"/><use href="#cord${i}"/>`
    }).join('')
  })
  return `<g id="slack-targets" fill="none" stroke="transparent" stroke-linecap="round" stroke-linejoin="round">${layers.join('')}${loops.join('')}</g>`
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
        word === 'Slack' && !s.slack ? 'No slack left.' : 'No legal target available.',
        btn('decline', 'Continue', 'primary'),
        word,
      )
    if (a.type === 'slack')
      return prompt(
        word,
        pendingSlack
          ? `Selected string · ${slackEnds(s, pendingSlack.string)}`
          : 'Tap an intact string to select it.',
        btn('accept', 'Confirm Slack', 'primary', !pendingSlack) + btn('decline', 'Decline'),
        word,
      )
    const value = drawValue(s)
    const text =
      a.type === 'draw'
        ? 'Earn ' + value + ' point' + (value === 1 ? '' : 's') + ' across every intact string.'
        : a.type === 'peg'
          ? 'Tap a gold hole to place a peg, or an indigo hole to bend a string.'
          : 'Tap a peg to remove it.'
    return prompt(
      word,
      text,
      (a.type === 'draw' ? btn('accept', word + ' +' + value, 'primary') : '') +
        btn('decline', 'Decline'),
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
        s.slack ? 'Choose any intact string to loosen after the turn.' : 'No slack left.',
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
function eventTitle(e: PlaybackEvent) {
  switch (e.type) {
    case 'snap':
      return e.breakCount && e.breakCount > 1
        ? e.breakCount + ' strings snapped'
        : 'A string snapped'
    case 'pop':
      return 'Peg popped'
    case 'draw':
      return 'Score · +' + e.points
    case 'slack':
      return 'String loosened'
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
function yarnStyle(ratio: number) {
  return `--tension:${ratio};--pulse:${ratio > 0.8 ? 'taut' : 'none'}`
}
function badges(s: State, paths: ReturnType<typeof cordPaths>) {
  return paths
    .map((path, i) => {
      if (!path) return ''
      const visible = tension(s, s.strings[i]!) >= C.TIGHT_AT - C.EPS
      return group(path.badge, sprite('badge-x2', 54, 0, 0, 34), visible ? '' : 'display="none"')
    })
    .join('')
}
// Both direct manipulation and tap playback use the same positioning.
function wheelMotion(baseRotation: number) {
  const dial = document.querySelector('#dial')!
  const faces = dial.querySelectorAll('.face')
  const lines = document.querySelectorAll('#strings path')
  const yarn = document.querySelectorAll('#strings .yarn')
  const tags = document.querySelectorAll('#badges > g')
  const highlights = document.querySelectorAll<SVGGElement>('[data-wrap]')
  const lengths = document.querySelector('.lengths')
  let lastRotation = baseRotation
  let lastStrings: State['strings'] | undefined
  return (s: State, paths = cordPaths(s)) => {
    if (!dial.isConnected) return false
    if (s.rotation !== lastRotation) {
      const degrees = (s.rotation - baseRotation) * 30
      for (const effect of snaps.values()) effect.rotate(s.rotation)
      dial.setAttribute('transform', `rotate(${degrees})`)
      rotateWheel(s.rotation)
      faces.forEach((face) => face.setAttribute('transform', `rotate(${-degrees})`))
      lastRotation = s.rotation
    }
    if (lastStrings !== s.strings) {
      highlights.forEach((ring) => {
        const hole = Number(ring.dataset.wrap)
        const used = s.strings.some((c) => c.intact && c.bends.some((b) => b.hole === hole))
        ring.setAttribute('display', used ? 'inline' : 'none')
      })
      lastStrings = s.strings
    }
    let j = 0
    paths.forEach((path, i) => {
      if (!path) return
      const line = lines[j]!
      const strand = yarn[j]!
      const tag = tags[j++]!
      if (line.getAttribute('d') !== path.d) line.setAttribute('d', path.d)
      const ratio = tension(s, s.strings[i]!)
      const style = yarnStyle(ratio)
      if (strand.getAttribute('style') !== style) strand.setAttribute('style', style)
      if (ratio >= C.TIGHT_AT - C.EPS) {
        tag.removeAttribute('display')
        tag.setAttribute('transform', `translate(${path.badge.x},${path.badge.y})`)
      } else if (!tag.hasAttribute('display')) tag.setAttribute('display', 'none')
    })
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

const snaps = new Map<number, ReturnType<typeof snapEffect>>()
const snapDuration = 440

function snap(previous: State, e: Event) {
  const i = e.string!
  const effect = snapEffect(previous, i, e.hole!)
  snaps.set(i, effect)
  effect.mount(previous.rotation)
  animate(snapDuration, (f) => {
    if (snaps.get(i) !== effect) return false
    effect.update(f)
    if (f === 1) snaps.delete(i)
    return true
  })
}

function movePeg(previous: State, e: Event, ms: number) {
  const placing = placesPeg(e)
  const held = placing ? e.state : previous
  const free = placing ? previous : e.state
  const hole = e.hole!
  render({ ...e, state: held })
  const motion = pegMotion(held, free, hole)
  const offset = placing && e.string != null ? motion.offsets[e.string] : undefined
  const base = document.getElementById('shaft-' + hole)!
  const stem = base.querySelector('.shaft')!
  const contact = base.querySelector('.contact')!
  const cap = document.getElementById('head-' + hole)!
  // A raised cap on an outer hole can pass in front of the dial.
  document.getElementById('field')!.append(cap.parentElement!)
  const fray = document.getElementById('fray')
  const move = wheelMotion(held.rotation)
  animate(ms, (f) => {
    if (!base.isConnected) return false
    const { x, y, lift, pressure, opacity, wave } = placing ? placement(f, offset) : removal(f)
    base.setAttribute('transform', `translate(${x} ${y})`)
    contact.setAttribute('opacity', String(1 - 0.8 * lift))
    stem.setAttribute('transform', `translate(0 ${-pegLift * lift})`)
    cap.setAttribute('transform', `translate(${x} ${y - pegLift * lift})`)
    base.setAttribute('opacity', String(opacity))
    cap.setAttribute('opacity', String(opacity))
    fray?.setAttribute('opacity', String(lift))
    return move(pressure === 0 ? free : held, motion.paths(pressure, wave))
  })
}

const pauses: Partial<Record<Event['type'], number>> = {
  pop: 180,
  knot: 250,
  draw: 220,
}

async function playback(events: Event[]) {
  const start = events[0]?.type === 'turn' ? game.state : stage!.state
  await game.play(playbackFrames(start, events), (frame) => {
    const { previous, event: e, lifting, sample, breaks } = frame
    if (sample) {
      // Time the turn by distance, easing out at the gate.
      const ms = 120 + 70 * (e.state.rotation - previous.rotation)
      const move = movingWheel(e)
      animate(ms, (f) => move(sample(f * (1.3 - 0.3 * f))))
      return ms
    }
    if (breaks) {
      render({ ...e, breakCount: breaks.length })
      for (const broken of breaks) snap(previous, broken)
      return snapDuration
    }
    if (placesPeg(e) || lifting) {
      const ms = e.type === 'pop' ? 230 : 300
      movePeg(previous, e, ms)
      return ms
    }
    if (e.type === 'slack') {
      const ms = 340
      render(e)
      const paths = slackMotion(e.state, e.string!)
      const move = wheelMotion(e.state.rotation)
      const halo = document.querySelector('.loosened')!
      animate(ms, (f) => {
        halo.setAttribute('opacity', String(Math.min(1, (1 - f) * 2.5)))
        return move(e.state, paths(f))
      })
      return ms
    }
    const ms = pauses[e.type] ?? 0
    if (ms) render(e)
    return ms
  })
  // A tap can skip the rest of a snap before its final animation frame.
  snaps.clear()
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
    if (k === 'accept' && a[1]?.type === 'draw') return act(a[1])
    if (k === 'accept' && pendingSlack) return act(pendingSlack)
    const choice = a.find((v) =>
      v.type === 'slack' ? k === 'string-' + v.string : 'hole' in v && k === 'hole-' + v.hole,
    )
    if (choice?.type === 'slack') {
      const focused = document.activeElement?.matches('#slack-targets [role=button]')
      pendingSlack = choice
      render()
      if (focused) document.querySelector<SVGPathElement>('#slack-targets [aria-pressed=true]')?.focus()
    } else if (choice) return act(choice)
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
// Catches change the yarn and highlights in place. Only rebuild the
// controls at a new notch or when a snap changes which pieces exist.
function movingWheel(event?: Event) {
  let field: Element | undefined
  let snapCount = -1
  let move: ReturnType<typeof wheelMotion> | undefined
  let notch = -1
  return (s: State) => {
    const n = Math.round(s.rotation - game.state.rotation)
    // A skip or the next playback event may have replaced the board
    // before the last scheduled animation frame ran.
    if (event && field && !field.isConnected) return false
    if (n !== notch || s.snaps !== snapCount || !move || !field?.isConnected) {
      render(event && { ...event, state: s }, n, s)
      field = document.getElementById('field')!
      move = wheelMotion(game.state.rotation + n)
      notch = n
      snapCount = s.snaps
    }
    return move(s)
  }
}
function beginDrag(start: State) {
  const sample = winding(start, game.motion ? snap : undefined)
  const move = movingWheel()
  return (offset: number) => move(sample(offset))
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
      const ms = 45 + 105 * Math.abs(distance)
      animate(ms, (f) => {
        if (gesture !== g || !game.playing) return false
        g.drag!(n + distance * (1 - f) ** 3)
        return true
      })
      return ms
    })
  }
  // Even a sub-pixel final step can land exactly on a break.
  g.drag!(n)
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
