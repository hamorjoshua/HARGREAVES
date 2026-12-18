import '../frame/frame.css'
import './style.css'
import { start } from '../frame/start.ts'
import { brand, icon, btn, actionKey, prompt } from './art.ts'
import { initial, isTerminal, score, type Flags, type State } from '../engine/index.ts'
import { boards, targets } from '../engine/boards.ts'

type Game = {
  name: string
  first?: number
  words: string[]
  guide: string[]
  instructions: string
  experiments: Record<string, string>
  render: () => void
  key: (key: string) => void
  clear: () => void
  pending: () => boolean
  hold?: (key: string, show: boolean) => void
  tiers?: (s: State) => readonly number[]
}
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!
const modal = document.querySelector('dialog')!
const levels = ['Lesson', 'Standard', 'Distinction']
const prefsKey = 'hargreaves:preferences'
function read<T>(key: string, defaultValue: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? defaultValue
  } catch {
    return defaultValue
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* Private browsing may block storage. */
  }
}
function tool(key: string, label: string, glyph = key, disabled = false) {
  return `<button data-key="${key}" aria-label="${label}" title="${label}" class="tool" ${disabled ? 'disabled' : ''}>${icon(glyph, 21)}${key === 'new' ? '<span>New game</span>' : ''}</button>`
}
function open(title: string, body: string) {
  modal.innerHTML = `<section class="dialog-head"><h2 id="dialog-title">${title}</h2>${tool('close', 'Close')}</section><div class="pages">${body}</div>`
  if (!modal.open) modal.showModal()
  $('.pages').scrollTop = 0
}
function options(label: string, key: string, values: readonly string[], current: number) {
  return `<div class="options">${label ? '<h3>' + label + '</h3>' : ''}<div>${values.map((v, i) => `<button data-key="${key}-${i}" class="${i === current ? 'active' : ''}" aria-pressed="${i === current}">${v}</button>`).join('')}</div></div>`
}
const previewModes = ['off', 'partial', 'full'] as const
export class Session {
  game: Game
  state: State
  history: State[]
  prefs = read(prefsKey, { speed: 0, preview: 0, level: 1 })
  playing = false
  private storage: string
  private cancel?: () => void
  private held = false
  constructor(game: Game) {
    this.game = game
    this.storage = 'hargreaves:v1'
    const saved = read<State[]>(this.storage, [])
    this.state =
      saved.pop() ?? initial(game.first && boards.includes(game.first) ? game.first : boards[0]!)
    this.history = saved
  }
  get preview() {
    return previewModes[this.prefs.preview]!
  }
  get tiers() {
    return this.game.tiers?.(this.state) ?? targets
  }
  get target() {
    return this.tiers[this.prefs.level]!
  }
  private store() {
    write(this.storage, [...this.history, this.state])
  }
  private dealIndex = 0
  private settings(experiments = false) {
    const tabs = options('', 'tab', ['Play', 'Experiments'], experiments ? 1 : 0)
    const body = experiments
      ? '<p>Applying experimental rules restarts this board.</p><div class="experiments">' +
        Object.entries(this.game.experiments)
          .map(
            ([key, label]) =>
              `<button role="switch" aria-checked="${!!this.state.flags[key as keyof Flags]}" data-key="flag-${key}"><span></span>${label}</button>`,
          )
          .join('') +
        '</div>' +
        btn('apply', 'Restart with these rules', 'primary')
      : options(
          'Target',
          'goal',
          levels.map((v, i) => v + ' · ' + this.tiers[i]),
          this.prefs.level,
        ) +
        options('Playback', 'speed', ['Normal', 'Half speed', 'Instant'], this.prefs.speed) +
        options('Preview', 'preview', ['Off', 'Partial', 'Full'], this.prefs.preview) +
        '<p>Hold a wheel position to preview which cords catch or see the resulting bends and lengths.</p><p class="muted">Board ' +
        this.state.seed +
        ' · Progress saves after each turn.</p>'
    open('Settings', tabs + body)
  }
  private deal() {
    this.dealIndex = (boards.indexOf(this.state.seed) + 1) % boards.length
    open(
      'New game',
      `<p>Restart board ${this.state.seed} or select a new board. Starting over replaces your saved progress.</p>
    <div class="deals">${boards.map((v, i) => `<button aria-label="Board ${v}" data-key="select-${i}" aria-pressed="${i === this.dealIndex}">${v}</button>`).join('')}</div>
    <div class="choices">${btn('restart', 'Restart board')}${btn('deal', 'Play ' + boards[this.dealIndex], 'primary')}</div>`,
    )
  }

