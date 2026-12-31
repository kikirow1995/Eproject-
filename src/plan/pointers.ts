// Which fingers (or mouse, or pen) are down on the plan.
//
// A browser is supposed to send an "up" or a "cancel" for every "down", but on
// phones and tablets one is now and then lost — the system takes the touch for
// a gesture of its own, a sheet slides in under the finger, the page is put in
// the background. A finger that is never seen to lift must not be left on the
// books: every later touch would be taken as the second finger of a pinch, and
// the plan would zoom instead of doing what was asked.

export interface Ptr {
  id: number
  x: number
  y: number
  /** 'touch', 'mouse' or 'pen'. */
  type: string
  /** When it was last heard from, ms. */
  at: number
}

/** A pointer not heard from for this long is taken to have gone, once another comes down. */
export const STALE_MS = 5000

/** For this long after a pen was last heard from, a touch is the hand that holds it. */
export const PEN_MS = 700

/** A finger that is up again within this long of coming down has tapped. */
const TAP_MS = 600

/**
 * Whether it was a tap, told by when the finger came down and when it went up. An event says that of itself, and it is not when it is
 * heard of: a phone that is busy drawing hears that a finger has gone long after it went, and the tap would be lost.
 */
export const wasTap = (down: { timeStamp: number }, up: { timeStamp: number }): boolean => up.timeStamp - down.timeStamp <= TAP_MS

export class PointerSet {
  private m = new Map<number, Ptr>()
  private penAt = -Infinity

  get size(): number {
    return this.m.size
  }
  has(id: number): boolean {
    return this.m.has(id)
  }
  get(id: number): Ptr | undefined {
    return this.m.get(id)
  }
  all(): Ptr[] {
    return [...this.m.values()]
  }
  /** Fingers down, oldest first. */
  touches(): Ptr[] {
    return this.all().filter((q) => q.type === 'touch')
  }

  /**
   * A pointer has come down. A primary pointer is by definition the only one
   * of its kind in contact, so anything else still on the books is a leftover.
   */
  down(id: number, type: string, primary: boolean, x: number, y: number, now: number): void {
    if (type === 'pen') this.penAt = now
    for (const [k, q] of this.m) {
      if (k === id) continue
      if (primary || now - q.at > STALE_MS || q.type !== type) this.m.delete(k)
    }
    this.m.delete(id)
    this.m.set(id, { id, x, y, type, at: now })
  }

  /** Returns false for a pointer that is not being followed. */
  move(id: number, x: number, y: number, now: number): boolean {
    const q = this.m.get(id)
    if (!q) return false
    q.x = x
    q.y = y
    q.at = now
    if (q.type === 'pen') this.penAt = now
    return true
  }

  /** A pen is over the screen, whether or not it is touching it. */
  penSeen(now: number): void {
    this.penAt = now
  }

  /** Whether something coming down is only the palm of a hand that is using a pen: it is to be left out altogether. */
  palm(type: string, now: number): boolean {
    if (type !== 'touch') return false
    return this.all().some((q) => q.type === 'pen') || now - this.penAt < PEN_MS
  }

  up(id: number): void {
    this.m.delete(id)
  }

  /** Forget every pointer, or every pointer of one kind. */
  clear(type?: string): void {
    if (!type) return this.m.clear()
    for (const [k, q] of this.m) if (q.type === type) this.m.delete(k)
  }

  /**
   * The screen says this many fingers are down (from a touch event, which
   * always carries the full list). More on the books than that means some
   * were never seen to lift: keep the ones heard from most recently.
   */
  reconcileTouches(count: number): boolean {
    const t = this.touches()
    if (t.length <= count) return false
    t.sort((a, b) => b.at - a.at)
    for (const q of t.slice(count)) this.m.delete(q.id)
    return true
  }
}

/** Whether a wheel event came from a mouse wheel (which zooms) rather than two fingers on a trackpad (which move the plan). */
export function isMouseWheel(e: { deltaX: number; deltaY: number; deltaMode: number; wheelDeltaY?: number }): boolean {
  // Firefox reports a mouse wheel in lines
  if (e.deltaMode === 1) return true
  if (e.deltaX !== 0) return false
  const w = e.wheelDeltaY
  // a wheel turns in whole notches of 120; a trackpad sends a stream of small odd amounts
  if (w !== undefined && w !== 0) return Math.abs(w) >= 120 && w % 120 === 0
  return Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY)
}
