// Who to turn to: a customer's own electrician, with a way to ring them, write to them, or ask for something.

import { HandHelping, Globe, HardHat } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Reach } from '../features/Who'
import { useStore } from '../model/store'
import './account.css'
import { askFor, fromBuilds, lookForElectricians, useElectricians } from './requests'
import { useAccount } from './state'

export function YourElectrician() {
  const index = useStore((s) => s.index)
  const known = useElectricians((s) => s.list)
  const synced = useAccount((s) => s.synced)
  useEffect(() => void lookForElectricians(), [synced])
  // with no connection, whoever the builds on this device are from
  const list = useMemo(() => known ?? fromBuilds(index), [known, index])
  if (!list.length) return null
  return (
    <div className="card who" data-tour="electrician">
      <div className="section-title">{list.length > 1 ? 'Your electricians' : 'Your electrician'}</div>
      {list.map((x) => (
        <div key={x.id ?? x.name} className="who-line has-it">
          <HardHat size={18} color="var(--accent)" />
          <div className="grow">
            <div className="bold">{x.name || 'Your electrician'}</div>
            <div className="small muted">{[x.phone, x.email].filter(Boolean).join(' · ') || 'They have not put a phone number or an email in the app yet.'}</div>
          </div>
          <div className="acts">
            {x.id && (
              <button className="btn primary" onClick={() => askFor(list.length > 1 ? { firm: x.id } : {})} data-tour="ask">
                <HandHelping size={16} /> Ask for something
              </button>
            )}
            <Reach phone={x.phone} email={x.email} />
            {x.website && (
              <a className="btn" href={/^https?:\/\//i.test(x.website) ? x.website : `https://${x.website}`} target="_blank" rel="noreferrer">
                <Globe size={16} /> Website
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
