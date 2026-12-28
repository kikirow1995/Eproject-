// Everything the section is showing, and keeping it the same as the account.
//
// What is done here shows at once and is put on a list to be sent, in order, as soon as there is signal. So
// the app is as quick in a cellar as it is in the office, and nothing is lost by closing it. What came from
// the account is kept on the device (`base`); what is on the screen (`all`) is that with the list done to it.

import { create } from 'zustand'
import type { Host } from '../host'
import { choicesOf } from '../model/choices'
import { type All, type Choices, type Day, HOURLY, HOURLY_IN, type ID, LATER, LATER_IN, type Measure, type Moment, NEWEST, nothing, type Row, type Settings, type Staff, type Table, TABLES, type Tables } from '../model/types'
import { type Account, Away, NotOnTeam, NotSetUp, Refused } from './backend'
import { inMemory, type Kept, onDevice } from './kv'
import { carry, newId, type Op as Change, type Who, whole } from './rules'

/** A photo to send up. It is on the device under file:<path>. */
type Send = { id: string; do: 'up'; path: string; at?: string }
export type Doing = Change | Send

export interface State {
  phase: 'loading' | 'ready' | 'setup' | 'closed' | 'first'
  me: Who & { name: string; email: string }
  all: All
  /** Waiting to be sent. */
  queue: Doing[]
  online: boolean
  busy: boolean
  /** When it was last heard from. */
  heard?: number
  /** The account has everything that this version of the app knows of. Until it has been brought up to date, what came later is not offered. */
  full: boolean
  /** And the same for tasks and equipment lists, which came with an update after that. */
  newest: boolean
  /** And for jobs that are charged by the hour. */
  hourly: boolean
}
export const useCp = create<State>(() => ({ phase: 'loading', me: { id: '', boss: false, name: '', email: '' }, all: nothing(), queue: [], online: true, busy: false, full: false, newest: false, hourly: false }))

let host: Host
let kv: Kept
let base: All = nothing()
let since: Moment | undefined
/** Sent and taken, but what came of them has not been fetched yet. */
let sent = new Set<string>()
let going = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined
let tries = 0
/** Goes up each time somebody else is shown, so that an answer meant for the last one is not taken for theirs. */
let turn = 0

export const theHost = () => host
export const theKept = () => kv

/** Say something went wrong, in the corner of the screen. Set by the page that can show it. */
let tellThem: (words: string) => void = () => {}
export const onTrouble = (fn: typeof tellThem) => void (tellThem = fn)

const who = (): Who => useCp.getState().me
const isChange = (o: Doing): o is Change => o.do !== 'up'
const seen = (queue: Doing[]): All => queue.filter(isChange).reduce((all, o) => carry(all, o, who(), false, o.at), base)

/** Whose things are in memory, once they have been read. */
let whose: ID | undefined
/** Read before it was opened, and still being read. */
let ahead = false

/**
 * It has been opened. Come back to by the same person, or read before it was, everything is there at once: what has changed
 * since is fetched while they look at it.
 */
export async function start(h: Host): Promise<void> {
  touched = Date.now()
  if (whose !== h.me.id || h.backend.demo) return load(h)
  host = h
  useCp.setState({ me: h.me })
  // still being read: it goes on to the rest by itself once it has been
  if (ahead) return void (ahead = false)
  const { phase } = useCp.getState()
  // on its way already
  if (phase === 'loading' && going) return
  if (phase !== 'ready') return load(h)
  tries = 0
  clearTimeout(timer)
  // the page first
  timer = setTimeout(() => void sync(), 250)
}

/** Nobody has opened it yet, but they may: read what is kept on the device. The account is asked for nothing, but by the creator the first time. */
export async function getReady(h: Host): Promise<void> {
  if (!whose && !h.backend.demo) await load(h, true)
}

