// Sending a build to a customer or to another engineer: pick them from the list, and see who has it already.
// Above the older way, a file sent to them, which still works.

import { Check, ChevronRight, CloudUpload, HardHat, Link as LinkIcon, Mail, Search, UserPlus, UserRound } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ShareOpts } from '../model/share'
import { useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { confirmDialog, fmtDate, Seg } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { ask } from './api'
import { type Contact, findPeople, startOf, tidy, type Which, withClient } from './contacts'
import { SendLink, type LinkTo } from './SendLink'
import { SendSheet } from './SendSheet'
import { contacts, copiesOf, customers, give, invite, sendTo, sentOf, stopSharing, takeBack, type CopyLine, type Customer, type SendTo, type SentLine } from './share'
import { useAccount } from './state'

/** More than this is slow to draw on an old phone: the rest come with a tap, or by typing. */
const FEW = 300

export default function ShareWith({ o, also }: { o: ShareOpts; also: ID[] }) {
  const p = useProject()
  const me = useAccount((s) => s.me)
  const offline = useAccount((s) => s.offline)
  const [copies, setCopies] = useState<CopyLine[]>()
  const [sent, setSent] = useState<SentLine[]>([])
  const [people, setPeople] = useState<Customer[]>([])
  const [list, setList] = useState<Contact[]>()
  const [wrong, setWrong] = useState(false)
  const [to, setTo] = useState<Contact | { email: string; name: string; kind: Contact['kind'] }>()
  const [busy, setBusy] = useState('')
  const [link, setLink] = useState<LinkTo>()
  const creator = me?.role === 'creator'
  const load = useCallback(async () => {
    // whichever of these can be had is shown: one not coming does not hold up the others
    await Promise.all([
      (async () => {
        const got = await copiesOf(p.id)
        setPeople(await customers(got.map((c) => c.customer_email)))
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
  const all = useMemo(() => list && withClient(list, p.client), [list, p.client])
  if (!me) return null

  const doing = async (what: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(what)
    const ok = await tryTo(fn, done)
    await load()
    setBusy('')
    return ok
  }
  const send = async (x: SendTo) => {
    const ok = await doing('send', async () => {
      const { said, link: theirs } = await sendTo([p.id, ...also], x, o)
      if (theirs) setLink(theirs)
      else useStore.getState().toast(said, 8000)
    })
    if (ok) setTo(undefined)
  }
  const hasIt = (email: string) => {
    if (copies?.some((c) => c.customer_email === email)) return 'Has it'
    const x = sent.find((y) => y.to_email === email)
    return x?.status === 'taken' ? 'Has it' : x?.status === 'waiting' ? 'Sent' : undefined
  }
  const copy = to && copies?.find((c) => c.customer_email === to.email)
  const job = to && sent.find((x) => x.to_email === to.email)
  const had = copy ? `They have it already, as it was on ${fmtDate(copy.shared_at)}. This brings theirs up to date.` : job?.status === 'waiting' ? `You sent it to them on ${fmtDate(job.sent_at)}, and it is still waiting for them. This takes its place.` : job?.status === 'taken' ? `You sent it to them on ${fmtDate(job.sent_at)}, and they have it. This sends them another.` : undefined
  return (
    <>
      {me.may && (
        <div className="card who" data-tour="share-account">
          <div className="section-title">Who is it for?</div>
          <p className="small muted">Tap a name to send it. A customer can look round it but not change it. An engineer gets the job to carry on with. Prices and quotes are never sent.</p>
          {all ? (
            <Pick
              list={all}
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
          {also.length > 0 && <p className="small muted">{also.length + 1} jobs will go together: this one, and the {also.length === 1 ? 'one' : also.length} ticked below.</p>}
        </div>
      )}
      {((copies?.length ?? 0) > 0 || sent.length > 0) && (
        <div className="card who" data-tour="who-has-it">
          <div className="section-title">Who has it</div>
          {copies?.map((c) => {
            const who = people.find((x) => x.email === c.customer_email)
            const behind = p.updated > c.shared_at
            return (
              <div key={c.id} className="who-line" style={{ flexWrap: 'wrap' }}>
                <UserRound size={17} color="var(--muted)" />
                <div className="grow" style={{ minWidth: 160 }}>
                  <div className="bold ellipsis">{who?.name || c.customer_email}</div>
                  <div className="tiny muted ellipsis">
                    {who?.name ? `${c.customer_email} · ` : ''}as it was on {fmtDate(c.shared_at)}
                  </div>
                </div>
                {!who?.joined ? <span className="chip warn">Not joined yet</span> : who.can_see ? <span className="chip ok">{who.free ? 'Can see it, free' : 'Can see it'}</span> : <span className="chip warn">Joined, not paying</span>}
                <div className="acts">
                  {!who?.joined && (
                    <button
                      className="btn sm"
                      disabled={!!busy}
                      onClick={() =>
                        void doing(c.id, async () => {
                          const got = await invite(c.customer_email, who?.name ?? '', who?.free ?? false)
                          if (got.to) setLink(got.to)
                          else if (got.said) useStore.getState().toast(got.said, 8000)
                        })
                      }
                    >
                      {creator ? <LinkIcon size={15} /> : <Mail size={15} />} {creator ? 'Send their link' : 'Ask again'}
                    </button>
                  )}
                  {creator && who?.id && (
                    <button
                      className="btn sm"
                      disabled={!!busy}
                      onClick={() => void doing(c.id, () => ask('people', { do: 'free', id: who.id, free: !who.free }), who.free ? 'They now have to pay to see it.' : 'They can see it free.')}
                    >
                      {who.free ? 'Make them pay' : 'Let them in free'}
                    </button>
                  )}
                  {me.may && (
                    <button className={`btn sm ${behind ? 'primary' : ''}`} disabled={!!busy || offline} onClick={() => void doing(c.id, () => give([p.id], c.customer_email, o), 'Their copy is up to date.')} title={behind ? 'The job has moved on since they were given it' : 'Send it again, with what is chosen below'}>
                      {behind ? <CloudUpload size={15} /> : <Check size={15} />} {behind ? 'Bring up to date' : 'Up to date'}
                    </button>
                  )}
                  <button className="btn sm ghost danger" disabled={!!busy} onClick={async () => (await confirmDialog(`Stop sharing with ${who?.name || c.customer_email}?`, 'They will not be able to see this build any more. You can share it with them again.', 'Stop sharing')) && void doing(c.id, () => stopSharing(c), 'No longer shared.')}>
                    Stop
                  </button>
                </div>
              </div>
            )
          })}
          {sent.map((x) => (
            <div key={x.id} className="who-line" style={{ flexWrap: 'wrap' }}>
              <HardHat size={17} color="var(--muted)" />
              <div className="grow" style={{ minWidth: 160 }}>
                <div className="bold ellipsis">{x.to_name || x.to_email}</div>
                <div className="tiny muted ellipsis">
                  {x.to_name ? `${x.to_email} · ` : ''}sent {fmtDate(x.sent_at)}
                </div>
              </div>
              <span className={`chip ${x.status === 'taken' ? 'ok' : x.status === 'waiting' ? 'warn' : 'bad'}`}>{x.status === 'taken' ? 'Added to their jobs' : x.status === 'waiting' ? 'Waiting for them to add it' : 'Turned down'}</span>
              {x.status === 'waiting' && (
                <button className="btn sm ghost danger" disabled={!!busy} onClick={() => void doing(x.id, () => takeBack(x.id), 'Taken back.')}>
                  Take it back
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {to && <SendSheet to={to} list={all ?? []} jobs={also.length + 1} had={had} busy={!!busy} onSend={(x) => void send(x)} onClose={() => setTo(undefined)} />}
      {link && <SendLink to={link} onClose={() => setLink(undefined)} />}
    </>
  )
}

/** Everybody there is, to look through or search, a tap on each to choose them. */
function Pick({ list, client, creator, hasIt, off, onPick, onNew }: { list: Contact[]; client: string; creator: boolean; hasIt: (email: string) => string | undefined; off: boolean; onPick: (c: Contact) => void; onNew: (typed: string) => void }) {
  const [q, setQ] = useState('')
  const [which, setWhich] = useState<Which>('all')
  const [more, setMore] = useState(false)
  const found = findPeople(list, q, which, client)
  const shown = more ? found : found.slice(0, FEW)
  const both = list.some((c) => c.kind === 'engineer') && list.some((c) => c.kind === 'customer')
  return (
    <>
      <div className="row" style={{ gap: 8 }}>
        <Search size={17} color="var(--muted)" />
        <input className="input grow" type="search" placeholder="A name, a company, an email…" aria-label="Search for who to send it to" value={q} onChange={(e) => setQ(e.target.value)} data-tour="pick-search" />
      </div>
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
      {shown.length > 0 && (
        <div className="pick-list" role="list" aria-label="People to send it to">
          {shown.map((c) => (
            <button key={c.email} role="listitem" className="pick" disabled={off || c.ours} onClick={() => onPick(c)}>
              {c.kind === 'engineer' ? <HardHat size={18} color="var(--muted)" /> : <UserRound size={18} color="var(--muted)" />}
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="bold ellipsis">{c.name || c.email}</span>
                <span className="tiny muted ellipsis">{[c.name && c.email, c.company].filter(Boolean).join(' · ') || (c.kind === 'engineer' ? 'Engineer' : 'Customer')}</span>
              </span>
              {c.ours ? <span className="chip">Has all your jobs</span> : hasIt(c.email) ? <span className="chip ok">{hasIt(c.email)}</span> : c.email === tidy(client) ? <span className="chip accent">This job’s client</span> : c.joined === false ? <span className="chip warn">Not joined yet</span> : null}
              {!c.ours && <ChevronRight size={17} color="var(--muted)" />}
            </button>
          ))}
        </div>
      )}
      {found.length > shown.length && (
        <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setMore(true)}>
          Show the other {found.length - shown.length}
        </button>
      )}
      {!found.length && <p className="small muted">{q.trim() ? `Nobody in your list matches “${q.trim()}”.` : creator ? 'There is nobody in your list yet.' : 'There is nobody in your list yet. Customers you share with, and clients whose email is on a job, are kept here for next time.'}</p>}
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} disabled={off} onClick={() => onNew(q)} data-tour="pick-new">
        <UserPlus size={15} /> Somebody who is not here
      </button>
    </>
  )
}
