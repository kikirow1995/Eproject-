import { Eraser } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

/**
 * Finger / stylus / mouse signature capture. Stores a transparent PNG data URL.
 * The pad stays open through as many strokes as the signature takes — until
 * Done is pressed — and keeps what has been drawn when the screen is turned
 * or the layout changes. `locked` shows the signature and nothing to press.
 */
export function SignaturePad(props: { value: string | undefined; onChange: (v: string) => void; height?: number; locked?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)
  const dirty = useRef(false)
  /** What this pad last sent up, to tell its own strokes from a signature put in from elsewhere. */
  const sent = useRef<string | undefined>(undefined)
  const [editing, setEditing] = useState(!props.value)
  /** The signature that was there before Sign again or Clear, to go back to. */
  const [before, setBefore] = useState<string>()
  const h = props.height ?? 130

  const seen = useRef(props.value || '')
  const wipe = () => {
    const c = ref.current
    const g = c?.getContext('2d')
    dirty.current = false
    if (!c || !g) return
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, c.width, c.height)
    g.restore()
  }

  // a signature dropped in from elsewhere (a saved engineer's) or taken away closes or opens the pad; our own strokes do not
  useEffect(() => {
    const v = props.value || ''
    if (v === seen.current) return
    seen.current = v
    if (v === sent.current) return
    sent.current = undefined
    // taken away by Undo: what was drawn goes from the pad as well
    wipe()
    setEditing(!v)
  }, [props.value])

  // size the drawing surface to the box it is shown in, and again whenever that box changes, keeping what is on it
  useEffect(() => {
    if (!editing || props.locked) return
    const c = ref.current
    if (!c) return
    const fit = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      const w = Math.max(10, Math.round(c.clientWidth * dpr))
      const hh = Math.round(h * dpr)
      if (c.width === w && c.height === hh) return
      const keep = dirty.current ? c.toDataURL('image/png') : ''
      const oldW = c.width
      const oldH = c.height
      c.width = w
      c.height = hh
      const g = c.getContext('2d')
      if (!g) return
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.lineWidth = 2.2
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.strokeStyle = '#0b1f4d'
      if (keep) {
        const img = new Image()
        // drawn back at the size it was, from the same corner: a signature is not stretched to fit
        img.onload = () => g.drawImage(img, 0, 0, oldW / dpr, oldH / dpr)
        img.src = keep
      }
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(fit)
    ro?.observe(c)
    return () => ro?.disconnect()
  }, [editing, h, props.locked])

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const send = (v: string) => {
    sent.current = v
    props.onChange(v)
  }

  if (props.locked)
    return (
      <div className="sig-preview" style={{ height: h, cursor: 'default' }}>
        {props.value ? <img src={props.value} alt="Signature" /> : <span className="small" style={{ color: '#667' }}>Not signed on screen</span>}
      </div>
    )

  if (!editing && props.value)
    return (
      <div className="sig-preview" style={{ height: h }}>
        <img src={props.value} alt="Signature" />
        <button
          className="btn sm"
          style={{ position: 'absolute', right: 8, top: 8, minHeight: 40 }}
          onClick={() => {
            // a clean pad: nothing is sent until something is drawn on it
            dirty.current = false
            setBefore(props.value)
            setEditing(true)
          }}
        >
          Sign again
        </button>
      </div>
    )

  return (
    <div style={{ position: 'relative' }}>
      <canvas
        ref={ref}
        className="sig-pad"
        style={{ height: h, width: '100%', touchAction: 'none', display: 'block' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drawing.current = true
          last.current = pos(e)
        }}
        onPointerMove={(e) => {
          if (!drawing.current || !last.current) return
          const g = ref.current!.getContext('2d')!
          const q = pos(e)
          g.beginPath()
          g.moveTo(last.current.x, last.current.y)
          g.lineTo(q.x, q.y)
          g.stroke()
          last.current = q
          dirty.current = true
        }}
        onPointerUp={() => {
          drawing.current = false
          if (dirty.current) send(ref.current!.toDataURL('image/png'))
        }}
        onPointerCancel={() => (drawing.current = false)}
      />
      <span className="tiny" style={{ position: 'absolute', left: 10, bottom: 6, pointerEvents: 'none', color: '#667' }}>
        Sign here
      </span>
      <div className="row" style={{ position: 'absolute', right: 8, top: 8, gap: 4 }}>
        <button
          className="btn sm"
          style={{ minHeight: 40 }}
          onClick={() => {
            wipe()
            if (props.value) setBefore((b) => b ?? props.value)
            send('')
          }}
        >
          <Eraser size={14} /> Clear
        </button>
        {before && (
          <button
            className="btn sm"
            style={{ minHeight: 40 }}
            onClick={() => {
              if (props.value !== before) send(before)
              setBefore(undefined)
              setEditing(false)
            }}
          >
            Keep the old one
          </button>
        )}
        {props.value && dirty.current && (
          <button className="btn sm primary" style={{ minHeight: 40 }} onClick={() => (setBefore(undefined), setEditing(false))}>
            Done
          </button>
        )}
      </div>
    </div>
  )
}
