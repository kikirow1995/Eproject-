// Choosing a roof for a building: a shape, how steep, how far it overhangs —
// and what the outside walls are faced with.

import { Box, Minus, Plus, RotateCw, Triangle } from 'lucide-react'
import { ATTIC_FLOOR, ATTIC_LEAST, atticOf } from '../geom/attic'
import { bbox, fmtM, levelTags, pointInPoly, sideAtticOver, theStorey } from '../geom/geom'
import type { Region } from '../geom/regions'
import { clearRoof } from '../geom/oneroof'
import { OVERHANG, PITCH, ROOF_KINDS, defaultRoof, partSummary, roofChoices, roofForm, roofLevel, setPartRoof, setRoofEach, type RoofChoice, type RoofPart } from '../geom/roof'
import { addAttic, addSideAttic, canHaveAttic, canHaveSideAttic, drawnLoft, makeAttic } from '../model/attic'
import { useProject, useStore } from '../model/store'
import type { Building, ID, Roof, RoofKind } from '../model/types'
import { Modal } from '../ui/kit'
import { FinishRow } from './FinishRow'
import { openStorey } from './onPlan'

export const RoofIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 11.5 12 4l9.5 7.5" />
    <path d="M5.5 9.5V20h13V9.5" />
  </svg>
)

/** A little end-on picture of each kind of roof. */
function RoofGlyph({ kind, size = 44 }: { kind: RoofKind | 'none'; size?: number }) {
  const walls = <path d="M9 22v14h30V22" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" opacity={0.55} />
  const fill = 'currentColor'
  return (
    <svg width={size} height={size * 0.82} viewBox="0 0 48 40" aria-hidden="true">
      {walls}
      {kind === 'none' && <path d="M6 22h36" stroke="currentColor" strokeWidth={2} strokeDasharray="3 3" fill="none" />}
      {kind === 'gable' && <path d="M5 23 24 6l19 17z" fill={fill} />}
      {kind === 'hip' && <path d="M5 23 15 8h18l10 15z" fill={fill} />}
      {kind === 'mono' && <path d="M5 23 43 9v14z" fill={fill} />}
      {kind === 'flat' && <path d="M5 18h38v5H5z" fill={fill} />}
    </svg>
  )
}

export function StepBy({ label, text, less, more, onLess, onMore }: { label: string; text: string; less: boolean; more: boolean; onLess: () => void; onMore: () => void }) {
  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <button className="icon-btn" disabled={!less} onClick={onLess} aria-label={`${label}: less`}>
        <Minus size={18} />
      </button>
      <span className="stepper-value" style={{ minWidth: 64 }} aria-live="polite">
        {text}
      </span>
      <button className="icon-btn" disabled={!more} onClick={onMore} aria-label={`${label}: more`}>
        <Plus size={18} />
      </button>
    </div>
  )
}

/** Show a building whole, roof on, in 3D. */
export function seeRoof(buildingId: ID) {
  const { setUi, setLayers } = useStore.getState()
  setLayers({ roof: true, allLevels: true })
  setUi({ mode: '3d', tool: 'select', panel: 'none', selection: null, buildingId })
}

export function SeeRoof({ buildingId }: { buildingId: ID }) {
  // not offered to anybody who is looking at it
  if (useStore(({ ui }) => ui.mode === '3d' && ui.layers.allLevels && ui.layers.roof)) return null
  return (
    <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => seeRoof(buildingId)}>
      <Box size={16} /> See the whole building in 3D
    </button>
  )
}

