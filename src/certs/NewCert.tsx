// Starting a certificate: which form, what it is for, or which earlier one it
// starts from.

import { ArrowLeft, Copy, FileText, Search } from 'lucide-react'
import { useState } from 'react'
import { useProject } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { fmtDate, Modal, Toggle } from '../ui/kit'
import { startCertificate, startFrom } from './actions'
import { ScopePicker } from './CertDialogs'
import './certs.css'
import { coverSummary, takesCircuits, uncertified } from './covers'
import { FORM, FORM_CATEGORIES, FORMS } from './forms'
import type { Carry } from './life'
import { certNo } from './numbering'
import { statusLabel } from './register'
import type { FormDef } from './schema'

/** What to bring over from an earlier certificate. */
export function NewFrom({ src, onClose, onBack }: { src: Certificate; onClose: () => void; onBack?: () => void }) {
  const form = FORM[src.formId]
  const [c, setC] = useState<Carry>({ details: true, schedule: true, results: false, obs: false })
  const set = (patch: Partial<Carry>) => setC((x) => ({ ...x, ...patch }))
  const rows = form.sections.some((s) => s.kind === 'boards' || s.kind === 'table')
  const found = form.sections.some((s) => s.kind === 'observations' || s.kind === 'checklist')
  return (
    <Modal
      title={`New one from ${certNo(src)}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onBack ?? onClose}>
            {onBack ? 'Back' : 'Cancel'}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              startFrom(src, c)
              onClose()
            }}
          >
            Start it
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        <p className="small muted">A new draft with a number of its own. Signatures and dates never come over.</p>
        <Toggle label="Client, address, supply and installation details" checked={c.details} onChange={(v) => set({ details: v })} />
        {rows && <Toggle label={form.sections.some((s) => s.kind === 'boards') ? 'Boards and circuits on the schedules' : 'The items listed'} checked={c.schedule || c.results} onChange={(v) => set({ schedule: v, ...(v ? {} : { results: false }) })} />}
        <Toggle label="Readings and results" checked={c.results} onChange={(v) => set({ results: v })} />
        {c.results && <div className="small" style={{ color: 'var(--warn)' }}>Only bring readings over if they still stand. They were taken for {certNo(src)}, not for this one.</div>}
        {found && <Toggle label="Inspection outcomes and observations" checked={c.obs} onChange={(v) => set({ obs: v })} />}
      </div>
    </Modal>
  )
}

export function NewCertModal({ onClose, start }: { onClose: () => void; start?: { formId?: string; scope?: ID[] } }) {
  const p = useProject()
  const [q, setQ] = useState('')
  const [form, setForm] = useState<FormDef | undefined>(start?.formId ? FORM[start.formId] : undefined)
  const [scope, setScope] = useState<ID[] | undefined>(start?.scope)
  const [src, setSrc] = useState<Certificate>()
  const [older, setOlder] = useState(false)
  const [afresh, setAfresh] = useState(true)
  const s = q.trim().toLowerCase()
  const tested = p.circuits.filter((c) => Object.entries(c.test ?? {}).some(([k, v]) => k !== 'marks' && k !== 'remarks' && k !== 'date' && v !== undefined))
  // a report on a job that already has a certificate: those readings are most likely from the last time
  const repeat = form?.id === 'eicr' && tested.length > 0 && p.certificates.some((c) => c.status === 'issued' && takesCircuits(c.formId))
  const create = (id: string, circuits?: ID[]) => {
    startCertificate(id, { scope: circuits, afresh: repeat && afresh })
    onClose()
  }
  const choose = (f: FormDef) => {
    // only a form for circuits has anything to choose, and only where there are circuits
    if (!takesCircuits(f.id) || !p.circuits.length) return create(f.id)
    const added = uncertified(p)
    if (f.id === 'meiwc') setScope(added.length === 1 ? [added[0].id] : [])
    setForm(f)
  }

  if (src) return <NewFrom src={src} onClose={onClose} onBack={() => setSrc(undefined)} />

  if (form) {
    const one = form.id === 'meiwc'
    const none = !!scope && scope.length === 0
    return (
      <Modal
        title={`${form.short}: what is it for?`}
        onClose={onClose}
        footer={
          <>
            <button className="btn" onClick={() => setForm(undefined)}>
              <ArrowLeft size={15} /> Forms
            </button>
            <button className="btn primary" disabled={none && !one} onClick={() => create(form.id, none ? undefined : scope)}>
              Start it
            </button>
          </>
        }
      >
        <div className="cx-root col gap12">
          {one && <p className="small muted">A Minor Works certificate is for an addition or alteration to one circuit. Choose which, or start it blank.</p>}
          <ScopePicker value={scope} onChange={setScope} one={one} />
          {repeat && (
            <div className="card tight">
              <Toggle label="Leave off the readings already in the project" checked={afresh} onChange={setAfresh} />
              <span className="tiny muted">There {tested.length === 1 ? 'is 1 circuit' : `are ${tested.length} circuits`} with readings, and this job has been certified before. Leave them off for a new inspection; anything you type on the Test tab from now on can still be pulled in.</span>
            </div>
          )}
        </div>
      </Modal>
    )
  }

  return (
    <Modal wide title="New certificate" onClose={onClose}>
      <div className="cx-root">
        <div style={{ position: 'relative', marginBottom: 10 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search forms…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search forms" />
        </div>
        {p.certificates.length > 0 && !s && (
          <div style={{ marginBottom: 14 }}>
            <button type="button" className="btn" aria-expanded={older} onClick={() => setOlder(!older)}>
              <Copy size={15} /> Start from one already on this job
            </button>
            {older && (
              <div className="list" style={{ marginTop: 8 }}>
                {p.certificates.map((c) => {
                  const f = FORM[c.formId]
                  return f ? (
                    <button key={c.id} type="button" className="list-item" onClick={() => setSrc(c)}>
                      <span className="grow" style={{ minWidth: 0 }}>
                        <span className="bold ellipsis" style={{ display: 'block' }}>
                          {certNo(c)} · {f.short}
                        </span>
                        <span className="tiny muted ellipsis" style={{ display: 'block' }}>
                          {[statusLabel(c), c.issued && fmtDate(c.issued), coverSummary(p, c)].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </button>
                  ) : null
                })}
              </div>
            )}
          </div>
        )}
        {FORM_CATEGORIES.map((cat) => {
          const list = FORMS.filter((f) => f.category === cat && (!s || `${f.title} ${f.short} ${f.standard} ${f.description}`.toLowerCase().includes(s)))
          if (!list.length) return null
          return (
            <div key={cat} style={{ marginBottom: 14 }}>
              <div className="section-title">{cat}</div>
              <div className="cx-forms">
                {list.map((f) => (
                  <button key={f.id} type="button" className="card click" style={{ textAlign: 'left' }} onClick={() => choose(f)}>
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
      </div>
    </Modal>
  )
}
