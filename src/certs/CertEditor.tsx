// One certificate: written, checked, issued and — once issued — read. An
// issued certificate is a locked document; a change to it is an amendment,
// which is a certificate of its own with the next revision letter.

import { ArrowLeft, ArrowLeftRight, ArrowUpRight, ChevronDown, ChevronRight, ClipboardCheck, Copy, DatabaseZap, Download, Eraser, FileDown, FolderInput, LayoutTemplate, ListChecks, ListPlus, Lock, PenLine, Plus, RefreshCw, Repeat2, Send, Trash2, Wrench } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { uid } from '../model/ops'
import { settingsOn } from '../model/company'
import { readOnly, useProject, useStore } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { canSend } from '../platform/send'
import { confirmDialog, fmtDate, PHONE, useIsPhone, useScreen } from '../ui/kit'
import { Logo } from '../ui/Company'
import { CheckModal, PullModal, ScopeModal } from './CertDialogs'
import { NewFrom } from './NewCert'
import { amend, deleteCertificate, lookAtPdf, startRemedial } from './actions'
import { ChangeForm, MoveCert } from './ChangeForm'
import { said } from './said'
import './certs.css'
import AcrossSheet from './AcrossSheet'
import { checkCertificate, measuredAll, type CheckRow } from './check'
import { coverSummary, takesCircuits } from './covers'
import { Boxes } from './DetailBoxes'
import { Area, Checklist, FieldInput, Fields, Observations, Signatures, type Data, type SetFn } from './EditorParts'
import { FileCert } from './FileCert'
import { FORM } from './forms'
import { IssuedModal } from './Issued'
import { amendmentOf, changesIn, issueCert, issuer } from './life'
import { startAfresh, type PullOpts } from './merge'
import { saveCertificate } from './bring'
import { certNo, duplicateNumbers, isDuplicate, nextNumber, revLabel } from './numbering'
import { CompanyBlock } from './CompanyBlock'
import { followCert } from './jobs'
import { gapsIn, workedOut } from './quick'
import { followedBy, isStale, mayNotify, remedialsFor, statusChip, statusLabel, stillDue, toNotify, unsettled } from './register'
import { SchedGrid, type GoTo } from './SchedGrid'
import { blank, BOARD_FIELDS, BOARD_RESULTS, boards, CIRCUIT_COLS, expectedIn, FIRST_RESULT, observations, RESULT_COLS, rows, sectionProgress, str, tblKey, WIRING_CODES, type BoardSched, type FormDef } from './schema'
import { SaveTemplate, UseTemplate } from './TemplateSheets'
import { UsualSheet } from './UsualSheet'
import { UndoRedo } from '../ui/Undo'

/** A phone, whichever way it is held: the list of the parts beside the form gives its room to the form there, and there is a box to choose one from instead. The same words are in styles.css, by .cert-layout. */
const TIGHT = `${PHONE}, (max-height: 520px) and (max-width: 1000px)`

// ───────── Schedules of circuit details and test results ─────────

const PLAIN_COLS = CIRCUIT_COLS.slice(0, FIRST_RESULT)
const PLAIN_FIELDS = BOARD_FIELDS.filter((f) => !BOARD_RESULTS.has(f.id))