/** The attic under a roof: go to it, or put one there. */
export function AtticRow({ buildingId }: { buildingId: ID }) {
  const p = useProject()
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return null
  const { mutate, toast } = useStore.getState()
  const l = atticOf(b)
  const loft = drawnLoft(b)
  const go = (levelId: ID) => openStorey(buildingId, levelId)
  if (l)
    return (
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => go(l.id)}>
        <Triangle size={14} /> Open the attic · {fmtM(l.height, 1)} to the ridge
      </button>
    )
  if (loft && canHaveAttic(b))
    return (
      <button
        className="btn sm"
        style={{ alignSelf: 'flex-start' }}
        title="The roof comes down over it, and everything in it stays"
        onClick={() => {
          let done = false
          mutate((d) => {
            const x = d.buildings.find((q) => q.id === buildingId)
            done = !!x && makeAttic(x, loft.id)
          })
          toast(done ? `${loft.name} is now under the roof. Everything in it has been kept` : 'There is not enough height under this roof for an attic')
        }}
      >
        <Triangle size={14} /> Put {loft.name} under the roof
      </button>
    )
  if (!canHaveAttic(b)) return null
  return (
    <button
      className="btn sm"
      style={{ alignSelf: 'flex-start' }}
      onClick={() => {
        let id = ''
        mutate((d) => {
          const x = d.buildings.find((q) => q.id === buildingId)
          id = (x && addAttic(x)?.id) ?? ''
        })
        if (id) go(id)
      }}
    >
      <Triangle size={14} /> Add the attic
    </button>
  )
}

/** The attic over a lower roof: go to it, or put one there. */
function SideAttic({ buildingId, part }: { buildingId: ID; part: RoofPart }) {
  const p = useProject()
  const b = p.buildings.find((x) => x.id === buildingId)
  const under = b?.levels.find((l) => l.id === part.levelId)
  if (!b || !under || !part.lower) return null
  const { mutate, toast } = useStore.getState()
  const go = (levelId: ID) => openStorey(buildingId, levelId)
  const l = sideAtticOver(b, under)
  const has = l?.rooms.some((r) => pointInPoly(part.at, r.poly))
  if (l && has)
    return (
      <button className="btn sm" onClick={() => go(l.id)}>
        <Triangle size={14} /> Open its attic
      </button>
    )
  // so much room under the ridge, and none to be had at all in a shallow lean-to over a porch
  if (l || part.roof.kind === 'flat' || part.fixed || part.top - part.base < ATTIC_FLOOR + ATTIC_LEAST + 0.09 || !canHaveSideAttic(b, part.levelId)) return null
  return (
    <button
      className="btn sm"
      onClick={() => {
        let made: { id: ID; name: string } | undefined
        mutate((d) => {
          const x = d.buildings.find((q) => q.id === buildingId)
          const at = x && addSideAttic(x, part.levelId)
          if (at) made = { id: at.id, name: at.name }
        })
        if (!made) return
        go(made.id)
        const { project, ui } = useStore.getState()
        toast(`${made.name} added${ui.mode === '2d' ? ` — ${levelTags(project!.buildings.find((x) => x.id === buildingId)!).get(made.id)} on the storey buttons` : ''}`)
      }}
    >
      <Triangle size={14} /> Add an attic
    </button>
  )
}

const PART_KINDS: { id: RoofKind; label: string }[] = [
  { id: 'mono', label: 'Lean-to' },
  { id: 'gable', label: 'Gable' },
  { id: 'hip', label: 'Hip' },
  { id: 'flat', label: 'Flat' },
]

/** Areas of a building looked down on, with some of them picked out: which part a roof is over. */
function FromAbove({ all, on, size = 40 }: { all: Region[]; on: Region[]; size?: number }) {
  const bb = bbox(all.flatMap((r) => r[0]))
  const [w, h] = [bb.maxX - bb.minX, bb.maxY - bb.minY]
  const k = 40 / Math.max(w, h, 0.1)
  const d = (r: Region) => r.map((ring) => `M${ring.map((q) => `${((q.x - bb.minX - w / 2) * k + 24).toFixed(1)} ${((q.y - bb.minY - h / 2) * k + 24).toFixed(1)}`).join('L')}Z`).join('')
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="roof-above" aria-hidden="true">
      {all.map((r, i) => (
        <path key={`a${i}`} d={d(r)} fillRule="evenodd" className="roof-above-all" />
      ))}
      {on.map((r, i) => (
        <path key={`o${i}`} d={d(r)} fillRule="evenodd" className="roof-above-on" />
      ))}
    </svg>
  )
}

