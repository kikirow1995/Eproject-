// The register: every certificate in every job on this device, to find one
// again, and to see what falls due for its next inspection.

import { AlertTriangle, CalendarClock, CalendarPlus, FileDown, FileText, FolderOpen, Plus, Search, Table2, Upload } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { downloadText } from '../model/actions'
import { today } from '../model/ops'
import { migrate, useStore, wayBack } from '../model/store'
import type { Certificate, CertTemplate, Project } from '../model/types'
import { storage } from '../platform/storage'
import { Empty, fmtDate, Seg, useIsPhone } from '../ui/kit'
import { useImport } from '../features/OnThisDevice'
import { lookAtPdf, toCalendar } from './actions'
import './certs.css'
import { FORMS } from './forms'
import { OTHER } from './names'
import { duplicateNumbers, isDuplicate } from './numbering'
import { registerCsv, registerRow, statusChip, statusLabel, toNotify, type RegisterRow } from './register'
import { str } from './schema'
import StartCert from './StartCert'
import { TemplateEditor, TemplateList } from './Templates'
import { CompanyStrip } from '../ui/Company'

type Sort = 'edited' | 'due' | 'number' | 'client'
type Show = 'all' | 'overdue' | 'soon' | 'notify' | 'twice' | 'old' | 'in' | Certificate['status']

/** Certificates and templates, for every job on the device. */
export function LibraryScreen() {
  const view = useStore((s) => s.ui.libView ?? 'certs')
  const editing = useStore((s) => (s.settings.templates?.some((t) => t.id === s.ui.templateId) ? s.ui.templateId : undefined))
  const [starting, setStarting] = useState<{ template?: string }>()
  const phone = useIsPhone()
  const use = (t: CertTemplate) => setStarting({ template: t.id })
  const nav = (
    <Seg
      value={view}
      onChange={(libView) => useStore.getState().setUi({ libView })}
      options={[
        { value: 'certs', label: 'Certificates' },
        { value: 'templates', label: 'Templates' },
      ]}
    />
  )
  return (
    <>
      {editing ? (
        <TemplateEditor key={editing} id={editing} onUse={use} />
      ) : view === 'templates' ? (
        <>
          <div className="topbar cx-top">
            <div className="title ellipsis">Certificate templates</div>
            {!phone && nav}
            <span className="grow" />
          </div>
          <div className="page cx-root">
            <div className="page-inner col gap12">
              {phone && nav}
              <TemplateList onUse={use} />
            </div>
          </div>
        </>
      ) : (
        <Register nav={nav} phone={phone} onNew={() => setStarting({})} />
      )}
      {starting && <StartCert template={starting.template} onClose={() => setStarting(undefined)} />}
    </>
  )
}

