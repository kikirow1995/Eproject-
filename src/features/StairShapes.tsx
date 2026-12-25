import { Minus, Plus } from 'lucide-react'
import { bbox, stairLayout, type StairShape } from '../geom/geom'
import type { Stair, StairTurn } from '../model/types'

type Preset = Exclude<StairShape, 'custom'>

const STAIR_SHAPES: { id: Preset; label: string; hint: string }[] = [
  { id: 'straight', label: 'Straight', hint: 'One straight flight' },
  { id: 'l-left', label: 'Turn left', hint: 'Steps, a quarter turn to the left, then more steps' },
  { id: 'l-right', label: 'Turn right', hint: 'Steps, a quarter turn to the right, then more steps' },
  { id: 'u-left', label: 'U-turn left', hint: 'Up, round a half landing to the left, and back alongside' },
  { id: 'u-right', label: 'U-turn right', hint: 'Up, round a half landing to the right, and back alongside' },
]

const SAMPLE: Record<Preset, StairTurn[]> = {
  straight: [],
  'l-left': [{ after: 2, dir: 'left', steps: 1 }],
  'l-right': [{ after: 2, dir: 'right', steps: 1 }],
  'u-left': [
    { after: 3, dir: 'left', steps: 1 },
    { after: 0, dir: 'left', steps: 0 },
  ],
  'u-right': [
    { after: 3, dir: 'right', steps: 1 },
    { after: 0, dir: 'right', steps: 0 },
  ],
}

/** A thumbnail of a staircase on plan, drawn by the same code that draws the real one. */
export function StairGlyph({ stair, n, size = 34 }: { stair: Pick<Stair, 'turns' | 'width' | 'going'>; n: number; size?: number }) {
  const lay = stairLayout({ id: '', name: '', x: 0, y: 0, angle: -Math.PI / 2, ...stair }, n)
  const bb = bbox(lay.outline)
  const w = bb.maxX - bb.minX
  const h = bb.maxY - bb.minY
  const span = Math.max(w, h) * 1.14
  const pts = (poly: { x: number; y: number }[]) => poly.map((q) => `${q.x},${q.y}`).join(' ')
  const tip = lay.path[lay.path.length - 1]
  const from = lay.path[lay.path.length - 2] ?? tip
  const len = Math.hypot(tip.x - from.x, tip.y - from.y) || 1
  const d = { x: (tip.x - from.x) / len, y: (tip.y - from.y) / len }
  const a = span * 0.11
  const head = [tip, { x: tip.x - d.x * a - d.y * a * 0.6, y: tip.y - d.y * a + d.x * a * 0.6 }, { x: tip.x - d.x * a + d.y * a * 0.6, y: tip.y - d.y * a - d.x * a * 0.6 }]
  return (
    <svg width={size} height={size} viewBox={`${(bb.minX + bb.maxX) / 2 - span / 2} ${(bb.minY + bb.maxY) / 2 - span / 2} ${span} ${span}`} aria-hidden="true" style={{ flex: '0 0 auto' }}>
      {lay.treads.map((t, i) => (
        <polygon key={i} points={pts(t.poly)} fill={t.kind === 'landing' ? 'currentColor' : 'none'} fillOpacity={0.18} stroke="currentColor" strokeOpacity={0.55} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      ))}
      <polygon points={pts(lay.outline)} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <polyline points={pts(lay.path)} fill="none" stroke="currentColor" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      <polygon points={pts(head)} fill="currentColor" />
    </svg>
  )
}

/** Pick an everyday staircase shape. `compact` shows the pictures only. */
export function StairShapePicker({ value, onChange, compact }: { value: StairShape; onChange: (s: Preset) => void; compact?: boolean }) {
  return (
    <div className={`stair-shapes ${compact ? 'compact' : ''}`} role="radiogroup" aria-label="Staircase shape">
      {STAIR_SHAPES.map((sh) => (
        <button key={sh.id} role="radio" aria-checked={value === sh.id} className={`stair-shape ${value === sh.id ? 'on' : ''}`} title={sh.hint} aria-label={sh.label} onClick={() => onChange(sh.id)}>
          <StairGlyph stair={{ turns: SAMPLE[sh.id], width: 1, going: 0.5 }} n={sh.id === 'straight' ? 6 : 8} size={compact ? 26 : 34} />
          {!compact && <span>{sh.label}</span>}
        </button>
      ))}
    </div>
  )
}

/** A number with big minus and plus buttons — easier than typing on a phone. */
/** A number to step up and down. `tick`: whether it is wanted at all, ticked at the front of the line; `say`: a word more after its name. */
export function Stepper({ label, value, min = 0, max = 99, onChange, tick, say }: { label: string; value: number; min?: number; max?: number; onChange: (v: number) => void; tick?: { on: boolean; set: (on: boolean) => void }; say?: string }) {
  const name = (
    <>
      {label}
      {say && <span className="tiny muted"> · {say}</span>}
    </>
  )
  return (
    <div className={`stepper ${tick && !tick.on ? 'off' : ''}`}>
      {tick ? (
        <label className="stepper-label tick">
          <input type="checkbox" checked={tick.on} onChange={(e) => tick.set(e.target.checked)} />
          <span>{name}</span>
        </label>
      ) : (
        <span className="stepper-label">{name}</span>
      )}
      <button className="icon-btn" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} aria-label={`${label}: one fewer`}>
        <Minus size={18} />
      </button>
      <span className="stepper-value" aria-live="polite">
        {value}
      </span>
      <button className="icon-btn" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} aria-label={`${label}: one more`}>
        <Plus size={18} />
      </button>
    </div>
  )
}
