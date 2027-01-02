// The card of something out of the library, once it is in a job: what it looks like and its number, the ways to turn it and to have more of
// it, its colours, its size where it can be had in any size, and of what plugs in, what is on its plate and when it was last tested.

import { CopyPlus, MoveHorizontal, PaintBucket, Plus, RotateCw, Undo2 } from 'lucide-react'
import { usePutting, type Putting } from '../model/atHand'
import { assetWhere, readOff } from '../model/assets'
import { fabricOf, type Built } from '../model/fabric'
import { useProject, useStore } from '../model/store'
import type { Asset, ID } from '../model/types'
import { Field, Fold, NumInput, Seg, Select, Text, Toggle } from '../ui/kit'
import { BIG_UP, Size, Turn } from '../ui/size'
import { NumberField, PatOnCard } from './AssetBits'
import { roomNameOf } from './Diagram'
import { CircuitSelect } from './Inspector'
import { FinishRow } from './FinishRow'
import { OUTS } from './Structure'
import { Colours, ThingPicture } from './ThingBits'
import { moreLike } from './things'
import { useOwnShelf } from './useShelf'
import './things.css'

const act = () => useStore.getState()
const DIM = { w: 'Width', d: 'Depth', ht: 'Height' } as const
const BUILT_DIM: Record<Built | 'round', Record<'w' | 'd' | 'ht', string>> = {
  pillar: DIM,
  round: { ...DIM, w: 'Across' },
  beam: { w: 'Length', d: 'Width', ht: 'Depth' },
  section: { w: 'Width', d: 'Stands out', ht: 'Height' },
  open: { w: 'Width', d: 'Length', ht: 'Depth' },
}

export default function ThingCard({ id }: { id: ID }) {
  const p = useProject()
  useOwnShelf()
  const m = usePutting(true)
  const a = p.assets.find((x) => x.id === id)
  if (!a) return null
  if (!m) return <div className="muted small">Fetching it from the library…</div>
  return <Card key={id} a={a} m={m} />
}

function Card({ a, m }: { a: Asset; m: Putting }) {
  const p = useProject()
  const t = m.thingBy(a.lib)
  const { id } = a
  const set = (fn: (x: Asset) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.assets.find((q) => q.id === id)
      if (x) fn(x)
    }, key && `${key}${id}`)
  const alike = p.assets.filter((x) => x.lib === a.lib)
  const odd = alike.some((x) => x.id !== id && JSON.stringify(x.tints) !== JSON.stringify(a.tints))
  const { dims } = m.stretches(t)
  const own = t && { w: t.spec.w, d: t.spec.d, ht: t.spec.ht }
  const changed = own && (['w', 'd', 'ht'] as const).some((k) => Math.abs(own[k] - a[k]) > 0.0015)
  const turns = m.turns(p, a)
  /** A pillar, a beam, a section of a wall or an open ceiling: a part of the building, and nothing with a plate on it. */
  const built = fabricOf(a)
  const degrees = ((Math.round((a.angle * 1800) / Math.PI) / 10) % 360 + 360) % 360
  const high = t?.spec.stands === 'wall' || t?.spec.stands === 'ceiling'
  return (
    <div className="thing-card">
      <div className="thing-top">
        {t && <ThingPicture t={t} tints={a.tints} size={78} by={[a.w / t.spec.w, a.ht / t.spec.ht, a.d / t.spec.d]} />}
        <div className="grow">
          <NumberField key={id} a={a} />
          <div className="small muted ellipsis">{[t && t.name !== a.name && t.name, assetWhere(p, a, roomNameOf(p, a))].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      <div className="row thing-do">
        {turns && (
          <button className="btn sm" onClick={() => m.turnThing(id)} aria-label="Turn it a quarter of the way round" title="Turn  ( R )">
            <RotateCw size={17} />
          </button>
        )}
        <button className="btn sm" onClick={() => m.sameAgain(id)} title="Another the same, beside it">
          <CopyPlus size={15} /> Same again
        </button>
        {t && (
          <button className="btn sm" onClick={() => moreLike(id)} title="Each tap puts in another  ( Ctrl+D )">
            <Plus size={15} /> Put in more
          </button>
        )}
      </div>
      {built && <FinishRow on={{ t: 'asset', id }} label="Finish" />}
      {!!t?.spec.tints?.length && !a.faced && built?.form !== 'block' && (
        <div>
          <Colours t={t} tints={a.tints} onPick={(tints) => m.paint(id, tints)} />
          {odd && (
            <button className="btn sm thing-all" onClick={() => m.paint(id, a.tints, true, `tints:${id}`)}>
              <PaintBucket size={15} /> All {alike.length} of them the same
            </button>
          )}
        </div>
      )}
      {built && m.fitsOf(a).length > 0 && (
        <div className="built-card">
          {m.fitsOf(a).map((x) => (
            <button key={x.id} className="btn sm" onClick={() => m.makeFit(id, x.id)}>
              <MoveHorizontal size={15} style={x.id === 'up' || x.id === 'tall' ? { rotate: '90deg' } : undefined} /> {x.label}
            </button>
          ))}
        </div>
      )}
      {built?.built === 'section' && (
        <Field label="Stands out from the wall">
          <Seg value={OUTS.find((o) => Math.abs(o.at - a.d) < 0.003)?.label ?? ''} onChange={(v) => m.resize(id, { d: OUTS.find((o) => o.label === v)?.at ?? a.d })} options={OUTS.map((o) => ({ value: o.label as string, label: o.label }))} />
        </Field>
      )}
      {dims.length > 0 ? (
        <div className="grid c3">
          {dims.map((k) => (
            <Size key={k} label={built ? BUILT_DIM[built.built === 'pillar' && built.form === 'round' ? 'round' : built.built][k] : DIM[k]} value={a[k]} min={m.sizeSpan(t, k)[0]} onChange={(v) => m.resize(id, { [k]: v })} />
          ))}
          {built?.built === 'section' && <Size label="Border" value={a.frame ?? 0} min={0} onChange={(n, visit) => set((x) => void (n > 0.01 ? (x.frame = n) : delete x.frame), `border${visit}`)} hint={a.frame ? undefined : 'None: solid'} />}
          {changed && (
            <button className="btn sm thing-was" onClick={() => m.resize(id, undefined)} title="The size that it came as">
              <Undo2 size={15} /> As it came
            </button>
          )}
        </div>
      ) : (
        <div className="small muted">{`${mm(a.w)} wide, ${mm(a.d)} deep, ${mm(a.ht)} high, mm`}</div>
      )}
      <div className="grid c2">
        {turns && (
          <Field label="Turned, degrees">
            <Turn value={degrees} onChange={(n) => m.setTurn(id, n)} />
          </Field>
        )}
        {(high || built || a.h > 0) && <Size label={built?.built === 'pillar' ? 'Foot, from the floor' : 'Off the floor'} value={a.h} big={BIG_UP} min={built ? undefined : 0} onChange={(v, visit) => act().mutate((d) => m.shiftThing(d, id, a, v), `ah${id}:${visit}`)} />}
        <Text label="Name" className="span2" value={a.name} onChange={(v) => set((x) => void (x.name = v), 'an')} />
      </div>
      {t && m.canBeWired(t) && <Toggle label="It is wired in" checked={false} onChange={() => m.wireIn(id)} />}
      {!a.plain && !built && <Plate a={a} set={set} />}
    </div>
  )
}