const boxed = ({ rect: r }: RoofChoice['parts'][number]): Region => [[{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }]]

/** The next pitch up or down, on the fives. */
const steeper = (from: number, by: number) => Math.max(PITCH.least, Math.min(PITCH.most, Math.round(from / 5) * 5 + by))
const further = (from: number, by: number) => Math.max(0, Math.min(OVERHANG, Math.round((from + by) * 100) / 100))

/** Which roof is which: its floor and its place in the building, and the rooms it is over. */
function RoofHead({ part, all, sum }: { part: RoofPart; all: RoofPart[]; sum?: string }) {
  return (
    <div className="part-roof-head">
      <FromAbove all={all.map((x) => x.area)} on={[part.area]} />
      <span className="part-roof-name">
        <b>{part.title}</b>
        {part.over && <span className="tiny faint">Over {part.over}</span>}
      </span>
      {sum && <span className="tiny faint">{sum}</span>}
    </div>
  )
}

/** One roof over the whole of a storey, or one for each part of it: asked wherever its outline could take either. */
function RoofAsk({ buildingId, choice: c }: { buildingId: ID; choice: RoofChoice }) {
  const { mutate, setLayers } = useStore.getState()
  const storey = theStorey(c.level)
  const pick = (each: boolean) => {
    if (c.said && each === c.each) return
    mutate((d) => {
      const x = d.buildings.find((q) => q.id === buildingId)
      if (x) setRoofEach(x, c.level.id, each)
    })
    setLayers({ roof: true })
  }
  return (
    <div className={`roof-ask ${c.said ? '' : 'asking'}`} role="group" aria-label={`Roofs over ${storey}`}>
      <b>{c.said ? `${storey[0].toUpperCase()}${storey.slice(1)}` : `Would you like more than one roof over ${storey}?`}</b>
      <div className="roof-ask-two">
        <button className={`stair-shape ${c.each ? '' : 'on'}`} aria-pressed={!c.each} onClick={() => pick(false)}>
          <FromAbove all={c.areas} on={c.areas} size={54} />
          One roof over all of it
        </button>
        <button className={`stair-shape ${c.each ? 'on' : ''}`} aria-pressed={c.each} title={c.parts.map((x) => x.over && `Over ${x.over}`).filter(Boolean).join(' · ')} onClick={() => pick(true)}>
          <FromAbove all={c.areas} on={c.parts.map(boxed)} size={54} />
          {c.parts.length} roofs, one for each part
        </button>
      </div>
    </div>
  )
}

