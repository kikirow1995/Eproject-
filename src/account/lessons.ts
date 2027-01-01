// The lessons as they are in the account: the copies that are learned from, what somebody has written of their own, and who has done which. Nobody
// but the creator is told of one before he has said yes to it, and those that come with the app are no different. What is here is kept on the
// device as well, so that they can be gone through with no signal, and a tick that is given then is sent when there is one.

import { create } from 'zustand'
import type { One } from '../learn/shelf'
import type { Lesson } from '../model/lessons'
import type { ID } from '../model/types'
import { storage } from '../platform/storage'
import { db, sorry, whichAccount } from './api'
import { clean, noSignal } from './decide'
import { learns, onTeam, type Standing, useAccount } from './state'
import { everything } from './sync'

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
  /** Of the copy of one that somebody wrote: which it is of. */
  from_id?: ID | null
  changed_at: string
  /** All of it, as it was sent. It is read in src/learn/shelf.ts, which takes nothing on trust. */
  data: unknown
}
const LINE = 'id,by_id,by_name,ready,v,state,answer,new_to_them,from_id,changed_at'

/** When one was gone through to the end, and as it was at which change. */
export interface Done {
  v: number
  at: string
}
interface Tick extends Done {
  lesson: ID
  /** It is not done after all. */
  off?: true
}
interface Kept {
  rows?: LessonRow[]
  /** What whoever is signed in has done. */
  done: Record<ID, Done>
  /** Given with no signal, and still to be sent. */
  ticks: Tick[]
  /** How many wait for the creator, how many of those somebody has sent, and what it was that they were counted from. */
  waits?: { of: string; n: number; sent?: number }
  /** He has had the words of those that come with the app on this device: which version of the app they were the words of. */
  words?: string
}
interface Lessons extends Kept {
  /** Those that come with the app. Only the creator is told of these. */
  ready?: Lesson[]
  /** Their words would not come: they are on the device from the first time that they are fetched, and are not there yet. */
  unread?: boolean
  wrong?: boolean
  /** What he has said yes or no to since the account was last asked how they are, by what each went by: none of it waits any more. */
  answered?: string[]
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
  read = going = next = undefined
  useLessons.setState({ rows: undefined, done: {}, ticks: [], waits: undefined, words: undefined, ready: undefined, unread: undefined, wrong: undefined, answered: undefined })
})

const KEEP = 'lessons'
const BUILD = typeof __BUILD__ === 'undefined' ? '' : __BUILD__
const fine = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
/** Whoever works for the creator has them on the pages of his company, though most of those have nothing else of the app. */
const whoLearns = (): Standing | undefined => {
  const me = useAccount.getState().me
  return learns(me) || onTeam(me) ? me : undefined
}

/** What is on the device already. It is read once, and is what is seen until the account has been asked. */
function keptHere(): Promise<void> {
  const who = useAccount.getState().me?.id
  return (read ??= storage()
    .then((kv) => kv.get<Kept>(KEEP))
    .then((k) => {
      if (k && useAccount.getState().me?.id === who && !useLessons.getState().rows) useLessons.setState({ rows: k.rows, done: k.done, ticks: k.ticks, waits: k.waits, words: k.words ?? (k.waits && 'one that did not say') })
    })
    .catch(() => {}))
}
const keepHere = async (): Promise<void> => {
  const { rows, done, ticks, waits, words } = useLessons.getState()
  await (await storage()).set(KEEP, { rows, done, ticks, waits, words } satisfies Kept).catch(() => {})
}

let going: Promise<void> | undefined
let next: Promise<void> | undefined
/** Look again. `now`: whoever is asking is waiting for it. */
export function lookForLessons(now = false): Promise<void> {
  const me = whoLearns()
  if (!me || (!now && Date.now() - looked < EVERY)) return Promise.resolve()
  if (now) void fetchReady(me).catch(() => {})
  // one that is on its way may have been asked for before whatever has just been done, and knows nothing of it: whoever is waiting has the one after it
  if (going) return now ? (next ??= going.then(() => lookForLessons(true))) : going
  const mine = look(me, now)
    .catch((e: unknown) => {
      console.warn('Lessons could not be looked for:', e)
      if (useAccount.getState().me?.id === me.id) useLessons.setState({ wrong: true })
    })
    .finally(() => {
      // with somebody else signed in since then, the one that is on its way is theirs
      if (going === mine) going = next = undefined
    })
  return (going = mine)
}
/** Do something to them in the account, and see how they are then. Where it could not be done, that is most likely because they are not as they were. */
async function doing<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } finally {
    await lookForLessons(true)
  }
}

