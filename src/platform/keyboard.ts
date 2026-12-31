// What can really be seen. A phone's keyboard lies over the page, the bar of its browser takes a strip of it,
// and now and then — a keyboard put away, the phone turned or opened out — an iPhone is left thinking the page
// is taller than the screen. The page is not told, and whatever was along the bottom — the last button of a menu,
// the end of a list — is left where nobody can reach it. So what can be seen is measured here, all the time,
// and the app is made to fit in that.

import { idleFor, isAway, oursToCome, touching } from './beside'

/** With less than this left above the keyboard, a dialog has no room for a heading and buttons that stay put. */
const LOW = 340
/** This much gone from the page is a keyboard. Less is the bar of a browser, or a phone that has got it wrong. */
const KEYBOARD = 110

const typing = () => {
  const el = document.activeElement
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable) || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button', 'color', 'file'].includes(el.type))
}

export interface Seen {
  top: number
  height: number
  /** A keyboard is up: the menu along the bottom makes way for it. */
  kb: boolean
  /** Hardly anything is left. */
  low: boolean
}

/** What is left to see of a page this tall, or nothing when all of it is there. */
export function leftToSee(full: number, seen: { height: number; offsetTop: number; scale: number } | null | undefined, typed: boolean): Seen | undefined {
  // zoomed in with two fingers, less is seen as well, and that is meant
  if (!seen || seen.scale > 1.05) return undefined
  const height = Math.round(seen.height * seen.scale)
  const gone = Math.round(full) - height
  if (gone < 3) return undefined
  if (gone >= KEYBOARD) {
    // a phone that has put its keyboard away, and goes on saying that it is up
    if (!typed) return undefined
    return { top: Math.max(0, Math.round(seen.offsetTop)), height, kb: true, low: height < LOW }
  }
  return { top: Math.min(gone, Math.max(0, Math.round(seen.offsetTop))), height, kb: false, low: false }
}

/**
 * Whose keyboard it is that lies over the page, when there is one. With an app beside this one it can be that one's, and
 * then nothing on the page says so. `up`: it was ours a moment ago. `shared`: the screen is. `rose`: it came up with nothing here having asked for one.
 */
export function whose(x: { up: boolean; away: boolean; typed: boolean; asked: boolean; shared: boolean; rose: boolean }): 'ours' | 'theirs' | 'nobody' | 'leave' {
  // gone over there in the middle of typing: what is here is not being used, and is to be as it was left
  if (x.up && x.away) return 'leave'
  if (x.typed && (x.up || x.asked)) return 'ours'
  // on a phone with nothing beside this, one that nobody is typing with has been put away, and the phone has not noticed
  return x.shared || x.rose ? 'theirs' : 'nobody'
}

/** Whether an app beside this one has some of the screen. An iPhone gives the size of its screen as it is held upright, whichever way it is held. */
export const isShared = (page: { width: number; height: number }, screen: { width: number; height: number }): boolean => {
  const [long, short] = [Math.max(screen.width, screen.height), Math.min(screen.width, screen.height)]
  const near = (a: number, b: number) => Math.abs(a - b) < Math.max(24, b * 0.04)
  return !near(page.width, short) && !near(page.width, long)
}

/** The same across: a page still as wide as the screen was before the phone was folded. */
export function leftAcross(full: number, seen: { width: number; offsetLeft: number; scale: number } | null | undefined): { left: number; width: number } | undefined {
  if (!seen || seen.scale > 1.05) return undefined
  const width = Math.round(seen.width * seen.scale)
  const gone = Math.round(full) - width
  return gone < 3 ? undefined : { left: Math.min(gone, Math.max(0, Math.round(seen.offsetLeft))), width }
}

/** Only ever true on an iPhone or an iPad, whichever browser it is. */
const apple = () => typeof CSS !== 'undefined' && !!CSS.supports?.('-webkit-touch-callout', 'none')

