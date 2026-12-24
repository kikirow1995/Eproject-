import { AlertTriangle, CalendarClock, Copy, FileDown, FilePlus2, FileText, LayoutTemplate, PenLine, Plus, Search, Send, Table2, Trash2, Upload } from 'lucide-react'
import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { downloadText, safeName } from '../model/actions'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Certificate, CertTemplate, ID } from '../model/types'
import { canSend } from '../platform/send'
import { Empty, fmtDate, useIsPhone } from '../ui/kit'
import { useImport } from '../features/OnThisDevice'
import { amend, deleteCertificate, lookAtPdf, startCertificate } from './actions'
import { CertEditor } from './CertEditor'
import './certs.css'
import { addedSince, takesCircuits } from './covers'
import { FORM } from './forms'
import { IssuedModal } from './Issued'
import { certNo, duplicateNumbers } from './numbering'
import { NewCertModal, NewFrom } from './NewCert'
import { attention, registerCsv, registerRow, statusChip, statusLabel, type RegisterRow } from './register'
import { certProgress, str } from './schema'
import { CompanyStrip } from '../ui/Company'
import { UndoRedo } from '../ui/Undo'

type Show = 'all' | 'look' | 'old' | 'in' | Certificate['status']

export function CertsTab() {
  const p = useProject()
  const ui = useUi()
  const viewer = useStore((s) => readOnly(s))
  const { setUi } = useStore.getState()
  const [q, setQ] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [adding, setAdding] = useState<{ formId?: string; scope?: ID[]; template?: CertTemplate } | null>(null)
  const [from, setFrom] = useState<Certificate | null>(null)
  const [sending, setSending] = useState<ID>()
  const templates = useStore((s) => s.settings.templates)
  const { pick, box } = useImport(p.id)
  const phone = useIsPhone()

  // one asked for from outside the job: straight in, or — with circuits to choose from — to the question of which
  const asked = ui.certStart
  useEffect(() => {
    if (!asked || viewer) return
    setUi({ certStart: undefined })
    const template = templates?.find((t) => t.id === asked.template)
    if (takesCircuits(asked.formId) && p.circuits.length) setAdding({ formId: asked.formId, template, ...(asked.formId === 'meiwc' ? { scope: [] } : {}) })
    else startCertificate(asked.formId, { template })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])

  const all = useMemo(() => {
    const dup = duplicateNumbers(p.certificates)
    return p.certificates
      .map((c) => {
        const row = registerRow(p, c)
        return row && { ...row, look: attention(p, c, undefined, dup) }
      })
      .filter((x): x is RegisterRow & { look: string[] } => !!x)
  }, [p])
  const added = useMemo(() => (viewer ? undefined : addedSince(p)), [p, viewer])

  if (ui.certId && p.certificates.some((c) => c.id === ui.certId)) return <CertEditor id={ui.certId} />

  const is: Record<Show, (r: (typeof all)[number]) => boolean> = {
    all: () => true,
    look: (r) => r.look.length > 0,
    old: (r) => !!r.c.replacedBy,
    draft: (r) => r.c.status === 'draft',
    complete: (r) => r.c.status === 'complete',
    issued: (r) => r.c.status === 'issued' && !r.c.replacedBy && !r.c.file,
    in: (r) => !!r.c.file,
  }
  const s = q.trim().toLowerCase()
  const list = all.filter(is[show]).filter((r) => !s || `${r.no} ${r.form.title} ${r.form.short} ${r.covers} ${str(r.c.data.clientName)} ${str(r.c.data.siteAddress)} ${r.c.file?.by ?? ''}`.toLowerCase().includes(s))
  const tabs = ([['all', 'All'], ['look', 'Needs attention'], ['draft', 'Draft'], ['complete', 'Complete'], ['issued', 'Issued'], ['in', 'Imported'], ['old', 'Superseded']] as [Show, string][]).map(([id, label]) => ({ id, label, n: all.filter(is[id]).length })).filter((t) => t.id === 'all' || t.n > 0)

  const send = sending ? p.certificates.find((c) => c.id === sending) : undefined
  const share = canSend()
  const stop = (e: MouseEvent, fn: () => void) => {
    e.stopPropagation()
    fn()
  }

  // in the bar where there is room for them, and under it on a phone
  const others = (
    <>
      {all.length > 0 && (
        <button className="btn" title="Save the list as a spreadsheet" aria-label="Save the list as a spreadsheet" onClick={() => downloadText(registerCsv(list), `${safeName(p.name)}-certificates.csv`, 'text/csv')}>
          <Table2 size={16} /> <span className="cx-word">CSV</span>
        </button>
      )}
      {!viewer && (
        <button className="btn" title="Certificates part-filled, to start others from" aria-label="Templates" onClick={() => useStore.getState().jump({ screen: 'library', libView: 'templates' })} data-tour="cert-templates">
          <LayoutTemplate size={16} /> <span className="cx-word">Templates</span>
        </button>
      )}
      {!viewer && (
        <button className="btn" title="Import certificates: PDFs, or photos of paper ones" aria-label="Import certificates" onClick={pick} data-tour="cert-import">
          <Upload size={16} /> <span className="cx-word">Import</span>
        </button>
      )}
    </>
  )

  return (
    <>
      <div className="topbar cx-top">
        <div className="title ellipsis">Certificates</div>
        <div className="grow" style={{ position: 'relative', maxWidth: 360 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search certificates" />
        </div>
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
          {phone && (all.length > 0 || !viewer) && <div className="row wrap" style={{ gap: 8 }}>{others}</div>}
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
                  <button className="btn sm primary" onClick={() => setAdding({ formId: 'eic', scope: added.loose.map((c) => c.id) })}>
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
                <Empty icon={<FileText size={26} />} title="No certificates here" text="None have been issued for this job, or they were left out of this copy." />
              ) : (
                <Empty icon={<FilePlus2 size={26} />} title="No certificates yet" text={p.only ? 'EIC, EICR, Minor Works, fire alarm, emergency lighting, EV, solar and site safety forms. Start one blank, or from a template.' : 'EIC, EICR, Minor Works, fire alarm, emergency lighting, EV, solar and site safety forms — each one starts filled in from this project, so you only add what you measured and saw.'}>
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
              {tabs.length > 2 && (
                <div className="row wrap" style={{ gap: 6 }}>
                  {tabs.map((t) => (
                    <button key={t.id} className={`btn sm ${show === t.id ? 'on' : ''}`} onClick={() => setShow(show === t.id ? 'all' : t.id)}>
                      {t.label} {t.n}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid cards">
                {list.map(({ c, form, no, covers, outcome, due, state, look }) => {
                  const pct = Math.round(certProgress(form, c) * 100)
                  return (
                    <div key={c.id} className={`card click col gap4 cx-card ${c.replacedBy ? 'cx-old-issue' : ''}`} role="button" tabIndex={0} onClick={() => setUi({ certId: c.id })} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && setUi({ certId: c.id })}>
                      <div className="row" style={{ alignItems: 'flex-start' }}>
                        <span className="proj-ico">
                          <FileText size={18} />
                        </span>
                        <div className="grow" style={{ minWidth: 0 }}>
                          <div className="bold ellipsis">{form.short}</div>
                          <div className="tiny muted ellipsis">{no}</div>
                        </div>
                        <span className={`chip ${statusChip(c)}`}>{statusLabel(c)}</span>
                      </div>
                      {c.status !== 'issued' && (
                        <div className="progress" aria-label={`${pct}% filled in`}>
                          <i style={{ width: `${pct}%` }} />
                        </div>
                      )}
                      {covers && <div className="small ellipsis">{covers}</div>}
                      <div className="row wrap small muted" style={{ gap: 6 }}>
                        <span>{c.file ? [c.issued && fmtDate(c.issued), c.file.by].filter(Boolean).join(' · ') || c.file.name : c.status === 'issued' ? `Issued ${fmtDate(c.issued)}` : `${pct}% filled in · edited ${fmtDate(c.updated)}`}</span>
                        {outcome && <span className={`chip ${outcome.cls}`}>{outcome.label}</span>}
                      </div>
                      {due && c.status === 'issued' && (
                        <div className="row small" style={{ gap: 6, color: state === 'overdue' ? 'var(--bad)' : state === 'soon' ? 'var(--warn)' : 'var(--muted)' }}>
                          <CalendarClock size={14} /> Next {state === 'overdue' ? 'was due' : 'due'} {fmtDate(due)}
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
                        {share && c.status === 'issued' && (
                          <button className="btn sm" onClick={(e) => stop(e, () => setSending(c.id))}>
                            <Send size={14} /> Send
                          </button>
                        )}
                        {!viewer && (
                          <>
                            {!c.file && <button className="btn sm" title="Start a new certificate from this one" onClick={(e) => stop(e, () => setFrom(c))}>
                              <Copy size={14} /> {share && c.status === 'issued' ? 'Copy' : 'New from this'}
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
                })}
              </div>
              {list.length === 0 && <div className="muted small">Nothing matches that search.</div>}
            </>
          )}
        </div>
      </div>
      {adding && <NewCertModal start={adding} onClose={() => setAdding(null)} />}
      {send && <IssuedModal cert={send} p={p} fresh={false} onClose={() => setSending(undefined)} />}
      {from && FORM[from.formId] && <NewFrom src={from} onClose={() => setFrom(null)} />}
    </>
  )
}