export function Boards({ data, set, locked, goto, onPull, onAcross, onAfresh, found, bare }: { /** A template: what the boards and circuits are, with nowhere for readings. */ bare?: boolean; data: Data; set: SetFn; locked: boolean; goto?: GoTo; /** Left out where the job has no circuits of its own. */ onPull?: () => void; onAcross?: () => void; onAfresh?: () => void; found: boolean }) {
  const list = boards(data)
  const [usual, setUsual] = useState(false)
  const readings = list.some((b) => b.circuits.some((r) => CIRCUIT_COLS.some((c) => c.id !== 'remarks' && RESULT_COLS.has(c.id) && !blank(r[c.id]) && r[c.id] !== 'N/A')))
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const tight = useScreen(TIGHT)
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
        {onPull && (
          <button type="button" className="btn sm" onClick={onPull}>
            <DatabaseZap size={14} /> Pull from the job
          </button>
        )}
        {onAcross && (
          <button type="button" className="btn sm" onClick={onAcross} data-tour="cert-across" title="Expected figures or test results onto this certificate, or its results back to the job">
            <ArrowLeftRight size={14} /> Carry readings across
          </button>
        )}
        <button type="button" className="btn sm" onClick={() => set((d) => void (d.boards = [...boards(d), { id: uid(), f: { name: `DB${boards(d).length + 1}` }, circuits: [] }]))}>
          <Plus size={14} /> Add a board
        </button>
        <button type="button" className="btn sm" onClick={() => setUsual(true)}>
          <ListPlus size={14} /> Add usual circuits
        </button>
        {readings && onAfresh && (
          <button type="button" className="btn sm" onClick={onAfresh}>
            <Eraser size={14} /> Start readings afresh
          </button>
        )}
      </div>
      {usual && (
        <UsualSheet
          data={data}
          set={set}
          found={found}
          onClose={() => setUsual(false)}
          onDone={(id) => {
            setUsual(false)
            setShown((s) => ({ ...s, [id]: true }))
          }}
        />
      )}
      {list.map((b, i) => {
        const open = isOpen(b, i)
        const details = shown[`f${b.id}`] ?? !tight
        const gaps = bare ? 0 : b.circuits.reduce((n, r) => n + (gapsIn(r) ? 1 : 0), 0)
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
                  if (!b.circuits.length || (await confirmDialog('Take this board off the certificate?', `${b.f.name || 'The board'} and its ${b.circuits.length} circuit${b.circuits.length === 1 ? '' : 's'} come off this certificate. The job itself is not changed.`, 'Take it off'))) set((d) => void (d.boards = boards(d).filter((x) => x.id !== b.id)))
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
            {open && (
              <>
                {tight && (
                  <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setShown((s) => ({ ...s, [`f${b.id}`]: !details }))}>
                    {details ? 'Hide the board’s details' : 'The board’s details'}
                  </button>
                )}
                {details && (
                  <Boxes locked={locked}>
                    {(bare ? PLAIN_FIELDS : BOARD_FIELDS).map((f) => (
                      <div key={f.id} className={f.w ? `w${f.w}` : ''}>
                        <FieldInput f={f} mark={`b${i}:${f.id}`} value={b.f[f.id]} onChange={(v) => upd(i, (x) => ({ ...x, f: { ...x.f, [f.id]: str(v) } }), `b${i}${f.id}`)} />
                      </div>
                    ))}
                  </Boxes>
                )}
                <SchedGrid columns={bare ? PLAIN_COLS : CIRCUIT_COLS} rows={b.circuits} addLabel="Add circuit" mark={`b${i}`} split={bare ? undefined : FIRST_RESULT} gaps={bare ? undefined : gapsIn} work={bare ? undefined : (r, col) => workedOut(r, col, b.f)} locked={locked} goto={goto} onChange={(r, key) => upd(i, (x) => ({ ...x, circuits: r }), key && `bc${i}${key}`)} />
              </>
            )}
          </div>
        )
      })}
      {list.length === 0 && <div className="muted small">No schedules yet. {onPull ? 'Pull them from the job to fill in every circuit, its protective device, cable and the readings you have recorded.' : 'Add the usual circuits and change what is different, or add a board and type them in.'}</div>}
      <Carried data={data} set={set} />
      <div className="tiny faint">{WIRING_CODES}</div>
    </div>
  )
}