let look: (() => void) | undefined
/** Look again now: something has just come up that has to be all on the screen. */
export const lookAgain = () => look?.()

/**
 * An iPhone can leave the page pushed up where its keyboard had it, and nothing brings it back until it is turned
 * round. Moved by hand, by a hair and back again, it works out afresh where everything is.
 */
export function putBack(): void {
  // a box that would be typed in, with the typing gone to an app beside this one, has no keyboard to stay clear of
  if (!apple() || (typing() && !isAway())) return
  if (touching()) return void window.setTimeout(putBack, 300)
  const root = document.documentElement
  root.style.height = 'calc(100% + 2px)'
  window.scrollTo(0, 2)
  requestAnimationFrame(() => {
    root.style.removeProperty('height')
    window.scrollTo(0, 0)
    look?.()
  })
}

/** What a finger was last put on, and how far down it. */
let tapped: { on: EventTarget | null; y: number } | undefined
/** Bring what is being typed in clear of the keyboard: all of it or, of a box taller than what is left, where it was touched. */
function comeClear(): void {
  const el = document.activeElement
  if (!(el instanceof HTMLElement) || !typing()) return
  let pane = el.parentElement
  while (pane && !(/auto|scroll/.test(getComputedStyle(pane).overflowY) && pane.scrollHeight > pane.clientHeight + 1)) pane = pane.parentElement
  if (!pane) return
  const [box, see] = [el.getBoundingClientRect(), pane.getBoundingClientRect()]
  // a window with so little height that it scrolls as one keeps its buttons at the foot of it, over what is behind them, and so does a list with a bar of what to press for it
  const end = see.bottom - (pane.querySelector(':scope > .modal-foot, [data-foot]')?.getBoundingClientRect().height ?? 0)
  const ROOM = 16
  let [top, foot] = [box.top - ROOM * 1.5, box.bottom + ROOM]
  if (foot - top > end - see.top) {
    const y = tapped?.on === el ? box.top + tapped.y : box.top + 12
    ;[top, foot] = [y - 40, y + 60]
  }
  if (foot > end) pane.scrollTop += Math.min(foot - end, top - see.top)
  else if (top < see.top) pane.scrollTop += top - see.top
}

