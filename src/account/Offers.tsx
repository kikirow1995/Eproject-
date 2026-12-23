// Jobs that engineers in other companies have sent, at the top of the projects page: add them, or not.

import { Inbox } from 'lucide-react'
import { useState } from 'react'
import { takeFromAccount, useStore } from '../model/store'
import type { Project } from '../model/types'
import { putPictures } from '../platform/pictures'
import { confirmDialog, fmtDate } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { db } from './api'
import { clearBeside } from './share'
import { type Offer, useAccount } from './state'
import { asText, FILES, lookForOffers, syncNow } from './sync'

/** It becomes a job of one's own, under the number it was sent with: added on two devices at once, it is still one job. */
async function add(o: Offer): Promise<void> {
  if (!useStore.getState().index.some((m) => m.id === o.id)) {
    const { data, error } = await db.from('handed').select('data').eq('id', o.id).eq('status', 'waiting').maybeSingle()
    if (error) throw new Error(error.message)
    const job = (data as { data: Project | null } | null)?.data
    if (!job) throw new Error('That job has been taken back, or added already.')
    const { data: files, error: no } = await db.storage.from(FILES).list(`handed/${o.id}`, { limit: 1000 })
    if (no) throw new Error(no.message)
    let lost = 0
    for (const f of files) {
      const { data: pic, error: bad } = await db.storage.from(FILES).download(`handed/${o.id}/${f.name}`)
      if (bad || !pic) throw new Error('Its photos did not all come through. Try again when you have a better signal.')
      lost += await putPictures({ [f.name]: await asText(pic) })
    }
    await takeFromAccount({ ...job, id: o.id })
    if (lost) useStore.getState().toast(`There was no room on this device for ${lost === 1 ? 'one of its photos' : `${lost} of its photos`}.`, 8000)
  }
  await answer(o, true)
  void syncNow()
}

async function answer(o: Offer, take: boolean): Promise<void> {
  const { error } = await db.rpc('answer_handed', { sent: o.id, take })
  if (error) throw new Error(error.message)
  await clearBeside(`handed/${o.id}`).catch((e: unknown) => console.warn('Its photos are still to be cleared away:', e))
}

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
              <button className="btn sm primary" disabled={!!busy || !may} onClick={() => void doing(o, () => add(o), `${o.name || 'It'} is now one of your projects.`)}>
                {busy === o.id ? 'One moment…' : 'Add to my projects'}
              </button>
              <button className="btn sm ghost" disabled={!!busy} onClick={async () => (await confirmDialog(`Turn down ${o.name || 'this job'}?`, `${from} will see that you did not want it. They can send it again.`, 'Turn it down')) && void doing(o, () => answer(o, false), 'Turned down.')}>
                No thanks
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
