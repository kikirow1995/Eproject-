import { AlertTriangle, CalendarClock, Copy, FileDown, FilePlus2, FileText, LayoutTemplate, PenLine, Plus, Send, Table2, Trash2, Upload } from 'lucide-react'
import { memo, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { useTested } from '../account/tested'
import { downloadText, safeName } from '../model/actions'
import { hasWords, underHeadings, whenOf } from '../model/arrange'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { useKept } from '../platform/kept'
import { Chips, FindBox, Heads, Pick, Some, Under } from '../ui/Arrange'
import { CertIcon, JobMark, KindMark } from '../ui/Kind'
import { Empty, fmtDate, useIsPhone } from '../ui/kit'
import { useImport } from '../features/OnThisDevice'
import { amend, deleteCertificate, lookAtPdf, startCertificate } from './actions'
import { CertEditor } from './CertEditor'
import './certs.css'
import { addedSince, certBuilding } from './covers'
import { FORM, pickName, pickOf } from './forms'
import { IssuedModal } from './Issued'
import { kindAt, kindOfForm, ONE_OF } from './kinds'
import { asksFirst } from './asks'
import { certNo, duplicateNumbers } from './numbering'
import NewCertificate, { NewFrom, type Asked } from './NewCert'
import { asLast } from './picking'
import { attention, registerCsv, registerRow, statusChip, statusLabel, type RegisterRow } from './register'
import { certProgress, str } from './schema'
import { sentTo } from './sending'
import { CompanyStrip } from '../ui/Company'
import { UndoRedo } from '../ui/Undo'

type Show = 'all' | 'look' | 'old' | 'in' | Certificate['status']
type By = 'none' | 'building' | 'when' | 'type' | 'status'
type Row = RegisterRow & { look: string[]; /** How much of it is filled in, of a hundred. */ pct: number; /** It has been tested since, and the report of that is still to come. */ since?: boolean }
const STATUS = ['Draft', 'Complete', 'Issued', 'Imported', 'Superseded']

const stop = (e: MouseEvent, fn: () => void) => {
  e.stopPropagation()
  fn()
}

/** One of them. It is drawn again only when it has changed itself: a job can have a great many, and a letter in the search box, or a window over the page, changes none of them. */
const Card = memo(function Card({ r: { c, form, no, covers, outcome, due, state, look, pct, since }, viewer, onSend, onFrom }: { r: Row; viewer: boolean; onSend: (id: ID) => void; onFrom: (c: Certificate) => void }) {
  const { setUi } = useStore.getState()
  return (
    <div className={`card click col gap4 cx-card ${c.replacedBy ? 'cx-old-issue' : ''}`} role="button" tabIndex={0} onClick={() => setUi({ certId: c.id })} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && setUi({ certId: c.id })}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <CertIcon formId={c.formId} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold two-lines">{pickName(form)}</div>
          <div className="tiny muted ellipsis">{no}</div>
        </div>
        <span className={`chip ${statusChip(c)}`}>{statusLabel(c)}</span>
      </div>
      {c.status !== 'issued' && (
        <div className="progress" aria-label={`${pct}% filled in`}>
          <i style={{ width: `${pct}%` }} />
        </div>
      )}
      {covers && <div className="small two-lines">{covers}</div>}
      <div className="row wrap small muted" style={{ gap: 6 }}>
        <span>{c.file ? [c.issued && fmtDate(c.issued), c.file.by].filter(Boolean).join(' · ') || c.file.name : c.status === 'issued' ? `Issued ${fmtDate(c.issued)}` : `${pct}% filled in · edited ${fmtDate(c.updated)}`}</span>
        {outcome && <span className={`chip ${outcome.cls}`}>{outcome.label}</span>}
      </div>
      {c.sent && !viewer && (
        <div className="row small muted" style={{ gap: 6 }}>
          <Send size={14} style={{ flex: '0 0 auto' }} /> <span className="ellipsis">Sent {sentTo(c)}</span>
        </div>
      )}
      {due && c.status === 'issued' && (
        <div className="row small" style={{ gap: 6, color: state === 'overdue' ? 'var(--bad)' : state === 'soon' ? 'var(--warn)' : 'var(--muted)' }}>
          <CalendarClock size={14} style={{ flex: '0 0 auto' }} />
          <span>
            {since && 'Tested since. '}Next {state === 'overdue' ? 'was due' : 'due'} {fmtDate(due)}{since && '. The new report has not been shared with you yet'}
          </span>
        </div>
      )}
      {look
        .filter((t) => !t.startsWith('Next inspection'))
        .map((t) => (
          <div key={t} className="row small" style={{ gap: 6, color: 'var(--warn)', alignItems: 'flex-start' }}>
            <AlertTriangle size={14} style={{ flex: '0 0 auto', marginTop: 2 }} /> <span>{t}</span>
          </div>
        ))}
      <span className="grow" />
      <div className="row wrap" style={{ gap: 4, marginTop: 2 }}>
        <button className="btn sm" onClick={(e) => stop(e, () => void lookAtPdf(c))}>
          <FileDown size={14} /> PDF
        </button>
        {!viewer && c.status === 'issued' && !c.replacedBy && (
          <button className="btn sm" onClick={(e) => stop(e, () => onSend(c.id))}>
            <Send size={14} /> Send
          </button>
        )}
        {!viewer && (
          <>
            {!c.file && <button className="btn sm" title="Start a new certificate from this one" onClick={(e) => stop(e, () => onFrom(c))}>
              <Copy size={14} /> New one from this
            </button>}
            {c.status === 'issued' && !c.replacedBy && !c.file && (
              <button className="btn sm" title="It is locked. An amendment is a new revision of it that you can change" onClick={(e) => stop(e, () => amend(c.id))}>
                <PenLine size={14} /> Amend
              </button>
            )}
            <span className="grow" />
            <button
              className="icon-btn sm"
              aria-label={`Delete ${no}`}
              onClick={(e) => stop(e, () => void deleteCertificate(c))}
            >
              <Trash2 size={15} />
            </button>
          </>
        )}
      </div>
    </div>
  )
})

