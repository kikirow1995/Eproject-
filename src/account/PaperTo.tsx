// On the Send sheet of a quote or an invoice: put it in the account of a customer who has one, picked from a
// list of them. For anybody else it goes as a PDF.

import { Check, CloudUpload, Search, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { doneSending, type PaperAt } from '../features/papers'
import { markSent } from '../features/SendPaper'
import type { Project, Quote } from '../model/types'
import { Some } from '../ui/Arrange'
import { tryTo } from './Account'
import './account.css'
import { type Contact, findPeople, goodEmail, tidy } from './contacts'
import { putPaper, sentFor, usePapers } from './papers'
import { contacts } from './share'
import { useAccount } from './state'

type Props = {
  at: PaperAt
  p: Project
  q: Quote
  total: number
  email: string
  /** Once it is ready, with who it is for on it. */
  file?: { blob: Blob; name: string }
  onPick: (c: { name: string; email: string }) => void
}

export default function PaperTo({ at, p, q, total, email, file, onPick }: Props) {
  const me = useAccount((s) => s.me)
  const offline = useAccount((s) => s.offline)
  const sent = usePapers((s) => s.list)
  const [list, setList] = useState<Contact[]>()
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    contacts().then(
      (x) => live && setList(x.filter((c) => c.kind === 'customer')),
      () => {},
    )
    return () => {
      live = false
    }
  }, [])
  const joined = useMemo(() => list?.filter((c) => c.joined) ?? [], [list])
  if (!me?.may) return null
  if (offline) return <p className="small muted">There is no connection just now, so it cannot go into anybody’s account. The PDF can still be sent.</p>
  const to = tidy(email)
  const known = joined.find((c) => c.email === to)
  const has = sentFor(sent, p, at.paper, at.kind).some((x) => x.customer_email === to)
  const word = at.kind === 'invoice' ? 'invoice' : 'quote'
  const put = async () => {
    if (!file) return
    setBusy(true)
    const ok = await tryTo(() => putPaper(p, q, at.kind, total, to, file.blob))
    setBusy(false)
    if (!ok) return
    await markSent(at, `Sent. It is in ${known?.name || to}’s account now`)
    doneSending()
  }
  const found = findPeople(joined, typed, 'all')
  return (
    <div className="card tight col gap8" data-tour="paper-account">
      <div>
        <b>Into their account</b>
        <div className="small muted">
          {known ? `${known.name || known.email} has an account. They can open the ${word} in the app${at.kind === 'quote' ? ' and say yes or no to it' : ''}.` : joined.length ? 'For a customer who has one. Pick them, or send it as a PDF below.' : 'None of your customers has an account yet, so send it as a PDF below.'}
        </div>
      </div>
      {known ? (
        <div className="row wrap gap8">
          <button className="btn primary" disabled={busy || !file} onClick={() => void put()}>
            <CloudUpload size={16} /> {busy ? 'Sending…' : has ? 'Bring theirs up to date' : `Send it to ${known.name.split(' ')[0] || 'them'}`}
          </button>
          <button className="btn ghost" onClick={() => setOpen(!open)}>
            Somebody else
          </button>
        </div>
      ) : joined.length ? (
        !open && (
          <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>
            <Search size={16} /> Pick a customer
          </button>
        )
      ) : null}
      {open && (
        <>
          {joined.length > 5 && (
            <label className="paper-find">
              <Search size={16} />
              <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="A name or an email" aria-label="Find a customer" />
            </label>
          )}
          <div className="pick-jobs">
            <Some rows={found} first={8} every={typed}>
              {(rows) =>
                rows.map((c) => (
                  <button
                    key={c.email}
                    className={`pick-job ${c.email === to ? 'on' : ''}`}
                    onClick={() => {
                      onPick({ name: c.name || c.email, email: c.email })
                      setOpen(false)
                    }}
                  >
                    <UserRound size={16} />
                    <span className="paper-words">
                      <span className="bold ellipsis">{c.name || c.email}</span>
                      {c.name && <span className="tiny muted ellipsis">{c.email}</span>}
                    </span>
                    {c.email === to && <Check size={15} />}
                  </button>
                ))
              }
            </Some>
            {!found.length && <p className="small muted">Nobody matches that.</p>}
          </div>
        </>
      )}
      {!known && goodEmail(email) && has && <p className="small muted">It was put in their account before.</p>}
    </div>
  )
}
