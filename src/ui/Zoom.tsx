// A picture to look into. It glides to whichever part of itself it is given, and from there it can be dragged, pinched, scrolled
// and double-tapped, as a map is.

import { useEffect, useRef, useState, type PointerEvent as PE } from 'react'
import type { Crop } from '../platform/pictures'
import { useSize } from './kit'

/** What is in the middle, as parts of the picture, and how many pixels of the screen there are to one of it. */
interface View {
  x: number
  y: number
  k: number
}
const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 }

export function Zoom({ src, w, h, at, label }: { src: string; w: number; h: number; /** The part to bring up and mark. Nothing: all of it. */ at?: Crop; label: string }) {
  const [box, size] = useSize<HTMLDivElement>()
  const [view, setView] = useState<View>()
  const [glide, setGlide] = useState(false)
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const live = useRef({ size, view })
  live.current = { size, view }

  const fit = (a: Crop, room: number): View => ({ x: a.x + a.w / 2, y: a.y + a.h / 2, k: Math.min(size.w / (a.w * w * room), size.h / (a.h * h * room)) })
  const least = Math.min(size.w / w, size.h / h) || 1
  /** Never so far over that there is nothing to see, nor smaller than all of it. */
  const kept = (v: View): View => {
    const k = Math.min(Math.max(v.k, least), Math.max(4, least * 8))
    const side = (c: number, room: number, of: number) => {
      const half = room / (2 * k * of)
      return half >= 0.5 ? 0.5 : Math.min(1 - half, Math.max(half, c))
    }
    return { k, x: side(v.x, size.w, w), y: side(v.y, size.h, h) }
  }
  const where = at ? `${at.x},${at.y},${at.w},${at.h}` : ''
  useEffect(() => {
    if (!size.w || !size.h) return
    setGlide(!!live.current.view)
    setView(kept(fit(at ?? WHOLE, at ? 1.2 : 1)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where, src, size.w, size.h, w, h])

  /** Bigger or smaller by this much, keeping what is at a point of the screen where it is. */
  const zoom = (by: number, px: number, py: number) => {
    setView((v) => {
      if (!v) return v
      const k = kept({ ...v, k: v.k * by }).k
      const [dx, dy] = [px - size.w / 2, py - size.h / 2]
      return kept({ k, x: v.x + (dx / w) * (1 / v.k - 1 / k), y: v.y + (dy / h) * (1 / v.k - 1 / k) })
    })
  }
  const here = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  // the page behind would scroll as well if this were left to the browser
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  wheel.current = (e) => {
    e.preventDefault()
    setGlide(false)
    const p = here(e)
    zoom(Math.exp(-e.deltaY / 400), p.x, p.y)
  }
  useEffect(() => {
    const el = box.current
    const on = (e: WheelEvent) => wheel.current(e)
    el?.addEventListener('wheel', on, { passive: false })
    return () => el?.removeEventListener('wheel', on)
  }, [box])

  const down = (e: PE) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    touches.current.set(e.pointerId, here(e))
    setGlide(false)
  }
  const move = (e: PE) => {
    const was = touches.current.get(e.pointerId)
    if (!was) return
    const now = here(e)
    const other = [...touches.current].find(([id]) => id !== e.pointerId)?.[1]
    touches.current.set(e.pointerId, now)
    if (other) {
      const [a, b] = [Math.hypot(was.x - other.x, was.y - other.y), Math.hypot(now.x - other.x, now.y - other.y)]
      if (a > 0 && b > 0) zoom(b / a, (now.x + other.x) / 2, (now.y + other.y) / 2)
    }
    const share = other ? 2 : 1
    setView((v) => v && kept({ ...v, x: v.x - (now.x - was.x) / share / (v.k * w), y: v.y - (now.y - was.y) / share / (v.k * h) }))
  }
  const up = (e: PE) => touches.current.delete(e.pointerId)

  return (
    <div
      ref={box}
      className="zoom"
      role="img"
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={(e) => {
        const p = here(e)
        setGlide(true)
        if (view && view.k > least * 2.2) setView(kept(fit(WHOLE, 1)))
        else zoom(3, p.x, p.y)
      }}
    >
      {view && (
        <div className={`zoom-pic ${glide ? 'glide' : ''}`} style={{ width: w, height: h, transform: `translate(${size.w / 2 - view.x * w * view.k}px, ${size.h / 2 - view.y * h * view.k}px) scale(${view.k})` }}>
          <img src={src} alt="" draggable={false} />
          {at && <span className="zoom-at" style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%`, width: `${at.w * 100}%`, height: `${at.h * 100}%`, outlineWidth: 3 / view.k, borderRadius: 6 / view.k }} />}
        </div>
      )}
    </div>
  )
}
