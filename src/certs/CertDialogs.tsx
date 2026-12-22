// The sheets that open over a certificate: the check before issue, pulling
// from the project, and choosing which circuits it is for.

import { AlertTriangle, CheckCircle2, CircleAlert, FileCheck2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { circuitRef } from '../model/ops'
import { useProject, useStore } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { Modal, Toggle } from '../ui/kit'
import { circuitValues, fieldIds } from './autofill'
import { checkCertificate, checkCounts, type CheckRow } from './check'
import { coveredBy, lastIssued, takesCircuits, uncertified } from './covers'
import { applyPull, planPull, planSize, type Change } from './merge'
import { certNo } from './numbering'
import { boards, str, type FormDef } from './schema'

export type SetCert = (fn: (c: Certificate) => void, key?: string) => void

// ───────── The check before issue ─────────

export function CheckModal(props: { cert: Certificate; form: FormDef; setCert: SetCert; onGo: (r: CheckRow) => void; onIssue: (accepted: string[]) => void; onClose: () => void }) {
  const p = useProject()
  const { cert, form } = props
  const list = useMemo(() => checkCertificate(form, cert, p), [form, cert, p])
  const { errors, warnings } = checkCounts(list)
  const [seen, setSeen] = useState('')
  // agreeing to one list of points is not agreeing to another
  const mark = list
    .filter((r) => r.level === 'warn')
    .map((r) => r.text)
    .join('|')
  const accepted = warnings === 0 || seen === mark
  return (
    <Modal
      wide
      title={`Check ${certNo(cert)}`}
      onClose={props.onClose}
      footer={
        <>
          <button className="btn" onClick={props.onClose}>
            Keep working on it
          </button>
          <button className="btn primary" disabled={errors > 0 || !accepted} onClick={() => props.onIssue(list.map((r) => r.text))}>
            <FileCheck2 size={16} /> Issue it
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        {list.length === 0 ? (
          <div className="cx-banner cx-ok" style={{ marginTop: 0 }}>
            <CheckCircle2 size={18} style={{ color: 'var(--ok)' }} />
            <div className="cx-grow">
              <b>Nothing missing, and nothing out of place.</b> Once issued it is locked, dated today, and keeps your company details as they are now.
            </div>
          </div>
        ) : (
          <div className={`cx-banner ${errors ? 'cx-bad' : 'cx-warn'}`} style={{ marginTop: 0 }}>
            <div className="cx-grow">
              {errors > 0 ? (
                <>
                  <b>
                    {errors} thing{errors === 1 ? '' : 's'} to put right before it can be issued
                  </b>
                  {warnings ? `, and ${warnings} more to look at.` : '.'} Tap one to go to it.
                </>
              ) : (
                <>
                  <b>
                    {warnings} thing{warnings === 1 ? '' : 's'} to look at.
                  </b>{' '}
                  Tap one to go to it, or accept them as they are.
                </>
              )}
            </div>
          </div>
        )}
        <div>
          {list.map((r, i) => (
            <div key={i} className={`cx-check cx-${r.level}`}>
              <span className="cx-ico">{r.level === 'error' ? <CircleAlert size={17} /> : <AlertTriangle size={17} />}</span>
              <button type="button" className="cx-go" onClick={() => props.onGo(r)}>
                {r.text}
              </button>
              {r.fix && (
                <button type="button" className="btn sm" onClick={() => props.setCert((c) => void Object.assign(c.data, r.fix!.values))}>
                  {r.fix.label}
                </button>
              )}
            </div>
          ))}
        </div>
        {errors === 0 && warnings > 0 && <Toggle label={`I have looked at ${warnings === 1 ? 'this' : `these ${warnings}`} and it can be issued as it is`} checked={seen === mark} onChange={(v) => setSeen(v ? mark : '')} />}
      </div>
    </Modal>
  )
}

// ───────── Choosing circuits ─────────

export type Scope = 'whole' | 'added' | 'chosen'

/** Whole installation, what has been added since the last certificate, or circuits picked from the list. `value` undefined is the whole installation. */
export function ScopePicker({ value, onChange, one }: { value: ID[] | undefined; onChange: (v: ID[] | undefined) => void; one?: boolean }) {
  const p = useProject()
  const since = lastIssued(p)
  const added = useMemo(() => uncertified(p), [p])
  const addedIds = added.map((c) => c.id)
  const isAdded = !!value && value.length > 0 && value.length === addedIds.length && value.every((id) => addedIds.includes(id))
  const [mode, setMode] = useState<Scope>(one ? 'chosen' : !value ? 'whole' : isAdded && since ? 'added' : 'chosen')
  const done = new Map<ID, string>()
  for (const c of p.certificates) if (c.status === 'issued' && !c.replacedBy) for (const id of coveredBy(p, c)) done.set(id, certNo(c))
  const pick = (m: Scope) => {
    setMode(m)
    onChange(m === 'whole' ? undefined : m === 'added' ? addedIds : (value ?? []))
  }
  const option = (m: Scope, title: string, text: string) => (
    <button key={m} type="button" className={`cx-pick ${mode === m ? 'cx-on' : ''}`} role="radio" aria-checked={mode === m} onClick={() => pick(m)}>
      <span className="cx-radio" />
      <span>
        <b style={{ display: 'block' }}>{title}</b>
        <span className="small muted">{text}</span>
      </span>
    </button>
  )
  return (
    <div className="col gap8" role={one ? undefined : 'radiogroup'} aria-label="What the certificate is for">
      {!one && (
        <>
          {option('whole', 'The whole installation', `Every board and all ${p.circuits.length} circuit${p.circuits.length === 1 ? '' : 's'}.`)}
          {since && added.length > 0 && option('added', `What has been added since ${certNo(since)}`, `${added.length} circuit${added.length === 1 ? ' is' : 's are'} not on any issued certificate: ${added.slice(0, 3).map((c) => c.name).join(', ')}${added.length > 3 ? ` and ${added.length - 3} more` : ''}.`)}
          {option('chosen', 'Circuits I choose', 'For an addition, an alteration or part of an installation.')}
        </>
      )}
      {mode === 'chosen' && (
        <div className="card tight">
          {p.boards.map((b) => {
            const cs = p.circuits.filter((c) => c.boardId === b.id).sort((x, y) => x.way - y.way)
            if (!cs.length) return null
            const all = cs.every((c) => value?.includes(c.id))
            return (
              <div key={b.id}>
                <div className="row" style={{ minHeight: 36 }}>
                  <div className="section-title grow" style={{ margin: 0 }}>
                    {b.name}
                  </div>
                  {!one && (
                    <button type="button" className="btn sm ghost" onClick={() => onChange(all ? (value ?? []).filter((id) => !cs.some((c) => c.id === id)) : [...new Set([...(value ?? []), ...cs.map((c) => c.id)])])}>
                      {all ? 'None' : 'All'}
                    </button>
                  )}
                </div>
                {cs.map((c) => (
                  <label key={c.id} className="cx-tickrow">
                    <input type={one ? 'radio' : 'checkbox'} name={one ? 'circuit' : undefined} checked={!!value?.includes(c.id)} onChange={(e) => onChange(one ? [c.id] : e.target.checked ? [...(value ?? []), c.id] : (value ?? []).filter((x) => x !== c.id))} />
                    <span className="swatch" style={{ background: c.color }} />
                    <span className="grow ellipsis">
                      {circuitRef(p, c)}. {c.name}
                    </span>
                    {done.has(c.id) && <span className="tiny faint">{done.get(c.id)}</span>}
                  </label>
                ))}
              </div>
            )
          })}
          {p.circuits.length === 0 && <div className="small muted">There are no circuits in the project yet.</div>}
        </div>
      )}
    </div>
  )
}

export function ScopeModal({ cert, form, setCert, onClose, onPull }: { cert: Certificate; form: FormDef; setCert: SetCert; onClose: () => void; onPull: () => void }) {
  const one = form.id === 'meiwc'
  const [value, setValue] = useState<ID[] | undefined>(cert.covers)
  const rowsOff = value ? boards(cert.data).reduce((n, b) => n + b.circuits.filter((r) => r.cid && !value.includes(r.cid)).length, 0) : 0
  const save = () => {
    setCert((c) => {
      if (value) c.covers = value
      else delete c.covers
      if (!value) return
      // circuits taken out of what it is for come off its schedules, with any board left empty by that
      const only = new Set(value)
      c.data.boards = boards(c.data)
        .map((b) => ({ ...b, was: b.circuits.length, circuits: b.circuits.filter((r) => !r.cid || only.has(r.cid)) }))
        .filter((b) => b.circuits.length || !b.was)
        .map(({ was: _was, ...b }) => b)
    })
    onClose()
    onPull()
  }
  return (
    <Modal
      title="What is this certificate for?"
      onClose={onClose}
      dirty={(value ?? []).join() !== (cert.covers ?? []).join() || !value !== !cert.covers}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!!value && value.length === 0} onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        <ScopePicker value={value} onChange={setValue} one={one} />
        {rowsOff > 0 && (
          <div className="small muted">
            {rowsOff} circuit{rowsOff === 1 ? '' : 's'} not chosen here will come off its schedules. You can undo this.
          </div>
        )}
      </div>
    </Modal>
  )
}

// ───────── Pulling from the project ─────────

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="card tight col gap4">
      <button type="button" className="cx-lib" style={{ border: 0, padding: 4 }} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="cx-count cx-ok">{count}</span>
        <span className="cx-grow bold">{title}</span>
        <span className="tiny muted">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && children}
    </div>
  )
}

