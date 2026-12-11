import { Eraser } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

/** Finger / stylus / mouse signature capture. Stores a transparent PNG data URL. */
export function SignaturePad(props: { value: string | undefined; onChange: (v: string) => void; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)
  const dirty = useRef(false)
  const [editing, setEditing] = useState(!props.value)
  const h = props.height ?? 130

  useEffect(() => {
    if (!editing) return
    const c = ref.current
    if (!c) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    c.width = Math.max(10, c.clientWidth * dpr)
    c.height = h * dpr
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    g.lineWidth = 2.2
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.strokeStyle = '#0b1f4d'
  }, [editing, h])

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  if (!editing && props.value)
    return (
      <div className="sig-preview" style={{ height: h }}>
        <img src={props.value} alt="Signature" />
        <button className="btn sm" style={{ position: 'absolute', right: 8, top: 8 }} onClick={() => setEditing(true)}>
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
          if (dirty.current) props.onChange(ref.current!.toDataURL('image/png'))
        }}
        onPointerCancel={() => (drawing.current = false)}
      />
      <span className="tiny faint" style={{ position: 'absolute', left: 10, bottom: 6, pointerEvents: 'none' }}>
        Sign here
      </span>
      <div className="row" style={{ position: 'absolute', right: 8, top: 8, gap: 4 }}>
        <button
          className="btn sm"
          onClick={() => {
            const c = ref.current!
            c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
            dirty.current = false
            props.onChange('')
          }}
        >
          <Eraser size={14} /> Clear
        </button>
        {props.value && (
          <button className="btn sm primary" onClick={() => setEditing(false)}>
            Done
          </button>
        )}
      </div>
    </div>
  )
}