async function load(h: Host, early = false): Promise<void> {
  const mine = ++turn
  whose = h.me.id
  ahead = early
  clearTimeout(timer)
  host = h
  kv = h.backend.demo ? inMemory() : onDevice(h.me.id)
  base = nothing()
  since = undefined
  sent = new Set()
  going = again = false
  tries = 0
  useCp.setState({ phase: 'loading', me: h.me, all: base, queue: [], online: true, busy: false, heard: undefined, full: false, newest: false, hourly: false })
  try {
    const [queue, at, full, newest, hourly, ...rows] = (await kv.many(['queue', 'since', 'full', 'newest', 'hourly', ...TABLES.map((t) => `base:${t}`)])) as [Doing[] | undefined, Moment | undefined, boolean | undefined, boolean | undefined, boolean | undefined, ...(All[Table] | undefined)[]]
    if (mine !== turn) return
    TABLES.forEach((t, i) => rows[i] && ((base as Record<Table, unknown>)[t] = Object.fromEntries(Object.entries(rows[i]).map(([id, r]) => [id, whole(t, r)]))))
    since = at
    if (since) useCp.setState({ phase: 'ready', full: !!full, newest: !!newest, hourly: !!hourly, queue: queue ?? [], all: seen(queue ?? []) })
  } catch {
    // nothing can be kept on this device: everything is fetched each time instead
    since = undefined
  }
  if (mine !== turn) return
  const only = ahead
  ahead = false
  if (!only) return sync()
  // something done with no signal the last time still has to go
  if (since && !useCp.getState().queue.length) return
  if (since || h.me.boss) return sync()
  // none of it is here, and it may never be wanted: it is fetched if it is
  whose = undefined
}

/** Put away, as somebody signs out: nothing of the company's is left on the device. */
export async function stop(): Promise<void> {
  turn++
  whose = undefined
  clearTimeout(timer)
  await kv?.clear().catch(() => {})
}

/**
 * Nothing of the company's stays on a device that somebody has signed out on. What they did with no signal is
 * kept for when they are next in, unless they never will be.
 */
export async function putAway(whose: ID, forGood = false): Promise<void> {
  const kept = onDevice(whose)
  if (!forGood) for (const waiting of ['queue', 'feedback']) if ((await kept.get<unknown[]>(waiting).catch(() => undefined))?.length) return
  await kept.clear().catch(() => {})
}

/** Do some things: they show at once, and are sent when they can be. */
export function act(...ops: Doing[]): void {
  const s = useCp.getState()
  const at = new Date().toISOString()
  const queue = [...s.queue]
  for (const o of ops) {
    const last = queue[queue.length - 1]
    // changed again before the last change had gone: sent as one
    if (last && o.do === 'set' && last.do === 'set' && last.t === o.t && last.key === o.key && !sent.has(last.id) && last.id !== flying) queue[queue.length - 1] = { ...last, row: { ...last.row, ...o.row } }
    else queue.push({ ...o, at })
  }
  useCp.setState({ queue, all: seen(queue) })
  void kv.set('queue', queue).catch(() => {})
  void sync()
}
let flying: string | undefined

export function add<T extends Table>(t: T, row: Partial<Omit<Tables[T], 'updated_at'>>): ID {
  const key = row.id ?? newId()
  act({ id: newId(), do: 'add', t, key, row: { ...row, created_at: row.created_at ?? new Date().toISOString() } })
  return key
}
export const set = <T extends Table>(t: T, key: ID, row: Partial<Omit<Tables[T], keyof Row>>): void => act({ id: newId(), do: 'set', t, key, row })
export const del = (t: Table, key: ID): void => act({ id: newId(), do: 'del', t, key })

/** When somebody last did something here, or came to look. */
let touched = 0
/** How long until it looks again: soon while it is being used, less often once it has been left alone, and hardly at all behind something else. */
const pause = () => (globalThis.document?.visibilityState === 'hidden' ? 300000 : Date.now() - touched < 180000 ? 15000 : 60000)
/** Somebody is using it. Come back to after a while, it looks at once. */
export function used(): void {
  const away = Date.now() - touched
  touched = Date.now()
  if (away > 180000) wake()
}

/** Another page has been opened: see that what is on it is up to date. Going quickly from page to page, it asks once. */
export function freshen(): void {
  const { online, heard } = useCp.getState()
  if (!online || !heard || going) return
  clearTimeout(timer)
  timer = setTimeout(() => void sync(), Math.max(0, 2500 - (Date.now() - heard)))
}

/** Send what is waiting, and fetch what has changed. */
export async function sync(): Promise<void> {
  if (going) {
    again = true
    return
  }
  going = true
  clearTimeout(timer)
  const mine = turn
  useCp.setState({ busy: true })
  let next: number | undefined
  try {
    do {
      again = false
      await send(mine)
      if (mine !== turn) return
      await fetchIn(mine)
      if (mine !== turn) return
    } while (again)
    tries = 0
    useCp.setState({ online: true, phase: 'ready', heard: Date.now() })
    void tidy().catch(() => {})
  } catch (e) {
    if (mine !== turn) return
    if (e instanceof NotSetUp) useCp.setState({ phase: 'setup' })
    else if (e instanceof NotOnTeam) {
      useCp.setState({ phase: 'closed', all: nothing(), queue: [] })
      void kv.clear().catch(() => {})
      return
    } else {
      // tried again soon at first, and then less and less often
      next = Math.min(60000, 3000 * 2 ** tries++)
      useCp.setState((s) => ({ online: false, phase: s.phase === 'loading' ? 'first' : s.phase }))
    }
  } finally {
    if (mine === turn) {
      going = false
      useCp.setState({ busy: false })
      timer = setTimeout(() => void sync(), next ?? pause())
    }
  }
}

