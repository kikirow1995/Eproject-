// The parts of a building that can be of any size, beside the tools: pillars, posts and beams, a section of a wall in another brick or
// standing out as a frame, a ceiling left open to the joists, and arches. One is chosen by its picture, given a size and a finish there and
// then if that is wanted, and goes in with the next tap: on the plan, on a wall looked at square-on, in 3D and in Walk.

import { Pencil } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { ARCHES, outline, usualRise } from '../geom/arch'
import { usePutting, type Putting } from '../model/atHand'
import { BRICK, FABRIC, fabricOf, FLUSH, HALF_BRICK } from '../model/fabric'
import { shelfNow } from '../model/library'
import { useProject, useStore, useUi, type PutLooks } from '../model/store'
import { surfaceOf } from '../model/surfaces'
import type { ArchShape, ID, Opening } from '../model/types'
import { NumInput } from '../ui/kit'
import { asMetres } from '../ui/size'
import { takeUp } from './Dock'
import { Swatch } from './FinishRow'
import { ThingPicture } from './ThingBits'
import { takeBuilt } from './things'
import { useShelf } from './useShelf'
import './finishes.css'
import './parts.css'
import './structure.css'

/** What each of them comes in most, to be had with one press. Every other finish there is can be put on it once it is in. */
const FACES = ['brick-red', 'brick-multi', 'brick-buff', 'brick-blue', 'render-white', 'render-cream', 'render-charcoal', 'stone-cotswold', 'stone-rubble', 'stone-ledge', 'timber-cedar', 'timber-lap-anthracite', 'concrete-panels']
/** How far a section stands out, in bricks. */
export const OUTS = [
  { at: FLUSH, label: 'Flush' },
  { at: HALF_BRICK, label: '½ brick' },
  { at: BRICK, label: '1 brick' },
  { at: 0.44, label: '2 bricks' },
] as const
/** How big a way through is, where nobody has said. */
const WAY = { w: 1.2, ht: 2.1 }
/** What the sizes of an arch are kept under, beside those of the rest. */
const ARCH = 'archway'

const mm = (n: number) => Math.round(n * 1000)

export function ArchPicture({ as, width = 74, height = 48 }: { as: ArchShape | 'square'; width?: number; height?: number }) {
  const o = { width: 0.95, height: 1.3, sill: 0, ...(as !== 'square' && { arch: { as, rise: usualRise(as, { width: 0.95, height: 1.3 }) } }) } as Opening
  return (
    <svg width={width} height={height} viewBox="-1.35 -1.7 2.7 1.75" className="arch-pic" aria-hidden="true">
      <rect x={-1.3} y={-1.65} width={2.6} height={1.65} rx={0.05} />
      <path d={`M${outline(o).map((q) => `${q.x} ${-q.y}`).join('L')}`} className="through" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** A size to put the next one in with. Empty: as it comes, or as big as it has to be to fit. */
function Dim({ label, value, hint, onChange, min = 0.02 }: { label: string; value: number | undefined; hint: string; onChange: (n: number | undefined) => void; min?: number }) {
  return (
    <label>
      <span>{label}</span>
      <NumInput className="input" value={value === undefined ? undefined : mm(value)} placeholder={hint} min={min * 1000} dp={0} title={`${label}, mm`} onChange={(n) => onChange(n === undefined ? undefined : n >= min * 1000 ? n / 1000 : n > 0 && n <= 20 ? asMetres(n) : undefined)} />
    </label>
  )
}

export default function StructureBar({ outside, wall }: { outside?: boolean; wall?: boolean }) {
  const p = useProject()
  const ui = useUi()
  const m = usePutting(true)
  const shelf = useShelf()
  const row = useRef<HTMLDivElement>(null)
  const id = ui.placeArch ? ARCH : ui.placeLib
  const list = useMemo(
    () => (m && shelf.size ? Object.keys(FABRIC).flatMap((x) => m.thingBy(x) ?? []).filter((t) => (wall ? t.spec.stands === 'wall' : !outside || FABRIC[t.id]!.built !== 'open')) : []),
    [m, shelf, outside, wall],
  )
  // whatever is in hand is in view to begin with, wherever along the row it is
  const on = ui.placeArch ?? ui.placeLib
  useEffect(() => {
    const [now, all] = [row.current?.querySelector<HTMLElement>('.on'), row.current]
    if (now && all) all.scrollLeft += now.getBoundingClientRect().left - all.getBoundingClientRect().left - 6
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length > 0, on === undefined])
  const looks: PutLooks = ui.placeLooks?.[id ?? ''] ?? {}
  const say = (more: Partial<PutLooks>) => {
    const next = { ...looks, ...more }
    for (const k of Object.keys(next) as (keyof PutLooks)[]) if (next[k] === undefined) delete next[k]
    useStore.getState().setUi({ placeLooks: { ...ui.placeLooks, [id!]: next } })
  }
  const last = (x: ID) => list[list.findIndex((t) => t.id === x) + 1]
  return (
    <div className="built-bar">
      <div className="part-picks" role="radiogroup" aria-label="Part of the building" ref={row}>
        {list.map((t) => (
          <span key={t.id} style={{ display: 'contents' }}>
            <button type="button" role="radio" aria-checked={ui.placeLib === t.id} className={`part-pick ${ui.placeLib === t.id ? 'on' : ''}`} title={t.name} onClick={() => takeBuilt(t.id)}>
              <ThingPicture t={t} size={48} />
              <span>{t.name.replace(/-/g, '\u2011')}</span>
            </button>
            {last(t.id) && FABRIC[last(t.id).id]!.built !== FABRIC[t.id]!.built && <i className="built-sep" />}
          </span>
        ))}
        {!outside && !wall && list.length > 0 && (
          <>
            <i className="built-sep" />
            {[...ARCHES, { id: 'square' as const, label: 'Square' }].map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={ui.placeArch === x.id} className={`part-pick ${ui.placeArch === x.id ? 'on' : ''}`} title={`${x.label} ${x.id === 'square' ? 'opening' : 'arch'}`} onClick={() => takeUp('door', { placeArch: x.id })}>
                <ArchPicture as={x.id} />
                <span>{x.id === 'square' ? 'Square opening' : `${x.label} arch`}</span>
              </button>
            ))}
          </>
        )}
      </div>
      {ui.placeArch ? (
        <div className="built-size">
          <Dim label="Wide" value={looks.w} hint={String(mm(WAY.w))} min={0.3} onChange={(w) => say({ w })} />
          <Dim label="High" value={looks.ht} hint={String(mm(WAY.ht))} min={0.3} onChange={(ht) => say({ ht })} />
        </div>
      ) : (
        m && id && <Sizes m={m} id={id} looks={looks} say={say} p={p} />
      )}
    </div>
  )
}

