// The sheets that open over a certificate: the check before issue, pulling
// from the project, and choosing which circuits it is for.

import { AlertTriangle, Check, CheckCircle2, CircleAlert, FileCheck2, ListChecks, RotateCcw, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { circuitRef } from '../model/ops'
import { useProject, useStore } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { Modal, Toggle } from '../ui/kit'
import { fieldIds } from './autofill'
import { sayAll } from './both'
import { checkCertificate, checkCounts, quickFixes } from './check'
import { coveredBy, lastIssued, takesCircuits, uncertified } from './covers'
import { circuitAt, equipmentAt, equipmentFor, equipmentWord, type Equipment } from './equipment'
import { locationOf } from './gives'
import { applyPull, leftToSay, planPull, planSize, rescope, startTicked, type Change, type PullOpts } from './merge'
import { certNo } from './numbering'
import { whereNow, type At } from './parts'
import { boards, str, type FormDef } from './schema'
import { said } from './said'

export type SetCert = (fn: (c: Certificate) => void, key?: string) => void

// ───────── The check before issue ─────────

export function CheckModal(props: { cert: Certificate; form: FormDef; setCert: SetCert; /** The one gone to last. */ at?: At; onGo: (to: At) => void; onIssue: (accepted: string[]) => void; onClose: () => void }) {
  const p = useProject()
  const { cert, form } = props
  const company = useStore((s) => s.settings.company)
  const list = useMemo(() => checkCertificate(form, cert, p, undefined, company), [form, cert, p, company])
  const { errors, warnings } = checkCounts(list)
  const [seen, setSeen] = useState('')
  // agreeing to one list of points is not agreeing to another
  const mark = list
    .filter((r) => r.level === 'warn')
    .map((r) => r.text)
    .join('|')
  const accepted = warnings === 0 || seen === mark
  const quick = useMemo(() => quickFixes(form, cert, p), [form, cert, p])
  const last = props.at ? whereNow(list, props.at) : -1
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
          <button className="btn primary" disabled={errors > 0 || !accepted} onClick={() => props.onIssue([...list.map((r) => r.text), ...(cert.away ?? [])])}>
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
        {quick.done.length > 1 && (
          <div className="card tight col gap8">
            <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => (props.setCert((c) => void (c.data = quickFixes(form, c, p).data)), said('Quick fixes done'))}>
              <ListChecks size={16} /> Do all {quick.done.length} quick fixes
            </button>
            <div className="small muted">
              {quick.done.join(' · ')}. You can undo this. Readings, and anything else you have to find out for yourself, are left for you.
            </div>
          </div>
        )}
        <div>
          {list.map((r, i) => (
            <div key={i} className={`cx-check cx-${r.level} ${r.say ? 'cx-long' : ''} ${i === last ? 'cx-last' : ''}`}>
              <span className="cx-ico">{r.level === 'error' ? <CircleAlert size={17} /> : <AlertTriangle size={17} />}</span>
              <button type="button" className="cx-go" onClick={() => props.onGo({ row: r, i })}>
                {r.text}
              </button>
              {r.fix && (
                <button type="button" className="btn sm" onClick={() => props.setCert((c) => void Object.assign(c.data, r.fix!.values))}>
                  {r.fix.label}
                </button>
              )}
              {r.say && (
                <button type="button" className="btn sm" onClick={() => (useStore.getState().mutate((d) => sayAll(d, r.say!)), said('Put on the job, and on this certificate'))}>
                  <Check size={14} /> This is what is there
                </button>
              )}
              {r.level === 'warn' && (
                <button type="button" className="icon-btn sm rid" title="Get rid of this" aria-label="Get rid of this" onClick={() => props.setCert((c) => void (c.away = [...(c.away ?? []), r.text]))}>
                  <X size={15} />
                </button>
              )}
            </div>
          ))}
        </div>
        {!!cert.away?.length && (
          <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => props.setCert((c) => void delete c.away)}>
            <RotateCcw size={14} /> Bring back the {cert.away.length === 1 ? 'one' : cert.away.length} you got rid of
          </button>
        )}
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
                    <span className="grow two-lines">
                      {circuitRef(p, c)}. {c.name}
                    </span>
                    {done.has(c.id) && <span className="tiny faint">{done.get(c.id)}</span>}
                  </label>
                ))}
              </div>
            )
          })}
          {p.circuits.length === 0 && <div className="small muted">There are no circuits in the job yet.</div>}
        </div>
      )}
    </div>
  )
}

