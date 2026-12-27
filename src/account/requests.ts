// What customers have asked for: new work, something that has gone wrong, a test, or somebody else's work to be put on
// their build. The same list serves both sides of it, the customer's and the electrician's.

import { create } from 'zustand'
import { dayWord } from '../model/dates'
import { useStore } from '../model/store'
import type { ID, ProjectMeta } from '../model/types'
import type { Want } from '../model/wishes'
import { keep } from '../platform/kept'
import { db } from './api'
import { allUp } from './share'
import { useAccount } from './state'
import { countAsks, SEEN } from './sync'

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
  fee_pence: number
  paid_at: string | null
  status: 'draft' | 'sent' | 'visit' | 'accepted' | 'declined'
  answer: string
  visit_pence: number | null
  visited_on: string | null
  /** The day somebody is coming. */
  day: string | null
  done_at: string | null
  answered_at: string | null
  /** The customer has put something right since it was sent. */
  changed_at: string | null
  created_at: string
}
export interface Asker {
  name: string
  email: string
  phone: string
}

export const KIND: Record<AskKind, string> = { add: 'Work by somebody else', work: 'New work', fault: 'Something wrong', test: 'A test' }

/** Kept once it has been fetched, so that the page comes up with what it had the last time, and is then brought up to date. */
export const useRequests = create<{ list?: Request[]; people: Record<ID, Asker>; firms: Record<ID, string>; wrong: boolean }>(() => ({ people: {}, firms: {}, wrong: false }))

/** It is waiting for the electrician to say something, or for a visit. */
export const toAnswer = (r: Request): boolean => r.status === 'sent' || r.status === 'visit'
/** It has been said yes to, and is still to be done. */
export const toDo = (r: Request): boolean => r.status === 'accepted' && !r.done_at

/** How it stands, as a word or two, for whichever side is looking. */
export function stands(r: Request, ours: boolean, today: string): [tone: string, words: string] {
  if (r.status === 'draft') return ['', r.kind === 'add' && ours ? 'Not paid for yet' : 'Not sent yet']
  if (r.status === 'declined') return ['bad', ours ? 'Turned down' : r.kind === 'add' ? 'Not accepted' : 'They cannot do it']
  if (r.done_at) return ['ok', r.kind === 'add' ? 'On the build' : 'Done']
  if (r.day) {
    const when = dayWord(r.day, today)
    return [r.day < today ? 'warn' : 'accent', ours ? `Booked for ${when}` : `Coming ${/^(to|yes)/.test(when) ? when : `on ${when}`}`]
  }
  if (r.status === 'visit') return ['warn', ours ? 'Visit to do' : 'Needs a visit']
  if (r.status === 'accepted') return ['ok', ours ? 'Said yes' : r.kind === 'add' ? 'Accepted' : 'They said yes']
  return ['blue', ours ? 'To answer' : 'With your electrician']
}

/** The ones to answer, what has gone wrong before the rest and the longest waiting first; then what has been promised, by the day; then what is over, the latest first. */
export function inOrder(list: readonly Request[]): { answer: Request[]; coming: Request[]; over: Request[] } {
  const at = (r: Request) => r.paid_at ?? r.created_at
  return {
    answer: list.filter(toAnswer).sort((a, b) => Number(b.kind === 'fault') - Number(a.kind === 'fault') || at(a).localeCompare(at(b))),
    coming: list.filter(toDo).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9') || at(a).localeCompare(at(b))),
    over: list.filter((r) => !toAnswer(r) && !toDo(r)).sort((a, b) => (b.done_at ?? b.answered_at ?? at(b)).localeCompare(a.done_at ?? a.answered_at ?? at(a))),
  }
}

const fine = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

/** Fetch them again. The ones not paid for are only for whoever is asking, and for the creator, who can let them off. */
export async function lookForRequests(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  try {
    const all = fine(await db.from('requests').select('*').order('created_at', { ascending: false }).limit(500)) as Request[]
    const ours = me.role !== 'customer'
    const list = ours && me.role !== 'creator' ? all.filter((r) => r.status !== 'draft') : all
    let { people, firms } = useRequests.getState()
    if (ours && list.length) {
      people = Object.fromEntries(((fine(await db.rpc('asking')) as (Asker & { id: ID })[] | null) ?? []).map((x) => [x.id, x]))
      const others = [...new Set(list.flatMap((r) => [r.firm_id, r.job_firm ?? r.firm_id]))].filter((x) => x !== me.firm?.id && !firms[x])
      if (others.length) firms = { ...firms, ...Object.fromEntries((fine(await db.from('firms').select('id,name').in('id', others)) as { id: ID; name: string }[]).map((x) => [x.id, x.name])) }
    }
    useRequests.setState({ list, people, firms, wrong: false })
    // the same as is counted between times (see sync.ts)
    if (ours) useAccount.setState({ asks: list.filter((r) => r.firm_id === me.firm?.id && toAnswer(r)).length })
    else void countAsks()
  } catch (e) {
    console.warn('Requests could not be fetched:', e)
    useRequests.setState({ wrong: true })
  }
}

