// What a request from a customer says, and how it stands: whose turn it is, and in what order they are gone through.
// (Fetching and answering them is in requests.ts.)

import type { Requested } from '../certiphase/host'
import { daysOf, dayWord } from '../model/dates'
import { addDays } from '../model/basics'
import { type Half, readSuits } from '../model/suits'
import type { ID, ProjectMeta } from '../model/types'

export type AskKind = 'add' | 'work' | 'fault' | 'test'
export interface SentFile {
  path: string
  name: string
  size: number
}
export interface Request {
  id: ID
  /** Somebody else's work to be put on their build is the only one there is anything to pay for. */
  kind: AskKind
  copy_id: ID | null
  firm_id: ID
  /** Null: it is about no job yet. */
  job_id: ID | null
  job_name: string
  /** Whose job it is, where it is not the company that was asked. */
  job_firm?: ID | null
  customer_id: ID
  title: string
  details: string
  place: string
  done_by: string
  done_on: string | null
  files: SentFile[]
  /** What they would like, shown in its place on their build (see model/wishes.ts). Not there until the database has been brought up to date. */
  wants?: unknown
  /** The job they have shown, scene by scene, each with its picture (see model/explain.ts). The same goes for this. */
  explain?: unknown
  fee_pence: number
  paid_at: string | null
  status: 'draft' | 'sent' | 'visit' | 'accepted' | 'declined'
  answer: string
  visit_pence: number | null
  visited_on: string | null
  /** The day somebody is coming, and which half of it. */
  day: string | null
  half?: Half
  /** The days that would suit the customer, and those they have been offered in answer: while there are any of those, it is for them to choose. As with `wants`, none of this is there until the database has been brought up to date. */
  days?: unknown
  offers?: unknown
  /** They would like to be put first. */
  priority?: boolean
  /** When they chose one that was offered, until somebody has seen that they did. */
  picked_at?: string | null
  /** When they asked for other days, once it had been said yes to, until that has been answered. */
  move_at?: string | null
  done_at: string | null
  answered_at: string | null
  /** The customer has put something right since it was sent. */
  changed_at: string | null
  created_at: string
}

export const KIND: Record<AskKind, string> = { add: 'Work by somebody else', work: 'New work', fault: 'Something wrong', test: 'A test' }

type Stand = Pick<Request, 'status' | 'offers' | 'move_at' | 'done_at'>
/** Other days have been offered, and it is for the customer to choose one of them. */
export const toChoose = (r: Stand): boolean => r.status !== 'draft' && r.status !== 'declined' && !r.done_at && readSuits(r.offers).length > 0
/** It is waiting for the electrician to say something, or for a visit. */
export const toAnswer = (r: Stand): boolean => !toChoose(r) && (r.status === 'sent' || r.status === 'visit' || (!!r.move_at && !r.done_at))
/** It has been said yes to, and is still to be done. */
export const toDo = (r: Stand): boolean => r.status === 'accepted' && !r.done_at && !toAnswer(r) && !toChoose(r)
/** The customer can still change what they asked. After that they can only ask for other days. */
export const canChange = (r: Pick<Request, 'status'>): boolean => r.status === 'sent' || r.status === 'visit'

/** How it stands, as a word or two, for whichever side is looking. */
export function stands(r: Request, ours: boolean, today: string): [tone: string, words: string] {
  if (r.status === 'draft') return ['', r.kind === 'add' && ours ? 'Not paid for yet' : 'Not sent yet']
  if (r.status === 'declined') return ['bad', ours ? 'Turned down' : r.kind === 'add' ? 'Not accepted' : 'They cannot do it']
  if (r.done_at) return ['ok', r.kind === 'add' ? 'On the build' : 'Done']
  if (toChoose(r)) return ours ? ['', 'For them to choose a day'] : ['accent', 'Choose a day']
  if (r.move_at) return ours ? ['warn', r.day ? 'Wants another day' : 'Has given days'] : ['blue', 'Asked for another day']
  if (r.day) {
    const when = dayWord(r.day, today)
    return [r.day < today ? 'warn' : 'accent', ours ? `Booked for ${when}` : `Coming ${/^(to|yes)/.test(when) ? when : `on ${when}`}`]
  }
  if (r.status === 'visit') return ['warn', ours ? 'Visit to do' : 'Needs a visit']
  if (r.status === 'accepted') return ['ok', ours ? 'Said yes' : r.kind === 'add' ? 'Accepted' : 'They said yes']
  return ['blue', ours ? 'To answer' : 'With your electrician']
}

