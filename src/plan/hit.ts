// Which drawn thing a tap or click landed on.

const ITEM = /^(point|board):/

/**
 * The `data-hit` of whatever is under the pointer. Where the symbols of several
 * items crowd together — a light over a socket in the ceiling view, two sockets
 * back to back — the one whose middle is nearest the pointer is taken, rather
 * than whichever happens to be drawn on top.
 */
export function hitUnder(e: { target: EventTarget | null; clientX: number; clientY: number }): string | null {
  const hit = (e.target as Element | null)?.closest?.('[data-hit]')?.getAttribute('data-hit') ?? null
  if (!hit || !ITEM.test(hit) || typeof document === 'undefined' || !document.elementsFromPoint) return hit
  let best = hit
  let bestD = Infinity
  const seen = new Set<Element>()
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    const g = el.closest?.('[data-hit]')
    const h = g?.getAttribute('data-hit')
    if (!g || !h || seen.has(g) || !ITEM.test(h)) continue
    seen.add(g)
    // an item's group is placed by its middle
    const m = (g as SVGGraphicsElement).getScreenCTM?.()
    if (!m) continue
    const d = Math.hypot(m.e - e.clientX, m.f - e.clientY)
    if (d < bestD) {
      bestD = d
      best = h
    }
  }
  return best
}

/**
 * A finger lifted from a drawing is followed by a click, sent to whatever is
 * under the finger by then — and that may be a panel the tap has just opened,
 * so that tapping a socket would also press a button nobody had seen yet.
 * This swallows that one click unless it lands back on the drawing itself.
 */
export function guardTap(e: { pointerType: string; clientX: number; clientY: number }, surface: Element | null) {
  if (e.pointerType === 'mouse' || typeof window === 'undefined') return
  const { clientX, clientY } = e
  const swallow = (ev: MouseEvent) => {
    if (surface && ev.target instanceof Node && surface.contains(ev.target)) return
    // a tap made on purpose somewhere else straight afterwards is none of this one's business
    if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) > 24) return
    ev.preventDefault()
    ev.stopPropagation()
  }
  window.addEventListener('click', swallow, { capture: true, once: true })
  window.setTimeout(() => window.removeEventListener('click', swallow, true), 450)
}
