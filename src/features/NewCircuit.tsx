import { Plus } from 'lucide-react'
import { useState } from 'react'
import { deviceShort } from '../elec/bs7671'
import { boardFor } from '../model/auto'
import { CIRCUIT_TEMPLATES } from '../model/catalog'
import { addCircuit } from '../model/ops'
import { useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { SORTS, wayRef, type Way } from '../model/ways'
import { Modal, Select } from '../ui/kit'
import { atDrawing } from './onPlan'
import './circuits.css'

/** Pick a circuit type from the templates; the new circuit becomes the active one. `at`: the spare way of the board it was asked for on. */
export function NewCircuitModal(props: { boardId?: ID; at?: Way; onClose: () => void; onCreated?: (id: ID) => void }) {
  const p = useProject()
  // the one for the storey that is being worked on, unless it was asked for from a board
  const [boardId, setBoardId] = useState(() => {
    const { buildingId = '', levelId = '' } = useStore.getState().ui
    return props.boardId ?? boardFor(p, { buildingId, levelId })?.id ?? ''
  })
  if (p.boards.length === 0)
    return (
      <Modal title="Add a board first" onClose={props.onClose}>
        <div className="col gap12">
          <p className="muted">Circuits start at a consumer unit or distribution board. Put one on the plan, and circuits can be added to it.</p>
          <button
            className="btn primary"
            data-edit
            onClick={() => {
              useStore.getState().jump({ tab: 'model', ...atDrawing(), face: 'plan', tool: 'board' })
              props.onClose()
            }}
          >
            <Plus size={16} /> Place a board
          </button>
        </div>
      </Modal>
    )
  const on = props.at && boardId === props.boardId ? props.at : undefined
  const create = (templateId: string) => {
    let id = ''
    useStore.getState().mutate((d) => void (id = addCircuit(d, boardId, templateId, on && { way: on.way, phase: on.phase ?? 'L1' }).id))
    const tpl = CIRCUIT_TEMPLATES.find((t) => t.id === templateId)
    useStore.getState().setUi({ activeCircuitId: id, placeKind: tpl?.point ?? 'socket2', chainFrom: undefined })
    props.onCreated?.(id)
    props.onClose()
  }
  return (
    <Modal title={on ? `New circuit on way ${wayRef(p.boards.find((b) => b.id === boardId)!, on)}` : 'New circuit'} onClose={props.onClose}>
      {p.boards.length > 1 && <Select label="Board" value={boardId} onChange={setBoardId} options={p.boards.map((b) => ({ value: b.id, label: b.name }))} />}
      {SORTS.map((s) => (
        <section key={s.title} className="sorts">
          <h3 className="section-title">{s.title}</h3>
          {s.ids.map((tid) => {
            const t = CIRCUIT_TEMPLATES.find((x) => x.id === tid)!
            return (
              <button key={t.id} className="list-item" onClick={() => create(t.id)}>
                <div className="grow">
                  <div className="bold">{t.label}</div>
                  <div className="tiny muted">
                    {deviceShort(t.ocpd)}
                    {t.rcd ? ', 30 mA' : ''} · {t.csa}/{t.cpc} mm² · method {t.method}
                  </div>
                </div>
              </button>
            )
          })}
        </section>
      ))}
      <p className="tiny faint" style={{ marginTop: 10 }}>
        Common starting points, not a design: everything about it can be changed afterwards.
      </p>
    </Modal>
  )
}
