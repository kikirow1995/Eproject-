// What customers have requested in EProject, where the app around the section has that: in the calendar on the dates that
// would suit them, on the dashboard until it is answered, and the sheet it is answered on.

import { CalendarCheck2, ExternalLink, Phone, Plus, Trash2 } from 'lucide-react'
import { type CSSProperties, useMemo, useState, useSyncExternalStore } from 'react'
import { theHost, useCp, wake } from '../data/store'
import type { Requested, Suits } from '../host'
import { callTo, goesAhead } from '../model/jobs'
import type { Day, ID } from '../model/types'
import { addDays, brief, isOn, short, today } from '../model/when'
import { Area, Btn, Choose, cls, colourOf, LinkBtn, Note, Pill, Sheet, sure } from './kit'
import { DayBox } from './liveday'
import { close, leaveFor, oops, say, useShut } from './nav'

const NONE: Requested[] = []
const still = () => () => {}
/** Those waiting for an answer, or for the customer to choose a date. */
export function useRequested(): Requested[] {
  const from = theHost()?.requests
  return useSyncExternalStore(from?.watch ?? still, from?.now ?? (() => NONE))
}

const HALF = { '': '', am: ', morning', pm: ', afternoon' }
/** One date as it is said: Thu 14 Jan, morning. */
export const suitName = (s: Suits): string => short(s.day) + HALF[s.half]
/** It is for the creator to answer, and not for the customer to choose. */
export const isAsking = (r: Requested): boolean => !r.offers.length
const ahead = (list: Suits[]) => list.filter((s) => s.day >= today())

/** The dates in the calendar that somebody would like, or has been offered. */
export const onDates = (list: Requested[]): Map<Day, { r: Requested; s: Suits }[]> => {
  const out = new Map<Day, { r: Requested; s: Suits }[]>()
  for (const r of list) for (const s of ahead(r.offers.length ? r.offers : r.days)) out.set(s.day, [...(out.get(s.day) ?? []), { r, s }])
  return out
}

/** On the calendar: a customer's request, or a date they have been offered. Neither is agreed yet. */
export function RequestedEntry({ r, s, small, press }: { r: Requested; s: Suits; small?: boolean; press: () => void }) {
  const me = useCp((x) => x.all.staff[x.me.id])
  const words = r.offers.length ? 'Offered' : 'Requested'
  return (
    <button type="button" className={small ? 'cp-month-ev asked' : 'cp-ev asked'} style={{ '--who': colourOf(me) } as CSSProperties} title={`${words}: ${r.title}, ${r.who}`} onClick={press}>
      {small ? (
        <b className="cp-cut">{r.title}</b>
      ) : (
        <>
          <span className="cp-ev-time">
            <span>{words}{HALF[s.half]}</span>
          </span>
          <b className="cp-cut2">{r.title}</b>
          <span className="cp-cut cp-ev-who">{r.who}</span>
        </>
      )}
    </button>
  )
}

/** Do it there, and show here what has come of it. */
async function settle(work: () => Promise<void>, words: string): Promise<boolean> {
  try {
    await work()
  } catch (e) {
    oops(e)
    return false
  }
  wake()
  say(words)
  return true
}
export const accept = (r: Requested, s: Suits): Promise<boolean> => settle(() => theHost().requests!.accept(r.id, s), `Scheduled for ${short(s.day)}. ${r.who} has been notified.`)

export function RequestSheet({ id }: { id: ID }) {
  const r = useRequested().find((x) => x.id === id)
  const [offering, setOffering] = useState(false)
  const [busy, setBusy] = useState(false)
  const shut = useShut()
  // what is in the calendar already, so that nobody has to go and look
  const visits = useCp((s) => s.all.visits)
  const jobs = useCp((s) => s.all.jobs)
  const on = useMemo(() => (day: Day) => Object.values(visits).filter((v) => isOn(v, day) && goesAhead(v, jobs)).map((v) => (v.job_id ? jobs[v.job_id]?.title : v.title) || 'Calendar entry'), [visits, jobs])
  const host = theHost().requests
  if (!r || !host)
    return (
      <Sheet title="Customer request" foot={<Btn onClick={close}>Close</Btn>}>
        <p className="cp-2">This request has been answered.</p>
      </Sheet>
    )
  if (offering) return <Offer r={r} on={on} back={() => setOffering(false)} />
  const doing = async (work: () => Promise<boolean>) => {
    setBusy(true)
    const done = await work()
    setBusy(false)
    if (done) shut()
  }
  const days = ahead(r.days)
  const waiting = r.offers.length > 0
  return (
    <Sheet
      title="Customer request"
      foot={
        <>
          <Btn disabled={busy} onClick={() => void leaveFor(() => host.open(r.id), true)}><ExternalLink size={16} />View in EProject</Btn>
          {r.dated && <Btn as={days.length && !waiting ? undefined : 'lead'} disabled={busy} onClick={() => setOffering(true)}>{waiting ? 'Change offered dates' : days.length ? 'Offer other dates' : 'Offer dates'}</Btn>}
        </>
      }
    >
      <div>
        <div className="cp-row tight wrap" style={{ marginBottom: 6 }}>
          <Pill look="line">{r.kind}</Pill>
          {r.priority && <Pill look="bad">Priority</Pill>}
          {waiting && <Pill look="info">Awaiting customer’s choice</Pill>}
        </div>
        <div className="cp-h">{r.title}</div>
        <div className="cp-2" style={{ marginTop: 3 }}>{[r.who, r.place].filter(Boolean).join(' · ')}</div>
      </div>
      {r.details && <p style={{ whiteSpace: 'pre-wrap' }}>{r.details}</p>}
      {r.moving && <Note as="info" more={<Btn small disabled={busy} onClick={() => void doing(() => settle(() => host.keep(r.id), `The visit stays on ${short(r.moving!)}. ${r.who} has been notified.`))}>Keep date</Btn>}>The customer has asked to reschedule the visit on {short(r.moving)}.</Note>}
      {!waiting && days.length > 0 && (
        <div className="cp-field">
          <span className="cp-label">Preferred dates</span>
          <div className="cp-list cp-card none">
            {days.map((s) => {
              const has = on(s.day)
              return (
                <div key={s.day + s.half} className="cp-item">
                  <span className="cp-grow">
                    <span className="cp-b">{suitName(s)}</span>
                    <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{has.length ? `Scheduled: ${has.slice(0, 2).join(', ')}${has.length > 2 ? ` and ${has.length - 2} more` : ''}` : 'Nothing scheduled'}</span>
                  </span>
                  <Btn small as={s === days[0] ? 'lead' : undefined} disabled={busy} onClick={() => void doing(() => accept(r, s))}><CalendarCheck2 size={15} />Accept</Btn>
                </div>
              )
            })}
          </div>
        </div>
      )}
      {waiting && (
        <div className="cp-field">
          <span className="cp-label">Dates offered</span>
          <p>{r.offers.map(suitName).join('; ')}</p>
        </div>
      )}
      <div className="cp-btns">
        {r.phone && <LinkBtn small href={callTo(r.phone)}><Phone size={15} />Call</LinkBtn>}
        {r.dated && <Btn small as="bad" disabled={busy} onClick={() => sure({ title: 'Decline this request?', children: `${r.who} will be notified. This can be changed later in EProject.`, yes: 'Decline', as: 'stop', act: () => void doing(() => settle(() => host.decline(r.id), `Request declined. ${r.who} has been notified.`)) })}>Decline</Btn>}
      </div>
    </Sheet>
  )
}