export function watchKeyboard(): void {
  const vv = window.visualViewport
  if (!vv) return
  const root = document.documentElement
  // as tall as the page thinks that it is: what is fixed to the screen is laid out in this
  const page = document.createElement('div')
  page.setAttribute('aria-hidden', 'true')
  page.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none'
  document.body.append(page)
  let was = ''
  let covered = false
  let rose = false
  let later: number | undefined
  const fit = () => {
    if (touching()) {
      window.clearTimeout(later)
      later = window.setTimeout(fit, 200)
      return
    }
    const box = page.getBoundingClientRect()
    const full = box.height || root.clientHeight
    const up = root.classList.contains('kb')
    const over = vv.scale <= 1.05 && full - vv.height * vv.scale >= KEYBOARD
    const typed = typing()
    if (over && !covered) rose = !(typed && (up || oursToCome()))
    covered = over
    const by = over ? whose({ up, away: isAway(), typed, asked: oursToCome(), shared: isShared({ width: box.width, height: full }, window.screen), rose }) : 'nobody'
    if (by === 'leave') return
    const had = root.classList.contains('over')
    // that of the app beside this one. Nothing moves out of its way while that is what is being used. Once this is again,
    // what is under it can be scrolled up to be seen. Only the foot of the page moves, so that all else stays where it is
    if (by === 'theirs' && !had && (isAway() || idleFor() > 5000)) return
    const left = by === 'theirs' ? leftToSee(full, vv, true) : leftToSee(full, vv, by === 'ours')
    const side = leftAcross(box.width || root.clientWidth, vv)
    const now = `${left ? `${left.top}/${left.height}/${by}` : full} ${side ? `${side.left}/${side.width}` : ''}`
    if (now === was) return
    const kb = by === 'ours' && !!left?.kb
    const first = kb && !up
    was = now
    root.classList.toggle('fit', !!left || !!side)
    root.classList.toggle('narrowed', !!side)
    root.classList.toggle('over', by === 'theirs' && !!left)
    root.classList.toggle('kb', kb)
    root.classList.toggle('kb-low', kb && !!left?.low)
    // for whatever is sized by how much of the screen there is
    root.style.setProperty('--app-h', `${left?.height ?? Math.round(full)}px`)
    for (const [name, px] of [['--seen-t', left?.top], ['--seen-h', left?.height], ['--seen-l', side?.left], ['--seen-w', side?.width]] as const) {
      if (px === undefined) root.style.removeProperty(name)
      else root.style.setProperty(name, `${px}px`)
    }
    // gone because the typing went to the app beside this one: nobody will say that a box was left
    if (up && !kb && isAway()) window.setTimeout(putBack, 420)
    // everything has just moved up: the box being typed in comes with it
    if (first) requestAnimationFrame(comeClear)
  }
  look = fit
  fit()
  vv.addEventListener('resize', fit)
  vv.addEventListener('scroll', fit)
  window.addEventListener('resize', fit)
  window.addEventListener('focusin', () => window.setTimeout(fit, 50))
  window.addEventListener('pointerdown', (e) => void (tapped = { on: e.target, y: e.clientY - ((e.target as Element | null)?.getBoundingClientRect?.().top ?? 0) }), { capture: true, passive: true })
  // back from the app beside this one, or a keyboard that was not taken for ours and is. Once what was tapped has been told of it, and not before
  window.addEventListener('focus', () => window.setTimeout(fit, 50))
  for (const on of ['pointerup', 'touchend', 'touchcancel'] as const) window.addEventListener(on, () => window.setTimeout(fit, 60), { capture: true, passive: true })
  // as the keyboard goes, and once it has gone
  window.addEventListener('focusout', () => {
    window.setTimeout(fit, 50)
    window.setTimeout(putBack, 420)
  })
  window.addEventListener('orientationchange', () => window.setTimeout(putBack, 420))
  const back = () => document.visibilityState === 'visible' && window.setTimeout(putBack, 120)
  document.addEventListener('visibilitychange', back)
  window.addEventListener('pageshow', back)
}

/** Whether a finger moving that way has something to scroll, between what it is on and the panel it is in. */
export function scrolls(from: EventTarget | null, panel: Element, dx: number, dy: number): boolean {
  const across = Math.abs(dx) > Math.abs(dy)
  for (let el = from instanceof Element ? from : null; el; el = el.parentElement) {
    const s = getComputedStyle(el)
    const room = across ? /auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 : /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1
    if (room) return true
    if (el === panel) break
  }
  return false
}

/**
 * A panel that lies over the page: a finger moving on it scrolls what is in it, or nothing at all — never the page
 * behind. Styles alone do not hold it on an iPhone where the panel has nothing in it to scroll.
 */
export function holdStill(panel: HTMLElement): () => void {
  let [x, y] = [0, 0]
  const start = (e: TouchEvent) => void ([x, y] = [e.touches[0].clientX, e.touches[0].clientY])
  const move = (e: TouchEvent) => {
    if (!e.cancelable || e.touches.length > 1) return
    const t = e.target
    // a slider is dragged, and so are the ends of what is picked out in a box of words
    if (t instanceof HTMLInputElement && (t.type === 'range' || t === document.activeElement)) return
    if (t instanceof HTMLTextAreaElement && t === document.activeElement) return
    if (!scrolls(t, panel, e.touches[0].clientX - x, e.touches[0].clientY - y)) e.preventDefault()
  }
  panel.addEventListener('touchstart', start, { passive: true })
  panel.addEventListener('touchmove', move, { passive: false })
  return () => {
    panel.removeEventListener('touchstart', start)
    panel.removeEventListener('touchmove', move)
  }
}
