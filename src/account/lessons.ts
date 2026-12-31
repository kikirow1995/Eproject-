// The lessons as they are in the account: the copies that are learned from, what somebody has written of their own, and who has done which. Nobody
// but the creator is told of one before he has said yes to it, and those that come with the app are no different. What is here is kept on the
// device as well, so that they can be gone through with no signal, and a tick that is given then is sent when there is one.

import { create } from 'zustand'
import type { One } from '../learn/shelf'
import type { Lesson } from '../model/lessons'
import type { ID } from '../model/types'
import { storage } from '../platform/storage'
import { db, whichAccount } from './api'
import { clean } from './decide'
import { learns, type Standing, useAccount } from './state'

export interface LessonRow {
  id: ID
  by_id: ID | null
  by_name: string
  /** One that comes with the app, by its own name there. */
  ready: string | null
  v: number
  /** `used`: the copy that is learned from. `away`: a copy that is not. The rest are of something that somebody wrote. */
  state: 'draft' | 'sent' | 'taken' | 'no' | 'used' | 'away'
  answer: string
  new_to_them: boolean
  changed_at: string
  /** All of it, as it was sent. It is read in src/learn/shelf.ts, which takes nothing on trust. */
  data: unknown
}
const LINE = 'id,by_id,by_name,ready,v,state,answer,new_to_them,changed_at'

/** One gone through to the end. */
interface Tick {
  lesson: ID
  v: number
  at: string
  /** It is not done after all. */
  off?: true
}
interface Kept {
  rows?: LessonRow[]
  /** What whoever is signed in has done, and as it was at which change. */
  done: Record<ID, number>
  /** Given with no signal, and still to be sent. */
  ticks: Tick[]
  /** How many wait for the creator, and what it was that they were counted from. */
  waits?: { of: string; n: number }
}
interface Lessons extends Kept {
  /** Those that come with the app. Only the creator is told of these. */
  ready?: Lesson[]
  wrong?: boolean
}
export const useLessons = create<Lessons>(() => ({ done: {}, ticks: [] }))

/** Looked at this often of its own accord. When the page is opened it is looked at there and then. */
const EVERY = 10 * 60_000
let looked = 0
let read: Promise<void> | undefined
let asking = whichAccount()
useAccount.subscribe((s, was) => {
  // with somebody else signed in, or somebody made up in their place, there is nothing of the last one's to be seen
  if (s.me?.id === was.me?.id && asking === whichAccount()) return
  asking = whichAccount()
  looked = 0
  read = undefined
  useLessons.setState({ rows: undefined, done: {}, ticks: [], waits: undefined, ready: undefined, wrong: undefined })
})

const KEEP = 'lessons'
const fine = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
const whoLearns = (): Standing | undefined => {
  const me = useAccount.getState().me
  return learns(me) ? me : undefined
}

/** What is on the device already. It is read once, and is what is seen until the account has been asked. */
function keptHere(): Promise<void> {
  const who = useAccount.getState().me?.id
  return (read ??= storage()
    .then((kv) => kv.get<Kept>(KEEP))
    .then((k) => {
      if (k && useAccount.getState().me?.id === who && !useLessons.getState().rows) useLessons.setState({ rows: k.rows, done: k.done, ticks: k.ticks, waits: k.waits })
    })
    .catch(() => {}))
}
const keepHere = async (): Promise<void> => {
  const { rows, done, ticks, waits } = useLessons.getState()
  await (await storage()).set(KEEP, { rows, done, ticks, waits } satisfies Kept).catch(() => {})
}

let going: Promise<void> | undefined
/** Look again. `now`: whoever is asking is waiting for it. */
export function lookForLessons(now = false): Promise<void> {
  const me = whoLearns()
  if (!me || (!now && Date.now() - looked < EVERY)) return Promise.resolve()
  if (now) void fetchReady(me).catch(() => {})
  return (going ??= look(me)
    .catch((e: unknown) => {
      console.warn('Lessons could not be looked for:', e)
      if (useAccount.getState().me?.id === me.id) useLessons.setState({ wrong: true })
    })
    .finally(() => (going = undefined)))
}

