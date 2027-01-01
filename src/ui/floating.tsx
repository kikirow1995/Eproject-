// Panels that lie over the drawing. Whatever they are lying over is sometimes the very thing being looked
// for: each can be dragged out of the way by its heading, made smaller or bigger from its corner, and folded
// down to the heading. Where it was put is kept on the device, as a share of the room there is, so that it is
// still on the screen when a phone is turned round or opened out.

import { ChevronDown, ChevronUp, GripVertical, RotateCcw } from 'lucide-react'
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Press, type ReactNode } from 'react'
import { keepSmall, readSome } from '../platform/small'

export interface Place {
  /** How far across and down it is, of the room left over: 0 is hard to the left or the top, 1 to the right or the bottom. */
  x: number
  y: number
  /** Its size, where that has been changed. */
  w?: number
  h?: number
  /** The tallest it may grow as what is in it changes, where it had more in it than it could show when it was moved. */
  most?: number
  shut?: boolean
}
const KEEP = 'eproject-panels'
const GAP = 6
const LEAST = { w: 170, h: 96 }

const all = () => readSome<Place>(KEEP)
const keep = (key: string, p: Place | undefined) => keepSmall(KEEP, JSON.stringify({ ...all(), [key]: p }))

/** Where something of this size goes, in the room there is. */
export function spot(at: Pick<Place, 'x' | 'y'>, size: { w: number; h: number }, room: { w: number; h: number }): { left: number; top: number } {
  const free = (r: number, s: number) => Math.max(0, r - s - 2 * GAP)
  const in1 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)
  return { left: Math.round(GAP + in1(at.x) * free(room.w, size.w)), top: Math.round(GAP + in1(at.y) * free(room.h, size.h)) }
}
/** The other way about: what share of the room is to its left and above it. */
export function share(px: { left: number; top: number }, size: { w: number; h: number }, room: { w: number; h: number }): { x: number; y: number } {
  const of = (n: number, r: number, s: number) => {
    const free = r - s - 2 * GAP
    return free <= 0 ? 0 : Math.min(1, Math.max(0, (n - GAP) / free))
  }
  return { x: of(px.left, room.w, size.w), y: of(px.top, room.h, size.h) }
}

/** What is pressed for itself, not to drag the panel by. */
const BUSY = 'button:not(.float-grip), select, input, textarea, a, [role=button]:not(.float-grip)'

