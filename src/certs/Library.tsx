// The register: every certificate in every job on this device, to find one
// again, and to see what falls due for its next inspection.

import { CalendarClock, FileDown, FileText, FolderOpen, Search, Table2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { downloadText } from '../model/actions'
import { today } from '../model/ops'
import { migrate, useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { storage } from '../platform/storage'
import { Empty, fmtDate } from '../ui/kit'
import { downloadPdf } from './actions'
import './certs.css'
import { FORMS } from './forms'
import { registerCsv, registerRow, statusChip, statusLabel, type RegisterRow } from './register'
import { str } from './schema'

type Sort = 'edited' | 'due' | 'number' | 'client'
type Show = 'all' | 'overdue' | 'soon' | Certificate['status']

export function LibraryScreen() {
  const index = useStore((s) => s.index)
  const open = useStore((s) => s.project)
  const { openProject, setUi } = useStore.getState()
  const [entries, setEntries] = useState<RegisterRow[] | null>(null)
  const [q, setQ] = useState('')
  const [formId, setFormId] = useState('all')
  const [show, setShow] = useState<Show>('all')
  const [sort, setSort] = useState<Sort>('edited')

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

  const is = (r: RegisterRow, v: Show) => v === 'all' || (v === 'overdue' || v === 'soon' ? r.state === v : r.c.status === v)
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const hits = (entries ?? []).filter(
      (r) => (formId === 'all' || r.c.formId === formId) && is(r, show) && (!s || `${r.no} ${r.form.title} ${r.form.short} ${r.p.name} ${r.p.ref} ${r.p.siteAddress} ${r.p.sitePostcode} ${r.p.client.name} ${str(r.c.data.clientName)} ${str(r.c.data.siteAddress)}`.toLowerCase().includes(s)),
    )
    const by: Record<Sort, (a: RegisterRow, b: RegisterRow) => number> = {
      edited: (a, b) => b.c.updated.localeCompare(a.c.updated),
      // what is due first comes first; anything with no date goes to the end
      due: (a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'),
      number: (a, b) => a.no.localeCompare(b.no, undefined, { numeric: true }),
      client: (a, b) => (a.p.client.name || a.p.name).localeCompare(b.p.client.name || b.p.name),
    }
    return hits.sort(by[sort])
  }, [entries, q, formId, show, sort])

  const used = useMemo(() => FORMS.filter((f) => entries?.some((e) => e.c.formId === f.id)), [entries])
  const count = (v: Show) => (entries ?? []).filter((r) => is(r, v)).length

  const go = async (r: RegisterRow) => {
    if (useStore.getState().project?.id !== r.p.id) await openProject(r.p.id)
    setUi({ screen: 'project', tab: 'certs', certId: r.c.id })
  }

  return (
    <>
      <div className="topbar cx-top">
        <div className="title ellipsis">Certificate library</div>
        <div className="grow" style={{ position: 'relative', maxWidth: 420 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Number, client, address, job…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search certificates" />
        </div>
        {!!entries?.length && (
          <button className="btn" title="Save this list as a spreadsheet" aria-label="Save this list as a spreadsheet" onClick={() => downloadText(registerCsv(list), `certificate-register-${today()}.csv`, 'text/csv')}>
            <Table2 size={16} /> <span className="desk-only">CSV</span>
          </button>
        )}
      </div>
      <div className="page cx-root">
        <div className="page-inner col gap12">
          {entries === null ? (
            <div className="muted">Loading…</div>
          ) : entries.length === 0 ? (
            <div className="card">
              <Empty icon={<FileText size={26} />} title="No certificates stored yet" text="Every certificate you write in any project is kept here, so you can find it by number, client or address and open or download it again." />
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
                    ['draft', 'Draft'],
                    ['complete', 'Complete'],
                    ['issued', 'Issued'],
                  ] as [Show, string][]
                )
                  .filter(([v]) => count(v) > 0 || v === show)
                  .map(([v, label]) => (
                    <button key={v} className={`btn sm ${show === v ? 'on' : ''}`} onClick={() => setShow(show === v ? 'all' : v)}>
                      {label} {count(v)}
                    </button>
                  ))}
              </div>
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
                        {r.p.siteAddress ? ` · ${r.p.siteAddress.split('\n')[0]}` : ''}
                        {r.p.client.name ? ` · ${r.p.client.name}` : ''}
                      </div>
                      <div className="row wrap tiny faint" style={{ gap: 6, marginTop: 2 }}>
                        <span className={`chip ${statusChip(r.c)}`}>{statusLabel(r.c)}</span>
                        {r.outcome && <span className={`chip ${r.outcome.cls}`}>{r.outcome.label}</span>}
                        {r.due && r.c.status === 'issued' && (
                          <span className="row" style={{ gap: 4, color: r.state === 'overdue' ? 'var(--bad)' : r.state === 'soon' ? 'var(--warn)' : undefined }}>
                            <CalendarClock size={12} /> {r.state === 'overdue' ? 'was due' : 'due'} {fmtDate(r.due)}
                          </span>
                        )}
                        <span>{r.c.issued ? `issued ${fmtDate(r.c.issued)}` : `edited ${fmtDate(r.c.updated)}`}</span>
                      </div>
                    </div>
                    <button
                      className="icon-btn"
                      title="Download PDF"
                      aria-label={`Download ${r.no} as a PDF`}
                      onClick={(ev) => {
                        ev.stopPropagation()
                        void downloadPdf(r.c, r.p)
                      }}
                    >
                      <FileDown size={17} />
                    </button>
                    <FolderOpen size={16} style={{ color: 'var(--faint)' }} />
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