/** The ones to answer, whoever wants to be first before the rest, then what has gone wrong, then the longest waiting; those with days for the customer to choose from; what has been promised, by the day; and what is over, the latest first. */
export function inOrder(list: readonly Request[]): { answer: Request[]; choose: Request[]; coming: Request[]; over: Request[] } {
  const at = (r: Request) => r.paid_at ?? r.created_at
  const longest = (a: Request, b: Request) => at(a).localeCompare(at(b))
  return {
    answer: list.filter(toAnswer).sort((a, b) => Number(!!b.priority) - Number(!!a.priority) || Number(b.kind === 'fault') - Number(a.kind === 'fault') || longest(a, b)),
    choose: list.filter(toChoose).sort(longest),
    coming: list.filter(toDo).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9') || longest(a, b)),
    over: list.filter((r) => !toAnswer(r) && !toChoose(r) && !toDo(r)).sort((a, b) => (b.done_at ?? b.answered_at ?? at(b)).localeCompare(a.done_at ?? a.answered_at ?? at(a))),
  }
}

/** Something in the Certiphase calendar. */
export interface Visit {
  starts: string
  ends: string
  title: string
  cp_jobs: { title: string; eproject: ID | null } | null
}
const local = (at: string) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Each day with something on it, and what. `not`: the request that is being given a day, which is no reason against one. */
export function whatIsOn(index: readonly ProjectMeta[], requests: readonly Request[], visits: readonly Visit[], not?: Pick<Request, 'id' | 'title' | 'job_id'>): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const add = (day: string, what: string) => {
    const on = out.get(day) ?? []
    // the same thing is often in more than one of them
    if (!on.some((x) => x.toLowerCase() === what.toLowerCase())) out.set(day, [...on, what])
  }
  const booked = new Set<string>()
  for (const m of index)
    if (m.booked && !m.sharedBy)
      for (const day of daysOf(m.booked)) {
        booked.add(`${m.id} ${day}`)
        if (m.id !== not?.job_id) add(day, m.name || 'A build')
      }
  for (const r of requests) if (r.day && r.id !== not?.id && (toDo(r) || toChoose(r)) && !booked.has(`${r.job_id} ${r.day}`)) add(r.day, r.title)
  for (const v of visits) {
    const what = v.cp_jobs?.title || v.title || 'Something in the calendar'
    if (what === not?.title) continue
    const last = local(v.ends)
    for (let day = local(v.starts), n = 0; day <= last && n < 40; day = addDays(day, 1), n++) if (!booked.has(`${v.cp_jobs?.eproject} ${day}`)) add(day, what)
  }
  return out
}

/** What the Certiphase part is shown of them: those that are waiting for an answer, and then those with dates for the customer to choose from. */
export function requestedOf(list: readonly Request[], people: Record<string, { name: string; email: string; phone: string }>, firm: string | undefined): Requested[] {
  const { answer, choose } = inOrder(list.filter((r) => r.firm_id === firm))
  return [...answer, ...choose].map((r) => {
    const who = people[r.customer_id]
    return {
      id: r.id,
      title: r.title,
      kind: KIND[r.kind],
      who: who?.name || who?.email || 'A customer',
      phone: who?.phone ?? '',
      place: r.job_name || r.place,
      details: r.details,
      priority: !!r.priority,
      // somebody else’s work is looked over first, and is agreed by what is found
      dated: r.kind !== 'add' || r.status === 'visit',
      days: r.status === 'sent' || r.move_at ? readSuits(r.days) : [],
      offers: readSuits(r.offers),
      moving: r.move_at ? r.day : null,
      answer: r.answer,
    }
  })
}