export function CertsTab() {
  const p = useProject()
  const ui = useUi()
  const viewer = useStore((s) => readOnly(s))
  const { setUi } = useStore.getState()
  const [q, setQ] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [adding, setAdding] = useState<Asked | null>(null)
  const [from, setFrom] = useState<Certificate | null>(null)
  const [sending, setSending] = useState<ID>()
  const templates = useStore((s) => s.settings.templates)
  const { pick, box } = useImport(p.id)
  const phone = useIsPhone()
  const [by, setBy] = useKept<By>('job-certs-by', 'none', ['none', 'building', 'when', 'type', 'status'])

  // one asked for from outside the job: straight in, unless there is something to ask first
  const { certStart } = ui
  useEffect(() => {
    // as it is now: it is only to be started once, however often this is run
    const asked = useStore.getState().ui.certStart
    if (!asked || viewer) return
    setUi({ certStart: undefined })
    // no form named: the choice of one
    if (!asked.formId) return setAdding({})
    const [form, template] = [pickOf(asked.formId), templates?.find((t) => t.id === asked.template)]
    if (!form || asksFirst(p, form.id, asked.of)) setAdding({ formId: asked.formId, template, of: asked.of })
    else startCertificate(asked.formId, { template, of: asked.of })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [certStart])

  const tested = useTested()
  // with one of them open there is no list to be seen, and what it says is not worked out at every key that is typed in that one
  const open = p.certificates.some((c) => c.id === ui.certId)
  const all = useMemo(() => {
    if (open) return []
    const dup = duplicateNumbers(p.certificates)
    return p.certificates.flatMap((c): Row[] => {
      const row = registerRow(p, c)
      if (!row) return []
      // a customer is not told that a test is late which their first page says has been done
      const next = viewer && row.due ? tested[c.id] : undefined
      return [{ ...row, ...(next && { due: next, state: 'ok' as const, since: true }), look: next ? [] : attention(p, c, undefined, dup), pct: c.status === 'issued' ? 100 : Math.round(certProgress(row.form, c) * 100) }]
    })
  }, [open, p, viewer, tested])
  const added = useMemo(() => (viewer || open ? undefined : addedSince(p)), [open, p, viewer])

  if (ui.certId && open) return <CertEditor id={ui.certId} />

  const is: Record<Show, (r: (typeof all)[number]) => boolean> = {
    all: () => true,
    look: (r) => r.look.length > 0,
    old: (r) => !!r.c.replacedBy,
    draft: (r) => r.c.status === 'draft',
    complete: (r) => r.c.status === 'complete',
    issued: (r) => r.c.status === 'issued' && !r.c.replacedBy && !r.c.file,
    in: (r) => !!r.c.file,
  }
  const list = all.filter(is[show]).filter((r) => hasWords(q, `${r.no} ${r.form.title} ${pickName(r.form)} ${r.covers} ${str(r.c.data.clientName)} ${str(r.c.data.siteAddress)} ${r.c.file?.by ?? ''}`))
  const places = p.buildings.length > 1 && all.some((r) => certBuilding(p, r.c))
  const headed = (c: Certificate) => {
    const at = certBuilding(p, c)
    return at ? { label: at.name, key: at.id, at: p.buildings.indexOf(at) } : { label: 'Not one building on its own', key: '', at: -1 }
  }
  const groups = by === 'none' || (by === 'building' && !places) || q.trim() || all.length < 5 ? undefined : underHeadings(list, (r) => (by === 'building' ? headed(r.c) : by === 'when' ? whenOf(r.c.issued || r.c.updated) : by === 'type' ? { label: pickName(r.form), at: kindAt(kindOfForm(r.c.formId)) } : { label: statusLabel(r.c), at: STATUS.indexOf(statusLabel(r.c)) }))
  const tabs = ([['all', 'All'], ['look', 'Needs attention'], ['draft', 'Draft'], ['complete', 'Complete'], ['issued', 'Issued'], ['in', 'Imported'], ['old', 'Superseded']] as [Show, string][]).map(([id, label]) => ({ id, label, n: all.filter(is[id]).length })).filter((t) => t.id === 'all' || t.n > 0)

  const send = sending ? p.certificates.find((c) => c.id === sending) : undefined
  const some = (rows: readonly Row[]) => (
    <Some rows={rows} every={`${by}:${show}:${q}`}>
      {cards}
    </Some>
  )
  const cards = (rows: readonly Row[]) => (
    <div className="grid cards">
      {rows.map((r) => (
        <Card key={r.c.id} r={r} viewer={viewer} onSend={setSending} onFrom={setFrom} />
      ))}
    </div>
  )

  // in the bar where there is room for them, and under it on a phone, where all three are to go on one line
  const btn = phone ? 'btn sm' : 'btn'
  const others = (
    <>
      {!viewer && (
        <button className={btn} title="Certificates part-filled, to start others from" aria-label="Templates" onClick={() => useStore.getState().jump({ screen: 'library', libView: 'templates' })} data-tour="cert-templates">
          <LayoutTemplate size={16} /> <span className="cx-word">Templates</span>
        </button>
      )}
      {!viewer && (
        <button className={btn} title="Import certificates: PDFs, or photos of paper ones" aria-label="Import certificates" onClick={pick} data-tour="cert-import">
          <Upload size={16} /> <span className="cx-word">Import</span>
        </button>
      )}
      {!viewer && all.length > 0 && (
        <button className={btn} title="Save the list as a spreadsheet" aria-label="Save the list as a spreadsheet" onClick={() => downloadText(registerCsv(list), `${safeName(p.name)}-certificates.csv`, 'text/csv')}>
          <Table2 size={16} /> <span className="cx-word">Spreadsheet</span>
        </button>
      )}
    </>
  )

  return (
    <>
      <div className="topbar cx-top">
        <div className="title ellipsis">Certificates</div>
        <FindBox value={q} onChange={setQ} placeholder="Search…" label="Search certificates" />
        <span className="grow desk-only" />
        <UndoRedo />
        {!phone && others}
        {!viewer && box}
        {!viewer && (
          <button className="btn primary" onClick={() => setAdding({})} title="New certificate" aria-label="New certificate">
            <Plus size={16} /> <span className="desk-only cx-word">New certificate</span>
          </button>
        )}
      </div>
      <div className="page cx-root">
        <div className="page-inner col gap12">
          {phone && !viewer && <div className="row wrap" style={{ gap: 8 }}>{others}</div>}
          {/* these are the ones on this job, not all of them as the page of the same name off the main menu has */}
          {!viewer && (
            <div className="cx-here">
              <JobMark m={{ only: p.only, kind: p.kind, certs: p.certificates.map((c) => ({ formId: c.formId, old: c.replacedBy ? true : undefined })), counts: { certificates: all.length } }} />
              <b className="two-lines">{p.name || 'No name'}</b>
              <span className="small muted nowrap">{ONE_OF[p.only ? 'certs' : 'build']}</span>
            </div>
          )}
          <CompanyStrip ask />
          {added && (
            <div className="cx-prompt">
              <FilePlus2 size={20} style={{ color: 'var(--accent)' }} />
              <div className="cx-grow small">
                <b>
                  {added.circuits.length} circuit{added.circuits.length === 1 ? ' has' : 's have'} been added since {certNo(added.since)}
                </b>
                <div className="muted">
                  {added.circuits
                    .slice(0, 4)
                    .map((c) => c.name)
                    .join(', ')}
                  {added.circuits.length > 4 ? ` and ${added.circuits.length - 4} more` : ''}. {added.draft ? `${certNo(added.draft)} is being written for ${added.loose.length ? 'some of them' : added.circuits.length === 1 ? 'it' : 'them'}.` : `No issued certificate covers ${added.circuits.length === 1 ? 'it' : 'them'}.`}
                </div>
              </div>
              {added.draft && !added.loose.length ? (
                <button className="btn sm" onClick={() => setUi({ certId: added.draft!.id })}>
                  Open {certNo(added.draft)}
                </button>
              ) : (
                <>
                  <button className="btn sm primary" onClick={() => setAdding({ formId: asLast('eic', useStore.getState().index), cut: true, scope: added.loose.map((c) => c.id) })}>
                    New EIC for {added.loose.length === 1 ? 'it' : 'them'}
                  </button>
                  {added.loose.length === 1 && (
                    <button className="btn sm" onClick={() => setAdding({ formId: 'meiwc', scope: added.loose.map((c) => c.id) })}>
                      Minor Works
                    </button>
                  )}
                </>
              )}
            </div>
          )}
          {all.length === 0 ? (
            <div className="card">
              {viewer ? (
                <Empty icon={<FileText size={26} />} title="No certificates here" text="None have been issued for this build, or they were left out of this copy." />
              ) : (
                <Empty icon={<FilePlus2 size={26} />} title="No certificates yet" text={`EIC, EICR, Minor Works, fire alarms, emergency lighting, solar, EV, PAT and site safety. ${p.only ? 'Start one blank, or from a template.' : 'Each one starts filled in from this build, so you only add what you measured and saw.'}`}>
                  <div className="row wrap" style={{ gap: 8, justifyContent: 'center' }}>
                    <button className="btn primary" onClick={() => setAdding({})}>
                      Start a certificate
                    </button>
                    <button className="btn" onClick={pick}>
                      <Upload size={16} /> Import one: a PDF or photos
                    </button>
                  </div>
                </Empty>
              )}
            </div>
          ) : (
            <>
              {tabs.length > 2 && <Chips<Show> label="Which certificates to show" value={show} onChange={setShow} all={tabs} />}
              {all.length > 4 && (
                <div className="arr">
                  <Pick<By>
                    label="Show by"
                    value={by === 'building' && !places ? 'none' : by}
                    onChange={setBy}
                    options={[
                      { value: 'none', label: 'One long list' },
                      ...(places ? [{ value: 'building' as const, label: 'Building' }] : []),
                      { value: 'when', label: 'Date' },
                      { value: 'type', label: 'Type' },
                      { value: 'status', label: 'Status' },
                    ]}
                  />
                </div>
              )}
              {groups
                ? (
                    <Heads groups={groups} every={`${by}:${show}`}>
                      {(g, folded) => (
                        <Under key={`${by}:${g.key}`} label={g.label} n={g.rows.length} folded={folded} icon={by === 'type' ? <KindMark kind={kindOfForm(g.rows[0].c.formId)} /> : undefined}>
                          {some(g.rows)}
                        </Under>
                      )}
                    </Heads>
                  )
                : some(list)}
              {list.length === 0 && <div className="muted small">{q.trim() ? 'Nothing matches that search.' : 'There are none of those.'}</div>}
            </>
          )}
        </div>
      </div>
      {adding && <NewCertificate start={adding} onClose={() => setAdding(null)} />}
      {send && <IssuedModal cert={send} p={p} fresh={false} onClose={() => setSending(undefined)} />}
      {from && FORM[from.formId] && <NewFrom src={from} onClose={() => setFrom(null)} />}
    </>
  )
}