/**
 * Changing what a certificate is for. A Minor Works certificate is one circuit
 * from top to bottom, so there the choice is carried on to the pull and nothing
 * is changed until that is agreed to.
 */
export function ScopeModal({ cert, form, setCert, onClose, onPull }: { cert: Certificate; form: FormDef; setCert: SetCert; onClose: () => void; onPull: (opts: PullOpts) => void }) {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const one = form.id === 'meiwc'
  const [value, setValue] = useState<ID[] | undefined>(cert.covers)
  const rowsOff = value ? boards(cert.data).reduce((n, b) => n + b.circuits.filter((r) => r.cid && !value.includes(r.cid)).length, 0) : 0
  const save = () => {
    onClose()
    if (one) return onPull({ covers: value })
    setCert((c) => rescope(c, form, p, settings, value))
    const now = useStore.getState().project?.certificates.find((c) => c.id === cert.id)
    // only where there is something to choose
    if (now && leftToSay(planPull(form, now, p, settings, { worded: true }))) onPull({ worded: true })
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
            {one ? 'Next' : 'Save'}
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

/** Which of several charge points, or panels, a form is for. */
export function WhichOne({ id, list, value, onChange }: { id: string; list: readonly Equipment[]; value: ID; onChange: (id: ID) => void }) {
  const p = useProject()
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map((e) => (
        <option key={e.id} value={e.id}>
          {[e.name, locationOf(p, e.at)].filter(Boolean).join(' · ')}
        </option>
      ))}
    </select>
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

export function PullModal({ cert, form, setCert, onClose, onExpected, start }: { cert: Certificate; form: FormDef; setCert: SetCert; onClose: () => void; /** For figures worked out from the cables, in place of ones that were read. */ onExpected?: () => void; start?: PullOpts }) {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const { toast } = useStore.getState()
  const own = takesCircuits(form.id)
  // a notice of something that was found is of the circuit that was found on
  const names = fieldIds(form).has('circuitRef') && !p.observations.some((o) => o.id === cert.data.of)
  // with several of what it could be for, it is one of them that is picked, and the circuit follows
  const kit = equipmentFor(p, form.id)
  const several = kit.length > 1
  const of = str(cert.data.of) || undefined
  const had = own ? '' : ((several ? equipmentAt(p, form.id, of)?.id : circuitAt(p, form.id, of)?.id) ?? '')
  // held here until it is brought in: choosing a circuit to look at changes nothing
  const [circuit, setCircuit] = useState<ID>(names && own ? (start?.covers?.[0] ?? cert.covers?.[0] ?? '') : had)
  const opts = useMemo<PullOpts>(() => (!circuit || circuit === had ? (start ?? {}) : own ? { ...start, covers: [circuit] } : { of: circuit }), [own, had, circuit, start])
  const plan = useMemo(() => planPull(form, cert, p, settings, opts), [form, cert, p, settings, opts])
  const [ticks, setTicks] = useState<{ of: typeof plan; on: ReadonlySet<number> }>()
  // another circuit is another list, with its own boxes ticked to start with
  const take = ticks?.of === plan ? ticks.on : startTicked(plan)
  const setTake = (on: ReadonlySet<number>) => setTicks({ of: plan, on })
  // an amendment puts one thing right: what has been added to the job since is not on it unless asked for
  const [added, setAdded] = useState(!cert.rev)
  const [gone, setGone] = useState(true)
  const [tables, setTables] = useState(true)
  const [obs, setObs] = useState(!cert.rev)
  const [goneObs, setGoneObs] = useState(false)
  const [before, setBefore] = useState(false)
  const size = planSize(plan)
  const another = names && own && circuit !== (cert.covers?.[0] ?? '')
  const flip = (i: number) => {
    const n = new Set(take)
    if (!n.delete(i)) n.add(i)
    setTake(n)
  }
  const newCircuits = plan.newRows.length + plan.newBoards.reduce((n, b) => n + b.circuits.length, 0)
  const row = (ch: Change, i: number) => (
    <div key={i} className="small" style={{ padding: '4px 6px' }}>
      {ch.label}: <span className="cx-new">{ch.to}</span>
    </div>
  )
  const apply = () => {
    setCert((c) => applyPull(c, form, plan, { diffs: take, added, gone, tables, obs, goneObs, before }, p, settings, opts))
    onClose()
    toast('Filled from the job')
  }
  return (
    <Modal
      wide
      title="Bring in from the job"
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={names && own && !circuit && !size} onClick={apply}>
            {size || another ? 'Bring it in' : 'Mark as up to date'}
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        {several && (
          <div className="field">
            <label htmlFor="pull-of">Which {equipmentWord(form.id)} it is for</label>
            <WhichOne id="pull-of" list={kit} value={circuit} onChange={setCircuit} />
          </div>
        )}
        {names && !several && p.circuits.length > 0 && (
          <div className="field">
            <label>{own ? 'The circuit worked on' : 'Fill the circuit details from'}</label>
            <select value={circuit} onChange={(e) => setCircuit(e.target.value)}>
              <option value="">Choose a circuit…</option>
              {p.circuits.map((c) => (
                <option key={c.id} value={c.id}>
                  {p.boards.find((b) => b.id === c.boardId)?.name} · {circuitRef(p, c)}. {c.name}
                </option>
              ))}
            </select>
            {another && !!cert.covers?.length && <span className="tiny faint">Everything about the last circuit is ticked to be replaced or cleared.</span>}
          </div>
        )}
        {size === 0 && plan.before.length === 0 && (
          <div className="cx-banner cx-ok" style={{ marginTop: 0 }}>
            <CheckCircle2 size={18} style={{ color: 'var(--ok)' }} />
            <div className="cx-grow">Everything the job holds is already on the certificate.</div>
          </div>
        )}
        {plan.fills.length > 0 && (
          <Group title={`empty box${plan.fills.length === 1 ? '' : 'es'} the job can fill`} count={plan.fills.length}>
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
        {plan.gone.length > 0 && <Toggle label={`Take off ${plan.gone.length} circuit${plan.gone.length === 1 ? '' : 's'} no longer there: ${plan.gone.slice(0, 3).map((g) => g.label).join('; ')}${plan.gone.length > 3 ? '…' : ''}`} checked={gone} onChange={setGone} />}
        {plan.tables.length > 0 && <Toggle label={plan.tables.map((t) => `${t.more ? 'Add to' : 'Fill in'} “${t.title}”: ${t.rows.length} from the job`).join('; ')} checked={tables} onChange={setTables} />}
        {plan.newObs.length > 0 && <Toggle label={`Add ${plan.newObs.length} open observation${plan.newObs.length === 1 ? '' : 's'}`} checked={obs} onChange={setObs} />}
        {plan.goneObs.length > 0 && <Toggle label={`Take off ${plan.goneObs.length} observation${plan.goneObs.length === 1 ? '' : 's'} put right or deleted in the project: ${plan.goneObs[0].label}${plan.goneObs.length > 1 ? '…' : ''}`} checked={goneObs} onChange={setGoneObs} />}
        {plan.before.length > 0 && <Toggle label={`Bring over ${plan.before.length} reading${plan.before.length === 1 ? '' : 's'} from before this certificate was started`} checked={before} onChange={setBefore} />}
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
            <p className="small muted">Ticked boxes take what the job says. Ones you changed on the certificate yourself start unticked, and stay as they are unless you tick them.</p>
            {plan.diffs.map((ch, i) => (
              <label key={i} className="cx-change">
                <input type="checkbox" checked={take.has(i)} onChange={() => flip(i)} />
                <span>
                  {ch.label}
                  <br />
                  <span className="cx-old">{ch.from}</span> → <span className="cx-new">{ch.to || 'nothing: it is not in the job now'}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        {onExpected && (
          <button type="button" className="cx-word-btn small" style={{ alignSelf: 'flex-start', textAlign: 'left' }} onClick={onExpected}>
            Or start with the expected figures, worked out from the cables
          </button>
        )}
      </div>
    </Modal>
  )
}
