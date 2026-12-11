import { FileDown, FileText, FolderOpen, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { migrate, useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { storage } from '../platform/storage'
import { Empty, fmtDate } from '../ui/kit'
import { outcomeOf, statusChip, statusLabel } from './CertsTab'
import { FORM, FORMS } from './forms'
import { str } from './schema'

interface Entry {
  project: Project
  cert: Certificate
}

/** Every certificate in every project on this device, newest first. */
export function LibraryScreen() {
  const index = useStore((s) => s.index)
  const open = useStore((s) => s.project)
  const { openProject, setUi, toast, settings } = useStore.getState()
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [q, setQ] = useState('')
  const [formId, setFormId] = useState('all')
  const [status, setStatus] = useState<'all' | Certificate['status']>('all')

  useEffect(() => {
    let live = true
    void (async () => {
      const kv = await storage()
      const out: Entry[] = []
      for (const m of index) {
        // The open project may hold edits that are not written yet.
        const raw = open?.id === m.id ? open : await kv.get<Project>(`project:${m.id}`).catch(() => undefined)
        if (!raw) continue
        const p = open?.id === m.id ? open : migrate(raw)
        for (const cert of p.certificates) out.push({ project: p, cert })
      }
      out.sort((a, b) => b.cert.updated.localeCompare(a.cert.updated))
      if (live) setEntries(out)
    })()
    return () => {
      live = false
    }
  }, [index, open])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (entries ?? [])
      .filter((e) => formId === 'all' || e.cert.formId === formId)
      .filter((e) => status === 'all' || e.cert.status === status)
      .filter((e) => {
        if (!s) return true
        const f = FORM[e.cert.formId]
        return `${e.cert.number} ${f?.title ?? ''} ${f?.short ?? ''} ${e.project.name} ${e.project.ref} ${e.project.siteAddress} ${e.project.sitePostcode} ${e.project.client.name} ${str(e.cert.data.clientName)}`.toLowerCase().includes(s)
      })
  }, [entries, q, formId, status])

  const used = useMemo(() => FORMS.filter((f) => entries?.some((e) => e.cert.formId === f.id)), [entries])

  const go = async (e: Entry) => {
    if (useStore.getState().project?.id !== e.project.id) await openProject(e.project.id)
    setUi({ screen: 'project', tab: 'certs', certId: e.cert.id })
  }
  const pdf = async (e: Entry) => {
    const form = FORM[e.cert.formId]
    if (!form) return
    try {
      const m = await import('./pdf')
      await m.exportPdf(e.cert, form, e.project, settings)
    } catch (err) {
      console.error(err)
      toast('The PDF could not be created on this device.')
    }
  }

  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">Certificate library</div>
        <div className="grow" style={{ position: 'relative', maxWidth: 420 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Number, client, address, job…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search certificates" />
        </div>
      </div>
      <div className="page">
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
                      {f.short} ({entries.filter((e) => e.cert.formId === f.id).length})
                    </option>
                  ))}
                </select>
                {(['draft', 'complete', 'issued'] as const).map((s) => (
                  <button key={s} className={`btn sm ${status === s ? 'on' : ''}`} onClick={() => setStatus(status === s ? 'all' : s)}>
                    {statusLabel(s)} {entries.filter((e) => e.cert.status === s).length}
                  </button>
                ))}
              </div>
              <div className="list">
                {list.map((e) => {
                  const f = FORM[e.cert.formId]
                  if (!f) return null
                  const out = outcomeOf(f, e.cert)
                  return (
                    <div key={e.cert.id} className="list-item" role="button" tabIndex={0} onClick={() => void go(e)} onKeyDown={(ev) => ev.key === 'Enter' && void go(e)}>
                      <span className="proj-ico">
                        <FileText size={18} />
                      </span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="bold ellipsis">
                          {e.cert.number} · {f.short}
                        </div>
                        <div className="small muted ellipsis">
                          {e.project.name}
                          {e.project.siteAddress ? ` · ${e.project.siteAddress.split('\n')[0]}` : ''}
                          {e.project.client.name ? ` · ${e.project.client.name}` : ''}
                        </div>
                        <div className="row wrap tiny faint" style={{ gap: 6, marginTop: 2 }}>
                          <span className={`chip ${statusChip(e.cert.status)}`}>{statusLabel(e.cert.status)}</span>
                          {out && <span className={`chip ${out.cls}`}>{out.label}</span>}
                          <span>edited {fmtDate(e.cert.updated)}</span>
                        </div>
                      </div>
                      <button
                        className="icon-btn"
                        title="Download PDF"
                        aria-label="Download PDF"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          void pdf(e)
                        }}
                      >
                        <FileDown size={17} />
                      </button>
                      <FolderOpen size={16} style={{ color: 'var(--faint)' }} />
                    </div>
                  )
                })}
                {list.length === 0 && <div className="muted small">Nothing matches that search.</div>}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