  private help(index = 0) {
    const g = this.game
    const guide =
      '<div class="guide">' +
      g.words
        .map(
          (w, i) =>
            `<div id="word${i}" class="${i + 1 === index ? 'focus' : ''}">${icon(w, 46)}<div><h3>${w}</h3><p>${g.guide[i]}</p></div></div>`,
        )
        .join('') +
      '</div>'
    if (index) {
      open('Actions', guide + btn('help', 'How to play', 'primary'))
      $('#word' + (index - 1)).scrollIntoView({ block: 'nearest' })
      return
    }
    open(
      'How to play',
      '<img class="diagram" src="./art/diagram.webp" alt="The turning wheel winds yarn around a pin">' +
        '<div class="instructions">' +
        g.instructions +
        '</div>' +
        guide +
        options(
          'Target',
          'goal',
          levels.map((v, i) => v + ' · ' + this.tiers[i]),
          this.prefs.level,
        ) +
        btn('close', 'Back to game', 'primary'),
    )
  }
  private route(key: string) {
    const [name, n] = key.split('-')
    if (this.playing) {
      this.cancel?.()
      return
    }
    if (key === 'settings' || name === 'tab') this.settings(n === '1')
    else if (name === 'select') {
      this.dealIndex = Number(n)
      modal
        .querySelectorAll<HTMLButtonElement>('.deals button')
        .forEach((b, i) => b.setAttribute('aria-pressed', String(i === this.dealIndex)))
      $('[data-key=deal]').textContent = 'Play ' + boards[this.dealIndex]
    } else if (name === 'flag') {
      const control = $('[data-key="' + key + '"]')
      control.setAttribute('aria-checked', String(control.getAttribute('aria-checked') !== 'true'))
    } else if (key === 'close') modal.close()
    else if (key === 'help' || name === 'info') this.help(name === 'info' ? Number(n) + 1 : 0)
    else if (key === 'new') this.deal()
    else if (key === 'apply' || key === 'deal' || key === 'restart') {
      const flags =
        key === 'apply'
          ? Object.fromEntries(
              [...modal.querySelectorAll<HTMLButtonElement>('[role=switch]')].map((el) => [
                el.dataset.key!.slice(5),
                el.getAttribute('aria-checked') === 'true',
              ]),
            )
          : this.state.flags
      const seed = key === 'deal' ? boards[this.dealIndex]! : this.state.seed
      this.state = initial(seed, flags)
      this.history = []
      this.finish()
    } else if (key === 'undo') {
      if (!this.game.pending()) this.state = this.history.pop() ?? this.state
      this.finish()
    } else if (name === 'speed' || name === 'preview' || name === 'goal') {
      this.prefs[name === 'goal' ? 'level' : name] = Number(n)
      write(prefsKey, this.prefs)
      // Keep the current sheet in place so changing a target preserves reading position.
      modal
        .querySelectorAll<HTMLButtonElement>('[data-key^="' + name + '-"]')
        .forEach((button, i) => {
          button.classList.toggle('active', i === Number(n))
          button.setAttribute('aria-pressed', String(i === Number(n)))
        })
      this.game.render()
    } else if (!isTerminal(this.state)) this.game.key(key)
  }
  private finish() {
    modal.close()
    this.game.clear()
    this.store()
    this.game.render()
  }
  commit(next: State) {
    this.history.push(this.state)
    this.state = next
    this.finish()
  }
  async play<E>(events: E[], show: (e: E) => number) {
    if (this.prefs.speed === 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    this.playing = true
    let skipped = false
    for (const event of events) {
      const duration = show(event)
      if (duration > 0)
        await new Promise<void>((resolve) => {
          const t = setTimeout(resolve, duration * (this.prefs.speed + 1))
          this.cancel = () => {
            clearTimeout(t)
            skipped = true
            resolve()
          }
        })
      if (skipped) break
    }
    this.cancel = undefined
    this.playing = false
  }
  display(field: string, below: string, details: string, action: string) {
    const end = !this.playing && isTerminal(this.state)
    const undo = this.history.length || this.game.pending()
    const value = score(this.state)
    const achieved = this.tiers.reduce((last, x, i) => (value >= x ? levels[i]! : last), '')
    $('#top').innerHTML =
      `<div class="identity">${brand}<h1>${this.game.name}</h1><span class="board-number">Board ${this.state.seed}</span></div>
       <div class="tools">${tool('undo', 'Undo', 'undo', !undo)}${tool('new', 'New game', 'restart')}${tool('help', 'How to play')}${tool('settings', 'Settings')}</div>`
    $('#board').innerHTML = field + '<div class="caption">' + below + '</div>'
    $('#bottom').innerHTML =
      '<section class="ledger">' +
      details +
      '</section>' +
      `<div class="actions" aria-live="polite">${end ? prompt(achieved || 'Game complete', value + ' points · ' + (value >= this.target ? 'Target reached' : 'Target ' + this.target), btn('restart', 'Play again') + btn('new', 'New game', 'primary'), 'round') : action}</div>` +
      actionKey(this.game.words)
    document.body.classList.toggle('playing', this.playing)
    if (
      !this.playing &&
      document.activeElement === document.body &&
      matchMedia('(max-height: 650px)').matches &&
      this.game.pending() &&
      !modal.open
    )
      document.querySelector('.actions')?.scrollIntoView({ block: 'nearest' })
  }
  init() {
    document.addEventListener(
      'error',
      (event) => {
        const el = event.target
        if (!(el instanceof HTMLImageElement || el instanceof SVGImageElement)) return
        const attr = el instanceof HTMLImageElement ? 'src' : 'href'
        const url = el.getAttribute(attr)
        if (url?.endsWith('.webp') && url.startsWith('./art/'))
          el.setAttribute(attr, url.slice(0, -4) + 'png')
      },
      true,
    )
    const g = this.game
    document.body.dataset.game = g.name
    const keyFor = (e: Event) =>
      (e.target as Element).closest<HTMLElement>('[data-key]')?.dataset.key
    document.addEventListener('click', (e) => {
      if (this.held) {
        this.held = false
        e.preventDefault()
        return
      }
      const key = keyFor(e)
      if (this.playing) {
        e.preventDefault()
        this.cancel?.()
        return
      }
      if (key) this.route(key)
      else if (e.target === modal && !modal.matches(':hover')) modal.close()
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.open && g.pending()) this.route('undo')
      if (e.key === 'Enter' || e.key === ' ') {
        const key = keyFor(e)
        if (key && (e.target as Element).matches('[role=button]')) {
          e.preventDefault()
          this.route(key)
        }
      }
    })
    let timer = 0,
      heldKey = '',
      x = 0,
      y = 0
    document.addEventListener('pointerdown', (e) => {
      x = e.clientX
      y = e.clientY
      this.held = false
      const key = keyFor(e)
      if (
        !key ||
        !g.hold ||
        this.playing ||
        this.preview === 'off' ||
        modal.open ||
        isTerminal(this.state)
      )
        return
      if (!/^notch-/.test(key)) return
      timer = window.setTimeout(() => {
        this.held = true
        heldKey = key
        g.hold!(key, true)
      }, 420)
    })
    const stop = () => {
      clearTimeout(timer)
      if (heldKey) {
        g.hold?.(heldKey, false)
        heldKey = ''
      }
    }
    document.addEventListener('pointermove', (e) => {
      if (Math.hypot(e.clientX - x, e.clientY - y) > 8) clearTimeout(timer)
    })
    document.addEventListener('pointerup', stop)
    document.addEventListener('pointercancel', stop)
    document.addEventListener('contextmenu', (e) => {
      if (keyFor(e)) e.preventDefault()
    })
    window.addEventListener('resize', () => {
      if (!this.playing) g.render()
    })
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload()
    })
    g.render()
    start()
  }
}