/** A picture or a paper kept on the device, if it is still any good: a phone short of room can lose what is in one. */
export async function readKept(path: string): Promise<Blob | undefined> {
  const b = await kv.get<unknown>(`file:${path}`).catch(() => undefined)
  if (!(b instanceof Blob) || !b.size) return undefined
  return b.slice(0, 1).arrayBuffer().then(() => b, () => undefined)
}

const DAY = 86400000
/**
 * Once a day. Pictures of things from a while ago are taken off the device, and are fetched again if they are looked at. On the creator's
 * own, those that were deleted are cleared out of the storage as well.
 */
async function tidy(): Promise<void> {
  const mine = turn
  const last = await kv.get<number>('tidied')
  if (last && Date.now() - last < DAY) return
  await kv.set('tidied', Date.now())
  // asked for before looking at what is waiting, so that one just added is on one list or the other
  const kept = await kv.keys('file:')
  const { all, queue, me } = useCp.getState()
  const stay = new Set<string | null>(queue.flatMap((o) => (o.do === 'up' ? [o.path] : [])))
  for (const s of listOf(all, 'staff')) stay.add(s.photo)
  for (const f of listOf(all, 'files')) {
    const old = Date.now() - Date.parse(f.created_at)
    if (old < 30 * DAY) stay.add(f.path)
    if (old < 200 * DAY) stay.add(f.thumb)
  }
  for (const k of kept) if (mine === turn && !stay.has(k.slice(5))) await kv.del(k)
  if (mine === turn && me.boss) await host.backend.tidy()
}

/** For an account that has not been brought up to date: without what it has nowhere to put. Nothing, if that is all there was. */
function older(o: Change): Change | undefined {
  const { full, newest, hourly } = useCp.getState()
  if ((!full && LATER.includes(o.t)) || (!newest && NEWEST.includes(o.t)) || (!hourly && HOURLY.includes(o.t))) throw new Refused('This needs the Certiphase account update, which has not been applied yet.')
  const off = [...((!full && LATER_IN[o.t]) || []), ...((!hourly && HOURLY_IN[o.t]) || [])]
  if (o.do === 'del' || !off.some((k) => k in o.row)) return o
  const row = Object.fromEntries(Object.entries(o.row).filter(([k]) => !off.includes(k)))
  return o.do === 'set' && !Object.keys(row).length ? undefined : { ...o, row }
}

async function send(mine: number): Promise<void> {
  let said = false
  let lost = false
  for (;;) {
    const o = useCp.getState().queue.find((x) => !sent.has(x.id))
    if (!o) return
    flying = o.id
    try {
      const change = isChange(o) ? older(o) : undefined
      if (isChange(o)) change && (await host.backend.send(change))
      else {
        const file = await readKept(o.path)
        if (file) await host.backend.putFile(o.path, file)
        else if (!lost) {
          lost = true
          tellThem('A photo was no longer on this device and could not be uploaded. Please add it again.')
        }
      }
      if (mine !== turn) return
      sent.add(o.id)
    } catch (e) {
      if (mine !== turn) return
      if (!(e instanceof Refused)) throw e
      // it would not have it: it is taken back off the screen, and they are told once, whatever else that brings down with it
      const queue = useCp.getState().queue.filter((x) => x.id !== o.id)
      useCp.setState({ queue, all: seen(queue) })
      await kv.set('queue', queue).catch(() => {})
      if (!said) tellThem(e.message)
      said = true
    } finally {
      flying = undefined
    }
  }
}

/** A phone back from the background can leave a request that will never be answered, and nothing else would be asked for until it was. */
const inTime = <T>(ms: number, work: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Away('No answer')), ms)
    void work.then(resolve, reject).finally(() => clearTimeout(t))
  })

