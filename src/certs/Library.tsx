// The register: every certificate in every job on this device, to find one
// again, and to see what falls due for its next inspection.

import { AlertTriangle, CalendarClock, CalendarPlus, FileDown, FileText, FolderOpen, Plus, Table2, Upload } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { downloadText } from '../model/actions'
import { hasWords, monthOf, underHeadings, whenOf, type Heading } from '../model/arrange'
import { filingOf, folderOf, isAway, pathName } from '../model/filing'
import { today } from '../model/ops'
import { migrate, useStore, wayBack } from '../model/store'
import type { Certificate, CertTemplate, Filing, Project } from '../model/types'
import { useKept } from '../platform/kept'
import { storage } from '../platform/storage'
import { Chips, FindBox, Pick, Some, Under } from '../ui/Arrange'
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

type Sort = 'edited' | 'issued' | 'due' | 'number' | 'client'
const SORT: { value: Sort; label: string }[] = [
  { value: 'edited', label: 'Last edited' },
  { value: 'issued', label: 'Last issued' },
  { value: 'due', label: 'Next due' },
  { value: 'number', label: 'Number' },
  { value: 'client', label: 'Customer, A to Z' },
]
type By = 'when' | 'client' | 'job' | 'folder' | 'type' | 'status' | 'due' | 'none'
const BY: { value: By; label: string }[] = [
  { value: 'when', label: 'Date' },
  { value: 'client', label: 'Customer' },
  { value: 'job', label: 'Job' },
  { value: 'folder', label: 'Folder' },
  { value: 'type', label: 'Type' },
  { value: 'status', label: 'Status' },
  { value: 'due', label: 'Next due' },
  { value: 'none', label: 'One long list' },
]
const values = <T extends string>(x: readonly { value: T }[]) => x.map((o) => o.value)
type Show = 'all' | 'overdue' | 'soon' | 'notify' | 'twice' | 'old' | 'in' | Certificate['status']

const clientOf = (r: RegisterRow) => str(r.c.data.clientName).trim() || r.p.client.name.trim()
const STATUS = ['Draft', 'Complete', 'Issued', 'Imported', 'Superseded']

