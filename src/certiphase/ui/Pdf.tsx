// A PDF read inside the app: its pages one under another, to scroll through and zoom into. What draws them belongs to the app
// around this one (see openPdf in host.ts), and is only fetched when there is one to look at.

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Pdf } from '../host'
import { theHost } from '../data/store'
import { cls } from './cls'

export const ZOOMS = [1, 1.35, 1.8, 2.5, 3.5]
/** The next one along, in or out. */
export const nextZoom = (from: number, way: 1 | -1): number => (way > 0 ? (ZOOMS.find((z) => z > from + 0.01) ?? 3.5) : ([...ZOOMS].reverse().find((z) => z < from - 0.01) ?? 1))
/** Whether there is anything here to read one with. */
export const canRead = (): boolean => !!theHost().openPdf

/** Nearer to what is in this box, and further away: with two fingers, or the wheel with Ctrl held. What was in the middle stays in the middle. */
export function useZoom(roll: RefObject<HTMLDivElement | null>, zoom: number, setZoom: (z: number) => void): (z: number) => void {
  const at = useRef<{ x: number; y: number }>(undefined)
  const live = useRef(zoom)
  const to = (z: number) => setZoom(Math.max(1, Math.min(4, z)))
  if (live.current !== zoom) {
    const el = roll.current
    if (el) at.current = { x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight }
    live.current = zoom
  }
  useLayoutEffect(() => {
    const el = roll.current!
    if (!at.current) return
    el.scrollLeft = at.current.x * el.scrollWidth - el.clientWidth / 2
    el.scrollTop = at.current.y * el.scrollHeight - el.clientHeight / 2
  }, [zoom])

  // heard before the browser takes them for a zoom of the whole app
  useEffect(() => {
    const el = roll.current!
    let from: { d: number; z: number } | undefined
    const gap = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
    const start = (e: TouchEvent) => void (from = e.touches.length === 2 ? { d: gap(e), z: live.current } : undefined)
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !from) return
      e.preventDefault()
      to((from.z * gap(e)) / from.d)
    }
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      to(live.current * Math.exp(-e.deltaY * 0.004))
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('wheel', wheel)
    }
  }, [])
  return to
}

function Page({ pdf, n, zoom, wide }: { pdf: Pdf; n: number; zoom: number; wide: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(n === 1)
  const [pic, setPic] = useState<{ data: string; w: number; h: number; side: number }>()
  const [bad, setBad] = useState(false)
  // drawn once it is nearly on the screen: some have a hundred pages
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const seen = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { root: el.closest('.cp-pdf'), rootMargin: '120% 0px' })
    seen.observe(el)
    return () => seen.disconnect()
  }, [near])
  // sharp at the size it is shown, and drawn again only when it is zoomed further in than it was drawn for
  const long = pic ? Math.max(pic.w, pic.h) / Math.min(pic.w, pic.h) : 1.42
  const side = Math.min(3200, Math.max(1100, Math.round(wide * zoom * Math.min(3, devicePixelRatio || 1) * long)))
  const had = pic?.side ?? 0
  useEffect(() => {
    if (!near || had >= side * 0.8) return
    let on = true
    const soon = setTimeout(() => void pdf.page(n, side).then((x) => on && setPic({ ...x, side }), () => on && setBad(true)), had ? 250 : 0)
    return () => {
      on = false
      clearTimeout(soon)
    }
  }, [near, side, had, pdf, n])
  return (
    <div ref={box} className="cp-pdf-page" style={{ width: `${zoom * 100}%`, aspectRatio: pic ? `${pic.w} / ${pic.h}` : '1 / 1.414' }}>
      {pic ? <img src={pic.data} alt={`Page ${n}`} draggable={false} /> : <p>{bad ? 'This page is blank, or could not be displayed.' : `Loading page ${n}…`}</p>}
    </div>
  )
}

/** All of its pages. `blob`: nothing while it is on its way. */
export function Pages({ blob, zoom, setZoom, got }: { blob?: Blob; zoom: number; setZoom: (z: number) => void; /** How many there are, once that is known. */ got?: (pages: number) => void }) {
  const [pdf, setPdf] = useState<Pdf>()
  const [bad, setBad] = useState('')
  const [wide, setWide] = useState(0)
  const roll = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!blob) return
    let on = true
    let mine: Pdf | undefined
    setPdf(undefined)
    setBad('')
    theHost().openPdf!(blob).then(
      (x) => {
        mine = x
        if (!on) return x.close()
        setPdf(x)
        got?.(x.pages)
      },
      (e: { password?: boolean; signal?: boolean }) => on && setBad(e?.password ? 'This PDF is protected with a password, so it cannot be displayed here. Open it in another app with the password.' : e?.signal ? 'This is a kind of scan that needs a connection the first time one is opened on this device. Connect, then open it again.' : 'This PDF could not be displayed here. Open it in another app instead.'),
    )
    return () => {
      on = false
      mine?.close()
    }
  }, [blob])

  useLayoutEffect(() => {
    const el = roll.current!
    const fit = () => setWide(Math.min(860, el.clientWidth - 16))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const to = useZoom(roll, zoom, setZoom)

  return (
    // zoomed in, a finger going sideways is reading along the page, and not going on to the next file
    <div className={cls('cp-pdf', zoom > 1 && 'in')} ref={roll} tabIndex={0} role="group" aria-label="Document pages" onPointerUp={(e) => zoom > 1 && e.stopPropagation()} onDoubleClick={() => to(zoom > 1 ? 1 : 1.8)}>
      <div className="cp-pdf-pages" style={{ width: wide || undefined }}>
        {bad ? <p role="alert">{bad}</p> : pdf && wide ? Array.from({ length: pdf.pages }, (_, i) => <Page key={i} pdf={pdf} n={i + 1} zoom={zoom} wide={wide} />) : <p>Opening…</p>}
      </div>
    </div>
  )
}