async function fetchIn(mine: number): Promise<void> {
  // only what had gone by the time it was asked is sure to be in the answer
  const gone = new Set(sent)
  const got = await inTime(since ? 45_000 : 180_000, host.backend.pull(since))
  if (mine !== turn) return
  const changed = new Set<Table>()
  const next = { ...base } as Record<Table, Record<ID, Row>>
  for (const t of TABLES) {
    const rows = got.rows[t] as Row[] | undefined
    if (!rows?.length) continue
    next[t] = { ...next[t] }
    for (const r of rows) next[t][r.id] = whole(t, r as never)
    changed.add(t)
  }
  // something has gone, or is no longer theirs to see: that table is fetched again from the beginning
  const off = since ? TABLES.filter((t) => got.counts[t] !== undefined && Object.keys(next[t]).length !== got.counts[t]) : []
  if (off.length) {
    const all = await host.backend.pull(undefined, off)
    if (mine !== turn) return
    for (const t of off) {
      next[t] = Object.fromEntries(((all.rows[t] ?? []) as Row[]).map((r) => [r.id, whole(t, r as never)]))
      changed.add(t)
    }
  }
  since = got.at
  const full = LATER.every((t) => got.counts[t] !== undefined)
  const newest = NEWEST.every((t) => got.counts[t] !== undefined)
  const hourly = HOURLY.every((t) => got.counts[t] !== undefined)
  const had = useCp.getState()
  if (full !== had.full || newest !== had.newest || hourly !== had.hourly) {
    useCp.setState({ full, newest, hourly })
    void Promise.all([kv.set('full', full), kv.set('newest', newest), kv.set('hourly', hourly)]).catch(() => {})
  }
  for (const id of gone) sent.delete(id)
  const queue = useCp.getState().queue.filter((o) => !gone.has(o.id))
  if (changed.size || queue.length !== useCp.getState().queue.length) {
    base = next as unknown as All
    useCp.setState({ queue, all: seen(queue) })
  }
  await Promise.all([...[...changed].map((t) => kv.set(`base:${t}`, base[t])), kv.set('since', since), ...(gone.size ? [kv.set('queue', queue)] : [])]).catch(() => {})
}

/** Look again now: the page has come back into view, or the signal has. */
export const wake = (): void => {
  tries = 0
  touched = Date.now()
  void sync()
}

// ── ways of asking for things ──

const lists = new WeakMap<object, unknown[]>()
/** All of a table, as a list. The same list each time until something in it changes. */
export function listOf<T extends Table>(all: All, t: T): Tables[T][] {
  const rows = all[t]
  let out = lists.get(rows) as Tables[T][] | undefined
  if (!out) lists.set(rows, (out = Object.values(rows) as Tables[T][]))
  return out
}
export const useRows = <T extends Table>(t: T): Tables[T][] => useCp((s) => listOf(s.all, t))
export const useRow = <T extends Table>(t: T, id: ID | null | undefined): Tables[T] | undefined => useCp((s) => (id ? (s.all[t][id] as Tables[T] | undefined) : undefined))
export const useMe = () => useCp((s) => s.me)
/** Whether the account has been brought up to date with this version of the app. */
export const useFull = () => useCp((s) => s.full)
/** Whether it has tasks and equipment lists. */
export const useNewest = () => useCp((s) => s.newest)
/** Whether a job on it can be charged by the hour. */
export const useHourly = () => useCp((s) => s.hourly)
export const useStaff = (): Staff[] => useRows('staff')
/** Everybody who works here, by name, with the creator last. Somebody who has left can be kept in. */
export const useTeam = (and: ID[] = []): Staff[] =>
  useStaff()
    .filter((s) => s.active || and.includes(s.id))
    .sort((a, b) => Number(a.boss) - Number(b.boss) || a.name.localeCompare(b.name))
export const settingsNow = (): Settings | undefined => listOf(useCp.getState().all, 'settings')[0]

let had: { from?: Settings; are: Choices } = { are: choicesOf(undefined) }
const choices = (s: Settings | undefined): Choices => (had.from === s ? had.are : (had = { from: s, are: choicesOf(s) }).are)
export const useSettings = (): Settings | undefined => useRows('settings')[0]
export const useChoices = (): Choices => choices(useSettings())
export const choicesNow = (): Choices => choices(settingsNow())

export const accounts = (): Promise<Account[]> => host.backend.accounts()
export const measuresOf = (from: Day, to: Day): Promise<Measure[]> => host.backend.measures(from, to)
export const awayOn = (from: Day, to: Day) => host.backend.away(from, to)
export { Away, Refused }
