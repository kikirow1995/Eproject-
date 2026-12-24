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

/**
 * The faults the app can see. Observations are left out: they are written down by hand, and listed
 * as such. On a job kept for its certificates there is no build on show for them to be about.
 */
export function useFaults(): Fault[] {
  const p = useProject()
  const hints = useHints()
  return useMemo(() => (p.only ? [] : siteFaults(p, hints).filter((f) => f.group !== 'observation')), [p, hints])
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

export function FaultCard({ f, ro, onWriteUp }: { f: Fault; ro: boolean; onWriteUp: (id: ID) => void }) {
  const p = useProject()
  const had = p.observations.find((o) => o.from === f.key)
  return (
    <div className={`fault ${f.level}`}>
      <span className="swatch" style={{ background: f.color ?? 'var(--line-2)', marginTop: 3 }} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="bold">{f.title}</div>
        <div>{f.text}</div>
        <div className="note-meta">
          <span className="note-tag">Fault</span>
          <span>{[FAULT_GROUP[f.group], f.where, f.reg && `Reg. ${f.reg}`].filter(Boolean).join(' · ')}</span>
          {!ro && f.level !== 'info' && (
            <button className="link" onClick={() => onWriteUp(had?.id ?? writeUp(f))}>
              {had ? 'Open its observation' : 'Write it up as an observation'}
            </button>
          )}
        </div>
      </div>
      {(f.target || f.circuitId) && (
        <>
          <button className="icon-btn sm" title="Show it on the plan" aria-label="Show it on the plan" onClick={() => showFault(f)}>
            <MapPin size={16} />
          </button>
          <button className="icon-btn sm" title="Teleport there in 3D" aria-label="Teleport there in 3D" onClick={() => showFault(f, true)}>
            <Footprints size={16} />
          </button>
        </>
      )}
      <RidButton k={f.key} kind={f.kind} title={f.title} text={f.text} measured={f.measured} />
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
