// Sharing a build with a customer who signs in: who can see it, whether they can yet, and keeping
// their copy up to date. Above the older way, a file sent to them, which still works.

import { Check, CloudUpload, Link as LinkIcon, Mail, UserRound } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { ShareOpts } from '../model/share'
import { useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { confirmDialog, Field, fmtDate, Seg, Text } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { ask } from './api'
import { copiesOf, customers, give, invite, stopSharing, type CopyLine, type Customer } from './share'
import { type LinkTo, SendLink } from './SendLink'
import { pounds, useAccount } from './state'

export default function ShareWith({ o, also }: { o: ShareOpts; also: ID[] }) {
  const p = useProject()
  const me = useAccount((s) => s.me)
  const prices = useAccount((s) => s.prices)
  const offline = useAccount((s) => s.offline)
  const [copies, setCopies] = useState<CopyLine[]>()
  const [people, setPeople] = useState<Customer[]>([])
  const [email, setEmail] = useState(p.client.email.trim())
  const [name, setName] = useState(p.client.name.trim())
  const [free, setFree] = useState(false)
  const [busy, setBusy] = useState('')
  const [link, setLink] = useState<LinkTo>()
  const creator = me?.role === 'creator'
  const load = useCallback(async () => {
    try {
      const list = await copiesOf(p.id)
      setPeople(await customers(list.map((c) => c.customer_email)))
      setCopies(list)
    } catch {
      setCopies([])
    }
  }, [p.id])
  useEffect(() => void load(), [load])
  if (!me) return null

  const doing = async (what: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(what)
    const ok = await tryTo(fn, done)
    await load()
    setBusy('')
    return ok
  }
  const to = email.trim().toLowerCase()
  const has = copies?.some((c) => c.customer_email === to)
  const share = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return useStore.getState().toast('Put in the customer’s email address.')
    const ok = await doing('share', async () => {
      // asked first: an address that will not do is found out before anything is put there
      const { already, to: handed } = await invite(to, name.trim(), free)
      await give([p.id, ...also], to, o)
      if (handed) setLink(handed)
      else useStore.getState().toast(already ? 'Shared. They will see it when they next open the app.' : `Shared. An email is on its way to ${to}, asking them to join.`, 7000)
    })
    if (ok) setEmail('')
  }
  return (
    <div className="card who" data-tour="share-account">
      <div className="section-title">Customers who can see it</div>
      <p className="small muted">They sign in, look round, go straight to any circuit, and read the certificates. They cannot change anything, and prices and quotes are never in their copy.</p>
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
                <button className="btn sm" disabled={!!busy} onClick={() => void doing(c.id, async () => setLink((await invite(c.customer_email, who?.name ?? '', who?.free ?? free)).to), creator ? undefined : 'Asked again. The email is on its way.')}>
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
      {me.may && (
        <div className="col gap8" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <div className="grid c2">
            <Field label="Customer’s email">
              <input type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Text label="Their name" value={name} onChange={setName} />
          </div>
          {creator && (
            <div className="share-row">
              <div className="grow small">If they have not joined yet</div>
              <Seg
                value={free ? 'free' : 'pay'}
                onChange={(v) => setFree(v === 'free')}
                options={[
                  { value: 'pay', label: prices ? `They pay ${pounds(prices.customer)} a month` : 'They pay' },
                  { value: 'free', label: 'Let them in free' },
                ]}
              />
            </div>
          )}
          <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={!!busy || !to || offline} onClick={() => void share()} data-tour="share-with">
            <CloudUpload size={17} /> {busy === 'share' ? 'Sharing…' : has ? 'Bring theirs up to date' : `Share it with them${also.length ? ` (${also.length + 1} builds)` : ''}`}
          </button>
          <p className="tiny faint">{offline ? 'There is no connection just now.' : `What goes in it is chosen below.${creator ? '' : prices ? ` It is ${pounds(prices.customer)} a month for them to see it, which they pay when they join.` : ''}`}</p>
        </div>
      )}
      {link && <SendLink to={link} onClose={() => setLink(undefined)} />}
    </div>
  )
}
