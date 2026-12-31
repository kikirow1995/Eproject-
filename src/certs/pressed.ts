// A press that comes twice. With cold or wet hands, or out of habit, somebody presses a thing twice, and the second press would
// land on whatever the first has brought up under the finger: a form that nobody chose, or the button that starts it.

import { useEffect } from 'react'

/** How soon after something has come up nobody can have meant to press it, and how far apart two presses are still in one place. */
const [SOON, NEAR] = [350, 30]

let last: { on: Element; x: number; y: number; shown: number } | undefined
/** How many of those that ask for it are on the screen. */
let asked = 0
const press = (e: MouseEvent) => {
  // one that comes from a key, or from the app itself, is not in any place
  if (!e.isTrusted || !e.detail || !(e.target instanceof Element)) return
  if (asked && last && e.timeStamp < last.shown + SOON && Math.hypot(e.clientX - last.x, e.clientY - last.y) < NEAR && !last.on.contains(document.elementFromPoint(last.x, last.y))) {
    e.preventDefault()
    e.stopPropagation()
    return
  }
  const now = { on: e.target, x: e.clientX, y: e.clientY, shown: Infinity }
  last = now
  // what it brings up can be seen once it has been drawn, however long that takes
  requestAnimationFrame(() => setTimeout(() => void (now.shown = performance.now())))
}
// from the start, so that the press that brings up whatever asks for it is known as well
if (typeof document !== 'undefined') document.addEventListener('click', press, true)

/** While it is on the screen, and for a moment after, the second of two presses in one place does nothing if what was pressed first has gone, or has something over it. */
export function useOnePress() {
  useEffect(() => {
    asked++
    return () => void setTimeout(() => void asked--, 2 * SOON)
  }, [])
}