async function look(me: Standing, now: boolean): Promise<void> {
  const which = whichAccount()
  const theirs = () => whichAccount() === which && useAccount.getState().me?.id === me.id
  await keptHere()
  await count(me, now)
  await sendTicks(me)
  // the account is asked after these were said. One that is said while it answers may not be in what it says
  const said = useLessons.getState().answered
  const [list, did] = await Promise.all([db.from('lessons').select(LINE).order('made_at').limit(1000), db.from('lessons_done').select('lesson,v,at').eq('who', me.id).limit(1000)])
  const heads = fine(list) as Omit<LessonRow, 'data'>[]
  const had = new Map((useLessons.getState().rows ?? []).map((x) => [x.id, x]))
  // the words of one are only fetched where they are not the ones that are here
  const want = heads.filter((x) => had.get(x.id)?.v !== x.v).map((x) => x.id)
  const words = new Map<ID, { v: number; data: unknown }>()
  for (let i = 0; i < want.length; i += 40) for (const x of fine(await db.from('lessons').select('id,v,data').in('id', want.slice(i, i + 40))) as { id: ID; v: number; data: unknown }[]) words.set(x.id, x)
  if (!theirs()) return
  const got = heads.flatMap((x): LessonRow[] => {
    const is = words.get(x.id) ?? had.get(x.id)
    return is ? [{ ...x, v: is.v, data: is.data }] : []
  })
  const was = useLessons.getState().rows
  const line = (x: LessonRow) => JSON.stringify({ ...x, data: undefined })
  // mostly nothing has been done to any of them since the last time, and nothing has to be worked out from them again
  const rows = was?.length === got.length && got.every((x, i) => line(x) === line(was[i])) ? was : got
  const { ticks } = useLessons.getState()
  const done = Object.fromEntries((fine(did) as Tick[]).map(({ lesson, v, at }) => [lesson, { v, at }]))
  for (const { lesson, v, at, off } of ticks) if (off) delete done[lesson]
  else done[lesson] = { v, at }
  useLessons.setState((s) => ({ rows, done, wrong: false, answered: s.answered?.filter((x) => !said?.includes(x)) }))
  looked = Date.now()
  await count(me, now)
  if (theirs()) await keepHere()
  // nobody waits for this one
  void wordsAgain(me).catch(() => {})
}

/**
 * The words of those that come with the app are in a file that has a new name in every version of it. Whoever has had them on this device is brought
 * the new one while there is a signal: otherwise the lessons he went through yesterday would not be there today with none, for the app's having been
 * brought up to date in the night.
 */
async function wordsAgain(me: Standing): Promise<void> {
  const { words } = useLessons.getState()
  if (me.role !== 'creator' || words === undefined || words === BUILD) return
  await (await import('../learn/ready')).bringWords()
  if (useAccount.getState().me?.id !== me.id) return
  useLessons.setState({ words: BUILD })
  await keepHere()
}

/** Those that come with the app, for the creator: nobody else is told of one until he has said yes to it. */
async function fetchReady(me: Standing): Promise<Lesson[]> {
  if (me.role !== 'creator') return []
  const here = () => useAccount.getState().me?.id === me.id
  try {
    const ready = useLessons.getState().ready ?? (await (await import('../learn/ready')).readyLessons())
    if (here()) useLessons.setState({ ready, unread: false, words: BUILD })
    return ready
  } catch (e) {
    if (here()) useLessons.setState({ unread: true })
    throw e
  }
}

/** How many pages that say how many wait are up just now. */
let told = 0
/** For a page of his company that says so, for as long as it is up. */
export function sayHowMany(): () => void {
  told++
  const me = whoLearns()
  // the page itself comes first
  const soon = me && setTimeout(async () => {
    await keptHere()
    await count(me).catch(() => {})
    if (useAccount.getState().me?.id === me.id) await keepHere()
  }, 1500)
  return () => {
    told--
    clearTimeout(soon)
  }
}

