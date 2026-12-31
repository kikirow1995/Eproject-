// Something that opens out in place — a card to copy a room with, a list of what has been deleted — opened low down
// on the screen, comes up below the edge of it: a button is pressed, and nothing seems to happen. So whatever a
// button opens is brought into view, as far as can be done without losing sight of the button.

const GAP = 12

/** How far to move the page up for what has opened between `top` and `bottom` to be seen, in a page showing `from` to `to`. */
export function howFar(top: number, bottom: number, from: number, to: number): number {
  const over = bottom + GAP - to
  // one too long for the page is read from its beginning
  return over > 0 ? Math.max(0, Math.min(over, top - GAP - from)) : 0
}

/** The page or panel that something is in, if it is one that can be moved. */
function pageOf(el: Element): HTMLElement | undefined {
  for (let x = el.parentElement; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY)) return x
  return undefined
}

const GONE_ON = ['pointerdown', 'wheel', 'keydown'] as const

export function watchForOpening(): void {
  document.addEventListener(
    'click',
    (e) => {
      const button = e.target instanceof Element ? e.target.closest('[aria-expanded="false"]') : null
      const page = button && pageOf(button)
      if (!button || !page) return
      const news = new Set<Element>()
      const seen = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => n instanceof Element && news.add(n))))
      seen.observe(page, { childList: true, subtree: true })
      // after it has been drawn, and once more for what is only fetched when it is asked for
      const look = () => {
        if (button.getAttribute('aria-expanded') !== 'true') return
        const boxes = [...news].filter((n) => page.contains(n) && !button.contains(n)).map((n) => n.getBoundingClientRect()).filter((r) => r.height > 0)
        if (!boxes.length) return
        const p = page.getBoundingClientRect()
        const by = howFar(Math.min(button.getBoundingClientRect().top, ...boxes.map((r) => r.top)), Math.max(...boxes.map((r) => r.bottom)), p.top, p.bottom)
        if (by > 1) page.scrollBy({ top: by, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      }
      requestAnimationFrame(() => requestAnimationFrame(look))
      // whoever has gone on to something else by then is not taken back: the page would move from under the finger
      let gone = false
      const goOn = () => void (gone = true)
      for (const on of GONE_ON) window.addEventListener(on, goOn, { capture: true, passive: true })
      window.setTimeout(() => {
        seen.disconnect()
        for (const on of GONE_ON) window.removeEventListener(on, goOn, true)
        if (!gone) look()
      }, 450)
    },
    true,
  )
}
