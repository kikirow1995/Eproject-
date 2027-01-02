// A certificate that is due again, as it is listed: when, whether its client has been asked, and what there is to do about it.

import { MessageSquare } from 'lucide-react'
import { useMemo } from 'react'
import { useCp } from '../data/store'
import { shortKind } from '../model/choices'
import { clientOf, nextVisit, placeOf, town } from '../model/jobs'
import { type Renewal, renewalJob, renewals } from '../model/renewals'
import type { Client } from '../model/types'
import { addDays, dayOf, full, saying, short, today } from '../model/when'
import { CertForm, MessageSheet, NewJob } from '../pages/later'
import { useDropped } from './dropped'
import { Btn, Item, Pill } from './kit'
import { go, open } from './nav'

/** Every one that is due again, the soonest first. */
export function useRenewals(): Renewal[] {
  const all = useCp((s) => s.all)
  const gone = useDropped()
  return useMemo(() => renewals(all, Object.values(all.certs).filter((c) => !gone.has(c.id))), [all, gone])
}
/** Who one is for, and where. */
export function useWhose({ c, was }: Pick<Renewal, 'c' | 'was'>): { x: Client | undefined; p: { address: string; postcode: string } | undefined } {
  const clients = useCp((s) => s.all.clients)
  const x = was ? clientOf(was, clients) : clients[c.client_id ?? '']
  return { x, p: was ? placeOf(was, x) : x }
}

/** When the next one is due, coloured once it is near. */
export const Due = ({ on, plain }: { on: string; plain?: boolean }) => {
  const look = on < today() ? 'bad' : on <= addDays(today(), 60) ? 'warn' : undefined
  return plain && !look ? <span className="cp-num">{full(on)}</span> : <Pill look={look}>{on < today() ? `Overdue: ${full(on)}` : full(on)}</Pill>
}
/** How far it has got: the job that has been made for it, or when the client was last asked. */
export function Renewing({ of: { c, job } }: { of: Renewal }) {
  const visit = useCp((s) => (job ? nextVisit(Object.values(s.all.visits), job.id) : undefined))
  const said = job ? `${job.number}, ${visit ? short(dayOf(visit.starts)) : job.status === 'new' ? 'not scheduled' : 'in progress'}` : c.asked_on ? `Client asked ${saying(c.asked_on)}` : ''
  return said ? <span className="cp-2 cp-sm">{said}</span> : null
}
/** Write to whoever it is for, and make the job for it. Once there is one, that is where it goes on. `named`: there is room to say what the first of them is. */
export function Renew({ of, named }: { of: Renewal; named?: boolean }) {
  const { x } = useWhose(of)
  const { c, was, job } = of
  if (job) return <Btn small onClick={(e) => (e.stopPropagation(), go('job', { id: job.id }))}>View job</Btn>
  return (
    <span className="cp-row tight">
      {x && <Btn small {...(named ? { 'aria-label': `Message ${x.name}` } : { icon: `Message ${x.name}` })} onClick={(e) => (e.stopPropagation(), open(<MessageSheet job={was?.id} client={x.id} as="retest" cert={c} />))}><MessageSquare size={16} />{named && 'Message'}</Btn>}
      <Btn small onClick={(e) => (e.stopPropagation(), open(<NewJob client={x?.id} like={renewalJob(c, was)} />))}>Create job</Btn>
    </span>
  )
}
export function RenewalRow({ of }: { of: Renewal }) {
  const { x, p } = useWhose(of)
  const { c } = of
  return (
    <Item className={of.job ? undefined : 'drops'} press={() => open(<CertForm was={c} />)} act={<Renew of={of} named />}>
      <span className="cp-grow">
        <span className="cp-b cp-cut2">{[shortKind(c.kind), x?.name].filter(Boolean).join(', ')}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{[c.number, p && town(p)].filter(Boolean).join(' · ')}</span>
        <span className="cp-row tight wrap" style={{ marginTop: 6 }}><Due on={c.next_on!} /><Renewing of={of} /></span>
      </span>
    </Item>
  )
}