/**
 * How many are waiting for whoever is signed in: for the creator, those that somebody has sent for a yes or a no, and for anybody else, what was
 * said of theirs. The many that come with the app are counted on the pages that they are on, and not on the menu: with ninety waiting there,
 * nobody would see that one thing more has come in. `all`: he is on the page where they are. Their words are a good deal to fetch and to read
 * through, so that is only done where their number is to be seen.
 */
async function count(me: Standing, all = false): Promise<void> {
  const { rows, ready, waits, answered = [] } = useLessons.getState()
  // until it is known what he has said yes to already, every one of them would seem to be waiting
  if (!rows) return
  let n = rows.filter((x) => x.by_id === me.id && x.new_to_them).length
  if (me.role === 'creator') {
    // how many of the app's own wait can only be another number with a new version of it, or once something is said
    const of = [BUILD, ...rows.map((x) => `${x.id}.${x.v}.${x.state}`), ...answered].join(' ')
    if (waits?.of === of) n = waits.sent ?? 0
    else {
      // with no signal they may not be here, and what somebody has sent is counted all the same
      const own = all || told || ready ? await fetchReady(me).catch(() => undefined) : undefined
      const wait = own || rows.some((x) => x.state === 'sent') ? (await import('../learn/shelf')).shelves(rows, own ?? [], me.id, answered).wait : []
      if (useAccount.getState().me?.id !== me.id) return
      n = wait.filter((x) => !x.ready).length
      if (own) useLessons.setState({ waits: { of, n: wait.length, sent: n } })
    }
  }
  if (useAccount.getState().me?.id === me.id && useAccount.getState().lessons !== n) useAccount.setState({ lessons: n })
}

// ───────────────────────── Done ─────────────────────────

/** It has been gone through to the end. What it gives back undoes that: it is as it was before, whether it had been done some other day or never. */
export async function doneLesson(id: ID, v: number): Promise<() => Promise<void>> {
  await keptHere()
  const was = useLessons.getState().done[id]
  const now: Done = { v, at: new Date().toISOString() }
  await tick(id, now)
  return () => tick(id, was ?? now, !was)
}
/** It is ticked here at once, and in the account when that can be reached, which nobody waits for. */
async function tick(lesson: ID, { v, at }: Done, off = false): Promise<void> {
  const me = whoLearns()
  if (!me) return
  useLessons.setState((s) => {
    const done = { ...s.done, [lesson]: { v, at } }
    if (off) delete done[lesson]
    return { done, ticks: [...s.ticks.filter((t) => t.lesson !== lesson), { lesson, v, at, ...(off ? { off } : {}) }] }
  })
  await keepHere()
  void sendTicks(me).catch(() => {})
}
let sending: Promise<void> = Promise.resolve()
/** One lot after another: a tick that is undone at once must not get there after the word that undid it. */
const sendTicks = (me: Standing): Promise<void> => (sending = sending.catch(() => {}).then(() => sendThem(me)))
async function sendThem(me: Standing): Promise<void> {
  const which = whichAccount()
  const { ticks } = useLessons.getState()
  if (!ticks.length) return
  for (const t of ticks) {
    if (whichAccount() !== which || useAccount.getState().me?.id !== me.id) return
    const { error } = t.off ? await db.from('lessons_done').delete().eq('who', me.id).eq('lesson', t.lesson) : await db.from('lessons_done').upsert({ lesson: t.lesson, v: t.v, at: t.at }, { onConflict: 'who,lesson' })
    // one that the account will never take, as of a lesson that has gone, is let go of. Anything else is a matter of waiting
    if (error && !/^(23|42501)/.test(error.code ?? '')) throw new Error(error.message)
    useLessons.setState((s) => ({ ticks: s.ticks.filter((x) => x !== t) }))
  }
  await keepHere()
}

/** For the creator: everything that anybody has done, and what each of them is called. */
export async function whoHasDone(): Promise<{ who: ID; name: string; lesson: ID; at: string }[]> {
  const all = await everything<{ who: ID; lesson: ID; at: string }>((a, b) => db.from('lessons_done').select('who,lesson,at').order('at').order('who').order('lesson').range(a, b))
  const people = [...new Set(all.map((x) => x.who))]
  const names = new Map(people.length ? (fine(await db.from('profiles').select('id,name').in('id', people)) as { id: ID; name: string }[]).map((x) => [x.id, x.name]) : [])
  return all.map((x) => ({ ...x, name: names.get(x.who) ?? '' }))
}