function Register({ nav, phone, onNew }: { nav: ReactNode; phone: boolean; onNew: () => void }) {
  const index = useStore((s) => s.index)
  const open = useStore((s) => s.project)
  const { openProject, setUi } = useStore.getState()
  const [entries, setEntries] = useState<RegisterRow[] | null>(null)
  const [q, setQ] = useState('')
  const [formId, setFormId] = useState('all')
  const [show, setShow] = useState<Show>('all')
  const [sort, setSort] = useState<Sort>('edited')
  const { pick, box } = useImport()

  useEffect(() => {
    let live = true
    void (async () => {
      const kv = await storage()
      // all at once rather than one after another
      const jobs = await Promise.all(
        index.map(async (m) => {
          // The open project may hold edits that are not written yet.
          if (open?.id === m.id) return open
          const raw = await kv.get<Project>(`project:${m.id}`).catch(() => undefined)
          return raw && migrate(raw)
        }),
      )
      const day = today()
      const out = jobs.flatMap((p) => (p ? p.certificates.map((c) => registerRow(p, c, day)) : [])).filter((r): r is RegisterRow => !!r)
      if (live) setEntries(out)
    })()
    return () => {
      live = false
    }
  }, [index, open])

  // the same number on two certificates in different jobs: a job sent from someone else keeps that person's numbers, so those are left out
  const twice = useMemo(() => duplicateNumbers((entries ?? []).filter((r) => !r.p.shared).map((r) => r.c)), [entries])
  const is = (r: RegisterRow, v: Show): boolean => {
    if (v === 'all') return true
    if (v === 'overdue' || v === 'soon') return r.state === v
    if (v === 'notify') return toNotify(r.c)
    if (v === 'twice') return !r.p.shared && isDuplicate(r.c, twice)
    if (v === 'old') return !!r.c.replacedBy
    if (v === 'in') return !!r.c.file
    if (v === 'issued' && r.c.file) return false
    return r.c.status === v && !r.c.replacedBy
  }
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const hits = (entries ?? []).filter(
      (r) => (formId === 'all' || r.c.formId === formId) && is(r, show) && (!s || `${r.no} ${r.form.title} ${r.form.short} ${r.p.name} ${r.p.ref} ${r.p.siteAddress} ${r.p.sitePostcode} ${r.p.client.name} ${str(r.c.data.clientName)} ${str(r.c.data.siteAddress)} ${r.c.file?.by ?? ''}`.toLowerCase().includes(s)),
    )
    const by: Record<Sort, (a: RegisterRow, b: RegisterRow) => number> = {
      edited: (a, b) => b.c.updated.localeCompare(a.c.updated),
      // what is due first comes first; anything with no date goes to the end
      due: (a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'),
      number: (a, b) => a.no.localeCompare(b.no, undefined, { numeric: true }),
      client: (a, b) => (a.p.client.name || a.p.name).localeCompare(b.p.client.name || b.p.name),
    }
    return hits.sort(by[sort])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, q, formId, show, sort, twice])

  const used = useMemo(() => FORMS.filter((f) => entries?.some((e) => e.c.formId === f.id)), [entries])
  const count = (v: Show) => (entries ?? []).filter((r) => is(r, v)).length

  const go = async (r: RegisterRow) => {
    // back from it is back to this list, not to the certificates of the job it is on
    const from = wayBack(useStore.getState())
    if (useStore.getState().project?.id !== r.p.id) await openProject(r.p.id)
    setUi({ screen: 'project', tab: 'certs', certId: r.c.id, from })
  }

  // in the bar where there is room for them, and under it on a phone
  const others = (
    <>
      {list.some((r) => r.due && r.c.status === 'issued') && (
        <button className="btn" title="Put the next inspections in this list in a calendar" aria-label="Put the next inspections in this list in a calendar" onClick={() => toCalendar(list, 'next-inspections')}>
          <CalendarPlus size={16} /> <span className="cx-word">Calendar</span>
        </button>
      )}
      {!!entries?.length && (
        <button className="btn" title="Save this list as a spreadsheet" aria-label="Save this list as a spreadsheet" onClick={() => downloadText(registerCsv(list), `certificate-register-${today()}.csv`, 'text/csv')}>
          <Table2 size={16} /> <span className="cx-word">CSV</span>
        </button>
      )}
      <button className="btn" title="Import certificates: PDFs, or photos of paper ones" aria-label="Import certificates" onClick={pick} data-tour="lib-import">
        <Upload size={16} /> <span className="cx-word">Import</span>
      </button>
    </>
  )

  return (
    <>
      <div className="topbar cx-top">
        <div className="title ellipsis desk-only">Certificate library</div>
        {!phone && nav}
        <div className="grow" style={{ position: 'relative', maxWidth: 420 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Number, client, address, job…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search certificates" />
        </div>
        <span className="desk-only" style={{ flex: 1 }} />
        {!phone && others}
        {box}
        <button className="btn primary" onClick={onNew} title="New certificate" aria-label="New certificate" data-tour="lib-new">
          <Plus size={16} /> <span className="desk-only cx-word">New certificate</span>
        </button>
      </div>
      <div className="page cx-root">
        <div className="page-inner col gap12">
          {phone && nav}
          {phone && <div className="row wrap" style={{ gap: 8 }}>{others}</div>}
          <CompanyStrip ask />
          {entries === null ? (
            <div className="muted">Loading…</div>
          ) : entries.length === 0 ? (
            <div className="card">
              <Empty icon={<FileText size={26} />} title="No certificates stored yet" text="Every certificate you write in any project is kept here, so you can find it by number, client or address and open or download it again. You do not need to draw anything to write one.">
                <div className="row wrap" style={{ gap: 8, justifyContent: 'center' }}>
                  <button className="btn primary" onClick={onNew}>
                    New certificate
                  </button>
                  <button className="btn" onClick={pick}>
                    <Upload size={16} /> Import some: PDFs or photos
                  </button>
                </div>
              </Empty>
            </div>
          ) : (
            <>
              <div className="row wrap" style={{ gap: 6 }}>
                <select className="input" style={{ width: 'auto', maxWidth: 260, height: 34 }} value={formId} onChange={(e) => setFormId(e.target.value)} aria-label="Type of certificate">
                  <option value="all">All types ({entries.length})</option>
                  {used.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.short} ({entries.filter((e) => e.c.formId === f.id).length})
                    </option>
                  ))}
                  {entries.some((e) => e.c.formId === OTHER) && <option value={OTHER}>Something else ({entries.filter((e) => e.c.formId === OTHER).length})</option>}
                </select>
                <select className="input" style={{ width: 'auto', height: 34 }} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Order">
                  <option value="edited">Last edited first</option>
                  <option value="due">Next due first</option>
                  <option value="number">By number</option>
                  <option value="client">By client</option>
                </select>
                {(
                  [
                    ['overdue', 'Overdue'],
                    ['soon', 'Due soon'],
                    ['notify', 'To notify'],
                    ['twice', 'Number used twice'],
                    ['draft', 'Draft'],
                    ['complete', 'Complete'],
                    ['issued', 'Issued'],
                    ['in', 'Imported'],
                    ['old', 'Superseded'],
                  ] as [Show, string][]
                )
                  .filter(([v]) => count(v) > 0 || v === show)
                  .map(([v, label]) => (
                    <button key={v} className={`btn sm ${show === v ? 'on' : ''}`} onClick={() => setShow(show === v ? 'all' : v)}>
                      {label} {count(v)}
                    </button>
                  ))}
              </div>
              {show === 'twice' && <p className="small muted">These numbers are on more than one certificate. Give a draft the next free number from inside it. One already issued keeps its number: amend it if it has to be told apart.</p>}
              {show === 'notify' && <p className="small muted">Issued work marked as notifiable, with no date yet for telling building control. Open one to put the date in.</p>}
              <div className="list">
                {list.map((r) => (
                  <div key={r.c.id} className="list-item" role="button" tabIndex={0} onClick={() => void go(r)} onKeyDown={(ev) => ev.target === ev.currentTarget && ev.key === 'Enter' && void go(r)}>
                    <span className="proj-ico">
                      <FileText size={18} />
                    </span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="bold ellipsis">
                        {r.no} · {r.form.short}
                      </div>
                      <div className="small muted ellipsis">
                        {r.p.name}
                        {r.p.siteAddress && r.p.siteAddress.split('\n')[0] !== r.p.name ? ` · ${r.p.siteAddress.split('\n')[0]}` : ''}
                        {r.p.client.name ? ` · ${r.p.client.name}` : ''}
                      </div>
                      <div className="row wrap tiny faint" style={{ gap: 6, marginTop: 2 }}>
                        <span className={`chip ${statusChip(r.c)}`}>{statusLabel(r.c)}</span>
                        {r.outcome && <span className={`chip ${r.outcome.cls}`}>{r.outcome.label}</span>}
                        {toNotify(r.c) && <span className="chip warn">To notify</span>}
                        {is(r, 'twice') && (
                          <span className="row" style={{ gap: 4, color: 'var(--warn)' }}>
                            <AlertTriangle size={12} /> number used twice
                          </span>
                        )}
                        {r.due && r.c.status === 'issued' && (
                          <span className="row" style={{ gap: 4, color: r.state === 'overdue' ? 'var(--bad)' : r.state === 'soon' ? 'var(--warn)' : undefined }}>
                            <CalendarClock size={12} /> {r.state === 'overdue' ? 'was due' : 'due'} {fmtDate(r.due)}
                          </span>
                        )}
                        <span>{r.c.issued ? `${r.c.file ? 'dated' : 'issued'} ${fmtDate(r.c.issued)}` : `edited ${fmtDate(r.c.updated)}`}</span>
                      </div>
                    </div>
                    <button
                      className="icon-btn"
                      title="Download PDF"
                      aria-label={`Download ${r.no} as a PDF`}
                      onClick={(ev) => {
                        ev.stopPropagation()
                        void lookAtPdf(r.c, r.p)
                      }}
                    >
                      <FileDown size={17} />
                    </button>
                    <FolderOpen size={16} style={{ color: 'var(--faint)', flex: '0 0 auto' }} />
                  </div>
                ))}
                {list.length === 0 && <div className="muted small">Nothing matches that search.</div>}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