async function look(me: Standing): Promise<void> {
  const which = whichAccount()
  const theirs = () => whichAccount() === which && useAccount.getState().me?.id === me.id
  await keptHere()
  await count(me)
  await sendTicks(me)
  const [list, did] = await Promise.all([db.from('lessons').select(LINE).order('made_at').limit(1000), db.from('lessons_done').select('lesson,v').eq('who', me.id).limit(1000)])
  const heads = fine(list) as Omit<LessonRow, 'data'>[]
  const had = new Map((useLessons.getState().rows ?? []).map((x) => [x.id, x]))
  // the words of one are only fetched where they are not the ones that are here
  const want = heads.filter((x) => had.get(x.id)?.v !== x.v).map((x) => x.id)
  const words = new Map<ID, { v: number; data: unknown }>()
  for (let i = 0; i < want.length; i += 40) for (const x of fine(await db.from('lessons').select('id,v,data').in('id', want.slice(i, i + 40))) as { id: ID; v: number; data: unknown }[]) words.set(x.id, x)
  if (!theirs()) return
  const rows = heads.flatMap((x): LessonRow[] => {
    const got = words.get(x.id) ?? had.get(x.id)
    return got ? [{ ...x, v: got.v, data: got.data }] : []
  })
  const { ticks } = useLessons.getState()
  const done = Object.fromEntries((fine(did) as { lesson: ID; v: number }[]).map((x) => [x.lesson, x.v]))
  for (const t of ticks) if (t.off) delete done[t.lesson]
  else done[t.lesson] = t.v
  useLessons.setState({ rows, done, wrong: false })
  looked = Date.now()
  await count(me)
  await keepHere()
}

/** Those that come with the app, for the creator: nobody else is told of one until he has said yes to it. */
async function fetchReady(me: Standing): Promise<Lesson[]> {
  if (me.role !== 'creator') return []
  const ready = useLessons.getState().ready ?? (await (await import('../learn/ready')).readyLessons())
  if (useAccount.getState().me?.id === me.id) useLessons.setState({ ready })
  return ready
}

/** How many are waiting for whoever is signed in: for the creator, to say yes or no to, and for anybody else, to be told what was said of theirs. */
async function count(me: Standing): Promise<void> {
  const { rows, waits } = useLessons.getState()
  // until it is known what he has said yes to already, every one of them would seem to be waiting
  if (!rows) return
  let n = rows.filter((x) => x.by_id === me.id && x.new_to_them).length
  if (me.role === 'creator') {
    // the words of the app's own are a good deal to fetch, and how many of them wait can only be another number with a new version of it, or once something is said
    const of = [typeof __BUILD__ === 'undefined' ? '' : __BUILD__, ...rows.map((x) => `${x.id}.${x.v}.${x.state}`)].join(' ')
    n = waits?.of === of ? waits.n : (await import('../learn/shelf')).shelves(rows, await fetchReady(me), me.id).wait.length
    if (useAccount.getState().me?.id !== me.id) return
    useLessons.setState({ waits: { of, n } })
  }
  if (useAccount.getState().me?.id === me.id && useAccount.getState().lessons !== n) useAccount.setState({ lessons: n })
}

// ───────────────────────── Done ─────────────────────────