/** Expected figures standing in for readings, and the one press that says they were measured. */
function Carried({ data, set }: { data: Data; set: SetFn }) {
  const n = expectedIn(data).length + boards(data).reduce((t, b) => t + b.circuits.reduce((m, r) => m + expectedIn(r).length, 0), 0)
  if (!n) return null
  return (
    <div className="cx-banner cx-warn" style={{ marginTop: 0 }}>
      <div className="cx-grow">
        <b>
          {n} figure{n === 1 ? ' here is' : 's here are'} expected, not measured.
        </b>{' '}
        {n === 1 ? 'It prints' : 'They print'} with a * and a note that says so. Type over {n === 1 ? 'it' : 'each'} with what you read.
      </div>
      <button type="button" className="btn sm cx-edit" onClick={() => (set((d) => void Object.assign(d, measuredAll(d))), said('Marked as measured'))}>
        I measured {n === 1 ? 'it' : 'these'}
      </button>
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
  if (cert?.file) return <FileCert key={id} cert={cert} />
  if (!cert || !form) return null
  // a certificate of its own: what was open and half-chosen on the last one does not follow
  return <Editor key={id} cert={cert} form={form} />
}

function Editor({ cert, form }: { cert: Certificate; form: FormDef }) {
  const p = useProject()
  const id = cert.id
  const own = useStore((x) => x.settings)
  const settings = useMemo(() => settingsOn(p, own), [p, own])
  const viewer = useStore((s) => readOnly(s))
  const { mutate, setUi } = useStore.getState()
  const phone = useIsPhone()
  const tight = useScreen(TIGHT)
  const [sheet, setSheet] = useState<'form' | 'move' | 'check' | 'pull' | 'scope' | 'from' | 'issued' | 'send' | 'across' | 'template' | 'keep' | null>(null)
  const [pull, setPull] = useState<PullOpts>()
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [goto, setGoto] = useState<GoTo>()
  const count = useRef(0)
  const data = cert.data
  const issued = cert.status === 'issued'
  const locked = issued || viewer
  const share = canSend()
  // with nothing drawn there is nothing to fill it in from
  const build = !p.only || p.circuits.length > 0

  const setCert = (fn: (c: Certificate) => void, key?: string) =>
    mutate(
      (d) => {
        const c = d.certificates.find((x) => x.id === id)
        // an issued certificate does not change, whatever asks it to
        if (!c || c.status === 'issued') return
        const before = p.only ? { ...c.data } : undefined
        fn(c)
        // with nothing drawn, who and where the job is comes from here
        if (before) followCert(d, before, c)
        c.updated = new Date().toISOString()
      },
      key ? `cert${id}${key}` : undefined,
    )
  const set: SetFn = (fn, key) => setCert((c) => fn(c.data), key)

  const hasObs = form.sections.some((s) => s.kind === 'observations')
  const assessment = form.assess?.(data)
  const co = issuer(cert, p, settings)
  const older = cert.replaces ? p.certificates.find((c) => c.id === cert.replaces) : undefined
  const newer = cert.replacedBy ? p.certificates.find((c) => c.id === cert.replacedBy) : undefined
  const amendment = issued ? amendmentOf(p, id) : undefined
  const dup = isDuplicate(cert, useMemo(() => duplicateNumbers(p.certificates), [p.certificates]))
  const stale = !locked && isStale(p, cert)
  const due = stillDue(p, cert)
  const later = issued ? followedBy(p, cert) : undefined
  const about = cert.about ? p.certificates.find((c) => c.id === cert.about) : undefined
  const remedials = form.id === 'eicr' ? remedialsFor(p, cert) : []
  const changes = useMemo(() => (cert.rev ? changesIn(p, cert, form) : []), [p, cert, form])
  // once a check has been asked for, the list of sections keeps count of what is left in each
  const left = useMemo(() => {
    const m = new Map<string, { n: number; bad: boolean }>()
    if (checked && !locked)
      for (const r of checkCertificate(form, cert, p, undefined, settings.company)) {
        const x = m.get(r.section) ?? { n: 0, bad: false }
        m.set(r.section, { n: x.n + 1, bad: x.bad || r.level === 'error' })
      }
    return m
  }, [checked, locked, form, cert, p, settings.company])

  const openPull = (opts?: PullOpts) => {
    setPull(opts)
    setSheet('pull')
  }
  const jump = (sid: string) => {
    const el = document.getElementById(`sec-${sid}`)
    // a slide is only worth watching over a short way
    el?.scrollIntoView({ behavior: Math.abs(el.getBoundingClientRect().top) > window.innerHeight * 2 ? 'auto' : 'smooth', block: 'start' })
  }
  const open = (cid: ID) => setUi({ certId: cid })

  const go = (r: CheckRow) => {
    setSheet(null)
    if (r.pull) return openPull()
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
    await lookAtPdf(cert)
    setBusy(false)
  }
  const issue = (accepted: string[]) => {
    const s = settingsOn(p, useStore.getState().settings)
    mutate((d) => issueCert(d, id, s, form, accepted))
    setSheet('issued')
    document.querySelector('.cert-main')?.scrollTo({ top: 0 })
  }
  const remove = () => deleteCertificate(cert)
  const afresh = async () => {
    if (await confirmDialog('Start the readings afresh?', 'Every reading and result on the schedules is taken off, with Ze, Ipf and the main switch time, ready to test again. Circuits, devices and cables stay, and so do the readings kept in the job. You can undo this.', 'Take them off')) {
      setCert((c) => startAfresh(c, form, p, settings))
      said('Readings taken off')
    }
  }

  const numberBox = (
    <div className="field" data-f="number" style={{ marginBottom: tight ? 0 : 10 }}>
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

  // the parts gone back to again and again on site, wherever the form puts them
  const found = observations(data).length
  const shortcuts = (
    [
      ['observations', `Observations${found ? ` (${found})` : ''}`],
      ['checklist', 'Inspection schedule'],
      ['boards', 'Test results'],
      ['signatures', 'Sign'],
    ] as const
  ).flatMap(([kind, label]) => form.sections.filter((x) => x.kind === kind).map((x) => ({ id: x.id, label })))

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
        {!locked && <UndoRedo />}
        {!locked && build && (
          <button className="btn" onClick={() => openPull()} title="Fill from the job" aria-label="Pull from job">
            <DatabaseZap size={16} /> <span className="desk-only">Pull from job</span>
          </button>
        )}
        <button className={`btn ${viewer ? 'primary' : ''}`} onClick={() => void pdf()} disabled={busy}>
          <FileDown size={16} /> {busy ? 'Working…' : 'PDF'}
        </button>
        {issued && !viewer && (
          <button className="btn primary" onClick={() => setSheet('send')}>
            {share ? <Send size={16} /> : <ListChecks size={16} />} {share ? 'Send' : 'What next'}
          </button>
        )}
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
        {!tight && (
          <div className="cert-nav">
            {numberBox}
            <button className="list-item" style={{ minHeight: 38, padding: '6px 8px' }} onClick={() => jump('company')}>
              <span className="dot" style={{ background: co.name.trim() && co.address.trim() && co.registration.trim() ? 'var(--ok)' : 'var(--line-2)' }} />
              <span className="grow small" style={{ lineHeight: 1.25 }}>
                Company details
              </span>
            </button>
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
        )}

        <div className="cert-main">
          <div className="cert-section">
            <div className="cx-head">
              {co.logo && <Logo src={co.logo} name={co.name} />}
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
                {!locked && !cert.rev && (
                  <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                    <button type="button" className="btn sm" onClick={() => setSheet('form')} data-tour="cert-form">
                      <Repeat2 size={14} /> Wrong form? Change it
                    </button>
                    <button type="button" className="btn sm" onClick={() => setSheet('move')}>
                      <FolderInput size={14} /> Wrong job?
                    </button>
                    <button type="button" className="btn sm ghost danger" onClick={() => void remove()}>
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                )}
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
                  <button type="button" className="btn sm" onClick={() => amend(id)}>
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
            {!!cert.rev && (
              <div className="col gap8" style={{ marginTop: 10 }}>
                {locked ? (
                  cert.reason && (
                    <div className="small">
                      <span className="muted">Reason for this revision: </span>
                      {cert.reason}
                    </div>
                  )
                ) : (
                  <div className="field" data-f="rev-reason">
                    <label>Reason for this amendment</label>
                    <Area value={cert.reason ?? ''} rows={2} placeholder="e.g. Circuit 4 retested after the cooker switch was replaced" onChange={(v) => setCert((c) => void (c.reason = v), 'reason')} />
                    <span className="tiny faint">Printed under the revision letter, with the list of what has changed.</span>
                  </div>
                )}
                {(changes.length > 0 || !issued) && (
                  <details className="small">
                    <summary className="cx-sum">{changes.length ? `${changes.length} change${changes.length === 1 ? '' : 's'} from ${older ? certNo(older) : 'the one before'}` : 'Nothing has been changed yet'}</summary>
                    <ul className="cx-changes">
                      {changes.map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
            {later && (
              <div className="cx-banner">
                <div className="cx-grow">
                  <b>{certNo(later)}</b>, issued {fmtDate(later.issued)}, has since covered the same ground, so this one no longer sets a date.
                </div>
                <button type="button" className="btn sm" onClick={() => open(later.id)}>
                  Open it <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {about && (
              <div className="cx-banner">
                <div className="cx-grow">
                  Follows <b>{certNo(about)}</b>, issued {fmtDate(about.issued)}.
                </div>
                <button type="button" className="btn sm" onClick={() => open(about.id)}>
                  Open it <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {remedials
              .filter((c) => c.status === 'issued')
              .map((c) => (
                <div key={c.id} className="cx-banner cx-ok">
                  <Wrench size={17} />
                  <div className="cx-grow">
                    <b>{certNo(c)}</b> confirms remedial work, issued {fmtDate(c.issued)}.
                  </div>
                  <button type="button" className="btn sm" onClick={() => open(c.id)}>
                    Open it <ArrowUpRight size={14} />
                  </button>
                </div>
              ))}
            {!viewer && unsettled(p, cert) && (
              <div className="cx-banner cx-warn">
                <Wrench size={17} />
                <div className="cx-grow">
                  <b>No remedial work is confirmed yet.</b> List what has been put right, and give the client a confirmation to keep with this report.
                </div>
                <button type="button" className="btn sm" onClick={() => startRemedial(cert)}>
                  {remedials.some((c) => c.status !== 'issued') ? 'Go on with it' : 'Start remedial work'}
                </button>
              </div>
            )}
            {!viewer && issued && !newer && mayNotify(form.id) && (
              <div className={`cx-banner ${toNotify(cert) ? 'cx-warn' : ''}`}>
                <div className="cx-grow">{toNotify(cert) ? <b>Building control has not been notified yet.</b> : cert.notice?.sent ? `Building control notified ${fmtDate(cert.notice.sent)}${cert.notice.ref ? `, reference ${cert.notice.ref}` : ''}.` : 'Does this work have to be notified to building control?'}</div>
                <button type="button" className="btn sm" onClick={() => setSheet('send')}>
                  {cert.notice?.needed ? 'Notification' : 'Keep track of it'}
                </button>
              </div>
            )}
            {stale && (
              <div className="cx-banner cx-warn">
                <DatabaseZap size={17} />
                <div className="cx-grow">
                  <b>The job has moved on.</b> Something this draws on has changed since it was last filled from the job.
                </div>
                <button type="button" className="btn sm" onClick={() => openPull()}>
                  See what is new
                </button>
              </div>
            )}

            {tight && !cert.rev && !locked && <div style={{ marginTop: 12 }}>{numberBox}</div>}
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
                {!issued && settings.templates?.some((t) => t.formId === form.id) && (
                  <button type="button" className="btn sm" onClick={() => setSheet('template')} data-tour="cert-use-template">
                    <LayoutTemplate size={14} /> Use a template
                  </button>
                )}
                <button type="button" className="btn sm" onClick={() => setSheet('keep')} data-tour="cert-save-template">
                  <LayoutTemplate size={14} /> Save as a template
                </button>
                <button type="button" className="btn sm" title="A file to keep, or for somebody else to import into EProject and carry on with. To send it to a client, send the PDF" onClick={() => void saveCertificate(cert)}>
                  <Download size={14} /> Save as a file
                </button>
              </div>
            )}
            {form.sections.some((x) => x.kind === 'boards') && (
              <nav className="cx-chips" style={{ marginTop: 12 }} aria-label="Go straight to">
                {shortcuts.map((x) => (
                  <button key={x.id} type="button" className="cx-chip" onClick={() => jump(x.id)}>
                    {x.label}
                  </button>
                ))}
              </nav>
            )}
          </div>

          {tight && (
            <select className="input cx-jump" value="" onChange={(e) => jump(e.target.value)} aria-label="Jump to section">
              <option value="">Jump to a section…</option>
              <option value="company">Company details</option>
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

          <CompanyBlock co={co} locked={locked} viewer={viewer} />
          {form.sections.map((s) => (
            <section key={s.id} id={`sec-${s.id}`} className="cert-section card">
              <header>
                <h2>{s.title}</h2>
              </header>
              {(s.note || (s.screenNote && !locked)) && (
                <p className="small muted" style={{ marginBottom: 10 }}>
                  {[s.note, !locked && s.screenNote].filter(Boolean).join(' ')}
                </p>
              )}
              {/* boards and rows still open and close on a locked certificate, so those are locked box by box */}
              {s.kind === 'boards' || s.kind === 'table' ? (
                <div className={locked ? 'cx-shut' : undefined}>
                  {s.kind === 'boards' ? (
                    <Boards data={data} set={set} locked={locked} goto={goto} onPull={build ? () => openPull() : undefined} onAcross={locked || !p.circuits.length ? undefined : () => setSheet('across')} onAfresh={() => void afresh()} found={form.id === 'eicr'} />
                  ) : (
                    <SchedGrid columns={s.columns} rows={rows(data, s.id)} addLabel={s.addLabel} mark={`t-${s.id}`} locked={locked} onChange={(r, key) => set((d) => void (d[tblKey(s.id)] = r), key && `tbl${s.id}${key}`)} />
                  )}
                </div>
              ) : (
                <fieldset className="cx-lock" disabled={locked}>
                  {form.id === 'meiwc' && s.id === 'circuit' && !locked && cert.covers?.length === 1 && (
                    <div className="row wrap cx-edit" style={{ marginBottom: 10 }}>
                      <button type="button" className="btn sm" onClick={() => setSheet('across')} data-tour="cert-across">
                        <ArrowLeftRight size={14} /> Carry readings across
                      </button>
                    </div>
                  )}
                  {s.kind === 'fields' && <Fields fields={s.fields} data={data} set={set} formId={form.id} issued={issued} />}
                  {form.id === 'meiwc' && s.id === 'circuit' && <Carried data={data} set={set} />}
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
                  {s.kind === 'checklist' && <Checklist form={form} sec={s} data={data} set={set} hasObs={hasObs} locked={locked} />}
                  {s.kind === 'observations' && <Observations form={form} cert={cert} set={set} />}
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
              {tight && (
                <button className="btn ghost danger" onClick={() => void remove()}>
                  <Trash2 size={15} /> Delete certificate
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {sheet === 'check' && <CheckModal cert={cert} form={form} setCert={setCert} onGo={go} onIssue={issue} onClose={() => setSheet(null)} />}
      {sheet === 'pull' && <PullModal cert={cert} form={form} setCert={setCert} start={pull} onClose={() => setSheet(null)} />}
      {sheet === 'scope' && <ScopeModal cert={cert} form={form} setCert={setCert} onClose={() => setSheet(null)} onPull={openPull} />}
      {(sheet === 'issued' || sheet === 'send') && <IssuedModal cert={cert} p={p} fresh={sheet === 'issued'} onClose={() => setSheet(null)} />}
      {sheet === 'across' && <AcrossSheet start={{ from: { t: 'tests' }, to: { t: 'cert', id } }} onClose={() => setSheet(null)} />}
      {sheet === 'template' && <UseTemplate cert={cert} form={form} setCert={setCert} onClose={() => setSheet(null)} />}
      {sheet === 'keep' && <SaveTemplate cert={cert} form={form} onClose={() => setSheet(null)} />}
      {sheet === 'form' && <ChangeForm cert={cert} onClose={() => setSheet(null)} />}
      {sheet === 'move' && <MoveCert cert={cert} onClose={() => setSheet(null)} />}
      {sheet === 'from' && <NewFrom src={cert} onClose={() => setSheet(null)} />}
    </>
  )
}
