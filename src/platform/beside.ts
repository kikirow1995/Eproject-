// Another app beside this one: a phone opened out with half of its screen each, a tablet, two windows on a laptop.
// Tapping the other half takes the typing over there, and the browser tells the page that the box being typed in has been
// left. It has not: it is still the one that will be typed in when they come back. So nobody here is told. Whatever is
// done when a box is left — a list under it closed, what is half typed put right, the bar with the numbers taken
// away — waits until it really is left, by going to something else on this page.

interface Page {
  /** Whether the typing goes to this page. */
  here(): boolean
  /** Whether it is out of sight altogether: put away, or on its way to being closed. */
  gone(): boolean
  /** The box that is being typed in, or would be. */
  active(): unknown
  /** Tell everybody that this box has been left. */
  tell(box: unknown): void
}

/** Works out which of what the browser says about a box is to be passed on. */
export function besides({ here, gone, active, tell }: Page) {
  let held: unknown
  const letGo = () => {
    const box = held
    held = undefined
    if (box) tell(box)
  }
  return {
    /** A box is said to have been left. True if it is only that the typing has gone to something beside this. */
    left(box: unknown): boolean {
      if (here() || gone() || active() !== box) {
        if (held === box) held = undefined
        return false
      }
      if (held !== box) letGo()
      held = box
      return true
    },
    /** A box is said to have been gone to. True if it was never left. */
    came(box: unknown): boolean {
      if (held === box) return true
      letGo()
      return false
    },
    /** A moment later: was it left after all? A keyboard put away says it in the one order on some phones and in the other on others. */
    look(): void {
      if (held && active() !== held) letGo()
    },
    /** The page is being put away or closed: what is kept as a box is left has to be kept now. */
    letGo,
  }
}

let away = false
let touched = -Infinity
/** Whether what is being used is something beside this, and not this. */
export const isAway = () => away
/** Whether a keyboard that comes up now is for something here. It only ever comes up for a box that has just been gone to. */
export const oursToCome = (now = performance.now()) => !away && now - touched < 3000

/** To be called before anything on the page listens for a box being left. */
export function watchBeside(): void {
  let telling = false
  const it = besides({
    here: () => document.hasFocus(),
    gone: () => document.visibilityState === 'hidden',
    active: () => document.activeElement,
    tell: (box) => {
      if (!(box instanceof Element) || !box.isConnected) return
      telling = true
      box.dispatchEvent(new FocusEvent('blur'))
      box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
      telling = false
    },
  })
  const here = () => {
    away = false
    touched = performance.now()
  }
  const onLeft = (e: Event) => {
    if (e.target === window) {
      away = true
      return
    }
    if (telling || !it.left(e.target)) return
    e.stopImmediatePropagation()
    for (const ms of [80, 450]) window.setTimeout(it.look, ms)
  }
  const onCame = (e: Event) => {
    here()
    if (e.target === window) window.setTimeout(it.look, 0)
    else if (it.came(e.target)) e.stopImmediatePropagation()
  }
  // on their way down to the box, before anybody else hears of them
  for (const on of ['blur', 'focusout'] as const) window.addEventListener(on, onLeft, true)
  for (const on of ['focus', 'focusin'] as const) window.addEventListener(on, onCame, true)
  for (const on of ['pointerdown', 'touchstart', 'keydown'] as const) window.addEventListener(on, here, { capture: true, passive: true })
  window.addEventListener('orientationchange', here)
  window.addEventListener('pageshow', here)
  window.addEventListener('pagehide', it.letGo)
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? it.letGo() : here()))
}
