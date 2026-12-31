// The pieces of a building that come ready made, beside the tools: doors and windows in the colours they are sold in, conservatories,
// porches, garages, garden rooms. One is taken up by its picture, and goes in or up with the next tap.

import { ChevronDown } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { levelWalls, v } from '../geom/geom'
import { standing } from '../geom/standing'
import { colour } from '../model/fields'
import { doorFace } from '../model/doormarks'
import { libOf, type OpeningPart, type PiecePart } from '../model/library'
import { useMine } from '../model/made'
import { addLevel, addRoom, newProject } from '../model/ops'
import { addPiece } from '../model/pieces'
import { partsFor, takePart, type Part } from '../model/putup'
import { useProject, useStore, useUi } from '../model/store'
import type { ID, Opening } from '../model/types'
import { FaceMarks } from '../plan/OpeningMarks'
import { ConservatoryPicture, Standing } from './Conservatory'
import { useShelf } from './useShelf'
import './parts.css'

export const PartIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 21V10l6-5 6 5v11z" />
    <path d="M7.5 21v-6h3v6" strokeWidth={1.6} />
    <path d="M19 8v8M15 12h8" transform="translate(0 -3)" />
  </svg>
)

// ───────────────────────── Pictures ─────────────────────────

/** Whether what is drawn on a colour has to be light to be seen. */
const isDark = (hex: string) => [1, 3, 5].reduce((s, i, k) => s + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) < 110

/** A door or a window square on, in its own colour. */
function LeafPicture({ spec, size: [w, h] }: { spec: OpeningPart; size: [number, number] }) {
  const { of, ...rest } = spec
  const o = { ...rest, id: '', kind: of, x: 0, y: 0, angle: 0 } as Opening
  const k = Math.min(w / (o.width * 1.06), h / (o.height * 1.06))
  const tone = colour(o.colour) ?? '#f3f3f0'
  return (
    <svg width={w} height={h} viewBox={`${-w / k / 2} ${-h / k / 2} ${w / k} ${h / k}`} aria-hidden="true" className={`leaf-picture ${isDark(tone) ? 'dark' : ''} ${o.frosted ? 'frosted' : ''}`}>
      <rect x={-o.width / 2} y={-o.height / 2} width={o.width} height={o.height} className="leaf-body" style={{ fill: tone }} vectorEffect="non-scaling-stroke" />
      <FaceMarks face={doorFace(o, Infinity) ?? []} at={(q) => ({ x: q.x, y: o.sill + o.height / 2 - q.y })} />
    </svg>
  )
}

const hueOf = (id: ID | undefined): string | undefined => {
  const spec = libOf(undefined, id)?.spec
  return spec?.t === 'texture' ? colour(spec.base) : undefined
}
/** A piece as it will be: by itself, or up against a bit of a house. */
function builtOf(o: PiecePart) {
  const p = newProject('')
  const b = p.buildings[0]
  if (o.against === 'open') {
    const up = addPiece(p, { site: v(0, 0) }, o, 'x', 'x')
    const own = typeof up !== 'string' && p.buildings.find((x) => x.id === up.id)
    return own ? standing(own, own.levels[0], new Set(own.levels[0].rooms.map((r) => r.id)), undefined, hueOf) : undefined
  }
  addLevel(p, b.id, '')
  const xs = o.rooms.flatMap((r) => r.poly.map((q) => q.x))
  const [x0, x1] = [Math.min(...xs) - 0.6, Math.max(...xs) + 0.6]
  for (const l of b.levels) addRoom(p, b.id, l.id, [v(x0, -1.5), v(x1, -1.5), v(x1, 0), v(x0, 0)], 'other')
  const l = b.levels[0]
  if (typeof addPiece(p, { buildingId: b.id, levelId: l.id, at: v((x0 + x1) / 2, 0.2), site: v(0, 0) }, o, 'x', 'x') === 'string') return undefined
  const face = levelWalls(l).some((w) => w.shared === 2) ? 0.11 : 0
  return standing(b, l, new Set(l.rooms.filter((r) => r.built === 'x').map((r) => r.id)), { from: v(x0, face), to: v(x1, face), high: 3.7 }, hueOf)
}
/** Those that have been drawn already, for as long as each is the same one. */
const built = new WeakMap<object, ReturnType<typeof builtOf>>()

export function PartPicture({ of, size }: { of: Part; size: [number, number] }) {
  const { spec } = of
  if (spec.of === 'conservatory') return <ConservatoryPicture of={spec} size={size} />
  if (spec.of === 'door' || spec.of === 'window') return <LeafPicture spec={spec} size={size} />
  if (spec.of !== 'piece') return null
  if (!built.has(spec)) built.set(spec, builtOf(spec))
  const made = built.get(spec)
  return made ? <Standing {...made} size={size} /> : null
}

// ───────────────────────── The shelf, beside the tools ─────────────────────────

/** Out of doors there is no wall to put a door in: only what stands by itself is any use there. */
const free = (t: Part) => t.spec.of === 'piece' && t.spec.against === 'open'
/** The order that the parts of the shelf come in. Whatever somebody has called a part of their own goes last. */
const FIRST = ['Conservatories', 'Porches and bays', 'Extensions and carports', 'Outbuildings', 'Front doors', 'Back and patio doors', 'Inside doors', 'Windows', 'Garage doors', 'Shops and units']

/** Everything there is to take one from, along the foot of the drawing. */
export function PartsBar({ outside }: { outside?: boolean }) {
  const p = useProject()
  const ui = useUi()
  const shelf = useShelf()
  const mine = useMine()
  const ref = useRef<HTMLDivElement>(null)
  const all = useMemo(() => partsFor(p, mine, shelf).filter((t) => !outside || free(t)), [shelf, mine, p.lib, outside]) // eslint-disable-line react-hooks/exhaustive-deps
  const groups = [...new Set(all.map((t) => t.group))].sort((a, b) => (FIRST.indexOf(a) + 1 || 99) - (FIRST.indexOf(b) + 1 || 99))
  const group = ui.partGroup && groups.includes(ui.partGroup) ? ui.partGroup : groups[0]
  const list = all.filter((t) => t.group === group)
  // whatever is in hand is in view to begin with, wherever along the row it is
  useEffect(() => {
    const [on, row] = [ref.current?.querySelector<HTMLElement>('.on'), ref.current]
    if (on && row) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2
    else if (row) row.scrollLeft = 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, list.length > 0])
  return (
    <div className="parts-bar">
      <label className="part-group">
        <span>{group ?? 'Fetching them…'}</span>
        <ChevronDown size={16} aria-hidden="true" />
        <select value={group ?? ''} disabled={!group} onChange={(e) => useStore.getState().setUi({ partGroup: e.target.value })} aria-label="What sort of building part">
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </label>
      <div className="part-picks" role="radiogroup" aria-label={group} ref={ref}>
        {list.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={ui.placePart === t.id} className={`part-pick ${ui.placePart === t.id ? 'on' : ''}`} title={t.name} onClick={() => takePart(ui.placePart === t.id ? undefined : t.id)}>
            <PartPicture of={t} size={[74, 48]} />
            {/* it goes on to the next line between two words, and not in the middle of one */}
            <span>{t.name.replace(/-/g, '\u2011')}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
