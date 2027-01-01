// On the Send sheet of a quote or an invoice: put it in the customer's account, picked from a list of them or by the email
// that is on it. Somebody with no account yet can have it in one as well: they are sent a link to it, and pay nothing to see it.

import { Check, CloudUpload, Search, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { doneSending, type PaperAt, paperNo } from '../features/papers'
import { markSent } from '../features/SendPaper'
import type { Project, Quote } from '../model/types'
import { Some } from '../ui/Arrange'
import { Toggle } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { type Contact, findPeople, goodEmail, tidy } from './contacts'
import { NewPerson } from './LetIn'
import { putPaper, sentFor, usePapers } from './papers'
import { askToJoin, contacts, copiesOf, give, NOT_EMAILED } from './share'
import { useAccount } from './state'
import { letThemKnow, linkFor, sayTo } from './words'

type Props = {
  at: PaperAt
  p: Project
  q: Quote
  total: number
  name: string
  email: string
  /** Once it is ready, with who it is for on it. */
  file?: { blob: Blob; name: string }
  onPick: (c: { name: string; email: string }) => void
}

export default function PaperTo({ at, p, q, total, name, email, file, onPick }: Props) {
  const me = useAccount((s) => s.me)
  const offline = useAccount((s) => s.offline)
  const sent = usePapers((s) => s.list)
  const [all, setAll] = useState<Contact[]>()
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  /** Somebody new, for the creator to say whether they pay for the rest. */
  const [letIn, setLetIn] = useState(false)
  /** Whose accounts the job is in, to look round. */
  const [copies, setCopies] = useState<string[]>()
  /** Whether they are to see it in 3D as well. Until that is said: if they have the job to look round already. */
  const [show, setShow] = useState<boolean>()
  const shows = at.kind === 'quote' && !!me?.may && !!q.proposes?.length
  useEffect(() => {
    let live = true
    if (shows)
      copiesOf(p.id).then(
        (x) => live && setCopies(x.map((c) => c.customer_email)),
        () => live && setCopies([]),
      )
    contacts().then(
      (x) => live && setAll(x),
      () => live && setAll([]),
    )
    return () => {
      live = false
    }
    // who has it does not change as it is looked at
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const list = useMemo(() => all?.filter((c) => c.kind === 'customer') ?? [], [all])
  if (!me?.may) return null
  if (offline) return <p className="small muted">There is no connection just now, so it cannot go into anybody’s account. The PDF can still be sent.</p>
  if (!all) return null
  const creator = me.role === 'creator'
  const to = tidy(email)
  const known = list.find((c) => c.email === to)
  const in3d = shows && (show ?? !!copies?.includes(to))
  const called = known?.name || name.trim()
  const has = sentFor(sent, p, at.paper, at.kind).some((x) => x.customer_email === to)
  const word = at.kind === 'invoice' ? 'invoice' : 'quote'
  const look = at.kind === 'quote' ? ', to look at and say yes or no to' : ', to look at and keep'
  const about = `Your ${word} ${paperNo(q, at.kind)} is in your account on EProject now${look}.`
  const fresh = `I have put your ${word} ${paperNo(q, at.kind)} in an account for you on EProject${look}.`
  const into = () => putPaper(p, q, at.kind, total, to, file!.blob)
  const gone = async (said: string, more?: { label: string; run: () => void }) => {
    await markSent(at, said, more)
    // only what is on a quote that has gone is shown to them, so their copy goes after it
    if (in3d) await give([p.id], to, undefined, called)
    doneSending()
  }
  const tell = letThemKnow({ name: called, role: 'customer' }, about)
  const put = async () => {
    if (!file) return
    if (creator && !known?.joined && !known?.id) return setLetIn(true)
    setBusy(true)
    await tryTo(async () => {
      if (known?.joined) {
        await into()
        return gone(`Sent. It is in ${called || to}’s account now`, tell)
      }
      if (known?.id) {
        const link = await linkFor({ id: known.id, email: to, name: called, role: 'customer', free: !!known.free, about: fresh, see: true })
        await into()
        await gone('It is there for them')
        return sayTo(link)
      }
      const { already, unsent } = await askToJoin(to, called)
      await into()
      await (already ? gone(`Sent. It is in ${called || to}’s account now`, tell) : gone(unsent ? NOT_EMAILED : `Sent. An email is on its way to ${to}, with a way in to it`))
    })
    setBusy(false)
  }
  const found = findPeople(list, typed, 'all')
  const good = goodEmail(email)
  // an engineer is not told whether somebody they have never sent anything to has joined
  const unsure = !creator && !known?.joined && known?.joined !== false
  return (
    <div className="card tight col gap8" data-tour="paper-account">
      <div>
        <b>Into their account</b>
        <div className="small muted">
          {known?.joined
            ? `${called || 'This customer'} has an account. They can open the ${word} in the app${at.kind === 'quote' ? ' and say yes or no to it' : ''}.`
            : good
              ? `${unsure ? 'If they have no account yet, they' : `${called || 'This customer'} has not joined yet. They`} are ${creator ? 'sent a link' : 'asked to join'}, and there is nothing to pay to see the ${word}.`
              : list.length
                ? 'Choose a customer, or put their email in above.'
                : 'Put their email in above. There is nothing to pay to see it.'}
        </div>
      </div>
      {shows && good && copies && (
        <Toggle
          label={
            <>
              Show them it in 3D as well
              <span className="small muted" style={{ display: 'block' }}>
                {copies.includes(to) ? 'The build in their account is brought up to date, with all of this where it would go.' : 'The build goes in their account as well, with all of this where it would go.'}
              </span>
            </>
          }
          checked={in3d}
          onChange={setShow}
        />
      )}
      {(good || (list.length > 0 && !open)) && (
        <div className="row wrap gap8">
          {good && (
            <button className={`btn ${known?.joined ? 'primary' : ''}`} disabled={busy || !file} onClick={() => void put()}>
              <CloudUpload size={16} /> {busy ? 'Sending…' : has ? 'Bring theirs up to date' : known?.joined ? `Send it to ${called.split(' ')[0] || 'them'}` : creator ? 'Send them a link to it' : 'Send it to their account'}
            </button>
          )}
          {list.length > 0 &&
            (good ? (
              <button className="btn ghost" onClick={() => setOpen(!open)}>
                Somebody else
              </button>
            ) : (
              <button className="btn" onClick={() => setOpen(true)}>
                <Search size={16} /> Choose a customer
              </button>
            ))}
        </div>
      )}
      {open && (
        <>
          {list.length > 5 && (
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
                      <span className="bold two-lines">{c.name || c.email}</span>
                      {c.name && <span className="tiny muted two-lines">{c.email}</span>}
                    </span>
                    {c.joined === false && <span className="chip">Not joined yet</span>}
                    {c.email === to && <Check size={15} />}
                  </button>
                ))
              }
            </Some>
            {!found.length && <p className="small muted">Nobody matches that.</p>}
          </div>
        </>
      )}
      {letIn && file && (
        <NewPerson
          start={{ role: 'customer', email: to, name: called, fixed: true, about: fresh, see: true }}
          onClose={() => setLetIn(false)}
          onMade={async () => {
            await into()
            await gone('It is there for them')
          }}
        />
      )}
    </div>
  )
}
