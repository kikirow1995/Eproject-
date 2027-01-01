// What customers have asked for: new work, something that has gone wrong, a test, or somebody else's work to be put on
// their build. The same list serves both sides of it, the customer's and the electrician's.

import { create } from 'zustand'
import { useStore } from '../model/store'
import type { Half, Suit } from '../model/suits'
import type { Explain, ID, ProjectMeta } from '../model/types'
import type { Want } from '../model/wishes'
import { keep } from '../platform/kept'
import { db } from './api'
import { type AskKind, canChange, type Request, toAnswer } from './asks'
import { allUp } from './share'
import { useAccount } from './state'
import { countAsks, SEEN } from './sync'

export * from './asks'

export interface Asker {
  name: string
  email: string
  phone: string
}

/** Kept once it has been fetched, so that the page comes up with what it had the last time, and is then brought up to date. */
export const useRequests = create<{ list?: Request[]; people: Record<ID, Asker>; firms: Record<ID, string>; wrong: boolean }>(() => ({ people: {}, firms: {}, wrong: false }))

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
    if (ours) useAccount.setState({ asks: list.filter((r) => r.firm_id === me.firm?.id && (toAnswer(r) || r.picked_at)).length })
    else void countAsks()
    if (ours) void import('./requestDays').then((m) => m.followDays()).catch((e) => console.warn('The days could not be gone through:', e))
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

export async function answerIt(r: Request, outcome: 'sent' | 'visit' | 'accepted' | 'declined', o: { words?: string; visit?: number; visited?: string } = {}): Promise<void> {
  await then(db.rpc('answer_request', { request: r.id, outcome, words: o.words?.trim() ?? '', visit: o.visit ?? null, visited: o.visited ?? null }))
  if (outcome !== 'declined' || !r.job_id || !useStore.getState().index.some((m) => m.id === r.job_id && !m.from)) return
  // what was put on the build for it to be looked at there is not one of the jobs to do on it
  const [{ changeJob }, { dropAsked }] = await Promise.all([import('../features/jobs'), import('../model/explain')])
  await changeJob(r.job_id, (d) => dropAsked(d, r.id)).catch((e) => console.warn('It is on the build still:', e))
}

/** The day somebody is coming, others that they could, that it stays as it is, what to tell them, that it is done, or the job it is on now. */
export const moveIt = (r: Pick<Request, 'id'>, what: { day?: string | null; half?: Half; offers?: Suit[]; stay?: true; words?: string; done?: boolean; job?: ID; name?: string }): Promise<void> => then(db.rpc('move_request', { request: r.id, what }))
/** The customer chooses one of the days they were offered. */
export const chooseDay = (r: Pick<Request, 'id'>, s: Suit): Promise<void> => then(db.rpc('choose_day', { request: r.id, chosen: s.day, which: s.half }))
/** The customer says which other days would do. */
export const otherDays = (r: Pick<Request, 'id'>, suit: Suit[], words: string): Promise<void> => then(db.rpc('other_days', { request: r.id, suit, words }))
/** Somebody has been shown which day the customer chose. It stays on the page until that is next looked at. */
export async function sawPicks(): Promise<void> {
  const mine = useAccount.getState().me?.firm?.id
  const fresh = (useRequests.getState().list ?? []).filter((r) => r.firm_id === mine && r.picked_at)
  for (const r of fresh) await db.rpc('move_request', { request: r.id, what: { seen: true } })
  if (fresh.length) await countAsks()
}

/** Said on the build to be done, or not to be after all, it is so for whoever asked for it as well. */
export async function askedDone(id: ID, done: boolean, by = ''): Promise<void> {
  if (!useAccount.getState().me?.may) return
  if (!useRequests.getState().list) await lookForRequests()
  const r = useRequests.getState().list?.find((x) => x.id === id)
  // one that has not been said yes to is not for the build to settle
  if (!r || r.status !== 'accepted' || !!r.done_at === done) return
  const { toast } = useStore.getState()
  const name = by.trim() || 'The customer'
  try {
    await moveIt(r, { done })
    toast(done ? `Done. ${name} will see that.` : `${name} will see that it is not done yet.`)
  } catch {
    toast(`That is kept here, but ${by.trim() || 'the customer'} could not be told just now. It can be said on Requests later.`, 7000)
  }
}

/** It is on this job now. The account has to have the job before it can be told so: that may take a moment, and is no reason to wait. */
export function putOnJob(r: Pick<Request, 'id'>, job: ID, name: string): void {
  void allUp([job])
    .then(() => moveIt(r, { job, name }))
    .catch((e: unknown) => {
      console.warn('The request could not be joined to its build:', e)
      useStore.getState().toast('The build is made, but it is not joined to the request: there is no connection just now.', 7000)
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
  /** And the job they have shown there, scene by scene. */
  explain?: Explain
  /** One that has been asked already, to be put right or finished. */
  was?: Request
}
export const askFor = (asking: Asking = {}): void => useAccount.setState({ asking })

/** The place in it is in the middle of a word. */
const inWord = (x: string, at: number) => /^[\p{L}\d]{2}$/u.test(x.slice(Math.max(0, at - 1), at + 1))
/**
 * What a box of the form has in it once that is filled in again while it is up, as the assistant does with other words. What was put
 * there before (`was`) gives way to what is said `now`, also where that is nothing. What they have typed themselves is not for anybody
 * else to take away: it stays, and new words go after it.
 */
export function fillAgain(box: string, was = '', now = '', between = '\n'): string {
  const [own, had, says] = [box.trim(), was.trim(), now.trim()]
  if (says === had) return box
  const at = had ? own.indexOf(had) : -1
  const there = at >= 0 && !inWord(own, at) && !inWord(own, at + had.length)
  const typed = there ? [own.slice(0, at).trim(), own.slice(at + had.length).replace(/^[\s.,;:]+/, '')].filter(Boolean).join(' ') : own
  if (says.toLowerCase().includes(typed.toLowerCase())) return says
  if (!says) return typed
  if (there) return own.slice(0, at) + says + own.slice(at + had.length)
  if (own.toLowerCase().includes(says.toLowerCase())) return own
  return `${between === '\n' ? own : own.replace(/[.,;]+$/, '')}${between}${says}`
}

/** Put right something that has been sent, from the thing itself on their build. */
export async function changeSent(id: ID, wish?: ID): Promise<void> {
  const mine = () => useRequests.getState().list?.find((r) => r.id === id)
  if (!mine()) await lookForRequests()
  const was = mine()
  const { toast } = useStore.getState()
  if (!was) return toast('There is no connection just now, so it cannot be changed.')
  if (!canChange(was)) return toast('They have answered this already. Ask for something more, or ring them.', 6000)
  if (wish && was.copy_id) return (await import('./proposing')).propose(was.copy_id, { was, change: true, at: wish })
  askFor({ was })
}