export function PullModal({ cert, form, setCert, onClose }: { cert: Certificate; form: FormDef; setCert: SetCert; onClose: () => void }) {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const { toast } = useStore.getState()
  const plan = useMemo(() => planPull(form, cert, p, settings), [form, cert, p, settings])
  const [take, setTake] = useState<ReadonlySet<number>>(new Set())
  const [added, setAdded] = useState(true)
  const [gone, setGone] = useState(false)
  const [tables, setTables] = useState(true)
  const [obs, setObs] = useState(true)
  const names = fieldIds(form).has('circuitRef')
  const size = planSize(plan)
  const flip = (i: number) =>
    setTake((s) => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })
  const newCircuits = plan.newRows.length + plan.newBoards.reduce((n, b) => n + b.circuits.length, 0)
  const row = (ch: Change, i: number) => (
    <div key={i} className="small" style={{ padding: '4px 6px' }}>
      {ch.label}: <span className="cx-new">{ch.to}</span>
    </div>
  )
  const apply = () => {
    setCert((c) => applyPull(c, form, plan, { diffs: take, added, gone, tables, obs }, p, settings))
    onClose()
    toast('Filled from the project')
  }
  return (
    <Modal
      wide
      title="Pull from the project"
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={apply}>
            {size ? 'Pull' : 'Mark as up to date'}
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        {names && p.circuits.length > 0 && (
          <div className="field">
            <label>{takesCircuits(form.id) ? 'The circuit worked on' : 'Fill the circuit details from'}</label>
            <select
              value={takesCircuits(form.id) ? (cert.covers?.[0] ?? '') : ''}
              onChange={(e) => {
                const id = e.target.value
                if (!id) return
                if (takesCircuits(form.id)) setCert((c) => void (c.covers = [id]))
                else {
                  setCert((c) => {
                    for (const [k, v] of Object.entries(circuitValues(form, p, id))) if (str(v) !== '') c.data[k] = v
                  })
                  onClose()
                }
              }}
            >
              <option value="">Choose a circuit…</option>
              {p.circuits.map((c) => (
                <option key={c.id} value={c.id}>
                  {p.boards.find((b) => b.id === c.boardId)?.name} · {circuitRef(p, c)}. {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {size === 0 && (
          <div className="cx-banner cx-ok" style={{ marginTop: 0 }}>
            <CheckCircle2 size={18} style={{ color: 'var(--ok)' }} />
            <div className="cx-grow">Everything the project holds is already on the certificate.</div>
          </div>
        )}
        {plan.fills.length > 0 && (
          <Group title={`empty box${plan.fills.length === 1 ? '' : 'es'} the project can fill`} count={plan.fills.length}>
            {plan.fills.map(row)}
          </Group>
        )}
        {newCircuits + plan.newBoards.length > 0 && (
          <Toggle
            label={`Add ${newCircuits} circuit${newCircuits === 1 ? '' : 's'} not on it yet${plan.newBoards.length ? ` (${plan.newBoards.map((b) => b.f.name).join(', ')})` : `: ${plan.newRows.slice(0, 3).map((r) => r.row.desc).join(', ')}${plan.newRows.length > 3 ? '…' : ''}`}`}
            checked={added}
            onChange={setAdded}
          />
        )}
        {plan.gone.length > 0 && <Toggle label={`Take off ${plan.gone.length} that ${plan.gone.length === 1 ? 'is' : 'are'} no longer in the project: ${plan.gone.slice(0, 3).map((g) => g.label).join('; ')}`} checked={gone} onChange={setGone} />}
        {plan.tables.length > 0 && <Toggle label={`List what the project holds: ${plan.tables.map((t) => `${t.title} (${t.rows.length})`).join(', ')}`} checked={tables} onChange={setTables} />}
        {plan.newObs.length > 0 && <Toggle label={`Add ${plan.newObs.length} open observation${plan.newObs.length === 1 ? '' : 's'}`} checked={obs} onChange={setObs} />}
        {plan.diffs.length > 0 && (
          <div>
            <div className="row wrap">
              <div className="section-title grow" style={{ margin: 0 }}>
                {plan.diffs.length} box{plan.diffs.length === 1 ? ' says' : 'es say'} something different
              </div>
              <button type="button" className="btn sm ghost" onClick={() => setTake(take.size === plan.diffs.length ? new Set() : new Set(plan.diffs.map((_, i) => i)))}>
                {take.size === plan.diffs.length ? 'None' : 'All'}
              </button>
            </div>
            <p className="small muted">These stay as they are on the certificate unless you tick them.</p>
            {plan.diffs.map((ch, i) => (
              <label key={i} className="cx-change">
                <input type="checkbox" checked={take.has(i)} onChange={() => flip(i)} />
                <span>
                  {ch.label}
                  <br />
                  <span className="cx-old">{ch.from}</span> → <span className="cx-new">{ch.to}</span>
                </span>
              </label>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