function headingOf(r: RegisterRow, by: Exclude<By, 'none'>, f: Filing): Heading {
  if (by === 'when') return whenOf(r.c.issued || r.c.updated)
  if (by === 'client') return clientOf(r) ? { label: clientOf(r) } : { label: 'No customer on it', at: 1 }
  if (by === 'job') return { label: r.p.name || 'No name', key: r.p.id }
  if (by === 'type') return { label: r.form.short }
  if (by === 'status') return { label: statusLabel(r.c), at: STATUS.indexOf(statusLabel(r.c)) }
  if (by === 'due') return r.state === 'overdue' ? { label: 'Overdue', at: -1 } : monthOf(r.c.status === 'issued' ? r.due : undefined, true, 'Nothing due')
  const at = folderOf(f, r.p.id)
  return at ? { label: pathName(f, at) } : isAway(f, r.p.id) ? { label: 'Jobs in the archive', at: 2 } : { label: 'Jobs that are not in a folder', at: 1 }
}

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
  const [sort, setSort] = useKept<Sort>('certs-order', 'edited', values(SORT))
  const [by, setBy] = useKept<By>('certs-by', 'when', values(BY))
  const f = useStore((s) => filingOf(s.settings))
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
  // what was looked for, of the type asked for: the figure on each of the chips is out of these
  const found = useMemo(
    () => (entries ?? []).filter((r) => (formId === 'all' || r.c.formId === formId) && hasWords(q, `${r.no} ${r.form.title} ${r.form.short} ${r.p.name} ${r.p.ref} ${r.p.siteAddress} ${r.p.sitePostcode} ${r.p.client.name} ${str(r.c.data.clientName)} ${str(r.c.data.siteAddress)} ${r.c.file?.by ?? ''} ${pathName(f, folderOf(f, r.p.id))}`)),
    [entries, q, formId, f],
  )
  const list = useMemo(() => {
    const hits = found.filter((r) => is(r, show))
    const by: Record<Sort, (a: RegisterRow, b: RegisterRow) => number> = {
      edited: (a, b) => b.c.updated.localeCompare(a.c.updated),
      // one not issued yet goes to the end
      issued: (a, b) => (b.c.issued ?? '').localeCompare(a.c.issued ?? '') || b.c.updated.localeCompare(a.c.updated),
      // what is due first comes first; anything with no date goes to the end
      due: (a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'),
      number: (a, b) => a.no.localeCompare(b.no, undefined, { numeric: true }),
      client: (a, b) => (clientOf(a) || a.p.name).localeCompare(clientOf(b) || b.p.name, 'en-GB', { sensitivity: 'base' }) || b.c.updated.localeCompare(a.c.updated),
    }
    return hits.sort(by[sort])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, show, sort, twice])
  const groups = useMemo(() => (by === 'none' || q.trim() ? undefined : underHeadings(list, (r) => headingOf(r, by, f))), [list, by, f, q])

  const types = useMemo(() => {
    const n = (id: string) => (entries ?? []).filter((e) => e.c.formId === id).length
    return [{ value: 'all', label: 'All types' }, ...FORMS.filter((x) => n(x.id)).map((x) => ({ value: x.id, label: `${x.short} (${n(x.id)})` })), ...(n(OTHER) ? [{ value: OTHER, label: `Something else (${n(OTHER)})` }] : [])]
  }, [entries])
  const count = (v: Show) => found.filter((r) => is(r, v)).length

  const go = async (r: RegisterRow) => {
    // back from it is back to this list, not to the certificates of the job it is on
    const from = wayBack(useStore.getState())
    if (useStore.getState().project?.id !== r.p.id) await openProject(r.p.id)
    setUi({ screen: 'project', tab: 'certs', certId: r.c.id, from })
  }

  const line = (r: RegisterRow) => (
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
  )
  const lines = (rows: readonly RegisterRow[]) => (
    <Some rows={rows} every={`${by}:${sort}:${show}:${formId}:${q}`}>
      {(some) => <div className="list">{some.map(line)}</div>}
    </Some>
  )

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
        <FindBox value={q} onChange={setQ} placeholder="Number, client, address, job…" label="Search certificates" />
        <span className="desk-only" style={{ flex: 1 }} />
        {!phone && others}
        {box}
        <button className="btn primary" onClick={onNew} title="New certificate" aria-label="New certificate" data-tour="lib-new">
          <Plus size={16} /> <span className="desk-only cx-word">New certificate</span>
        </button>
      </div>
      <div className="page cx-root">
        <div className="page-inner col gap12">
          {phone && (
            <div className="cx-acts">
              {nav}
              {others}
            </div>
          )}
          <CompanyStrip ask />
          {entries === null ? (
            <div className="muted">Loading…</div>
          ) : entries.length === 0 ? (
            <div className="card">
              <Empty icon={<FileText size={26} />} title="No certificates stored yet" text="Every certificate you write in any job is kept here, so you can find it by number, client or address and open or download it again. You do not need to draw anything to write one.">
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
              <Chips<Show>
                label="Which certificates to show"
                value={show}
                onChange={setShow}
                all={(
                  [
                    ['all', 'All'],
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
                ).map(([id, label]) => ({ id, label, n: count(id) }))}
              />
              <div className="arr" data-tour="lib-arrange">
                <Pick label="Show by" value={by} onChange={setBy} options={BY} />
                <Pick label="Order" value={sort} onChange={setSort} options={SORT} />
                {types.length > 2 && <Pick label="Type" value={formId} onChange={setFormId} options={types} />}
              </div>
              {show === 'twice' && <p className="small muted">These numbers are on more than one certificate. Give a draft the next free number from inside it. One already issued keeps its number: amend it if it has to be told apart.</p>}
              {show === 'notify' && <p className="small muted">Issued work marked as notifiable, with no date yet for telling building control. Open one to put the date in.</p>}
              {groups
                ? groups.map((g) => (
                    <Under key={`${by}:${g.key}`} label={g.label} n={g.rows.length}>
                      {lines(g.rows)}
                    </Under>
                  ))
                : lines(list)}
              {list.length === 0 && <div className="muted small">{q.trim() ? 'Nothing matches that search.' : 'There are none of those.'}</div>}
            </>
          )}
        </div>
      </div>
    </>
  )
}
