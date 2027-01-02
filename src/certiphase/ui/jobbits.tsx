// A job as it is shown in a list, in a day, and in a few words.

import { MapPin, MessageSquare, Navigation, Phone } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { useCp, useRow, useRows } from '../data/store'
import { called, callTo, clientOf, inOneLine, isDone, isLive, mapTo, nextVisit, placeOf, STATUS, town } from '../model/jobs'
import type { Client, Day, ID, Job, Visit } from '../model/types'
import { dayOf, near, short, timeOf, timesOn, today } from '../model/when'
import { VISIT_KIND } from '../model/choices'
import { MessageSheet } from '../pages/later'
import { Tag } from './brand'
import { Btn, cls, Faces, Item, LinkBtn, StatusPill } from './kit'
import { go, open, say } from './nav'

export const useClientOf = (j: Job | undefined): Client | undefined => clientOf(j, useCp((s) => s.all.clients))

/** A few short things in a row, such as a number and a date. None of them is broken over two lines, and no line begins with the dot. */
export const Dotted = ({ of, by = ' ·' }: { of: (string | false | null | undefined)[]; by?: string }) => {
  const some = of.filter(Boolean)
  return <>{some.map((x, i) => <Fragment key={i}>{i > 0 && ' '}<span className="cp-one">{x}{i < some.length - 1 && by}</span></Fragment>)}</>
}

export function JobRow({ job, press, more, under, when = true, theirs }: { job: Job; press?: () => void; more?: ReactNode; /** Something else to say of it, on a line of its own. */ under?: ReactNode; when?: boolean; /** On the client's own page, where their name and address need not be said again. */ theirs?: boolean }) {
  const c = useClientOf(job)
  const visits = useRows('visits')
  const next = when && isLive(job) ? nextVisit(visits, job.id) : undefined
  const p = placeOf(job, c)
  const where = theirs ? job.site || (job.address || job.postcode ? inOneLine(p) : '') : [job.site || c?.name, town(p)].filter(Boolean).join(', ')
  const dot = where && '\u00a0· '
  return (
    <Item press={press ?? (() => go('job', { id: job.id }))} className="cp-job">
      <span className="cp-grow">
        <span className="cp-row wrap" style={{ gap: '3px 8px', marginBottom: 3 }}>
          <Tag>{job.number}</Tag>
          <StatusPill status={job.status} />
          {job.urgent && isLive(job) && <span className="cp-pill bad">Urgent</span>}
        </span>
        <span className="cp-b cp-cut2">{called(job, c)}</span>
        <span className="cp-2 cp-sm cp-cut2">
          {where}
          {when && isDone(job) && job.finished_at && <>{dot}<span className="cp-one">{near(dayOf(job.finished_at))}</span></>}
          {next && <>{dot}<span className="cp-3 cp-one">{near(dayOf(next.starts))} {next.all_day ? '' : timeOf(next.starts)}</span></>}
          {when && !next && isLive(job) && job.due_on && <>{dot}<span className={cls('cp-one', job.due_on < today() ? 'cp-late' : 'cp-3')}>Due {short(job.due_on)}</span></>}
        </span>
        {under}
      </span>
      {more ?? (job.staff.length > 0 && <Faces who={job.staff} />)}
    </Item>
  )
}

/** The number of a job. Pressed, it is copied, for an order or a message. */
export const JobNo = ({ no, big }: { no: string; big?: boolean }) => (
  <button type="button" title="Copy job number" aria-label={`Copy job number ${no}`} onClick={() => void navigator.clipboard?.writeText(no).then(() => say(`${no} copied`), () => {})}>
    <Tag big={big}>{no}</Tag>
  </button>
)
/** A job on two lines, for picking out of a list. */
export function JobLine({ job, press }: { job: Job; press: () => void }) {
  const c = useClientOf(job)
  return (
    <Item press={press}>
      <span className="cp-grow">
        <span className="cp-b cp-cut2">{called(job, c)}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>
          {job.number} · <span className={job.status === 'unfinished' || (job.urgent && isLive(job)) ? 'cp-late' : undefined}>{job.urgent && isLive(job) ? 'Urgent' : STATUS[job.status].name}</span>
          {(c || job.site) && ` · ${c?.name ?? job.site}`}
        </span>
      </span>
    </Item>
  )
}

/** Something in somebody's day. `day`: which one, for something that has gone on past midnight. */
export function VisitRow({ v, press, who, now, day, tint }: { v: Visit; press: () => void; who?: boolean; now?: string; day?: Day; /** The colour that it has on the calendar. */ tint?: string }) {
  const job = useRow('jobs', v.job_id)
  const c = useClientOf(job)
  const over = now ? v.ends < now : false
  return (
    <Item press={press} className={cls('cp-visit', over && 'past')}>
      <span className="cp-visit-time cp-num">
        {v.all_day ? <b>All day</b> : (
          <>
            <b>{timesOn(v, day)[0]}</b>
            <span>{timesOn(v, day)[1]}</span>
          </>
        )}
      </span>
      <span className={cls('cp-visit-bar', !tint && job?.status === 'going' && 'on', !tint && job && !isLive(job) && 'done')} style={tint ? { background: tint } : undefined} />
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
      {(p.phone || c?.email) && (
        <Btn small={small} onClick={() => open(<MessageSheet job={job.id} />)}>
          <MessageSquare size={16} />
          Message
        </Btn>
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
      <span className="cp-link">{inOneLine(p)}</span>
    </a>
  )
}
export function JobName({ id }: { id: ID | null }) {
  const j = useRow('jobs', id)
  return j ? <>{`${j.number} ${j.title}`.trim()}</> : null
}
