// The usual circuits, for a job nobody has drawn: tap what is there, and each
// gets a row with its device, cable and maximum Zs, ready for the readings.

import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { uid } from '../model/ops'
import { Modal } from '../ui/kit'
import './certs.css'
import { boards } from './schema'
import type { Data, SetFn } from './EditorParts'
import { lastNumber, PROTECTION, USUAL, usualRows, type Pick, type Protection } from './usual'

export function UsualSheet({ data, set, found, onClose, onDone }: { data: Data; set: SetFn; /** On a report: the board is there to be read, not one being fitted. */ found: boolean; onClose: () => void; onDone: (board: string) => void }) {
  const list = boards(data)
  const [to, setTo] = useState(list[0]?.id ?? '')
  const [how, setHow] = useState<Protection>('rcbo')
  const [picks, setPicks] = useState<Pick[]>([])
  const add = (u: (typeof USUAL)[number]) =>
    setPicks((x) => {
      const n = x.filter((k) => k.id === u.id).length
      return [...x, { id: u.id, name: n ? `${u.name} ${n + 1}` : u.name }]
    })
  const save = () => {
    const id = to || uid()
    set((d) => {
      const now = boards(d)
      const b = now.find((x) => x.id === id) ?? { id, f: { name: 'Consumer unit', phases: '1' }, circuits: [] }
      const next = { ...b, circuits: [...b.circuits, ...usualRows(picks, how, lastNumber(b.circuits), found)] }
      d.boards = now.some((x) => x.id === id) ? now.map((x) => (x.id === id ? next : x)) : [...now, next]
    })
    onDone(id)
  }
  return (
    <Modal
      title="Add usual circuits"
      onClose={onClose}
      dirty={picks.length > 0}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!picks.length} onClick={save}>
            Add {picks.length || ''} circuit{picks.length === 1 ? '' : 's'}
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        <p className="small muted">For a job you have not drawn. Tap each circuit there is, twice for two of a kind. Nothing measured is filled in.</p>
        {list.length > 1 && (
          <div className="field">
            <label>On which board</label>
            <select value={to} onChange={(e) => setTo(e.target.value)}>
              {list.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.f.name || 'Distribution board'}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <div className="section-title">How they are protected</div>
          <div className="cx-chips">
            {PROTECTION.map((x) => (
              <button key={x.id} type="button" className={`cx-chip ${how === x.id ? 'cx-on' : ''}`} aria-pressed={how === x.id} onClick={() => setHow(x.id)}>
                {x.label}
              </button>
            ))}
          </div>
          <div className="tiny muted" style={{ marginTop: 4 }}>
            {PROTECTION.find((x) => x.id === how)?.text}
          </div>
        </div>
        <div>
          <div className="section-title">Circuits</div>
          <div className="cx-chips">
            {USUAL.map((u) => {
              const n = picks.filter((k) => k.id === u.id).length
              return (
                <button key={u.id} type="button" className={`cx-chip ${n ? 'cx-on' : ''}`} onClick={() => add(u)}>
                  {u.name}
                  {n ? ` · ${n}` : ''}
                </button>
              )
            })}
          </div>
        </div>
        {picks.length > 0 && (
          <div className="col gap4">
            {picks.map((k, i) => (
              <div key={i} className="row" style={{ gap: 6 }}>
                <span className="small mono muted" style={{ minWidth: 20 }}>
                  {lastNumber(list.find((b) => b.id === to)?.circuits ?? []) + i + 1}
                </span>
                <input className="input grow" value={k.name} aria-label={`Name of circuit ${i + 1}`} onChange={(e) => setPicks((x) => x.map((q, m) => (m === i ? { ...q, name: e.target.value } : q)))} />
                <button type="button" className="icon-btn sm" aria-label={`Take off ${k.name}`} onClick={() => setPicks((x) => x.filter((_, m) => m !== i))}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="tiny muted">Each gets the usual device and cable for a circuit of its kind. Check every one against what is there{found ? '; the RCD type and breaking capacity are left for you to read off the devices' : ''}.</p>
      </div>
    </Modal>
  )
}