/** How big the next one is to be, and what it is in. */
function Sizes({ m, id, looks, say, p }: { m: Putting; id: ID; looks: PutLooks; say: (more: Partial<PutLooks>) => void; p: ReturnType<typeof useProject> }) {
  const t = m.thingBy(id)
  const f = fabricOf({ lib: id })
  const put = m.lastPut(p, m.useJustPut())
  if (!t || !f) return null
  const { dims } = m.stretches(t)
  const own = (k: 'w' | 'd' | 'ht') => String(mm(t.spec[k]))
  const fits = f.built === 'beam' ? 'w' : f.built === 'pillar' ? 'ht' : undefined
  const names = f.built === 'section' ? { w: 'Wide', ht: 'High', d: 'Out' } : f.built === 'beam' ? { w: 'Long', d: 'Broad', ht: 'Deep' } : f.form === 'round' ? { w: 'Across', d: '', ht: 'Tall' } : { w: 'Wide', d: 'Deep', ht: 'Tall' }
  const faces = f.form === 'block' || f.form === 'round' ? FACES.flatMap((x) => surfaceOf(x, p) ?? shelfNow().get(x) ? [x] : []) : []
  return (
    <div className="built-size">
      {(['w', 'd', 'ht'] as const).filter((k) => dims.includes(k) && !(f.built === 'section' && k === 'd')).map((k) => (
        <Dim key={k} label={`${names[k]}, mm`} value={looks[k]} hint={k === fits ? 'to fit' : own(k)} onChange={(n) => say({ [k]: n })} />
      ))}
      {f.built === 'section' && (
        <label className="wide">
          <span>Stands out</span>
          <select className="input" value={String(looks.d ?? t.spec.d)} onChange={(e) => say({ d: Number(e.target.value) })}>
            {![...OUTS].some((o) => o.at === (looks.d ?? t.spec.d)) && <option value={String(looks.d ?? t.spec.d)}>{mm(looks.d ?? t.spec.d)} mm</option>}
            {OUTS.map((o) => (
              <option key={o.at} value={String(o.at)}>
                {o.label}{o.at > FLUSH ? ` (${mm(o.at)})` : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {id === 'wall-frame' && <Dim label="Border, mm" value={looks.frame} hint={String(mm(BRICK))} onChange={(frame) => say({ frame })} />}
      {faces.length > 0 && (
        <span className="built-faces" role="radiogroup" aria-label="What it is in">
          {faces.map((x) => {
            const s = surfaceOf(x, p)
            return (
              <button key={x} type="button" role="radio" aria-checked={looks.faced === x} className={looks.faced === x ? 'on' : ''} title={s?.name} aria-label={s?.name} onClick={() => say({ faced: looks.faced === x ? undefined : x })}>
                <Swatch s={s} />
              </button>
            )
          })}
        </span>
      )}
      {put && (
        <button className="btn sm built-just" onClick={() => (m.putDown(), useStore.getState().select({ t: 'asset', id: put.id }))} title="Change the one that has just gone in">
          <Pencil size={15} /> {put.tag}
        </button>
      )}
    </div>
  )
}
