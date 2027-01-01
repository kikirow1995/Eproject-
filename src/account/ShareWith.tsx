// Sending a build to a customer or to another engineer: pick them from the list, and see who has it already.
// Beside the older way, a file sent to them, which still works.

import { ChevronRight, CloudUpload, Eye, HardHat, Link as LinkIcon, Mail, UserPlus, UserRound } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { keepShare } from '../features/Share'
import { sayShare } from '../model/share'
import { useProject, useStore } from '../model/store'
import type { ID, ShareOpts } from '../model/types'
import { FindBox, Some } from '../ui/Arrange'
import { confirmDialog, fmtDate, Seg } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { type Contact, findPeople, startOf, tidy, type Which, withClient } from './contacts'
import { NewPerson } from './LetIn'
import { SendSheet } from './SendSheet'
import { behind, contacts, copiesOf, customers, give, invite, sendTo, sentOf, sharedWords, stopSharing, takeBack, theirCopies, type CopyLine, type Customer, type SendTo, type SentLine } from './share'
import { useAccount } from './state'
import { linkFor, offerWords, sayTo } from './words'

export default function ShareWith() {
  const p = useProject()
  const index = useStore((s) => s.index)
  const me = useAccount((s) => s.me)
  const offline = useAccount((s) => s.offline)
  const [copies, setCopies] = useState<CopyLine[]>()
  const [all, setAll] = useState<CopyLine[]>([])
  const [sent, setSent] = useState<SentLine[]>([])
  const [people, setPeople] = useState<Customer[]>([])
  const [list, setList] = useState<Contact[]>()
  const [wrong, setWrong] = useState(false)
  const [to, setTo] = useState<Contact | { email: string; name: string; kind: Contact['kind'] }>()
  const [busy, setBusy] = useState('')
  /** Shared with by an engineer, and with no account: for the creator to say whether they pay. */
  const [letIn, setLetIn] = useState<string>()
  const creator = me?.role === 'creator'
  const load = useCallback(async () => {
    // whichever of these can be had is shown: one not coming does not hold up the others
    await Promise.all([
      (async () => {
        const got = await copiesOf(p.id)
        const emails = got.map((c) => c.customer_email)
        const [who, theirs] = await Promise.all([customers(emails), theirCopies(p.id, emails)])
        setPeople(who)
        setAll(theirs)
        setCopies(got)
      })().catch(() => setCopies((x) => x ?? [])),
      sentOf(p.id).then(setSent, () => undefined),
      contacts().then(
        (x) => {
          setList(x)
          setWrong(false)
        },
        () => setWrong(true),
      ),
    ])
  }, [p.id])
  useEffect(() => void load(), [load])
  const everyone = useMemo(() => list && withClient(list, p.client), [list, p.client])
  const asked = useStore((s) => s.ui.sendTo)
  useEffect(() => {
    if (!asked || !everyone || !copies) return
    setTo(everyone.find((c) => c.email === tidy(asked)) ?? { email: tidy(asked), name: '', kind: 'customer' })
    useStore.getState().setUi({ sendTo: undefined })
  }, [asked, everyone, copies])
  if (!me) return null

  const doing = async (what: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(what)
    const ok = await tryTo(fn, done)
    await load()
    setBusy('')
    return ok
  }
  const send = async (x: SendTo, o: ShareOpts, also: ID[]) => {
    const { mutate, toast } = useStore.getState()
    if (x.kind === 'customer') {
      keepShare(o)
      const { name, email } = p.client
      // the job says who it is for, if it did not
      if (!email.trim() && (!name.trim() || tidy(name) === tidy(x.name)))
        mutate((d) => {
          d.client.email = tidy(x.email)
          d.client.name = d.client.name.trim() || x.name
        })
    }
    const ok = await doing('send', async () => {
      const { said, link, tell } = await sendTo([p.id, ...also], x, o)
      if (link) sayTo(link)
      else if (tell) offerWords(said, { name: x.name, role: x.kind }, tell)
      else toast(said, 8000)
    })
    if (ok) setTo(undefined)
  }
  const hasIt = (email: string) => {
    if (copies?.some((c) => c.customer_email === email)) return 'Has it'
    const x = sent.find((y) => y.to_email === email)
    return x?.status === 'taken' ? 'Has it' : x?.status === 'waiting' ? 'Sent' : undefined
  }
  const nameOf = (email: string) => (tidy(p.client.email) === email ? p.client.name.trim() : '')
  /** The jobs that this person has a copy of from before they were last changed. */
  const old = (email: string): ID[] =>
    all.flatMap((c) => {
      const m = c.customer_email === email && (c.job_id === (p.from?.id ?? p.id) ? { id: p.id, updated: p.updated } : index.find((x) => !x.sharedBy && (x.from?.id ?? x.id) === c.job_id))
      return m && behind(c, m) ? [m.id] : []
    })
  return (
    <>
      {((copies?.length ?? 0) > 0 || sent.length > 0) && (
        <div className="card who" data-tour="who-has-it">
          <div className="section-title">Who has it</div>
          {copies?.map((c) => {
            const who = people.find((x) => x.email === c.customer_email)
            const name = who?.name || c.to_name || nameOf(c.customer_email) || c.customer_email
            const late = behind(c, p)
            const more = old(c.customer_email)
            return (
              <div key={c.id} className="who-line has-it">
                <UserRound size={17} color="var(--muted)" />
                <div className="grow">
                  <div className="row wrap" style={{ gap: 6 }}>
                    <span className="bold two-lines">{name}</span>
                    {!who?.joined ? <span className="chip warn">Not joined yet</span> : who.can_see ? <span className="chip ok">Can see it</span> : <span className="chip warn">Joined, not paying</span>}
                    {!late && <span className="chip ok">Up to date</span>}
                  </div>
                  <div className="tiny muted">
                    {late ? 'The build has changed since' : 'As it was on'} {fmtDate(c.shared_at)}
                    {c.o ? `. ${sayShare(c.o)}` : ''}.
                  </div>
                </div>
                <div className="acts">
                  {me.may && late && (
                    <button className="btn sm primary" disabled={!!busy || offline} onClick={() => void doing(c.id, () => give([p.id], c.customer_email), `${name} has it as it is now.`)}>
                      <CloudUpload size={15} /> {busy === c.id ? 'One moment…' : 'Bring up to date'}
                    </button>
                  )}
                  {me.may && more.length > (late ? 1 : 0) && (
                    <button className="btn sm" disabled={!!busy || offline} onClick={() => void doing(c.id, () => give(more, c.customer_email), `${name} has all ${more.length} as they are now.`)}>
                      <CloudUpload size={15} /> {late ? `All ${more.length} of theirs` : `${more.length} other${more.length === 1 ? '' : 's'} of theirs`}
                    </button>
                  )}
                  {!who?.joined && (
                    <button
                      className="btn sm"
                      disabled={!!busy}
                      onClick={() => {
                        if (creator && !who?.id) return setLetIn(c.customer_email)
                        void doing(c.id, async () => {
                          if (who?.id) sayTo(await linkFor({ id: who.id, email: who.email, name: who.name, role: 'customer', free: who.free, about: sharedWords(p.name) }))
                          else useStore.getState().toast(await invite(c.customer_email, who?.name ?? nameOf(c.customer_email)), 8000)
                        })
                      }}
                    >
                      {creator ? <LinkIcon size={15} /> : <Mail size={15} />} {creator ? 'Send their link' : 'Ask again'}
                    </button>
                  )}
                  {me.may && (
                    <button className="btn sm" disabled={!!busy || offline} onClick={() => setTo(everyone?.find((x) => x.email === c.customer_email) ?? { email: c.customer_email, name: who?.name ?? '', kind: 'customer' })}>
                      <Eye size={15} /> What they see
                    </button>
                  )}
                  <button
                    className="btn sm ghost danger"
                    disabled={!!busy}
                    onClick={async () => (await confirmDialog(`Stop sharing with ${name}?`, 'They will not be able to see this build any more. You can share it with them again.', 'Stop sharing')) && void doing(c.id, () => stopSharing(c), 'No longer shared.')}
                  >
                    Stop
                  </button>
                </div>
              </div>
            )
          })}
          {sent.map((x) => (
            <div key={x.id} className="who-line has-it">
              <HardHat size={17} color="var(--muted)" />
              <div className="grow">
                <div className="row wrap" style={{ gap: 6 }}>
                  <span className="bold two-lines">{x.to_name || x.to_email}</span>
                  <span className={`chip ${x.status === 'taken' ? 'ok' : x.status === 'waiting' ? 'warn' : 'bad'}`}>{x.status === 'taken' ? 'Added to their builds' : x.status === 'waiting' ? 'Waiting for them to add it' : 'Turned down'}</span>
                </div>
                <div className="tiny muted two-lines">
                  {x.to_name ? `${x.to_email} · ` : ''}sent {fmtDate(x.sent_at)}
                </div>
              </div>
              {x.status === 'waiting' && (
                <div className="acts">
                  <button className="btn sm ghost danger" disabled={!!busy} onClick={() => void doing(x.id, () => takeBack(x.id), 'Taken back.')}>
                    Take it back
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {me.may && (
        <div className="card who" data-tour="share-account">
          <div>
            <div className="section-title">{copies?.length || sent.length ? 'Send it to somebody else' : 'Who is it for?'}</div>
            <p className="small muted" style={{ marginTop: 4 }}>
              Tap a name to send it. A customer can look round it but not change it. An engineer gets the build to carry on with. Prices are never sent.
            </p>
          </div>
          {everyone ? (
            <People
              list={everyone}
              client={p.client.email}
              creator={creator}
              hasIt={hasIt}
              off={!!busy || offline}
              onPick={setTo}
              onNew={(typed) => {
                const start = startOf(typed)
                // nothing typed: the client, if the job says who they are but not how to reach them
                setTo({ ...start, name: start.name || (typed.trim() ? '' : p.client.email.trim() ? '' : p.client.name.trim()), kind: 'customer' })
              }}
            />
          ) : (
            <p className="small muted">{wrong || offline ? 'There is no connection just now, so your list cannot be shown. It needs a signal.' : 'Loading your list…'}</p>
          )}
        </div>
      )}
      {to && <SendSheet p={p} to={to} list={everyone ?? []} copies={copies ?? []} sent={sent} busy={!!busy} onSend={(x, o, also) => void send(x, o, also)} onClose={() => setTo(undefined)} />}
      {letIn && <NewPerson start={{ role: 'customer', email: letIn, name: nameOf(letIn), fixed: true, about: sharedWords(p.name) }} onClose={() => setLetIn(undefined)} onMade={load} />}
    </>
  )
}

/** Everybody there is, to look through or search, a tap on each to choose them. */
function People({ list, client, creator, hasIt, off, onPick, onNew }: { list: Contact[]; client: string; creator: boolean; hasIt: (email: string) => string | undefined; off: boolean; onPick: (c: Contact) => void; onNew: (typed: string) => void }) {
  const [q, setQ] = useState('')
  const [which, setWhich] = useState<Which>('all')
  const found = findPeople(list, q, which, client)
  const both = list.some((c) => c.kind === 'engineer') && list.some((c) => c.kind === 'customer')
  return (
    <>
      <div className="arr wide">
        {list.length > 5 && <FindBox value={q} onChange={setQ} placeholder="A name, a company, an email…" label="Search for who to send it to" mark="pick-search" />}
        {both && (
          <Seg<Which>
            value={which}
            onChange={setWhich}
            options={[
              { value: 'all', label: 'Everyone' },
              { value: 'customer', label: 'Customers' },
              { value: 'engineer', label: 'Engineers' },
            ]}
          />
        )}
      </div>
      {found.length > 0 && (
        <div className="pick-list" role="list" aria-label="People to send it to">
          <Some rows={found} first={12} every={`${which}:${q}`}>
            {(rows) =>
              rows.map((c) => (
                <button key={c.email} role="listitem" className="who-row" disabled={off || c.ours} onClick={() => onPick(c)}>
                  {c.kind === 'engineer' ? <HardHat size={18} color="var(--muted)" /> : <UserRound size={18} color="var(--muted)" />}
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="bold two-lines">{c.name || c.email}</span>
                    <span className="tiny muted two-lines">{[c.name && c.email, c.company].filter(Boolean).join(' · ') || (c.kind === 'engineer' ? 'Engineer' : 'Customer')}</span>
                  </span>
                  {c.ours ? (
                    <span className="chip">Has all your builds</span>
                  ) : hasIt(c.email) ? (
                    <span className="chip ok">{hasIt(c.email)}</span>
                  ) : c.email === tidy(client) ? (
                    <span className="chip accent">This build’s client</span>
                  ) : c.joined === false ? (
                    <span className="chip">Not joined yet</span>
                  ) : null}
                  {!c.ours && <ChevronRight size={17} color="var(--muted)" />}
                </button>
              ))
            }
          </Some>
        </div>
      )}
      {!found.length && <p className="small muted">{q.trim() ? `Nobody in your list matches “${q.trim()}”.` : creator ? 'There is nobody in your list yet.' : 'There is nobody in your list yet. Customers you share with, and clients whose email is on a build, are kept here.'}</p>}
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} disabled={off} onClick={() => onNew(q)} data-tour="pick-new">
        <UserPlus size={15} /> Somebody who is not here
      </button>
    </>
  )
}