/** The roof over one part of a building other than its main roof: a porch, an extension, a wing. */
export function PartRoof({ buildingId, part, all }: { buildingId: ID; part: RoofPart; all: RoofPart[] }) {
  const p = useProject()
  const main = p.buildings.find((x) => x.id === buildingId)?.roof
  const { mutate, setLayers } = useStore.getState()
  const r = part.roof
  const put = (next: Roof | null, key?: string) =>
    mutate((d) => {
      const x = d.buildings.find((q) => q.id === buildingId)
      if (x) setPartRoof(x, part, next)
    }, key)
  const pick = (k: RoofKind) => {
    if (k === r.kind) return
    // a lean-to is laid shallow; a ridged roof takes the pitch of the main one
    put({ ...(r.cover ? { cover: r.cover } : {}), ...(r.clear ? { clear: true } : {}), ...(r.facets ? { facets: true } : {}), kind: k, pitch: k === 'mono' ? 15 : main && main.kind !== 'flat' ? main.pitch : 35, overhang: r.overhang })
    setLayers({ roof: true })
  }
  const step = (by: number) => put({ ...r, pitch: steeper(r.pitch, by) }, `prp${part.key}`)
  const hang = (by: number) => put({ ...r, overhang: further(r.overhang, by) }, `pro${part.key}`)
  const at = roofForm(p.buildings.find((x) => x.id === buildingId)!)?.parts.findIndex((x) => x.key === part.key) ?? -1
  return (
    <div className="part-roof">
      <RoofHead part={part} all={all} sum={partSummary(part)} />
      <div className="stair-shapes part-kinds" role="group" aria-label={part.title}>
        {PART_KINDS.map((k) => (
          <button key={k.id} className={`stair-shape ${r.kind === k.id ? 'on' : ''}`} aria-pressed={r.kind === k.id} onClick={() => pick(k.id)}>
            <RoofGlyph kind={k.id} size={34} />
            {k.label}
          </button>
        ))}
      </div>
      {r.kind !== 'flat' && <StepBy label="Pitch" text={`${Math.round(r.pitch)}°`} less={r.pitch > PITCH.least} more={r.pitch < PITCH.most} onLess={() => step(-5)} onMore={() => step(5)} />}
      <StepBy label="Overhang" text={`${Math.round(r.overhang * 1000)} mm`} less={r.overhang > 0.001} more={r.overhang < OVERHANG} onLess={() => hang(-0.05)} onMore={() => hang(0.05)} />
      {at >= 0 && <FinishRow on={{ t: 'roof', id: buildingId, part: at }} label="Covering" />}
      {part.held !== undefined && r.kind !== 'flat' && <div className="tiny faint">Built at {part.held}° — any steeper and it would cover a window of the storey above, or rise past its eaves.</div>}
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <SideAttic buildingId={buildingId} part={part} />
        {(r.kind === 'gable' || r.kind === 'mono') && (
          <button className="btn sm" onClick={() => put({ ...r, turn: ((r.turn ?? 0) + 1) % 4 })}>
            <RotateCw size={15} /> {r.kind === 'gable' ? 'Turn the ridge' : part.leans ? 'Fall to another side' : 'Turn the slope'}
          </button>
        )}
        {part.own && !part.room && (
          <button className="btn sm ghost" onClick={() => put(null)} title="Go back to the roof worked out for this part">
            Back to automatic
          </button>
        )}
      </div>
    </div>
  )
}

