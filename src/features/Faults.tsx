// What is wrong, or wants looking at, on the job: failed checks, readings that do
// not add up, equipment in poor order. Each says where it is and takes you there,
// and can be written up as an observation for the report.

import { Footprints, MapPin, TriangleAlert } from 'lucide-react'
import { useMemo } from 'react'
import { FAULT_GROUP, siteFaults, type Fault } from '../elec/readings'
import { addObservation } from '../model/ops'
import { useHints, useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { RidButton } from '../ui/Heed'
import { useIsPhone } from '../ui/kit'
import { toTests } from './onPlan'
import './circuits.css'

/**
 * The faults the app can see. Observations are left out: they are written down by hand, and listed
 * as such. On a job kept for its certificates there is no build on show for them to be about.
 */
export function useFaults(): Fault[] {
  const p = useProject()
  const hints = useHints()
  return useMemo(() => (p.only || p.shared?.look ? [] : siteFaults(p, hints).filter((f) => f.group !== 'observation')), [p, hints])
}

export function showFault(f: Fault, walk?: boolean) {
  const st = useStore.getState()
  if (f.target) st.goTo(f.target, walk)
  else st.jump({ tab: 'model' })
  const now = useStore.getState()
  if (f.circuitId) now.setUi({ solo: f.circuitId, activeCircuitId: f.circuitId, highlightCables: f.cableIds ?? now.ui.highlightCables, layers: { ...now.ui.layers, cables: true, obs: true } })
}

/** Write a fault up as an observation, pinned to where the fault is. Gives back which. */
export function writeUp(f: Fault): ID {
  let id = ''
  useStore.getState().mutate((d) => {
    const t = f.target
    const at = t?.t === 'point' ? d.points.find((x) => x.id === t.id) : t?.t === 'board' ? d.boards.find((x) => x.id === t.id) : t?.t === 'asset' ? d.assets.find((x) => x.id === t.id) : undefined
    const item = t?.t === 'point' ? d.points.find((x) => x.id === t.id)?.label : t?.t === 'asset' ? f.title : ''
    id = addObservation(d, {
      code: f.level === 'fail' ? 'C2' : 'C3',
      text: f.text,
      // the circuit is kept beside it, so this is only the place
      where: [item, f.where].filter(Boolean).join(', ') || f.title,
      circuitId: f.circuitId,
      from: f.key,
      ...(at ? { buildingId: at.buildingId, levelId: at.levelId, x: at.x, y: at.y } : {}),
    }).id
  })
  return id
}

/** The page where a fault is put right: the supply's own sheet, the circuit's panel or its readings. */
function toRight(f: Fault): { label: string; short: string; go: () => void } | undefined {
  const { jump } = useStore.getState()
  const id = f.circuitId
  if (f.key.startsWith('s:')) return { label: 'Open the supply', short: 'Supply', go: () => jump({ tab: 'circuits', labId: undefined, circuitDetail: undefined, supplySheet: 'sizes' }) }
  if (id && f.group === 'design') return { label: 'Open the circuit', short: 'Circuit', go: () => jump({ tab: 'circuits', labId: undefined, circuitDetail: id }) }
  if (id && f.group === 'test') return { label: 'See its readings', short: 'Readings', go: () => toTests(id) }
  return undefined
}

export function FaultCard({ f, ro, onWriteUp }: { f: Fault; ro: boolean; onWriteUp: (id: ID) => void }) {
  const p = useProject()
  const had = p.observations.find((o) => o.from === f.key)
  const right = toRight(f)
  const phone = useIsPhone()
  const write = !ro && f.level !== 'info' ? { label: had ? 'Open its observation' : 'Write it up as an observation', short: had ? 'Its observation' : 'Write it up', go: () => onWriteUp(had?.id ?? writeUp(f)) } : undefined
  const ways = [right, write].filter((x) => x !== undefined)
  const place = (f.target || f.circuitId) && (
    <>
      <button className={phone ? 'btn sm' : 'icon-btn sm'} title="Show it on the plan" aria-label="Show it on the plan" onClick={() => showFault(f)}>
        <MapPin size={16} />
      </button>
      <button className={phone ? 'btn sm' : 'icon-btn sm'} title="Teleport there in 3D" aria-label="Teleport there in 3D" onClick={() => showFault(f, true)}>
        <Footprints size={16} />
      </button>
    </>
  )
  return (
    <div className={`fault ${f.level} ${phone ? 'fault-up' : ''}`}>
      <span className="swatch" style={{ background: f.color ?? 'var(--line-2)', marginTop: 3 }} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="bold">{f.title}</div>
        <div>{f.text}</div>
        <div className="note-meta">
          <span className="note-tag">Fault</span>
          <span>{[FAULT_GROUP[f.group], f.where, f.reg && `Reg. ${f.reg}`].filter(Boolean).join(' · ')}</span>
          {!phone &&
            ways.map((w) => (
              <button key={w.label} className="link fault-way" onClick={w.go}>
                {w.label}
              </button>
            ))}
        </div>
      </div>
      {!phone && place}
      <RidButton k={f.key} kind={f.kind} title={f.title} text={f.text} measured={f.measured} />
      {phone && (place || ways.length > 0) && (
        <div className="fault-do">
          {place}
          {ways.map((w) => (
            <button key={w.label} className="btn sm" title={w.label} onClick={w.go}>
              {w.short}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** From the Test page to where the faults are listed. */
export function FaultsButton() {
  const n = useFaults().filter((f) => f.level !== 'info').length
  return (
    <button className="btn" onClick={() => useStore.getState().jump({ tab: 'notes', noteShow: 'fault' })} title="Everything that is wrong or wants looking at, with the notes and observations" aria-label={`Faults: ${n}`} data-tour="test-faults">
      <TriangleAlert size={16} color={n ? 'var(--bad)' : undefined} /> <span className="desk-only">Faults</span>
      {n > 0 && <b>{n}</b>}
    </button>
  )
}
