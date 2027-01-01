// The sheet that carries readings across: from the expected figures, the test
// results or a certificate, to another of them — and, with one press, back the
// other way. Everything it would write is listed first.

import { ArrowDownUp, ArrowRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { kindName } from '../model/catalog'
import { circuitRef } from '../model/ops'
import { useProject, useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { Modal, Toggle } from '../ui/kit'
import { applyMove, COL_NAME, planMove, sayFigure, type Move, type Side } from './across'
import './certs.css'
import { takesCircuits } from './covers'
import { FORM } from './forms'
import { formShort } from './names'
import { certNo } from './numbering'

const keyOf = (s: Side) => (s.t === 'cert' ? `cert:${s.id}` : s.t)
const sideOf = (k: string): Side => (k.startsWith('cert:') ? { t: 'cert', id: k.slice(5) } : ({ t: k } as Side))

/** Certificates with somewhere for a circuit's readings. */
const withReadings = (p: Project) => p.certificates.filter((c) => FORM[c.formId] && takesCircuits(c.formId) && !c.file)

const HELP: Record<'expected' | 'tests' | 'points' | 'cert', string> = {
  expected: 'Worked out from the length and size of each cable. Only R1+R2, Zs and the ends of a ring can be worked out: insulation, polarity and RCD times have to be tested.',
  tests: 'What is written down on the Test tab.',
  points: 'The highest R1+R2 and Zs taken at any point of each circuit, and the polarity where it is right at every one.',
  cert: 'What is on the certificate.',
}

export interface AcrossStart {
  from?: Side
  to?: Side
  /** Only this circuit to start with. */
  circuit?: ID
}

export default function AcrossSheet({ start, onClose }: { start?: AcrossStart; onClose: () => void }) {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const { mutate, toastUndo } = useStore.getState()
  const [from, setFrom] = useState<Side>(start?.from ?? { t: 'expected' })
  const [to, setTo] = useState<Side>(start?.to ?? { t: 'tests' })
  const [which, setWhich] = useState(start?.circuit ?? '')
  const [over, setOver] = useState(false)
  const certs = withReadings(p)
  const open = certs.filter((c) => c.status !== 'issued')
  const circuits = useMemo(() => (which ? p.circuits.filter((c) => c.id === which || c.boardId === which).map((c) => c.id) : undefined), [p.circuits, which])
  const plan = useMemo(() => planMove(p, from, to, { circuits, points: true }), [p, from, to, circuits])
  const moves = over ? [...plan.blanks, ...plan.others] : plan.blanks
  const expected = moves.filter((m) => m.expected).length
  const lengths = to.t === 'expected'

  // back the other way: the highest at the points is worked out, and an issued certificate is locked
  const back = from.t !== 'points' && !(from.t === 'cert' && !open.some((c) => c.id === from.id))
  const pickFrom = (s: Side) => {
    setFrom(s)
    if (keyOf(s) === keyOf(to) || (s.t !== 'expected' && to.t === 'expected' && s.t === 'points')) setTo(s.t === 'tests' ? (open[0] ? { t: 'cert', id: open[0].id } : { t: 'expected' }) : { t: 'tests' })
  }
  const pickTo = (s: Side) => {
    setTo(s)
    if (keyOf(s) === keyOf(from)) setFrom(s.t === 'tests' ? { t: 'expected' } : { t: 'tests' })
  }
  const swap = () => {
    setFrom(to)
    setTo(from)
  }

  // what there is to list, under the circuit, the point or the board it is for
  const groups = useMemo(() => {
    const name = (m: Move) => {
      if (m.of.t === 'supply') return 'The supply'
      if (m.of.t === 'board') return p.boards.find((b) => b.id === m.of.id)?.name ?? 'Board'
      if (m.of.t === 'point') {
        const pt = p.points.find((x) => x.id === m.of.id)
        return pt ? pt.label || kindName(pt.kind) || 'Point' : 'Point'
      }
      const c = p.circuits.find((x) => x.id === m.of.id)
      return c ? `${circuitRef(p, c)}. ${c.name}` : ''
    }
    const out = new Map<string, { name: string; point: boolean; list: Move[] }>()
    for (const m of moves) {
      const k = `${m.of.t}${m.of.id}`
      const g = out.get(k)
      if (g) g.list.push(m)
      else out.set(k, { name: name(m), point: m.of.t === 'point', list: [m] })
    }
    return [...out.values()]
  }, [moves, p])
  const main = groups.filter((g) => !g.point)
  const points = groups.filter((g) => g.point)

  const go = () => {
    mutate((d) => applyMove(d, from, to, moves, settings))
    onClose()
    toastUndo(lengths ? `${moves.length} circuit length${moves.length === 1 ? '' : 's'} set from what was measured` : `${moves.length} figure${moves.length === 1 ? '' : 's'} carried across`)
  }
  const options = (list: typeof certs, points: boolean) => (
    <>
      <option value="expected">Expected figures</option>
      <option value="tests">Test results</option>
      {points && <option value="points">Highest reading at the points</option>}
      {list.map((c) => (
        <option key={c.id} value={`cert:${c.id}`}>
          {formShort(c.formId)} {certNo(c)}
          {c.status === 'issued' ? ' (issued)' : ''}
        </option>
      ))}
    </>
  )
  return (
    <Modal
      wide
      title={from.t === 'cert' && to.t === 'tests' ? 'Put these readings on the build' : 'Carry readings across'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!moves.length} onClick={go} data-tour="across-go">
            {!moves.length ? 'Nothing to carry' : lengths ? `Set ${moves.length} length${moves.length === 1 ? '' : 's'}` : `Carry ${moves.length} across`}
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        <div className="cx-across">
          <div className="field">
            <label htmlFor="across-from">From</label>
            <select id="across-from" value={keyOf(from)} onChange={(e) => pickFrom(sideOf(e.target.value))}>
              {options(certs, true)}
            </select>
          </div>
          <button type="button" className="btn cx-swap" onClick={swap} disabled={!back} title={back ? 'Go the other way' : from.t === 'points' ? 'This only goes one way' : 'An issued certificate is locked, so nothing can be put on it'} aria-label="Go the other way" data-tour="across-swap">
            <ArrowDownUp size={18} />
          </button>
          <div className="field">
            <label htmlFor="across-to">To</label>
            <select id="across-to" value={keyOf(to)} onChange={(e) => pickTo(sideOf(e.target.value))}>
              {options(open, false)}
            </select>
          </div>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {HELP[from.t]} {lengths ? 'Each circuit’s length is set to what those readings give, so that the expected figures agree with them.' : ''}
        </p>
        {p.circuits.length > 1 && (
          <div className="field">
            <label htmlFor="across-which">Which circuits</label>
            <select id="across-which" value={which} onChange={(e) => setWhich(e.target.value)}>
              <option value="">All of them</option>
              {p.boards
                .filter((b) => p.circuits.some((c) => c.boardId === b.id))
                .map((b) => (
                  <optgroup key={b.id} label={b.name}>
                    <option value={b.id}>All of {b.name}</option>
                    {p.circuits
                      .filter((c) => c.boardId === b.id)
                      .sort((x, y) => x.way - y.way)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {circuitRef(p, c)}. {c.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
            </select>
          </div>
        )}
        {plan.others.length > 0 && (
          <Toggle
            label={lengths ? `Change ${plan.others.length} length${plan.others.length === 1 ? '' : 's'} there now` : `Write over ${plan.others.length} that say${plan.others.length === 1 ? 's' : ''} something else now`}
            checked={over}
            onChange={setOver}
          />
        )}
        {expected > 0 && (
          <div className="cx-banner cx-warn" style={{ marginTop: 0 }}>
            <div className="cx-grow">
              <b>Expected is not measured.</b> These go in marked as expected, and print with a * and a note that says so. Type over each as you test it, or press “I measured these” once you have.
            </div>
          </div>
        )}
        {moves.length === 0 && (
          <div className="small muted">
            {plan.others.length ? 'There are no empty boxes to fill.' : from.t === 'expected' ? 'There is nothing to carry. A circuit needs its cable drawn, or its length typed in, before anything can be worked out.' : 'There is nothing to carry: the two already agree, or there is nothing written down yet.'}
          </div>
        )}
        {main.length > 0 && (
          <div className="cx-moves">
            {main.map((g, i) => (
              <div key={i}>
                <b className="small">{g.name}</b>
                <span>
                  {g.list.map((m) => (
                    <span key={m.key} className={`cx-move ${m.expected ? 'cx-exp' : ''}`}>
                      {COL_NAME[m.key]} {m.from && !m.measured && <s>{sayFigure(m.key, m.from)}</s>} {m.from && !m.measured && <ArrowRight size={11} />} <b>{sayFigure(m.key, m.to)}</b>
                      {m.measured && ' now measured'}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        )}
        {points.length > 0 && (
          <details className="small">
            <summary className="cx-sum">
              And at {points.length} point{points.length === 1 ? '' : 's'}
            </summary>
            <div className="cx-moves">
              {points.map((g, i) => (
                <div key={i}>
                  <b className="small">{g.name}</b>
                  <span>
                    {g.list.map((m) => (
                      <span key={m.key} className="cx-move cx-exp">
                        {COL_NAME[m.key]} {m.from && <s>{sayFigure(m.key, m.from)}</s>} <b>{sayFigure(m.key, m.to)}</b>
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </details>
        )}
        {plan.absent.length > 0 && (
          <div className="small muted">
            {plan.absent.length} circuit{plan.absent.length === 1 ? ' is' : 's are'} not on that certificate: {plan.absent.slice(0, 3).map((c) => c.name).join(', ')}
            {plan.absent.length > 3 ? '…' : ''}. “Bring in from the build”, on the certificate, adds {plan.absent.length === 1 ? 'it' : 'them'}.
          </div>
        )}
      </div>
    </Modal>
  )
}