/** Follow a finger from where it went down on a panel until it comes up. `done` only once it has gone far enough to be a drag. */
export function followDrag(el: HTMLElement, e: Press, step: (dx: number, dy: number, from: { left: number; top: number; w: number; h: number }) => void, done: () => void): void {
  const from = { left: el.offsetLeft, top: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }
  const [x, y] = [e.clientX, e.clientY]
  const id = e.pointerId
  let going = false
  const move = (m: PointerEvent) => {
    if (m.pointerId !== id) return
    if (!going && Math.hypot(m.clientX - x, m.clientY - y) < 5) return
    if (!going) el.classList.add('held')
    going = true
    m.preventDefault()
    step(m.clientX - x, m.clientY - y, from)
  }
  const up = (m: PointerEvent) => {
    if (m.pointerId !== id) return
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    el.classList.remove('held')
    if (!going) return
    done()
    // letting go is not also a press on what it was let go over
    const eat = (c: MouseEvent) => {
      c.stopPropagation()
      c.preventDefault()
    }
    window.addEventListener('click', eat, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', eat, true), 60)
  }
  window.addEventListener('pointermove', move, { passive: false })
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}

/** `small`: there is no room to spare, so it starts as no more than its heading each time, and is opened out for as long as it is there. */
export function useFloating(key: string, o: { off?: boolean; whole?: boolean; small?: boolean } = {}) {
  const [place, setPlace] = useState<Place | undefined>(() => all()[key])
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const off = !!o.off
  const now = useRef(place)
  now.current = place
  const shut = !off && (o.small ? !open : !!place?.shut)
  const folded = useRef(shut)
  folded.current = shut
  const put = (p: Place | undefined) => {
    setPlace(p)
    keep(key, p)
  }

  const fit = useCallback(() => {
    const el = ref.current
    const room = el?.offsetParent
    if (!el || !(room instanceof HTMLElement)) return
    const p = now.current
    const st = el.style
    // the guided demo says where to look, so there everything is where it always was
    const moved = !off && !!p && (p.x >= 0 || !!p.w) && !document.documentElement.classList.contains('touring')
    // for whatever makes room for it in its usual place
    el.toggleAttribute('data-moved', moved)
    if (!moved) {
      for (const k of ['left', 'top', 'right', 'bottom', 'width', 'height', 'max-height', 'min-width', 'transform', 'z-index'] as const) st.removeProperty(k)
    } else {
      const [W, H] = [room.clientWidth, room.clientHeight]
      if (p.w) st.width = `${Math.max(LEAST.w, Math.min(p.w, W - 2 * GAP))}px`
      else st.width = st.width || `${el.offsetWidth}px`
      if (p.h && !folded.current) st.height = `${Math.max(LEAST.h, Math.min(p.h, H - 2 * GAP))}px`
      else st.removeProperty('height')
      st.maxHeight = p.h ? `${H - 2 * GAP}px` : p.most ? `${Math.min(p.most, H - 2 * GAP)}px` : `min(${H - 2 * GAP}px, 62%)`
      st.zIndex = '26'
      st.minWidth = '0'
      st.right = st.bottom = 'auto'
      st.transform = 'none'
      const s = spot(p, { w: el.offsetWidth, h: el.offsetHeight }, { w: W, h: H })
      st.left = `${s.left}px`
      st.top = `${s.top}px`
    }
    // made small, what is in it is drawn smaller too, so that it still shows as much
    st.setProperty('--fit', String(Math.min(1, Math.max(0.6, el.offsetWidth / 330)).toFixed(2)))
  }, [off])

  useLayoutEffect(() => {
    fit()
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    if (el.offsetParent) ro.observe(el.offsetParent)
    return () => ro.disconnect()
  }, [fit])
  useLayoutEffect(fit, [fit, place, shut])

  const follow = (e: Press, step: Parameters<typeof followDrag>[2], done: () => void) => followDrag(ref.current!, e, step, done)
  const room = () => ({ w: ref.current!.offsetParent!.clientWidth, h: ref.current!.offsetParent!.clientHeight })
  const size = () => ({ w: ref.current!.offsetWidth, h: ref.current!.offsetHeight })
  const settle = (more: Partial<Place> = {}) => {
    const el = ref.current!
    put({ ...now.current, ...share({ left: el.offsetLeft, top: el.offsetTop }, size(), room()), ...more })
  }
  const shift = (left: number, top: number) => {
    const el = ref.current!
    const [r, s] = [room(), size()]
    // its width is held to what it is now: it may have been as wide as the screen only because nobody had moved it
    el.style.width = `${s.w}px`
    el.style.right = el.style.bottom = 'auto'
    el.style.transform = 'none'
    el.style.left = `${Math.max(GAP, Math.min(left, Math.max(GAP, r.w - s.w - GAP)))}px`
    el.style.top = `${Math.max(GAP, Math.min(top, Math.max(GAP, r.h - s.h - GAP)))}px`
  }

  const onPointerDown = (e: Press) => {
    if (off || e.button > 0 || (!o.whole && (e.target as Element).closest(BUSY))) return
    // as wide as the screen, it could only be moved up and down: it is brought in to a size that leaves room
    const el = ref.current!
    const full = !now.current?.h && !shut && [...el.children].some((c) => c.scrollHeight > c.clientHeight + 2)
    const most = now.current?.most ?? (full ? el.offsetHeight : undefined)
    if (full) el.style.maxHeight = `${el.offsetHeight}px`
    const wide = !now.current?.w && ref.current!.offsetWidth > room().w - 40
    follow(
      e,
      (dx, dy, f) => {
        if (wide) ref.current!.style.width = `${Math.round(Math.min(300, room().w * 0.72))}px`
        const across = wide ? Math.min(f.left + (f.w - ref.current!.offsetWidth) / 2, e.clientX - 20) : f.left
        shift(across + dx, f.top + dy)
      },
      () => settle({ ...(most ? { most } : {}), ...(wide ? { w: ref.current!.offsetWidth } : {}) }),
    )
  }
  const onCorner = (e: Press) => {
    e.stopPropagation()
    e.preventDefault()
    follow(
      e,
      (dx, dy, f) => {
        const el = ref.current!
        const r = room()
        shift(f.left, f.top)
        el.style.minWidth = '0'
        el.style.maxHeight = 'none'
        el.style.width = `${Math.max(LEAST.w, Math.min(f.w + dx, r.w - f.left - GAP))}px`
        el.style.height = `${Math.max(LEAST.h, Math.min(f.h + dy, r.h - f.top - GAP))}px`
      },
      () => settle({ w: size().w, h: size().h }),
    )
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]
    if (!by) return
    e.preventDefault()
    e.stopPropagation()
    shift(ref.current!.offsetLeft + by[0], ref.current!.offsetTop + by[1])
    settle()
  }

  const moved = !off && !!place && (place.x >= 0 || !!place.w)
  const fold = () => {
    if (o.small) return setOpen(!open)
    const p = now.current
    put(shut ? (p!.x >= 0 || p!.w ? { ...p!, shut: undefined } : undefined) : { x: -1, y: -1, ...p, shut: true })
  }
  const grip: ReactNode = off ? null : (
    <span className="float-grip" role="button" tabIndex={0} aria-label="Move this: drag it, or use the arrow keys" title="Drag to move it" onKeyDown={onKeyDown}>
      <GripVertical size={16} />
    </span>
  )
  const tools: ReactNode = off ? null : (
    <>
      {moved && (
        <button type="button" className="icon-btn sm" onClick={() => put(undefined)} aria-label="Put it back where it was" title="Back to its usual place and size">
          <RotateCcw size={15} />
        </button>
      )}
      <button type="button" className="icon-btn sm" onClick={fold} aria-expanded={!shut} aria-label={shut ? 'Open it out' : 'Fold it away'} title={shut ? 'Open it out' : 'Fold it down to its heading'}>
        {shut ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
      </button>
    </>
  )
  const corner: ReactNode = off || shut ? null : <span className="float-corner" onPointerDown={onCorner} title="Drag to make it smaller or bigger" aria-hidden />
  return { ref, shut, moved, head: { onPointerDown }, grip, tools, corner }
}