export function RoofControls({ buildingId }: { buildingId: ID }) {
  const p = useProject()
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return null
  const { mutate, setLayers, toast } = useStore.getState()
  const set = (fn: (x: Building) => void, key?: string) =>
    mutate((d) => {
      const x = d.buildings.find((q) => q.id === buildingId)
      if (x) fn(x)
    }, key)
  const roof = b.roof
  const kind: RoofKind | 'none' = roof?.kind ?? 'none'
  const on = roofLevel(b)
  const form = roofForm(b)
  const pick = (k: RoofKind | 'none') => {
    if (k === kind) return
    set((x) => {
      const was = x.roof
      if (k === 'none') return void delete x.roof
      // it stays covered in what it was, but for tiles on a flat roof and felt on a steep one
      const same = was?.cover && (clearRoof(was) || (k === 'flat') === (was.kind === 'flat'))
      x.roof = { ...defaultRoof(k), turn: was?.turn, ...(same ? { cover: was.cover, ...(was.clear ? { clear: true } : {}) } : {}) }
    })
    if (k !== 'none') {
      setLayers({ roof: true })
      if (!roof) {
        const made = useStore.getState().project?.buildings.find((x) => x.id === buildingId)
        // where to find what came with it is for somebody on the plan: in 3D it is there to be seen
        const plan = useStore.getState().ui.mode === '2d'
        toast(!on ? 'Roof chosen — it will appear once walls are drawn' : made && atticOf(made) ? `Roof added over ${theStorey(on)}, with an attic under it${plan ? ' — A on the storey buttons' : ''}` : `Roof added over ${theStorey(on)}${plan ? ' — look at it in 3D or Walk' : ''}`, 4200)
      }
    }
  }
  const all = form?.parts.filter((x) => !x.fixed) ?? []
  const others = all.filter((x) => !x.main)
  const main = form?.parts.findIndex((x) => x.main && !x.fixed) ?? -1
  return (
    <div className="col" style={{ gap: 12 }}>
      {roof && others.length > 0 && <RoofHead part={all[0]} all={all} />}
      <div className="stair-shapes" role="group" aria-label="Roof shape">
        {(['none', ...ROOF_KINDS.map((k) => k.id)] as (RoofKind | 'none')[]).map((k) => (
          <button key={k} className={`stair-shape ${kind === k ? 'on' : ''}`} aria-pressed={kind === k} onClick={() => pick(k)} title={k === 'none' ? 'No roof' : ROOF_KINDS.find((q) => q.id === k)?.sub}>
            <RoofGlyph kind={k} />
            {k === 'none' ? 'No roof' : ROOF_KINDS.find((q) => q.id === k)?.label}
          </button>
        ))}
      </div>
      {roof && roofChoices(b).map((c) => <RoofAsk key={c.level.id} buildingId={buildingId} choice={c} />)}
      {roof && roof.kind !== 'flat' && (
        <StepBy
          label="Pitch"
          text={`${Math.round(roof.pitch)}°`}
          less={roof.pitch > PITCH.least}
          more={roof.pitch < PITCH.most}
          onLess={() => set((x) => void (x.roof && (x.roof.pitch = steeper(x.roof.pitch, -5))), `rfp${buildingId}`)}
          onMore={() => set((x) => void (x.roof && (x.roof.pitch = steeper(x.roof.pitch, 5))), `rfp${buildingId}`)}
        />
      )}
      {roof && (
        <StepBy
          label="Overhang"
          text={`${Math.round(roof.overhang * 1000)} mm`}
          less={roof.overhang > 0.001}
          more={roof.overhang < OVERHANG}
          onLess={() => set((x) => void (x.roof && (x.roof.overhang = further(x.roof.overhang, -0.05))), `rfo${buildingId}`)}
          onMore={() => set((x) => void (x.roof && (x.roof.overhang = further(x.roof.overhang, 0.05))), `rfo${buildingId}`)}
        />
      )}
      {roof && (roof.kind === 'gable' || roof.kind === 'mono') && (
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => set((x) => void (x.roof && (x.roof.turn = ((x.roof.turn ?? 0) + 1) % 4)))}>
          <RotateCw size={16} /> {roof.kind === 'gable' ? 'Turn the ridge the other way' : 'Turn the slope to face another side'}
        </button>
      )}
      {roof && others.length > 0 && (
        <div className="col" style={{ gap: 8 }}>
          <div className="section-title">{others.length > 1 ? `The other ${others.length} roofs` : 'The other roof'}</div>
          {others.map((part) => (
            <PartRoof key={part.key} buildingId={buildingId} part={part} all={all} />
          ))}
        </div>
      )}
      <div className="fin-rows">
        <div className="section-title">Finishes</div>
        {main >= 0 && <FinishRow on={{ t: 'roof', id: buildingId, part: main }} label="Roof" />}
        <FinishRow on={{ t: 'building', id: buildingId }} label="Outside walls" />
      </div>
      {roof && (
        <div className="tiny faint">
          {form && on
            ? `${form.top.toFixed(1)} m above the ground at its highest, on top of ${theStorey(on)}.`
            : 'Draw the walls of the building and the roof goes on over the top storey.'}
        </div>
      )}
      {roof && <AtticRow buildingId={buildingId} />}
    </div>
  )
}

/** The roof of the building being worked on, as a sheet over the plan. */
export function RoofSheet({ buildingId }: { buildingId: ID }) {
  const p = useProject()
  const b = p.buildings.find((x) => x.id === buildingId)
  const close = () => useStore.getState().setUi({ panel: 'none' })
  if (!b) return null
  return (
    <Modal title={p.buildings.length > 1 ? `Roof — ${b.name}` : 'Roof'} onClose={close} footer={<SeeRoof buildingId={buildingId} />}>
      <RoofControls buildingId={buildingId} />
    </Modal>
  )
}