function Offer({ r, on, back }: { r: Requested; on: (d: Day) => string[]; back: () => void }) {
  const [list, setList] = useState<Suits[]>(() => (ahead(r.offers).length ? ahead(r.offers) : [{ day: addDays(today(), 1), half: '' }]))
  const [words, setWords] = useState(r.answer)
  const [busy, setBusy] = useState(false)
  const shut = useShut()
  const put = (i: number, x: Partial<Suits>) => setList(list.map((s, k) => (k === i ? { ...s, ...x } : s)))
  const good = list.filter((s, i) => s.day >= today() && list.findIndex((x) => x.day === s.day && x.half === s.half) === i).sort((a, b) => (a.day < b.day ? -1 : 1))
  const send = async () => {
    setBusy(true)
    const done = await settle(() => theHost().requests!.offer(r.id, good, words.trim()), `${good.length === 1 ? 'Date' : `${good.length} dates`} offered. ${r.who} has been notified.`)
    setBusy(false)
    if (done) shut()
  }
  return (
    <Sheet
      title="Offer dates"
      foot={
        <>
          <Btn onClick={back}>Back</Btn>
          <Btn as="lead" disabled={busy || !good.length} onClick={() => void send()}>{good.length > 1 ? `Offer ${good.length} dates` : 'Offer date'}</Btn>
        </>
      }
    >
      <p className="cp-2">{r.who} selects one of these dates, and it is added to the calendar.</p>
      {list.map((s, i) => {
        const has = s.day ? on(s.day) : []
        return (
          <div key={i} className="cp-date-line">
            <div className="cp-field">
              <label className="cp-label" htmlFor={`cp-date-line-${i}`}>Date {list.length > 1 ? i + 1 : ''}</label>
              <DayBox id={`cp-date-line-${i}`} min={today()} value={s.day} set={(day) => put(i, { day })} />
            </div>
            <Choose label="Time" value={s.half} set={(half) => put(i, { half })} options={[['', 'Any time'], ['am', 'Morning'], ['pm', 'Afternoon']]} />
            <Btn icon="Remove date" as="plain" disabled={list.length === 1} onClick={() => setList(list.filter((_, k) => k !== i))}><Trash2 size={16} /></Btn>
            {has.length > 0 && <span className="cp-hint">Scheduled on {brief(s.day)}: {has.slice(0, 3).join(', ')}{has.length > 3 && ` and ${has.length - 3} more`}</span>}
          </div>
        )
      })}
      {list.length < 8 && <Btn small onClick={() => setList([...list, { day: addDays(list.at(-1)!.day || today(), 1), half: list.at(-1)!.half }])}><Plus size={15} />Add another date</Btn>}
      <Area label="Message" optional rows={2} value={words} set={setWords} />
    </Sheet>
  )
}

/** The requests at the head of the jobs with no date. */
export function RequestCard({ r, press }: { r: Requested; press: () => void }) {
  const days = ahead(r.offers.length ? r.offers : r.days)
  return (
    <button type="button" className={cls('cp-tray-job', 'asked')} onClick={press}>
      <span className="cp-row far">
        <span className="cp-3 cp-xs">{r.offers.length ? 'Dates offered' : r.moving ? 'Reschedule request' : 'Customer request'}</span>
        {r.priority && <Pill look="bad">Priority</Pill>}
      </span>
      <b className="cp-cut2">{r.title}</b>
      <span className="cp-2 cp-sm cp-cut">{r.who}</span>
      {days.length > 0 && <span className="cp-sm cp-3 cp-cut">{days.map((s) => brief(s.day)).join(', ')}</span>}
    </button>
  )
}
