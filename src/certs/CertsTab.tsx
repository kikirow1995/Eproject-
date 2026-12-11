import { Copy, FileDown, FilePlus2, FileText, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { uid } from '../model/ops'
import { useProject, useStore, useUi } from '../model/store'
import type { Certificate } from '../model/types'
import { confirmDialog, Empty, fmtDate, Modal } from '../ui/kit'
import { newCertificate } from './autofill'
import { CertEditor } from './CertEditor'
import { FORM, FORM_CATEGORIES, FORMS } from './forms'
import { certProgress, str, type FormDef } from './schema'

export const statusChip = (s: Certificate['status']) => (s === 'issued' ? 'ok' : s === 'complete' ? 'blue' : '')
export const statusLabel = (s: Certificate['status']) => (s === 'issued' ? 'Issued' : s === 'complete' ? 'Complete' : 'Draft')

/** One-line outcome for the list: the EICR verdict, or a pass/fail result. */
export function outcomeOf(form: FormDef, c: Certificate): { label: string; cls: string } | undefined {
  const a = form.assess?.(c.data)
  if (a && a.level !== 'none') return { label: a.label, cls: a.level === 'ok' ? 'ok' : a.level === 'bad' ? 'bad' : 'warn' }
  const o = str(c.data.overall)
  if (o) return { label: o, cls: /unsat|fail/i.test(o) ? 'bad' : 'ok' }
  return undefined
}

export async function downloadPdf(c: Certificate) {
  const { project, settings, toast } = useStore.getState()
  const form = FORM[c.formId]
  if (!project || !form) return
  try {
    const m = await import('./pdf')
    await m.exportPdf(c, form, project, settings)
  } catch (e) {
    console.error(e)
    toast('The PDF could not be created on this device.')
  }
}

export function NewCertModal({ onClose }: { onClose: () => void }) {
  const p = useProject()
  const [q, setQ] = useState('')
  const s = q.trim().toLowerCase()
  const create = (f: FormDef) => {
    const { settings, mutate, setSettings, setUi } = useStore.getState()
    const cert = newCertificate(f.id, p, settings)
    mutate((d) => void d.certificates.unshift(cert))
    setSettings((x) => void (x.certSeq += 1))
    setUi({ certId: cert.id })
    onClose()
  }
  return (
    <Modal wide title="New certificate" onClose={onClose}>
      <div style={{ position: 'relative', marginBottom: 10 }}>
        <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--faint)' }} />
        <input className="input" style={{ paddingLeft: 32 }} placeholder="Search forms…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search forms" />
      </div>
      {FORM_CATEGORIES.map((cat) => {
        const list = FORMS.filter((f) => f.category === cat && (!s || `${f.title} ${f.short} ${f.standard} ${f.description}`.toLowerCase().includes(s)))
        if (!list.length) return null
        return (
          <div key={cat} style={{ marginBottom: 14 }}>
            <div className="section-title">{cat}</div>
            <div className="grid c2">
              {list.map((f) => (
                <button key={f.id} className="card click" style={{ textAlign: 'left' }} onClick={() => create(f)}>
                  <div className="row" style={{ alignItems: 'flex-start' }}>
                    <span className="proj-ico">
                      <FileText size={18} />
                    </span>
                    <div className="grow">
                      <div className="bold">{f.title}</div>
                      <div className="tiny faint">{f.standard}</div>
                      <div className="small muted" style={{ marginTop: 4 }}>
                        {f.description}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )
      })}
      <p className="tiny faint">Each certificate starts filled in from this project: client and address, supply and earthing, boards, circuits and the test results you have recorded.</p>
    </Modal>
  )
}

export function CertsTab() {
  const p = useProject()
  const ui = useUi()
  const { setUi, mutate, toast, setSettings } = useStore.getState()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | Certificate['status']>('all')
  const [adding, setAdding] = useState(false)
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return p.certificates
      .filter((c) => status === 'all' || c.status === status)
      .filter((c) => {
        const f = FORM[c.formId]
        return !s || `${c.number} ${f?.title ?? ''} ${f?.short ?? ''} ${str(c.data.clientName)} ${str(c.data.siteAddress)}`.toLowerCase().includes(s)
      })
  }, [p.certificates, q, status])

  if (ui.certId && p.certificates.some((c) => c.id === ui.certId)) return <CertEditor id={ui.certId} />

  const count = (s: Certificate['status']) => p.certificates.filter((c) => c.status === s).length
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">Certificates</div>
        <div className="grow" style={{ position: 'relative', maxWidth: 360 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search certificates…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search certificates" />
        </div>
        <span className="grow desk-only" />
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Plus size={16} /> <span className="desk-only">New certificate</span>
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap12">
          {p.certificates.length === 0 ? (
            <div className="card">
              <Empty icon={<FilePlus2 size={26} />} title="No certificates yet" text="EIC, EICR, Minor Works, fire alarm, emergency lighting, EV, solar and site safety forms — each one starts filled in from this project, so you only add what you measured and saw.">
                <button className="btn primary" onClick={() => setAdding(true)}>
                  Start a certificate
                </button>
              </Empty>
            </div>
          ) : (
            <>
              <div className="row wrap" style={{ gap: 6 }}>
                <button className={`btn sm ${status === 'all' ? 'on' : ''}`} onClick={() => setStatus('all')}>
                  All {p.certificates.length}
                </button>
                {(['draft', 'complete', 'issued'] as const).map((s) => (
                  <button key={s} className={`btn sm ${status === s ? 'on' : ''}`} onClick={() => setStatus(status === s ? 'all' : s)}>
                    {statusLabel(s)} {count(s)}
                  </button>
                ))}
              </div>
              <div className="grid cards">
                {list.map((c) => {
                  const f = FORM[c.formId]
                  if (!f) return null
                  const pct = Math.round(certProgress(f, c) * 100)
                  const out = outcomeOf(f, c)
                  return (
                    <div key={c.id} className="card click col gap4" role="button" tabIndex={0} onClick={() => setUi({ certId: c.id })} onKeyDown={(e) => e.key === 'Enter' && setUi({ certId: c.id })}>
                      <div className="row" style={{ alignItems: 'flex-start' }}>
                        <span className="proj-ico">
                          <FileText size={18} />
                        </span>
                        <div className="grow">
                          <div className="bold ellipsis">{f.short}</div>
                          <div className="tiny muted ellipsis">
                            {c.number} · {f.standard}
                          </div>
                        </div>
                        <span className={`chip ${statusChip(c.status)}`}>{statusLabel(c.status)}</span>
                      </div>
                      <div className="progress" aria-label={`${pct}% filled in`}>
                        <i style={{ width: `${pct}%` }} />
                      </div>
                      <div className="row wrap small muted" style={{ gap: 6 }}>
                        <span>{pct}% filled in</span>
                        <span>· edited {fmtDate(c.updated)}</span>
                        {out && <span className={`chip ${out.cls}`}>{out.label}</span>}
                      </div>
                      <div className="row" style={{ gap: 4, marginTop: 2 }}>
                        <button
                          className="btn sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            void downloadPdf(c)
                          }}
                        >
                          <FileDown size={14} /> PDF
                        </button>
                        <button
                          className="btn sm"
                          title="Start a new certificate with the same details"
                          onClick={(e) => {
                            e.stopPropagation()
                            const { settings } = useStore.getState()
                            const now = new Date().toISOString()
                            const copy: Certificate = { ...c, id: uid(), number: `${f.prefix}-${String(settings.certSeq).padStart(4, '0')}`, status: 'draft', issued: undefined, created: now, updated: now, data: JSON.parse(JSON.stringify(c.data)) as Record<string, unknown> }
                            mutate((d) => void d.certificates.unshift(copy))
                            setSettings((x) => void (x.certSeq += 1))
                            toast(`Copied as ${copy.number}`)
                          }}
                        >
                          <Copy size={14} /> Copy
                        </button>
                        <span className="grow" />
                        <button
                          className="icon-btn sm"
                          aria-label="Delete certificate"
                          onClick={async (e) => {
                            e.stopPropagation()
                            if (await confirmDialog('Delete this certificate?', `${c.number} will be removed from this project. You can undo this.`)) mutate((d) => void (d.certificates = d.certificates.filter((x) => x.id !== c.id)))
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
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
      {adding && <NewCertModal onClose={() => setAdding(false)} />}
    </>
  )
}
