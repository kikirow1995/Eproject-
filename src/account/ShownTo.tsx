// Who a note, or a job, is shared with, and who else it could be.

import { CloudUpload, HardHat, Send, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { type What, whereIs } from '../model/shown'
import { useProject } from '../model/store'
import { FindBox, Some } from '../ui/Arrange'
import { Field, fmtDate, Text } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { type Contact, findPeople, goodEmail, startOf, tidy } from './contacts'
import { contacts } from './share'
import { called, lookForShown, showTo, stopShowing, useShown, whoHas, wordsOf } from './shown'
import { useAccount } from './state'

/** `address`: whether they are told where it is. Not settled yet, it is as it was for whoever has it already. */
export default function ShownTo({ what, address, onAddress }: { what: What; address?: boolean; onAddress: (on: boolean) => void }) {
  const p = useProject()
  const me = useAccount((s) => s.me)
  const offline = useAccount((s) => s.offline)
  const sent = useShown((s) => s.sent)
  const [list, setList] = useState<Contact[]>()
  const [wrong, setWrong] = useState(false)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState('')
  const [fresh, setFresh] = useState<{ email: string; name: string }>()
  useEffect(() => {
    void lookForShown()
    contacts().then(
      (x) => setList(x.filter((c) => c.kind === 'engineer')),
      () => setWrong(true),
    )
  }, [])
  const has = useMemo(() => whoHas(sent, p, what.id), [sent, p, what.id])
  const changed = wordsOf(p, what)?.changed ?? ''
  const where = whereIs(p)
  const told = address ?? (has.length ? !!where && has.some((x) => x.job_name.includes(where)) : what.kind === 'steps')
  useEffect(() => {
    if (address === undefined && sent) onAddress(told)
  }, [address, sent, told, onAddress])
  if (!me) return null
  if (!me.may) return <p className="small muted">Start your membership on the Account page to share it inside the app.</p>
  const send = async (to: { email: string; name: string }, again = false) => {
    setBusy(to.email)
    const ok = await tryTo(() => showTo(what, to, told), again ? `${to.name || to.email} has it as it is now.` : `Shared with ${to.name || to.email}. It is on their Home page, with a way straight to the place.`)
    setBusy('')
    if (ok) setFresh(undefined)
  }
  const others = findPeople(list ?? [], q, 'engineer').filter((c) => !has.some((x) => x.to_email === c.email))
  const typed = startOf(q)
  return (
    <div className="col gap12">
      {has.length > 0 && (
        <div className="col" style={{ gap: 6 }}>
          <div className="section-title">Who has it</div>
          {has.map((x) => (
            <div key={x.id} className="who-line has-it beside">
              <HardHat size={17} color="var(--muted)" />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold two-lines">{called(x)}</div>
                <div className="tiny muted">{x.seen_at ? `Looked at it on ${fmtDate(x.seen_at)}` : `Shared on ${fmtDate(x.sent_at)}, not looked at yet`}</div>
              </div>
              <div className="acts">
                {changed > x.sent_at && (
                  <button className="btn sm primary" disabled={!!busy || offline} onClick={() => void send({ email: x.to_email, name: x.to_name }, true)}>
                    <CloudUpload size={15} /> {busy === x.to_email ? 'One moment…' : 'Bring up to date'}
                  </button>
                )}
                <button className="icon-btn sm" title={`Stop sharing it with ${called(x)}`} aria-label={`Stop sharing it with ${called(x)}`} disabled={!!busy || offline} onClick={() => void (setBusy(x.to_email), tryTo(() => stopShowing(x), `${called(x)} no longer has it.`).finally(() => setBusy('')))}>
                  <X size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="col gap8">
        <div className="section-title">Share it with an engineer</div>
        {list && list.length > 5 && <FindBox value={q} onChange={setQ} placeholder="A name, a company, an email…" label="Search for an engineer" mark="show-search" />}
        {wrong && <p className="small muted">The list of engineers cannot be fetched just now.</p>}
        {!list && !wrong && <p className="small muted">One moment…</p>}
        {others.length > 0 && (
          <div className="pick-list" role="list" aria-label="Engineers to share it with">
            <Some rows={others} first={8} every={q}>
              {(rows) =>
                rows.map((c) => (
                  <button key={c.email} role="listitem" className="who-row" disabled={!!busy || offline} onClick={() => void send(c)}>
                    <HardHat size={18} color="var(--muted)" />
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="bold two-lines">{c.name || c.email}</span>
                      <span className="tiny muted two-lines">{[c.ours ? 'In your company' : c.company, c.name && c.email].filter(Boolean).join(' · ') || 'Engineer'}</span>
                    </span>
                    {busy === c.email ? <span className="tiny muted">One moment…</span> : <Send size={16} color="var(--accent-text)" />}
                  </button>
                ))
              }
            </Some>
          </div>
        )}
        {list && !others.length && !fresh && (q.trim() ? <p className="small muted">Nobody in your list matches “{q.trim()}”.</p> : !has.length && <p className="small muted">There is no other engineer in your list yet. Put in the email address they sign in with.</p>)}
        {fresh ? (
          <div className="card col gap8" style={{ padding: 10 }}>
            <Text label="Their email address" value={fresh.email} onChange={(email) => setFresh({ ...fresh, email })} placeholder="The one they sign in with" />
            <Field label="Their name">
              <input className="input" value={fresh.name} onChange={(e) => setFresh({ ...fresh, name: e.target.value })} />
            </Field>
            <div className="row gap8">
              <button className="btn primary sm" disabled={!goodEmail(fresh.email) || tidy(fresh.email) === me.email || !!busy || offline} onClick={() => void send(fresh)}>
                <Send size={15} /> {busy ? 'One moment…' : 'Share it'}
              </button>
              <button className="btn sm" onClick={() => setFresh(undefined)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          list && (
            <button className="btn sm" style={{ alignSelf: 'flex-start' }} disabled={offline} onClick={() => setFresh({ email: typed.email, name: typed.email ? typed.name : '' })}>
              <UserPlus size={15} /> Somebody who is not here
            </button>
          )
        )}
        <p className="tiny muted">They get the drawing with this on it, {told && where ? 'the name of the build and where it is' : 'and the name of the build'}. Nothing else of it goes: no prices, client or certificates.{me.role === 'creator' ? '' : ' Whoever runs the app can see it already.'}</p>
      </div>
    </div>
  )
}
