// Two things put right after a certificate has been started: the wrong form, and the wrong job.

import { Search } from 'lucide-react'
import { useState } from 'react'
import { whoWhere } from '../model/party'
import { useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { fmtDate, Modal } from '../ui/kit'
import { moveCert, putOnForm } from './actions'
import './certs.css'
import { formOf, pickId, pickName, pickOf, pickOn } from './forms'
import { nameAndNo } from './names'
import { usePageBack, type Looking } from './pickAt'
import { Named, PickForm, PickTitle } from './PickForm'
import { workOf } from './picking'
import { useOnePress } from './pressed'

function Find({ q, setQ, say }: { q: string; setQ: (s: string) => void; say: string }) {
  return (
    <div style={{ position: 'relative', marginBottom: 10 }}>
      <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--faint)' }} />
      <input className="input" style={{ paddingLeft: 32 }} placeholder={say} value={q} onChange={(e) => setQ(e.target.value)} aria-label={say} />
    </div>
  )
}

export function ChangeForm({ cert, onClose }: { cert: Certificate; onClose: () => void }) {
  const now = pickOf(pickOn(cert)) ?? formOf(cert)!
  // it is most likely one of the same kind of work that it should have been
  const [at, setAt] = useState<Looking>({ q: '', page: workOf(now)?.id })
  const back = usePageBack(at, setAt)
  useOnePress()
  return (
    <Modal title={<PickTitle at={at} go={setAt} asks>Which form should it be?</PickTitle>} wide onBack={at.q ? back : undefined} onClose={onClose}>
      <PickForm
        at={at}
        go={setAt}
        now={now}
        say={`It is “${pickName(now)}” now. What you have filled in goes across wherever the other one asks for it too, and you can undo it.`}
        onPick={(f) => {
          putOnForm(cert, pickId(f))
          onClose()
        }}
      />
    </Modal>
  )
}

export function MoveCert({ cert, onClose }: { cert: Certificate; onClose: () => void }) {
  const here = useStore((s) => s.project?.id)
  const index = useStore((s) => s.index)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const s = q.trim().toLowerCase()
  const jobs = index.filter((m) => !m.sharedBy && !m.example && m.id !== here && (!s || `${m.name} ${m.siteAddress} ${m.clientName}`.toLowerCase().includes(s)))
  return (
    <Modal
      title={<Named>{`Move ${nameAndNo(cert)} to another build`}</Named>}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
      }
    >
      <div className="cx-root">
        <p className="small muted" style={{ marginBottom: 10 }}>
          {cert.file ? 'It goes as it is, with its PDF.' : 'What you have typed on it goes with it. The client, the address and anything else it had from this build are taken from the right one.'}
        </p>
        {index.length > 6 && <Find q={q} setQ={setQ} say="Search builds" />}
        {jobs.length === 0 && <p className="small muted">{s ? 'No build matches that.' : 'There is no other build to move it to yet.'}</p>}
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