// ───────────────────────── Yes and no, for the creator ─────────────────────────

/** What the account keeps of one: all of it but what it goes by. */
export function wordsOf({ title, about, sort, level, build, cover, slides }: Lesson): Omit<Lesson, 'id' | 'v'> {
  return { title, about, sort, level, build, ...(cover ? { cover } : {}), slides }
}
/** What came of it. */
export interface Answered {
  /** How many it was said to. The rest are as they were, and `why` is why. */
  n: number
  why?: string
  undo: () => Promise<void>
}
/** Yes or no to one of them, or to several at once, as they were when they were looked at. */
export async function answerLessons(ones: readonly One[], yes: boolean, said = ''): Promise<Answered> {
  const ready = ones.flatMap((x) => (x.ready ? [{ ready: x.ready, data: wordsOf(x.lesson) }] : []))
  const names = ready.map((x) => x.ready)
  const theirs: ID[] = []
  let why: string | undefined
  try {
    if (ready.length) fine(await db.rpc('use_lessons', { items: clean(ready), yes, said }))
    // one that whoever wrote it has changed or taken back since then keeps none of the others from being answered
    for (const { ready: own, row } of ones) {
      if (own || !row) continue
      const { error } = await db.rpc('decide_lesson', { item: row.id, seen: row.v, yes, said })
      if (!error) theirs.push(row.id)
      else why ??= sorry(error)
      if (error && noSignal(error)) break
    }
    if (!ready.length && !theirs.length && why) throw new Error(why)
  } catch (e) {
    await lookForLessons(true)
    throw e
  }
  const went = [...names, ...theirs]
  // they are off the list as soon as it has been said. How they are in the account by now is looked up after that, and nobody has to wait for it
  useLessons.setState((s) => ({ answered: [...(s.answered ?? []), ...went] }))
  void lookForLessons(true)
  const undo = () =>
    doing(async () => {
      // what the copy of one that comes with the app goes by was made in the account, so it is asked for by its own name
      const copies = names.length ? (fine(await db.from('lessons').select('id').in('ready', names)) as { id: ID }[]) : []
      fine(await db.rpc('undo_lessons', { items: [...copies.map((x) => x.id), ...theirs] }))
      useLessons.setState((s) => ({ answered: s.answered?.filter((x) => !went.includes(x)) }))
    })
  return { n: went.length, why, undo }
}
/** Take one away from everybody who learns, or give it back to them. */
export const turnLesson = (id: ID, on: boolean): Promise<void> => doing(async () => void fine(await db.rpc('turn_lesson', { item: id, yes: on })))

// ───────────────────────── One’s own ─────────────────────────

/** Keep one that somebody has written, or what they have changed in it. Only they have it until it is sent. Gives back what it goes by. */
export const keepLesson = (l: Lesson, id: ID = crypto.randomUUID()): Promise<ID> =>
  doing(async () => {
    fine(await db.from('lessons').upsert({ id, data: clean(wordsOf(l)) }))
    return id
  })
/** Ask the creator whether it can be learned from. */
export const sendLesson = (id: ID): Promise<void> => doing(async () => void fine(await db.rpc('send_lesson', { item: id })))
/** Throw away one of their own. What it gives back puts it back, sent if it had been. */
export async function dropLesson(id: ID): Promise<() => Promise<void>> {
  const was = useLessons.getState().rows?.find((x) => x.id === id)
  await doing(async () => fine(await db.from('lessons').delete().eq('id', id)))
  return () =>
    doing(async () => {
      if (!was) return
      fine(await db.from('lessons').upsert({ id, data: was.data }))
      if (was.state === 'sent') fine(await db.rpc('send_lesson', { item: id }))
    })
}
/** They have read what the creator said to theirs. */
export async function seenAnswers(): Promise<void> {
  const me = whoLearns()
  if (!me || !useLessons.getState().rows?.some((x) => x.by_id === me.id && x.new_to_them)) return
  fine(await db.rpc('seen_lessons'))
  await lookForLessons(true)
}