/** A customer has the page open, so none of the answers on it are news any more. */
export function seenThem(): void {
  const me = useAccount.getState().me
  const last = (useRequests.getState().list ?? []).reduce((x, r) => (r.answered_at && r.answered_at > x ? r.answered_at : x), '')
  if (!me || me.role !== 'customer' || !last) return
  keep(SEEN + me.id, last)
  useAccount.setState({ asks: 0 })
}

/** Do one thing to one, and show it as it is now. */
async function then(work: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<void> {
  fine(await work)
  await lookForRequests()
}

export const answerIt = (r: Request, outcome: 'sent' | 'visit' | 'accepted' | 'declined', o: { words?: string; visit?: number; visited?: string } = {}): Promise<void> =>
  then(db.rpc('answer_request', { request: r.id, outcome, words: o.words?.trim() ?? '', visit: o.visit ?? null, visited: o.visited ?? null }))

/** The day somebody is coming, what to tell them, that it is done, or the job it is on now. */
export const moveIt = (r: Pick<Request, 'id'>, what: { day?: string | null; words?: string; done?: boolean; job?: ID; name?: string }): Promise<void> => then(db.rpc('move_request', { request: r.id, what }))

/** It is on this job now. The account has to have the job before it can be told so: that may take a moment, and is no reason to wait. */
export function putOnJob(r: Pick<Request, 'id'>, job: ID, name: string): void {
  void allUp([job])
    .then(() => moveIt(r, { job, name }))
    .catch((e: unknown) => {
      console.warn('The request could not be joined to its job:', e)
      useStore.getState().toast('The job is made, but it is not joined to the request: there is no connection just now.', 7000)
    })
}

/** The job it is about, where it is one of those here. */
export const jobOf = (r: Pick<Request, 'job_id' | 'firm_id' | 'job_firm'>, index: readonly ProjectMeta[], firm: ID | undefined): ProjectMeta | undefined =>
  r.job_id ? index.find((m) => ((r.job_firm ?? r.firm_id) === firm ? !m.from && m.id === r.job_id : m.from?.id === r.job_id)) : undefined

// ───────────────────────── the electricians a customer can ask ─────────────────────────

export interface Electrician {
  /** Not known where there is no connection: they can be rung, but not asked. */
  id?: ID
  name: string
  phone: string
  email: string
  website: string
  /** Who the app belongs to: they can be asked by anybody. */
  creator?: boolean
}
export const useElectricians = create<{ list?: Electrician[] }>(() => ({}))

export async function lookForElectricians(): Promise<void> {
  const { data, error } = await db.rpc('my_electricians')
  if (!error) useElectricians.setState({ list: data as Electrician[] })
}

/** With no connection, whoever sent the builds that are on this device. */
export function fromBuilds(index: readonly ProjectMeta[]): Electrician[] {
  const out = new Map<string, Electrician>()
  for (const m of [...index].sort((a, b) => (b.sharedAt ?? '').localeCompare(a.sharedAt ?? ''))) if (m.sharedBy && !out.has(m.sharedBy)) out.set(m.sharedBy, { name: m.sharedBy, ...(m.sharedReach ?? { phone: '', email: '', website: '' }) })
  return [...out.values()]
}

/** What somebody has in mind to ask, as far as it is known: the kind of thing, and what it is about. */
export interface Asking {
  kind?: AskKind
  /** The build it is about. */
  copy?: ID
  firm?: ID
  title?: string
  place?: string
  details?: string
  /** What they have shown on their build. */
  wants?: Want[]
  /** One that has been asked already, to be put right or finished. */
  was?: Request
}
export const askFor = (asking: Asking = {}): void => useAccount.setState({ asking })

/** Put right something that has been sent, from the thing itself on their build. */
export async function changeSent(id: ID, wish?: ID): Promise<void> {
  const mine = () => useRequests.getState().list?.find((r) => r.id === id)
  if (!mine()) await lookForRequests()
  const was = mine()
  const { toast } = useStore.getState()
  if (!was) return toast('There is no connection just now, so it cannot be changed.')
  if (!toAnswer(was)) return toast('They have answered this already. Ask for something more, or ring them.', 6000)
  if (wish && was.copy_id) return (await import('./proposing')).propose(was.copy_id, { was, change: true, at: wish })
  askFor({ was })
}
