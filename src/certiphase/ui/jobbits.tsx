// A job as it is shown in a list, in a day, and in a few words.

import { MapPin, MessageSquare, Navigation, Phone } from 'lucide-react'
import type { ReactNode } from 'react'
import { useCp, useRow, useRows } from '../data/store'
import { called, callTo, clientOf, isLive, mapTo, nextVisit, oneLine, placeOf, STATUS, textTo, town } from '../model/jobs'
import type { Client, ID, Job, Visit } from '../model/types'
import { dayOf, near, timeOf } from '../model/when'
import { VISIT_KIND } from '../model/choices'
import { Tag } from './brand'
import { cls, Faces, Item, LinkBtn, StatusPill } from './kit'
import { go } from './nav'

export const useClientOf = (j: Job | undefined): Client | undefined => clientOf(j, useCp((s) => s.all.clients))

export function JobRow({ job, press, more, when = true, theirs }: { job: Job; press?: () => void; more?: ReactNode; when?: boolean; /** On the client's own page, where their name need not be said again. */ theirs?: boolean }) {
  const c = useClientOf(job)
  const visits = useRows('visits')
  const next = when ? nextVisit(visits, job.id) : undefined
  const p = placeOf(job, c)
  return (
    <Item press={press ?? (() => go('job', { id: job.id }))} className="cp-job">
      <span className="cp-grow">
        <span className="cp-row wrap" style={{ gap: '3px 8px', marginBottom: 3 }}>
          <Tag>{job.number}</Tag>
          <StatusPill status={job.status} />
          {job.urgent && isLive(job) && <span className="cp-pill bad">Urgent</span>}
        </span>
        <span className="cp-b cp-cut" style={{ display: 'block' }}>{called(job, c)}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>
          {theirs ? [job.site || oneLine(p), job.finished_at ? near(dayOf(job.finished_at)) : ''].filter(Boolean).join(' · ') : [job.site || c?.name, town(p)].filter(Boolean).join(', ')}
          {next && <span className="cp-3"> · {near(dayOf(next.starts))} {next.all_day ? '' : timeOf(next.starts)}</span>}
        </span>
      </span>
      {more ?? (job.staff.length > 0 && <Faces who={job.staff} />)}
    </Item>
  )
}

/** A job on two lines, for picking out of a list. */
export function JobLine({ job, press }: { job: Job; press: () => void }) {
  const c = useClientOf(job)
  return (
    <Item press={press}>
      <span className="cp-grow">
        <span className="cp-b cp-cut" style={{ display: 'block' }}>{called(job, c)}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>
          {job.number} · <span className={job.status === 'unfinished' || (job.urgent && isLive(job)) ? 'cp-late' : undefined}>{job.urgent && isLive(job) ? 'Urgent' : STATUS[job.status].name}</span>
          {(c || job.site) && ` · ${c?.name ?? job.site}`}
        </span>
      </span>
    </Item>
  )
}

/** Something in somebody's day. */
export function VisitRow({ v, press, who, now }: { v: Visit; press: () => void; who?: boolean; now?: string }) {
  const job = useRow('jobs', v.job_id)
  const c = useClientOf(job)
  const over = now ? v.ends < now : false
  return (
    <Item press={press} className={cls('cp-visit', over && 'past')}>
      <span className="cp-visit-time cp-num">
        {v.all_day ? <b>All day</b> : (
          <>
            <b>{timeOf(v.starts)}</b>
            <span>{timeOf(v.ends)}</span>
          </>
        )}
      </span>
      <span className={cls('cp-visit-bar', job?.status === 'going' && 'on', job && (job.status === 'finished' || job.status === 'closed') && 'done')} />
      <span className="cp-grow">
        <span className="cp-b cp-cut2">{job ? called(job, c) : v.title || VISIT_KIND[v.kind]}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>
          {job ? [job.site || c?.name, town(placeOf(job, c))].filter(Boolean).join(', ') : v.notes || VISIT_KIND[v.kind]}
        </span>
        {job && (
          <span className="cp-row tight wrap" style={{ marginTop: 4 }}>
            <Tag>{job.number}</Tag>
            {job.status !== 'booked' && <StatusPill status={job.status} />}
          </span>
        )}
      </span>
      {who && <Faces who={v.staff} />}
    </Item>
  )
}

/** The ways to get to a job, and to get hold of whoever is there. */
export function Ways({ job, small }: { job: Job; small?: boolean }) {
  const c = useClientOf(job)
  const p = placeOf(job, c)
  const there = !!(p.address || p.postcode)
  return (
    <>
      {there && (
        <LinkBtn small={small} href={mapTo(p)} target="_blank" rel="noreferrer">
          <Navigation size={16} />
          Directions
        </LinkBtn>
      )}
      {p.phone && (
        <LinkBtn small={small} href={callTo(p.phone)}>
          <Phone size={16} />
          Call
        </LinkBtn>
      )}
      {p.phone && (
        <LinkBtn small={small} href={textTo(p.phone)}>
          <MessageSquare size={16} />
          Text
        </LinkBtn>
      )}
    </>
  )
}
export function Place({ job }: { job: Job }) {
  const c = useClientOf(job)
  const p = placeOf(job, c)
  if (!p.address && !p.postcode) return <span className="cp-3">No address recorded</span>
  return (
    <a className="cp-row top" href={mapTo(p)} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
      <MapPin size={16} style={{ marginTop: 3 }} />
      <span className="cp-link">{oneLine(p)}</span>
    </a>
  )
}
export function JobName({ id }: { id: ID | null }) {
  const j = useRow('jobs', id)
  return j ? <>{`${j.number} ${j.title}`.trim()}</> : null
}
