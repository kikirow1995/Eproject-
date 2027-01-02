// Picking something up and putting it down somewhere else: at once with a mouse, and after holding it for a
// moment with a finger, so that a page can still be scrolled by touching what is on it.

import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { create } from 'zustand'

const useHeld = create<{ ghost?: ReactNode; w: number }>(() => ({ w: 0 }))
let ghostEl: HTMLElement | null = null
let spot = { x: 0, y: 0 }
const place = () => ghostEl && (ghostEl.style.transform = `translate(${spot.x}px, ${spot.y}px)`)

export interface Dropped {
  /** What was written on the place it was let go over: its data-drop. */
  to: string
  el: HTMLElement
  /** Where its top left corner came down, on the screen. */
  left: number
  top: number
}
/** Give this the press on something that can be picked up. A plain press on it still does what it did. */
export function grab(e: React.PointerEvent<HTMLElement>, o: { ghost: ReactNode; drop: (d: Dropped) => void; /** Told where it would come down, for as long as it is held. Nothing: not over anywhere. */ over?: (d?: Dropped) => void }): void {
  if (e.button || !e.isPrimary) return
  const from = e.currentTarget
  const root = from.closest<HTMLElement>('.cp')
  if (!root) return
  const box = from.getBoundingClientRect()
  const all = root.getBoundingClientRect()
  const start = { x: e.clientX, y: e.clientY }
  const by = { x: e.clientX - box.left, y: e.clientY - box.top }
  const finger = e.pointerType !== 'mouse'
  let on = false
  let over: HTMLElement | null = null
  let last = start
  let roll = 0
  const begin = () => {
    on = true
    spot = { x: last.x - by.x - all.left, y: last.y - by.y - all.top }
    useHeld.setState({ ghost: o.ghost, w: Math.min(240, box.width) })
    from.classList.add('cp-held')
    root.classList.add('cp-dragging')
    if (finger) navigator.vibrate?.(12)
    roll = requestAnimationFrame(scroll)
  }
  /** The page moves along when it is held near an edge. */
  const scroll = () => {
    const main = root.querySelector<HTMLElement>('.cp-main')
    const sideways = over?.closest<HTMLElement>('[data-sideways]') ?? from.closest<HTMLElement>('[data-sideways]')
    if (main) {
      const r = main.getBoundingClientRect()
      if (last.y < r.top + 56) main.scrollTop -= 9
      else if (last.y > r.bottom - 56) main.scrollTop += 9
    }
    if (sideways) {
      const r = sideways.getBoundingClientRect()
      if (last.x < r.left + 48) sideways.scrollLeft -= 9
      else if (last.x > r.right - 48) sideways.scrollLeft += 9
    }
    roll = requestAnimationFrame(scroll)
  }
  const look = () => {
    const el = document.elementFromPoint(last.x, last.y)?.closest<HTMLElement>('[data-drop]') ?? null
    if (el === over) return
    over?.classList.remove('over')
    over = el
    over?.classList.add('over')
  }
  const wait = finger ? setTimeout(begin, 330) : undefined
  const move = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return
    last = { x: m.clientX, y: m.clientY }
    if (!on) {
      const far = Math.hypot(last.x - start.x, last.y - start.y)
      if (finger && far > 9) done()
      else if (!finger && far > 5) begin()
      if (!on) return
    }
    spot = { x: last.x - by.x - all.left, y: last.y - by.y - all.top }
    place()
    look()
    o.over?.(down(over))
  }
  const down = (el: HTMLElement | null): Dropped | undefined => (el?.dataset.drop ? { to: el.dataset.drop, el, left: last.x - by.x, top: last.y - by.y } : undefined)
  const hold = (t: Event) => on && t.cancelable && t.preventDefault()
  const up = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return
    const was = on
    const to = over
    done()
    if (!was) return
    // letting go is not a press on it
    const swallow = (c: MouseEvent) => (c.stopPropagation(), c.preventDefault())
    addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => removeEventListener('click', swallow, true), 60)
    const came = down(to)
    if (came) o.drop(came)
  }
  const key = (k: KeyboardEvent) => k.key === 'Escape' && done()
  function done() {
    clearTimeout(wait)
    cancelAnimationFrame(roll)
    on = false
    over?.classList.remove('over')
    o.over?.()
    from.classList.remove('cp-held')
    root!.classList.remove('cp-dragging')
    useHeld.setState({ ghost: undefined })
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', up)
    removeEventListener('pointercancel', done)
    removeEventListener('keydown', key)
    removeEventListener('touchmove', hold)
    removeEventListener('contextmenu', hold)
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', up)
  addEventListener('pointercancel', done)
  addEventListener('keydown', key)
  addEventListener('touchmove', hold, { passive: false })
  addEventListener('contextmenu', hold)
}
/** What is being carried, under the finger. One of these in the frame is enough. */
export function Held() {
  const { ghost, w } = useHeld()
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    ghostEl = ref.current
    place()
  }, [ghost])
  return ghost ? (
    <div className="cp-ghost" ref={ref} style={{ width: w }}>
      {ghost}
    </div>
  ) : null
}
