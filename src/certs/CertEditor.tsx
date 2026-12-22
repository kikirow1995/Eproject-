// One certificate: written, checked, issued and — once issued — read. An
// issued certificate is a locked document; a change to it is an amendment,
// which is a certificate of its own with the next revision letter.

import { ArrowLeft, ArrowUpRight, ChevronDown, ChevronRight, ClipboardCheck, Copy, DatabaseZap, FileDown, Lock, PenLine, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { uid } from '../model/ops'
import { readOnly, useProject, useStore } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { confirmDialog, fmtDate, useIsPhone } from '../ui/kit'
import { CheckModal, PullModal, ScopeModal } from './CertDialogs'
import { NewFrom } from './NewCert'
import { downloadPdf } from './actions'
import './certs.css'
import { checkCertificate, type CheckRow } from './check'
import { coverSummary, takesCircuits } from './covers'
import { nextDue } from './due'
import { Checklist, FieldInput, Fields, Observations, Signatures, type Data, type SetFn } from './EditorParts'
import { FORM } from './forms'
import { amendCert, amendmentOf, issueCert, issuer } from './life'
import { certNo, duplicateNumbers, isDuplicate, nextNumber, revLabel } from './numbering'
import { gapsIn } from './quick'
import { isStale, statusChip, statusLabel } from './register'
import { SchedGrid, type GoTo } from './SchedGrid'
import { BOARD_FIELDS, boards, CIRCUIT_COLS, FIRST_RESULT, rows, sectionProgress, str, tblKey, WIRING_CODES, type BoardSched, type FormDef } from './schema'

// ───────── Schedules of circuit details and test results ─────────

function Boards({ data, set, locked, goto, onPull }: { data: Data; set: SetFn; locked: boolean; goto?: GoTo; onPull: () => void }) {
  const list = boards(data)
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const phone = useIsPhone()
  // a job with many boards opens on the first, not on every circuit of all of them
  const isOpen = (b: BoardSched, i: number) => shown[b.id] ?? (list.length <= 2 || i === 0)
  const upd = (i: number, fn: (b: BoardSched) => BoardSched, key?: string) => set((d) => void (d.boards = boards(d).map((b, n) => (n === i ? fn(b) : b))), key)
  const target = goto ? Number(/^b(\d+)/.exec(goto.mark)?.[1] ?? -1) : -1
  const toBox = !!goto && goto.row < 0
  useEffect(() => {
    const b = list[target]
    if (b) setShown((s) => ({ ...s, [b.id]: true, ...(toBox ? { [`f${b.id}`]: true } : {}) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goto?.n])
  return (
    <div className="col gap12">
      <div className="row wrap cx-edit" style={{ gap: 6 }}>
        <button type="button" className="btn sm" onClick={onPull}>
          <DatabaseZap size={14} /> Pull from the project
        </button>
        <button type="button" className="btn sm" onClick={() => set((d) => void (d.boards = [...boards(d), { id: uid(), f: { name: `DB${boards(d).length + 1}` }, circuits: [] }]))}>
          <Plus size={14} /> Add a board
        </button>
      </div>
      {list.map((b, i) => {
        const open = isOpen(b, i)
        const details = shown[`f${b.id}`] ?? !phone
        const gaps = b.circuits.reduce((n, r) => n + (gapsIn(r) ? 1 : 0), 0)
        return (
          <div key={b.id} className="card col gap12">
            <div className="cx-rowhead" role="button" tabIndex={0} aria-expanded={open} onClick={() => setShown((s) => ({ ...s, [b.id]: !open }))} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && setShown((s) => ({ ...s, [b.id]: !open }))}>
              {open ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
              <h3 className="grow ellipsis">{b.f.name || 'Distribution board'}</h3>
              <span className="tiny muted" style={{ whiteSpace: 'nowrap' }}>
                {b.circuits.length} circuit{b.circuits.length === 1 ? '' : 's'}
              </span>
              {!locked && gaps > 0 && <span className="cx-gap">{gaps} with gaps</span>}
              <button
                type="button"
                className="icon-btn sm cx-edit"
                aria-label={`Remove the schedule for ${b.f.name || 'this board'}`}
                title="Take this board off the certificate"
                onClick={async (e) => {
                  e.stopPropagation()
                  if (!b.circuits.length || (await confirmDialog('Take this board off the certificate?', `${b.f.name || 'The board'} and its ${b.circuits.length} circuit${b.circuits.length === 1 ? '' : 's'} come off this certificate. The project itself is not changed.`, 'Take it off'))) set((d) => void (d.boards = boards(d).filter((x) => x.id !== b.id)))
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
            {open && (
              <>
                {phone && (
                  <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setShown((s) => ({ ...s, [`f${b.id}`]: !details }))}>
                    {details ? 'Hide the board’s details' : 'The board’s details'}
                  </button>
                )}
                {details && (
                  <fieldset className="cx-lock cert-fields" disabled={locked}>
                    {BOARD_FIELDS.map((f) => (
                      <div key={f.id} className={f.w ? `w${f.w}` : ''}>
                        <FieldInput f={f} mark={`b${i}:${f.id}`} value={b.f[f.id]} onChange={(v) => upd(i, (x) => ({ ...x, f: { ...x.f, [f.id]: str(v) } }), `b${i}${f.id}`)} />
                      </div>
                    ))}
                  </fieldset>
                )}
                <SchedGrid columns={CIRCUIT_COLS} rows={b.circuits} addLabel="Add circuit" mark={`b${i}`} split={FIRST_RESULT} gaps={gapsIn} locked={locked} goto={goto} onChange={(r, key) => upd(i, (x) => ({ ...x, circuits: r }), key && `bc${i}${key}`)} />
              </>
            )}
          </div>
        )
      })}
      {list.length === 0 && <div className="muted small">No schedules yet. Pull them from the project to fill in every circuit, its protective device, cable and the readings you have recorded.</div>}
      <div className="tiny faint">{WIRING_CODES}</div>
    </div>
  )
}

// ───────── The editor ─────────

/** Bring a box into view and mark it for a moment. */
function flash(mark: string, section: string) {
  const root = document.querySelector('.cert-main')
  const box = root?.querySelector<HTMLElement>(`[data-f="${CSS.escape(mark)}"]`)
  const el = box ?? document.getElementById(`sec-${section}`)
  if (!el) return
  el.scrollIntoView({ block: box ? 'center' : 'start' })
  el.classList.remove('cx-flash')
  // read, so that the browser starts the animation afresh
  void el.offsetWidth
  el.classList.add('cx-flash')
  window.setTimeout(() => el.classList.remove('cx-flash'), 1700)
  const input = box?.matches('input,select,textarea,button') ? box : box?.querySelector<HTMLElement>('input,select,textarea')
  input?.focus({ preventScroll: true })
}

export function CertEditor({ id }: { id: ID }) {
  const p = useProject()
  const cert = p.certificates.find((c) => c.id === id)
  const form = cert ? FORM[cert.formId] : undefined
  if (!cert || !form) return null
  // a certificate of its own: what was open and half-chosen on the last one does not follow
  return <Editor key={id} cert={cert} form={form} />
}

function Editor({ cert, form }: { cert: Certificate; form: FormDef }) {
  const p = useProject()
  const id = cert.id
  const settings = useStore((x) => x.settings)
  const viewer = useStore((s) => readOnly(s))
  const { mutate, setUi, toast } = useStore.getState()
  const phone = useIsPhone()
  const [sheet, setSheet] = useState<'check' | 'pull' | 'scope' | 'from' | null>(null)
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [goto, setGoto] = useState<GoTo>()
  const count = useRef(0)
  const data = cert.data
  const issued = cert.status === 'issued'
  const locked = issued || viewer

  const setCert = (fn: (c: Certificate) => void, key?: string) =>
    mutate(
      (d) => {
        const c = d.certificates.find((x) => x.id === id)
        // an issued certificate does not change, whatever asks it to
        if (!c || c.status === 'issued') return
        fn(c)
        c.updated = new Date().toISOString()
      },
      key ? `cert${id}${key}` : undefined,
    )
  const set: SetFn = (fn, key) => setCert((c) => fn(c.data), key)

  const hasObs = form.sections.some((s) => s.kind === 'observations')
  const sched = form.sections.find((s) => s.kind === 'checklist' && s.outcomes.includes('C1'))
  const assessment = form.assess?.(data)
  const co = issuer(cert, p, settings)
  const older = cert.replaces ? p.certificates.find((c) => c.id === cert.replaces) : undefined
  const newer = cert.replacedBy ? p.certificates.find((c) => c.id === cert.replacedBy) : undefined
  const amendment = issued ? amendmentOf(p, id) : undefined
  const dup = isDuplicate(cert, useMemo(() => duplicateNumbers(p.certificates), [p.certificates]))
  const stale = !locked && isStale(p, cert)
  const due = nextDue(cert)
  // once a check has been asked for, the list of sections keeps count of what is left in each
  const left = useMemo(() => {
    const m = new Map<string, { n: number; bad: boolean }>()
    if (checked && !locked)
      for (const r of checkCertificate(form, cert, p)) {
        const x = m.get(r.section) ?? { n: 0, bad: false }
        m.set(r.section, { n: x.n + 1, bad: x.bad || r.level === 'error' })
      }
    return m
  }, [checked, locked, form, cert, p])

  const jump = (sid: string) => document.getElementById(`sec-${sid}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const open = (cid: ID) => setUi({ certId: cid })

  const go = (r: CheckRow) => {
    setSheet(null)
    if (r.pull) {
      setSheet('pull')
      return
    }
    const f = r.field ?? ''
    if (f === 'number') {
      const el = document.querySelector<HTMLElement>('[data-f="number"] input')
      el?.scrollIntoView({ block: 'center' })
      el?.focus()
      return
    }
    // a box on a schedule: its board, and on a phone its row, have to be opened first
    const cell = /^(b\d+):r(\d+):(.+)$/.exec(f)
    const box = /^(b\d+):(.+)$/.exec(f)
    if (cell) setGoto({ mark: cell[1], row: Number(cell[2]), col: cell[3], n: ++count.current })
    else if (box) setGoto({ mark: box[1], row: -1, col: '', n: ++count.current })
    window.setTimeout(() => flash(f, r.section), cell || box ? 140 : 30)
  }

  const pdf = async () => {
    setBusy(true)
    await downloadPdf(cert)
    setBusy(false)
  }
  const issue = (accepted: string[]) => {
    const s = useStore.getState().settings
    mutate((d) => issueCert(d, id, s, form, accepted))
    setSheet(null)
    toast(`${certNo(cert)} is issued and locked`)
    document.querySelector('.cert-main')?.scrollTo({ top: 0 })
  }
  const amend = () => {
    let next: Certificate | undefined
    mutate((d) => {
      const c = amendCert(d, id)
      // out of the change before it is used: what is made inside one belongs to it
      if (c) next = { ...c }
    })
    const to = next ?? amendment
    if (to) open(to.id)
  }
  const remove = async () => {
    const text = issued ? `${certNo(cert)} has been issued. Deleting it takes the only copy kept in this project. You can undo this.` : `${certNo(cert)} will be removed from this project. You can undo this.`
    if (!(await confirmDialog('Delete this certificate?', text))) return
    setUi({ certId: undefined })
    mutate((d) => {
      d.certificates = d.certificates.filter((c) => c.id !== id)
      for (const c of d.certificates) if (c.replacedBy === id) delete c.replacedBy
    })
    useStore.getState().toastUndo(`${certNo(cert)} deleted`)
  }

  const numberBox = (
    <div className="field" data-f="number" style={{ marginBottom: phone ? 0 : 10 }}>
      <label>Certificate number</label>
      {locked || cert.rev ? (
        <div className="bold" style={{ padding: '6px 0' }}>
          {certNo(cert)}
        </div>
      ) : (
        <input className="input" value={cert.number} aria-label="Certificate number" onChange={(e) => setCert((c) => void (c.number = e.target.value), 'num')} />
      )}
      {dup && !locked && (
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const s = useStore.getState()
            const n = nextNumber(form.prefix, p.certificates, s.settings.certSeq)
            setCert((c) => void (c.number = n.number))
            s.setSettings((x) => void (x.certSeq = n.n + 1))
          }}
        >
          Already in use. Take the next free number
        </button>
      )}
    </div>
  )

  return (
    <>
      <div className="topbar cx-top">
        <button className="icon-btn" onClick={() => setUi({ certId: undefined })} aria-label="Back to certificates">
          <ArrowLeft size={19} />
        </button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="title ellipsis">{form.short}</div>
          <div className="tiny muted ellipsis">
            {certNo(cert)}
            {phone ? '' : ` · ${form.standard}`}
          </div>
        </div>
        {!locked && (
          <button className="btn" onClick={() => setSheet('pull')} title="Fill from the project">
            <DatabaseZap size={16} /> <span className="desk-only">Pull from project</span>
          </button>
        )}
        <button className={`btn ${locked ? 'primary' : ''}`} onClick={() => void pdf()} disabled={busy}>
          <FileDown size={16} /> {busy ? 'Working…' : 'PDF'}
        </button>
        {!locked && (
          <button
            className="btn primary"
            data-tour="cert-check"
            onClick={() => {
              setChecked(true)
              setSheet('check')
            }}
          >
            <ClipboardCheck size={16} /> {phone ? 'Issue' : 'Check and issue'}
          </button>
        )}
      </div>

      <div className="cert-layout cx-root">
        <div className="cert-nav">
          {numberBox}
          {form.sections.map((s) => {
            const pr = sectionProgress(s, data)
            const done = pr.total > 0 && pr.done >= pr.total
            const l = left.get(s.id)
            return (
              <button key={s.id} className="list-item" style={{ minHeight: 38, padding: '6px 8px' }} onClick={() => jump(s.id)}>
                <span className="dot" style={{ background: done ? 'var(--ok)' : pr.done ? 'var(--warn)' : 'var(--line-2)' }} />
                <span className="grow small" style={{ lineHeight: 1.25 }}>
                  {s.title}
                </span>
                {l ? (
                  <span className={`cx-count ${l.bad ? 'cx-bad' : ''}`} title={`${l.n} to look at`}>
                    {l.n}
                  </span>
                ) : (
                  s.kind !== 'text' &&
                  s.kind !== 'observations' &&
                  pr.total > 1 && (
                    <span className="tiny faint mono">
                      {pr.done}/{pr.total}
                    </span>
                  )
                )}
              </button>
            )
          })}
          {!viewer && (
            <>
              <div className="divider" />
              <button className="btn sm ghost danger" onClick={() => void remove()}>
                <Trash2 size={14} /> Delete certificate
              </button>
            </>
          )}
        </div>

        <div className="cert-main">
          <div className="cert-section">
            <div className="cx-head">
              {co.logo && (
                <span className="cx-logo">
                  <img src={co.logo} alt={`${co.name || 'Company'} logo`} />
                </span>
              )}
              <div className="cx-grow">
                <h1 style={{ fontSize: phone ? 17 : 20, lineHeight: 1.25 }}>{form.title}</h1>
                <div className="small muted" style={{ marginTop: 4 }}>
                  {co.name ? `${co.name} · ` : ''}
                  {form.standard}
                </div>
                <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                  <span className={`chip ${statusChip(cert)}`}>{statusLabel(cert)}</span>
                  {assessment && assessment.level !== 'none' && <span className={`chip ${assessment.level === 'ok' ? 'ok' : assessment.level === 'bad' ? 'bad' : 'warn'}`}>{assessment.label}</span>}
                  {due && <span className="chip">Next due {fmtDate(due)}</span>}
                  {!issued && <span className="tiny muted">started {fmtDate(cert.created)}</span>}
                </div>
              </div>
            </div>

            {takesCircuits(form.id) && (p.circuits.length > 0 || cert.covers) && (
              <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                <span className="small cx-grow">
                  <span className="muted">Covers: </span>
                  {coverSummary(p, cert)}
                </span>
                {!locked && (
                  <button type="button" className="btn sm" onClick={() => setSheet('scope')}>
                    Change
                  </button>
                )}
              </div>
            )}

            {issued && !newer && (
              <div className="cx-banner cx-ok">
                <Lock size={17} />
                <div className="cx-grow">
                  <b>Issued {fmtDate(cert.issued)}</b>
                  {cert.rev && cert.firstIssued ? `, first issued ${fmtDate(cert.firstIssued)}` : ''}.{viewer ? '' : ' It is locked, and keeps your company details as they were that day. To change it, amend it: the amendment gets the next revision letter and is signed again.'}
                </div>
                {!viewer && (
                  <button type="button" className="btn sm" onClick={amend}>
                    <PenLine size={14} /> {amendment ? `Go on with Rev ${revLabel(amendment.rev)}` : 'Amend'}
                  </button>
                )}
              </div>
            )}
            {newer && (
              <div className="cx-banner cx-warn">
                <RefreshCw size={17} />
                <div className="cx-grow">
                  <b>Superseded.</b> {certNo(newer)} took its place on {fmtDate(newer.issued)}.
                </div>
                <button type="button" className="btn sm" onClick={() => open(newer.id)}>
                  Open {certNo(newer)} <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {older && (
              <div className="cx-banner">
                <div className="cx-grow">
                  {issued ? 'Replaces' : 'Amends'} <b>{certNo(older)}</b>, issued {fmtDate(older.issued)}.{issued ? '' : ' That one stands until this is issued.'}
                </div>
                <button type="button" className="btn sm" onClick={() => open(older.id)}>
                  Open it <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {stale && (
              <div className="cx-banner cx-warn">
                <DatabaseZap size={17} />
                <div className="cx-grow">
                  <b>The project has moved on.</b> Circuits or readings have changed since this was last filled from it.
                </div>
                <button type="button" className="btn sm" onClick={() => setSheet('pull')}>
                  See what is new
                </button>
              </div>
            )}

            {phone && !cert.rev && !locked && <div style={{ marginTop: 12 }}>{numberBox}</div>}
            {!viewer && (
              <div className="cx-actions">
                {!issued && (
                  <label className="row small" style={{ gap: 8 }}>
                    <span className="muted">Mark it</span>
                    <select className="input" style={{ width: 'auto', height: 34 }} value={cert.status} aria-label="Status" onChange={(e) => setCert((c) => void (c.status = e.target.value as Certificate['status']))}>
                      <option value="draft">Draft</option>
                      <option value="complete">Complete</option>
                    </select>
                  </label>
                )}
                <button type="button" className="btn sm" onClick={() => setSheet('from')}>
                  <Copy size={14} /> New one from this
                </button>
              </div>
            )}
          </div>

          {phone && (
            <select className="input cx-jump" value="" onChange={(e) => jump(e.target.value)} aria-label="Jump to section">
              <option value="">Jump to a section…</option>
              {form.sections.map((s) => {
                const l = left.get(s.id)
                return (
                  <option key={s.id} value={s.id}>
                    {s.title}
                    {l ? ` (${l.n} to look at)` : ''}
                  </option>
                )
              })}
            </select>
          )}

          {form.sections.map((s) => (
            <section key={s.id} id={`sec-${s.id}`} className="cert-section card">
              <header>
                <h2>{s.title}</h2>
              </header>
              {'note' in s && s.note && (
                <p className="small muted" style={{ marginBottom: 10 }}>
                  {s.note}
                </p>
              )}
              {/* boards and rows still open and close on a locked certificate, so those are locked box by box */}
              {s.kind === 'boards' || s.kind === 'table' ? (
                <div className={locked ? 'cx-shut' : undefined}>
                  {s.kind === 'boards' ? (
                    <Boards data={data} set={set} locked={locked} goto={goto} onPull={() => setSheet('pull')} />
                  ) : (
                    <SchedGrid columns={s.columns} rows={rows(data, s.id)} addLabel={s.addLabel} mark={`t-${s.id}`} locked={locked} onChange={(r, key) => set((d) => void (d[tblKey(s.id)] = r), key && `tbl${s.id}${key}`)} />
                  )}
                </div>
              ) : (
                <fieldset className="cx-lock" disabled={locked}>
                  {s.kind === 'fields' && <Fields fields={s.fields} data={data} set={set} formId={form.id} />}
                  {s.kind === 'fields' && s.id === 'summary' && assessment && (
                    <div className={`issue ${assessment.level === 'ok' || assessment.level === 'none' ? 'info' : assessment.level === 'bad' ? 'fail' : 'warn'} cx-edit`} style={{ marginTop: 10, alignItems: 'center' }}>
                      <div className="grow">
                        <b>From what is recorded: {assessment.label}.</b> {assessment.text}
                      </div>
                      {(assessment.level === 'ok' || assessment.level === 'bad') && data.overall !== assessment.label && (
                        <button type="button" className="btn sm" onClick={() => set((d) => void (d.overall = assessment.label))}>
                          Use
                        </button>
                      )}
                    </div>
                  )}
                  {s.kind === 'checklist' && <Checklist sec={s} data={data} set={set} hasObs={hasObs} />}
                  {s.kind === 'observations' && <Observations data={data} set={set} schedId={sched?.id} />}
                  {s.kind === 'signatures' && <Signatures sec={s} data={data} set={set} locked={locked} company={co.name} />}
                  {s.kind === 'text' && (
                    <div className="col small muted">
                      {s.body.map((b, i) => (
                        <p key={i}>{b}</p>
                      ))}
                    </div>
                  )}
                </fieldset>
              )}
            </section>
          ))}

          {!locked && (
            <div className="cert-section row wrap" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  setChecked(true)
                  setSheet('check')
                }}
              >
                <ClipboardCheck size={16} /> Check and issue
              </button>
              {phone && (
                <button className="btn ghost danger" onClick={() => void remove()}>
                  <Trash2 size={15} /> Delete certificate
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {sheet === 'check' && <CheckModal cert={cert} form={form} setCert={setCert} onGo={go} onIssue={issue} onClose={() => setSheet(null)} />}
      {sheet === 'pull' && <PullModal cert={cert} form={form} setCert={setCert} onClose={() => setSheet(null)} />}
      {sheet === 'scope' && <ScopeModal cert={cert} form={form} setCert={setCert} onClose={() => setSheet(null)} onPull={() => setSheet('pull')} />}
      {sheet === 'from' && <NewFrom src={cert} onClose={() => setSheet(null)} />}
    </>
  )
}
