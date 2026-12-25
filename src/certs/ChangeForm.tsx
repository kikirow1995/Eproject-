// Two things put right after a certificate has been started: the wrong form, and the wrong job.

import { Search } from 'lucide-react'
import { useState } from 'react'
import { whoWhere } from '../model/party'
import { useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { fmtDate, Modal } from '../ui/kit'
import { moveCert, putOnForm } from './actions'
import './certs.css'
import { FORM, FORM_CATEGORIES, FORMS } from './forms'
import { nameAndNo } from './names'

function Find({ q, setQ, say }: { q: string; setQ: (s: string) => void; say: string }) {
  return (
    <div style={{ position: 'relative', marginBottom: 10 }}>
      <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--faint)' }} />
      <input className="input" style={{ paddingLeft: 32 }} placeholder={say} value={q} onChange={(e) => setQ(e.target.value)} aria-label={say} />
    </div>
  )
}

export function ChangeForm({ cert, onClose }: { cert: Certificate; onClose: () => void }) {
  const [q, setQ] = useState('')
  const s = q.trim().toLowerCase()
  return (
    <Modal
      title="Which form should it be?"
      wide
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
      }
    >
      <div className="cx-root">
        <p className="small muted" style={{ marginBottom: 10 }}>
          It is {/^[aeiou]/i.test(FORM[cert.formId].short) ? 'an' : 'a'} {FORM[cert.formId].short} now. Tap the right one: what you have filled in goes across wherever the new form asks for the same thing, and you can undo it.
        </p>
        <Find q={q} setQ={setQ} say="Search forms" />
        {FORM_CATEGORIES.map((cat) => {
          const list = FORMS.filter((f) => f.category === cat && (!s || `${f.short} ${f.title}`.toLowerCase().includes(s)))
          if (!list.length) return null
          return (
            <section key={cat} style={{ marginBottom: 14 }}>
              <div className="section-title">{cat}</div>
              <div className="grid c2">
                {list.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`card click tight ${f.id === cert.formId ? 'sel' : ''}`}
                    style={{ textAlign: 'left' }}
                    onClick={() => {
                      putOnForm(cert, f.id)
                      onClose()
                    }}
                  >
                    <div className="bold">{f.short}</div>
                    <div className="small muted">{f.title}</div>
                  </button>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </Modal>
  )
}

export function MoveCert({ cert, onClose }: { cert: Certificate; onClose: () => void }) {
  const here = useStore((s) => s.project?.id)
  const index = useStore((s) => s.index)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const s = q.trim().toLowerCase()
  const jobs = index.filter((m) => !m.sharedBy && m.id !== here && (!s || `${m.name} ${m.siteAddress} ${m.clientName}`.toLowerCase().includes(s)))
  return (
    <Modal
      title={`Move ${nameAndNo(cert)} to another job`}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
      }
    >
      <div className="cx-root">
        <p className="small muted" style={{ marginBottom: 10 }}>
          {cert.file ? 'It goes as it is, with its PDF.' : 'What you have typed on it goes with it. The client, the address and anything else it had from this job are taken from the right one.'}
        </p>
        {index.length > 6 && <Find q={q} setQ={setQ} say="Search jobs" />}
        {jobs.length === 0 && <p className="small muted">{s ? 'No job matches that.' : 'There is no other job to move it to yet.'}</p>}
        <div className="col gap8">
          {jobs.map((m) => (
            <button
              key={m.id}
              type="button"
              className="card click tight"
              style={{ textAlign: 'left' }}
              disabled={busy}
              onClick={() => {
                setBusy(true)
                void moveCert(cert, m.id, m.name).then(() => onClose())
              }}
            >
              <div className="bold two-lines">{m.name}</div>
              <div className="small muted two-lines">{[whoWhere(m, true), `updated ${fmtDate(m.updated)}`].filter(Boolean).join(' · ')}</div>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}