const mm = (n: number) => Math.round(n * 1000)

const CLASSES = [
  { value: 'I', label: 'I, earthed' },
  { value: 'II', label: 'II, double insulated' },
  { value: 'III', label: 'III, extra-low voltage' },
] as const
const FUSES = [1, 2, 3, 5, 7, 10, 13]

/** Of what plugs in: how it stands with its tests, and what is on its plate. */
function Plate({ a, set }: { a: Asset; set: (fn: (x: Asset) => void, key?: string) => void }) {
  const p = useProject()
  const e = a.elec
  const read = e?.read
  // what nobody has read off it yet is what is usual for one of these, and is said to be
  const usual = e && !read?.cls && !read?.fuse && !read?.watts
  const say = e && [(usual || read?.cls) && `${usual ? 'Usually class' : 'Class'} ${e.cls}`, (usual || read?.fuse) && e.fuse && `${e.fuse} A fuse`, (usual || read?.watts) && e.watts && `${e.watts} W`, a.serial && `serial ${a.serial}`].filter(Boolean).join(' · ')
  return (
    <>
      <PatOnCard a={a} />
      <Fold title={e ? 'Its plate' : 'Make and model'} say={say}>
        <div className="grid c2">
          {e && (
            <>
              <Select label="Class" className="span2" value={read?.cls ? e.cls : ''} options={[...(read?.cls ? [] : [{ value: '' as const, label: `${e.cls}, as these usually are` }]), ...CLASSES]} onChange={(v) => v && set((x) => void (x.elec = readOff(e, { cls: v })))} />
              {e.cls !== 'III' && (
                <Field label="Fuse it needs">
                  <select value={e.plug === false || !read?.fuse ? '' : (e.fuse ?? '')} onChange={(x) => set((y) => void (y.elec = readOff(e, { fuse: Number(x.target.value) || undefined })))}>
                    <option value="">{e.plug === false ? 'It has no plug' : e.fuse && !read?.fuse ? `Usual: ${e.fuse} A` : 'Not known'}</option>
                    {FUSES.map((n) => (
                      <option key={n} value={n}>
                        {n} A
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Power, watts">
                <NumInput value={read?.watts ? e.watts : undefined} placeholder={e.watts && !read?.watts ? `Usual: ${e.watts}` : ''} min={0} onChange={(n) => set((x) => void (x.elec = readOff(e, { watts: n })), 'aw')} />
              </Field>
            </>
          )}
          <Text label="Serial number" value={a.serial} onChange={(v) => set((x) => void (x.serial = v), 'as')} />
          <Text label="Make" value={a.make} onChange={(v) => set((x) => void (x.make = v), 'am')} />
          <Text label="Model" value={a.model} onChange={(v) => set((x) => void (x.model = v), 'amo')} />
          <Text label="Next test" type="date" value={a.nextDue} onChange={(v) => set((x) => void (x.nextDue = v))} />
          <CircuitSelect p={p} value={a.circuitId} onChange={(cid) => set((x) => void (x.circuitId = cid))} label="Supplied by" none="Not recorded" />
        </div>
      </Fold>
    </>
  )
}

/** On the panel of an item that came out of the library, where one like it can have a plug on it instead. */
export function WiredIn({ id }: { id: ID }) {
  const p = useProject()
  const m = usePutting(true)
  const pt = p.points.find((x) => x.id === id)
  if (!m?.canBeWired(m.thingBy(pt?.lib)) || !p.assets.some((x) => x.pointId === id && x.lib)) return null
  return <Toggle label="It is wired in" checked onChange={() => m.plugIn(id)} />
}
