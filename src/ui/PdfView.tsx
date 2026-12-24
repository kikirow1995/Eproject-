// A PDF, read inside the app: its pages one under another, to scroll through and zoom into, with
// Send and Save to hand. A phone opened on a file of its own leaves no way back; this one has a Close.

import { Download, Printer, Send, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { whatWentWrong } from '../features/feedback'
import { downloadBlob } from '../model/actions'
import { useStore } from '../model/store'
import { openPdf, type Pdf } from '../platform/pdf'
import { canSend, sendFile } from '../platform/send'
import { useLayer } from './kit'
import { closePdf, usePdf, type Shown } from './pdf'
import './pdf.css'

const STEPS = [1, 1.35, 1.8, 2.5, 3.5]

function Page({ pdf, n, zoom, wide }: { pdf: Pdf; n: number; zoom: number; wide: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(n === 1)
  const [pic, setPic] = useState<{ data: string; w: number; h: number; side: number }>()
  const [bad, setBad] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const seen = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '120% 0px' })
    seen.observe(el)
    return () => seen.disconnect()
  }, [near])
  // sharp at the size it is shown, and drawn again only when it is zoomed further in than it was drawn for
  const long = pic ? Math.max(pic.w, pic.h) / Math.min(pic.w, pic.h) : 1.42
  const side = Math.min(3200, Math.max(1100, Math.round(wide * zoom * Math.min(3, window.devicePixelRatio || 1) * long)))
  const had = pic?.side ?? 0
  useEffect(() => {
    if (!near || had >= side * 0.8) return
    let live = true
    const soon = setTimeout(
      () =>
        void pdf
          .page(n, side)
          .then((x) => live && setPic({ ...x, side }))
          .catch(() => live && setBad(true)),
      had ? 250 : 0,
    )
    return () => {
      live = false
      clearTimeout(soon)
    }
  }, [near, side, had, pdf, n])
  return (
    <div ref={box} className="pdf-sheet" style={{ width: `${zoom * 100}%`, aspectRatio: pic ? `${pic.w} / ${pic.h}` : '1 / 1.414' }}>
      {pic ? <img src={pic.data} alt={`Page ${n}`} draggable={false} /> : <span className="pdf-wait">{bad ? 'This page could not be shown. Save the PDF to open it.' : `Page ${n}…`}</span>}
    </div>
  )
}

function View({ shown, over }: { shown: Shown; over: boolean }) {
  const [pdf, setPdf] = useState<Pdf>()
  const [bad, setBad] = useState('')
  const [zoom, setZoom] = useState(1)
  const [wide, setWide] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const roll = useRef<HTMLDivElement>(null)
  const pinch = useRef<{ d: number; z: number } | undefined>(undefined)
  const share = canSend()
  useLayer()

  useEffect(() => {
    let live = true
    let got: Pdf | undefined
    openPdf(shown.blob)
      .then((x) => {
        got = x
        if (live) setPdf(x)
        else x.close()
      })
      .catch((e: unknown) => live && setBad(whatWentWrong(e, 'This PDF could not be shown. Save it to open it.')))
    return () => {
      live = false
      got?.close()
    }
  }, [shown.blob])

  useEffect(() => {
    const el = root.current
    const from = document.activeElement
    el?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      // something opened over this one, such as who to send it to, is closed first
      if (!usePdf.getState().over && document.querySelector('.scrim')) return
      if (e.key === 'Escape') {
        // only this, not the dialog it was opened from as well
        e.stopImmediatePropagation()
        closePdf()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    const el = roll.current
    if (!el) return
    const fit = () => setWide(Math.min(860, el.clientWidth - 16))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // what was in the middle stays in the middle
  const at = useRef<{ x: number; y: number } | undefined>(undefined)
  const to = (z: number) => {
    const el = roll.current
    if (el) at.current = { x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight }
    setZoom(Math.max(1, Math.min(4, z)))
  }
  useLayoutEffect(() => {
    const el = roll.current
    if (!el || !at.current) return
    el.scrollLeft = at.current.x * el.scrollWidth - el.clientWidth / 2
    el.scrollTop = at.current.y * el.scrollHeight - el.clientHeight / 2
  }, [zoom])

  // two fingers: heard before the browser takes them for a zoom of the whole app
  const live = useRef(zoom)
  live.current = zoom
  useEffect(() => {
    const el = roll.current
    if (!el) return
    const gap = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
    const start = (e: TouchEvent) => void (pinch.current = e.touches.length === 2 ? { d: gap(e), z: live.current } : undefined)
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch.current) return
      e.preventDefault()
      to((pinch.current.z * gap(e)) / pinch.current.d)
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

  const print = () => {
    // the browser's own reader has the printer
    const url = URL.createObjectURL(shown.blob)
    if (!window.open(url, '_blank')) {
      void downloadBlob(shown.blob, shown.name)
      useStore.getState().toast('Saved. Open it to print it.')
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  return (
    <div className={`pdf-view ${over ? 'over' : ''}`} ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={shown.title}>
      <div className="pdf-bar">
        <button className="btn pdf-close" onClick={closePdf}>
          <X size={18} /> Close
        </button>
        <div className="grow pdf-name">
          <b className="ellipsis">{shown.title}</b>
          {pdf && <span>{pdf.pages === 1 ? '1 page' : `${pdf.pages} pages`}</span>}
        </div>
        <button className="icon-btn" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => to([...STEPS].reverse().find((s) => s < zoom - 0.01) ?? 1)}>
          <ZoomOut size={19} />
        </button>
        <button className="icon-btn" aria-label="Zoom in" disabled={zoom >= 3.5} onClick={() => to(STEPS.find((s) => s > zoom + 0.01) ?? 3.5)}>
          <ZoomIn size={19} />
        </button>
      </div>
      <div className="pdf-roll" ref={roll} onDoubleClick={() => to(zoom > 1 ? 1 : 1.8)}>
        <div className="pdf-pages" style={{ width: wide || undefined }}>
          {bad ? <p className="pdf-wait">{bad.replace(' Try a picture of the page instead.', '')} You can still save it.</p> : pdf && wide ? Array.from({ length: pdf.pages }, (_, i) => <Page key={i} pdf={pdf} n={i + 1} zoom={zoom} wide={wide} />) : <p className="pdf-wait">Opening…</p>}
        </div>
      </div>
      <div className="pdf-acts">
        {window.top === window.self && !share && (
          <button className="btn" onClick={print}>
            <Printer size={17} /> Print
          </button>
        )}
        <button className={`btn ${shown.send || share ? '' : 'primary'}`} onClick={() => void downloadBlob(shown.blob, shown.name)}>
          <Download size={17} /> Save
        </button>
        {(shown.send || share) && (
          <button className="btn primary" onClick={() => (shown.send ? shown.send() : void sendFile(shown.blob, shown.name, shown.title, shown.text))}>
            <Send size={17} /> {shown.sendLabel ?? 'Send'}
          </button>
        )}
      </div>
    </div>
  )
}

export default function PdfHost() {
  const { shown, over } = usePdf()
  return shown ? <View key={shown.name + shown.blob.size} shown={shown} over={!!over} /> : null
}
