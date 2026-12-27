// A phone that folds, or is turned round, gives the page another size while it is open. The page is meant to be told, and
// nearly always is. When it is not, it stays as wide as the big screen was, or as far zoomed in as it was there, with
// its menus off the edge of the small one — and over the 3D view, which has every finger that moves for itself, there is
// no pulling it back. So the two are measured against each other each time the screen changes, and the page is told
// again until they agree.

/** What of the page is on the screen, as the browser has it. */
interface Seen {
  width: number
  scale: number
}

/** How wide the screen is, whatever the page takes it for and however far in it is. */
export const across = (seen: Seen): number => Math.round(seen.width * seen.scale)

/** Whether a page this wide has to be told its size again. `changed`: the screen has only just changed, so nobody can have zoomed in on it since. */
export const outOfStep = (page: number, seen: Seen, changed: boolean): boolean => page > across(seen) + 2 || (changed && seen.scale > 1.02)

/** The size of the page as it is written in its heading, with a width of its own in place of the screen's. */
export const sized = (usual: string, width: number): string => `${usual.replace(/width=device-width/, `width=${width}`)}, minimum-scale=1.0`

/** When to look after a change, ms: a screen that folds takes a while over it, and says so more than once. */
const LOOKS = [60, 350, 900, 2200]
/** How long after a change what is zoomed in was left like that by it. */
const JUST = 2600

export function watchScreen(): void {
  const vv = window.visualViewport
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (!vv || !meta) return
  const root = document.documentElement
  const usual = meta.content
  const say = (content: string) => {
    if (meta.content !== content) meta.content = content
  }
  let was = across(vv)
  let changed = -Infinity
  let fingers = 0
  let timers: number[] = []
  const look = () => {
    const now = across(vv)
    if (Math.abs(now - was) > 2) {
      // another screen: whatever was said about the last one no longer holds
      was = now
      changed = performance.now()
      say(usual)
      return again()
    }
    root.classList.toggle('zoomed', vv.scale > 1.05)
    if (fingers || !outOfStep(root.clientWidth, vv, performance.now() - changed < JUST)) return
    say(sized(usual, now))
  }
  const again = () => {
    timers.forEach((t) => window.clearTimeout(t))
    timers = LOOKS.map((ms) => window.setTimeout(look, ms))
  }
  const touched = (e: TouchEvent) => {
    fingers = e.touches.length
    if (!fingers) window.setTimeout(look, 300)
  }
  vv.addEventListener('resize', again)
  window.addEventListener('resize', again)
  window.addEventListener('orientationchange', again)
  window.addEventListener('pageshow', again)
  document.addEventListener('visibilitychange', again)
  for (const on of ['touchstart', 'touchend', 'touchcancel'] as const) window.addEventListener(on, touched, { passive: true, capture: true })
}