/** It has been gone through to the end, or with `off`, it is to be done again. It is ticked here at once, and in the account when that can be reached. */
export async function doneLesson(id: ID, v: number, off = false): Promise<void> {
  const me = whoLearns()
  if (!me) return
  await keptHere()
  useLessons.setState((s) => {
    const done = { ...s.done, [id]: v }
    if (off) delete done[id]
    return { done, ticks: [...s.ticks.filter((t) => t.lesson !== id), { lesson: id, v, at: new Date().toISOString(), ...(off ? { off } : {}) }] }
  })
  await keepHere()
  await sendTicks(me).catch(() => {})
}
async function sendTicks(me: Standing): Promise<void> {
  for (const t of useLessons.getState().ticks) {
    const { error } = t.off ? await db.from('lessons_done').delete().eq('who', me.id).eq('lesson', t.lesson) : await db.from('lessons_done').upsert({ lesson: t.lesson, v: t.v, at: t.at }, { onConflict: 'who,lesson' })
    // one that the account will never take, as of a lesson that has gone, is let go of. Anything else is a matter of waiting
    if (error && !/^(23|42501)/.test(error.code ?? '')) throw new Error(error.message)
    useLessons.setState((s) => ({ ticks: s.ticks.filter((x) => x !== t) }))
  }
  await keepHere()
}

// ───────────────────────── Yes and no, for the creator ─────────────────────────

/** What the account keeps of one: all of it but what it goes by. */
export function wordsOf({ title, about, sort, level, build, cover, slides }: Lesson): Omit<Lesson, 'id' | 'v'> {
  return { title, about, sort, level, build, ...(cover ? { cover } : {}), slides }
}
/** Yes or no to one of them, or to several at once, as they were when they were looked at. What it gives back undoes it. */
export async function answerLessons(ones: readonly One[], yes: boolean, said = ''): Promise<() => Promise<void>> {
  const ready = ones.filter((x) => x.ready)
  const theirs = ones.flatMap((x) => (x.ready || !x.row ? [] : [x.row]))
  if (ready.length) fine(await db.rpc('use_lessons', { items: clean(ready.map((x) => ({ ready: x.ready, data: wordsOf(x.lesson) }))), yes, said }))
  for (const x of theirs) fine(await db.rpc('decide_lesson', { item: x.id, seen: x.v, yes, said }))
  await lookForLessons(true)
  const items = [...(useLessons.getState().rows ?? []).filter((x) => ready.some((y) => y.ready === x.ready)), ...theirs].map((x) => x.id)
  return async () => {
    fine(await db.rpc('undo_lessons', { items }))
    await lookForLessons(true)
  }
}
/** Take one away from everybody who learns, or give it back to them. */
export async function turnLesson(id: ID, on: boolean): Promise<void> {
  fine(await db.rpc('turn_lesson', { item: id, yes: on }))
  await lookForLessons(true)
}

// ───────────────────────── One’s own ─────────────────────────

/** Keep one that somebody has written, or what they have changed in it. Only they have it until it is sent. Gives back what it goes by. */
export async function keepLesson(l: Lesson, id: ID = crypto.randomUUID()): Promise<ID> {
  fine(await db.from('lessons').upsert({ id, data: clean(wordsOf(l)) }))
  await lookForLessons(true)
  return id
}
/** Ask the creator whether it can be learned from. */
export async function sendLesson(id: ID): Promise<void> {
  fine(await db.rpc('send_lesson', { item: id }))
  await lookForLessons(true)
}
/** Throw away one of their own. What it gives back puts it back, sent if it had been. */
export async function dropLesson(id: ID): Promise<() => Promise<void>> {
  const was = useLessons.getState().rows?.find((x) => x.id === id)
  fine(await db.from('lessons').delete().eq('id', id))
  await lookForLessons(true)
  return async () => {
    if (!was) return
    fine(await db.from('lessons').upsert({ id, data: was.data }))
    if (was.state === 'sent') fine(await db.rpc('send_lesson', { item: id }))
    await lookForLessons(true)
  }
}
/** They have read what the creator said to theirs. */
export async function seenAnswers(): Promise<void> {
  const me = whoLearns()
  if (!me || !useLessons.getState().rows?.some((x) => x.by_id === me.id && x.new_to_them)) return
  fine(await db.rpc('seen_lessons'))
  await lookForLessons(true)
}
