// Jobs that engineers in other companies have sent, at the top of the projects page: add them, or not.

import { Inbox } from 'lucide-react'
import { useState } from 'react'
import { confirmDialog, fmtDate } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { answerOffer, takeOffer } from './share'
import { type Offer, useAccount } from './state'
import { lookForOffers } from './sync'

export default function Offers() {
  const offers = useAccount((s) => s.offers)
  const may = useAccount((s) => !!s.me?.may)
  const [busy, setBusy] = useState<string>()
  if (!offers?.length) return null
  const doing = async (o: Offer, fn: () => Promise<void>, done: string) => {
    setBusy(o.id)
    await tryTo(fn, done)
    await lookForOffers()
    setBusy(undefined)
  }
  return (
    <div className="card who" data-tour="offers">
      <div className="section-title">Sent to you</div>
      {!may && <p className="small muted">Start your membership on the Account page, then you can add {offers.length > 1 ? 'these' : 'this'} to your jobs.</p>}
      {offers.map((o) => {
        const from = [o.by_name, o.by_firm === o.by_name ? '' : o.by_firm].filter(Boolean).join(', ') || o.by_email
        return (
          <div key={o.id} className="who-line" style={{ flexWrap: 'wrap' }}>
            <Inbox size={18} color="var(--accent)" />
            <div className="grow" style={{ minWidth: 180 }}>
              <div className="bold">{o.name || 'A job'}</div>
              <div className="tiny muted">
                From {from} ({o.by_email}), {fmtDate(o.sent_at)}
              </div>
            </div>
            <div className="acts">
              <button className="btn sm primary" disabled={!!busy || !may} onClick={() => void doing(o, () => takeOffer(o), `${o.name || 'It'} is now one of your jobs.`)}>
                {busy === o.id ? 'One moment…' : 'Add to my jobs'}
              </button>
              <button className="btn sm ghost" disabled={!!busy} onClick={async () => (await confirmDialog(`Turn down ${o.name || 'this job'}?`, `${from} will see that you did not want it. They can send it again.`, 'Turn it down')) && void doing(o, () => answerOffer(o, false), 'Turned down.')}>
                No thanks
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
