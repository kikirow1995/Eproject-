import { useState } from 'react'
import { boardFor } from '../model/auto'
import { CIRCUIT_TEMPLATES } from '../model/catalog'
import { addCircuit } from '../model/ops'
import { useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { Modal, Select } from '../ui/kit'

/** Pick a circuit type from the templates; the new circuit becomes the active one. */
export function NewCircuitModal(props: { boardId?: ID; onClose: () => void; onCreated?: (id: ID) => void }) {
  const p = useProject()
  // the one for the storey that is being worked on, unless it was asked for from a board
  const [boardId, setBoardId] = useState(() => {
    const { buildingId = '', levelId = '' } = useStore.getState().ui
    return props.boardId ?? boardFor(p, { buildingId, levelId })?.id ?? ''
  })
  if (p.boards.length === 0)
    return (
      <Modal title="Add a board first" onClose={props.onClose}>
        <p className="muted">Circuits start at a consumer unit or distribution board. Put one on the plan first — Electrics, then Consumer unit — and circuits can be added to it.</p>
      </Modal>
    )
  const create = (templateId: string) => {
    let id = ''
    useStore.getState().mutate((d) => {
      const c = addCircuit(d, boardId, templateId)
      id = c.id
      const tpl = CIRCUIT_TEMPLATES.find((t) => t.id === templateId)
      if (tpl?.kind === 'distribution') c.name = 'Sub-main'
    })
    const tpl = CIRCUIT_TEMPLATES.find((t) => t.id === templateId)
    useStore.getState().setUi({ activeCircuitId: id, placeKind: tpl?.point ?? 'socket2', chainFrom: undefined })
    props.onCreated?.(id)
    props.onClose()
  }
  return (
    <Modal title="New circuit" onClose={props.onClose}>
      {p.boards.length > 1 && <Select label="Board" value={boardId} onChange={setBoardId} options={p.boards.map((b) => ({ value: b.id, label: b.name }))} />}
      <div className="list" style={{ marginTop: 10 }}>
        {CIRCUIT_TEMPLATES.map((t) => (
          <button key={t.id} className="list-item" onClick={() => create(t.id)}>
            <div className="grow" style={{ textAlign: 'left' }}>
              <div className="bold">{t.label}</div>
              <div className="tiny muted">
                {t.ocpd.type} {t.ocpd.curve}
                {t.ocpd.rating} · {t.csa}/{t.cpc} mm² · method {t.method}
                {t.rcd ? ' · 30 mA RCD' : ''}
              </div>
            </div>
          </button>
        ))}
      </div>
      <p className="tiny faint" style={{ marginTop: 10 }}>
        Every value can be changed afterwards on the Circuits tab — these are common starting points, not a design.
      </p>
    </Modal>
  )
}
