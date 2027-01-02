// Everything the section is showing, and keeping it the same as the account.
//
// What is done here shows at once and is put on a list to be sent, in order, as soon as there is signal. So
// the app is as quick in a cellar as it is in the office, and nothing is lost by closing it. What came from
// the account is kept on the device (`base`); what is on the screen (`all`) is that with the list done to it.

import { create } from 'zustand'
import type { Host } from '../host'
import { choicesOf } from '../model/choices'
import { type All, type Choices, type Day, HOURLY, HOURLY_IN, type ID, LATER, LATER_IN, LATEST, LATEST_IN, type Measure, type Moment, NEWEST, nothing, type Row, type Settings, type Since, SINCE_ALL, SINCE_IN, type Staff, type Table, TABLES, type Tables } from '../model/types'
import { type Account, Away, NotOnTeam, NotSetUp, Refused } from './backend'
import { dayNumber, type Opened, staying } from './keep'
import { inMemory, keepForGood, type Kept, onDevice } from './kv'
import { fitted } from './room'
import { arrived, carry, jobCalled, newId, type Op as Change, PRICED, type Who, whole } from './rules'

/** A photo to send up. It is on the device under file:<path>. */
type Send = { id: string; do: 'up'; path: string; at?: string }
/** `sent`: the account has it, but what came of it has not been fetched yet. */
export type Doing = (Change | Send) & { sent?: true }
/** A note, or a photo or a paper, that the account would not have: the job has gone, or they are not on it any more. `on`: what the job was called, where it was for one. */
export type NotAdded = { id: ID; at?: Moment; on?: string } & ({ text: string } | Pick<Tables['files'], 'path' | 'thumb' | 'name' | 'type' | 'kind'>)

export interface State {
  phase: 'loading' | 'ready' | 'setup' | 'closed' | 'first'
  me: Who & { name: string; email: string }
  all: All
  /** Waiting to be sent, and what has gone lately. */
  queue: Doing[]
  /** What was refused and is nowhere else, for whoever wrote it or took it to copy or save. It stays until they are done with it. */
  notAdded: NotAdded[]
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
  /** And for rates from a day, private notes about a client, and the VAT in an expense. */
  latest: boolean
  /** What came after those, each by its name. */
  has: readonly Since[]
}
export const useCp = create<State>(() => ({ phase: 'loading', me: { id: '', boss: false, name: '', email: '' }, all: nothing(), queue: [], notAdded: [], online: true, busy: false, full: false, newest: false, hourly: false, latest: false, has: [] }))

let host: Host
let kv: Kept
let base: All = nothing()
let since: Moment | undefined
let going = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined
let tries = 0
/** Whether whoever is shown can make quotes and invoices, as the account last said. The creator always can. */
let makes = false
const asSaid = (me: Host['me']): State['me'] => ({ ...me, papers: me.boss || makes })
/** Goes up each time somebody else is shown, so that an answer meant for the last one is not taken for theirs. */
let turn = 0

export const theHost = () => host
export const theKept = () => kv
/** How things stood in the account then is what is being shown. */
export const upTo = (): Moment | undefined => since

/** Say something went wrong, in the corner of the screen. Set by the page that can show it. `kept`: what it is about is in `notAdded`, to be looked at. */
let tellThem: (words: string, kept?: true) => void = () => {}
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
  useCp.setState({ me: asSaid(h.me) })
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
export async function getReady(h: Host, on = false): Promise<void> {
  if (!whose && !h.backend.demo) await load(h, true, on)
}

async function load(h: Host, early = false, on = false): Promise<void> {
  const mine = ++turn
  whose = h.me.id
  ahead = early
  clearTimeout(timer)
  host = h
  kv = h.backend.demo ? inMemory() : onDevice(h.me.id)
  base = nothing()
  since = undefined
  opened = {}
  unkept = new Set()
  clearTimeout(noting)
  going = again = loose = asked = makes = false
  tries = 0
  useCp.setState({ phase: 'loading', me: asSaid(h.me), all: base, queue: [], notAdded: [], online: true, busy: false, heard: undefined, full: false, newest: false, hourly: false, latest: false, has: [] })
  try {
    const [queue, notAdded, at, full, newest, hourly, latest, has, papers, days, ...rows] = (await kv.many(['queue', 'notAdded', 'since', 'full', 'newest', 'hourly', 'latest', 'has', 'papers', 'opened', ...TABLES.map((t) => `base:${t}`)])) as [Doing[] | undefined, NotAdded[] | undefined, Moment | undefined, boolean | undefined, boolean | undefined, boolean | undefined, boolean | undefined, Since[] | undefined, boolean | undefined, Opened | undefined, ...(All[Table] | undefined)[]]
    if (mine !== turn) return
    opened = { ...days }
    since = at
    makes = !!papers
    // what is waiting to be sent is there whether or not there was room for all of the rest, which is no good in part
    if (since) TABLES.forEach((t, i) => rows[i] && ((base as Record<Table, unknown>)[t] = Object.fromEntries(Object.entries(rows[i]).map(([id, r]) => [id, whole(t, r)]))))
    useCp.setState({ me: asSaid(h.me) })
    useCp.setState({ ...(since ? { phase: 'ready' } : {}), full: !!full, newest: !!newest, hourly: !!hourly, latest: !!latest, has: has ?? [], queue: queue ?? [], notAdded: notAdded ?? [], all: seen(queue ?? []) })
  } catch {
    // nothing can be kept on this device: everything is fetched each time instead
    since = undefined
  }
  if (mine !== turn) return
  const only = ahead
  ahead = false
  if (!only || on) return sync()
  // something done with no signal the last time still has to go
  if (useCp.getState().queue.length || (!since && h.me.boss)) return sync()
  // none of it is here, and it may never be wanted: it is fetched if it is
  if (!since) whose = undefined
}

/** Nothing more is asked for or written down for whoever this was: what was still on its way as they signed out would be left on the device after them. */
function over(): void {
  turn++
  whose = undefined
  clearTimeout(timer)
  clearTimeout(noting)
  kv = inMemory()
}
/** Put away, as somebody signs out: nothing of the company's is left on the device. */
export async function stop(): Promise<void> {
  const had = kv
  over()
  await had?.clear().catch(() => {})
}

/**
 * Nothing of the company's stays on a device that somebody has signed out on. What they did with no signal is
 * kept for when they are next in, unless they never will be.
 */
export async function putAway(id: ID, forGood = false): Promise<void> {
  clearTimeout(noting)
  // it can be open behind where they signed out, and fetching something. Somebody who has been shut out is told so by it, and is asked about again
  if (!forGood && whose === id) over()
  const kept = onDevice(id)
  if (!forGood) for (const waiting of ['queue', 'notAdded', 'feedback']) if ((await kept.get<{ sent?: true }[]>(waiting).catch(() => undefined))?.some((x) => !x.sent)) return
  await kept.clear().catch(() => {})
}

/** Do some things: they show at once, and are sent when they can be. */
export function act(...asked: Doing[]): void {
  const s = useCp.getState()
  const at = new Date().toISOString()
  let long = false
  const ops = asked.map((o) => {
    if (o.do !== 'add' && o.do !== 'set') return o
    const { row, cut } = fitted(o.t, o.row)
    long ||= cut
    return row === o.row ? o : { ...o, row }
  })
  const queue = [...s.queue]
  // what is shown has the list done to it already: only what is new need be, however much is waiting for a signal
  let all: All | undefined = s.all
  for (const o of ops) {
    const no = watching && isChange(o) ? watching.may((all ??= seen(queue)), o, who()) : undefined
    if (no) throw new Refused(no)
    const last = queue[queue.length - 1]
    // changed again before the last change had gone: sent as one
    if (last && o.do === 'set' && last.do === 'set' && last.t === o.t && last.key === o.key && !last.sent && last.id !== flying) {
      queue[queue.length - 1] = { ...last, row: { ...last.row, ...o.row } }
      watching?.ids.add(last.id)
      all = undefined
    } else {
      queue.push({ ...o, at })
      watching?.ids.add(o.id)
      if (all && isChange(o)) all = carry(all, o, who(), false, at)
    }
  }
  useCp.setState({ queue, all: all ?? seen(queue) })
  void keepQueue()
  void sync()
  if (long) tellThem('Some of what was typed is longer than can be kept, so the end of it was left out.')
}
let flying: string | undefined

/** Each thing that is done while somebody is watching, and what became of it. */
interface Watched {
  may: (all: All, o: Change, me: Who) => string | undefined
  ids: Set<string>
  refused: string[]
}
let watching: Watched | undefined
/** They are all noted until nobody is waiting to hear of them any more. */
const watched = new Set<Watched>()
export interface Watch {
  /** Nothing that is done from now on is part of it. */
  off: () => void
  /** Until the account has all of it and what came of that has been fetched, such as the number of a new job, or it would not have it, or there is no signal: at most this long. What of it is still to go, and what was refused and why. */
  came: (ms: number) => Promise<{ waiting: boolean; refused: string[] }>
}
/**
 * For whoever has to say truthfully what came of something. What is done here shows at once, and the account may refuse it a moment later: that
 * is taken back off the screen, and somebody who was told that it was done has been told wrong. `may` is asked about each change before it
 * is made: one that it has a reason against is not made at all, and fails with that.
 */
export function watch(may: Watched['may']): Watch {
  const w: Watched = { may, ids: new Set(), refused: [] }
  const before = watching
  watching = w
  watched.add(w)
  const off = () => void (watching === w && (watching = before))
  return {
    off,
    came: async (ms) => {
      off()
      const mine = () => useCp.getState().queue.filter((o) => w.ids.has(o.id))
      const left = () => mine().some((o) => !o.sent)
      await new Promise<void>((done) => {
        const over = () => {
          clearTimeout(slow)
          stop()
          done()
        }
        // with no signal it is not waited for, once that has been tried
        const settled = (s: State) => !mine().length || (!s.online && !s.busy)
        const stop = useCp.subscribe((s) => settled(s) && over())
        const slow = setTimeout(over, ms)
        if (settled(useCp.getState())) over()
      })
      watched.delete(w)
      return { waiting: left(), refused: w.refused }
    },
  }
}

/** The device had no room for what is waiting: it is only here for as long as the app is open. */
let loose: 'said' | boolean = false
/** The browser has been asked not to clear the device of it. It need not be before there is anything that is nowhere else. */
let asked = false
/** Write down what is waiting to be sent. Where there is no room for it, photos that can be fetched again make way. */
async function keepQueue(): Promise<void> {
  const [to, mine] = [kv, turn]
  if (!asked && !host.backend.demo) {
    asked = true
    void keepForGood()
  }
  // somebody else can have been let in by the time that there is room: this is not theirs, and theirs is not to go over it
  const put = async () => void (mine === turn && (await to.set('queue', useCp.getState().queue)))
  const kept = await put().catch(() => clearOut(true).then(put)).then(() => true, () => false)
  if (mine === turn) loose = !kept && (loose || true)
}
/**
 * The account has this one. It is written down at once: closed before what came of it had been fetched, the app would send it again the next
 * time, over what somebody else had done to the same thing since.
 */
function taken(id: string): void {
  const queue = useCp.getState().queue.map((o) => (o.id === id ? { ...o, sent: true as const } : o))
  useCp.setState({ queue, online: true })
  void kv.set('queue', queue).catch(() => {})
}

export function add<T extends Table>(t: T, row: Partial<Omit<Tables[T], 'updated_at'>>): ID {
  const key = row.id ?? newId()
  act({ id: newId(), do: 'add', t, key, row: { ...row, created_at: row.created_at ?? new Date().toISOString() } })
  return key
}
export const set = <T extends Table>(t: T, key: ID, row: Partial<Omit<Tables[T], keyof Row>>): void => act({ id: newId(), do: 'set', t, key, row })
/** The same, with the way back: it puts those things as they were, and leaves alone whatever else has been changed since. */
export function change<T extends Table>(t: T, key: ID, row: Partial<Omit<Tables[T], keyof Row>>): () => void {
  const was = useCp.getState().all[t][key] as Tables[T] | undefined
  // saved with nothing changed after all
  if (!Object.keys(row).length) return () => undefined
  const had = Object.fromEntries(Object.keys(row).map((k) => [k, was?.[k as keyof Tables[T]]])) as typeof row
  set(t, key, row)
  return () => set(t, key, had)
}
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

/** A photo or a paper could not be fetched: see whether that is for want of a signal, so that the page can say so now, and not the next time it would have looked. */
export function unheard(): void {
  const { online, heard } = useCp.getState()
  if (online && !going && Date.now() - (heard ?? 0) > 5000) void sync()
}

/** Send what is waiting, and fetch what has changed. */
export async function sync(): Promise<void> {
  // whoever it was has signed out: there is nobody to ask for
  if (!whose) return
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
      // with nothing of the account's here yet, what is waiting goes second: until then it is not known what there is a place for in it
      const first = !since
      if (!first) await send(mine)
      if (mine !== turn) return
      await fetchIn(mine)
      if (mine !== turn) return
      if (first && useCp.getState().queue.length) {
        again = true
        useCp.setState({ online: true, phase: 'ready' })
      }
    } while (again)
    tries = 0
    useCp.setState({ online: true, phase: 'ready', heard: Date.now() })
    void tidy().catch(() => {})
  } catch (e) {
    if (mine !== turn) return
    if (e instanceof NotSetUp) useCp.setState({ phase: 'setup' })
    else if (e instanceof NotOnTeam) {
      // let in again with this still open, they are sent all of it, as on a new phone. The device is cleared, and only what came after that would be written down on it
      base = nothing()
      since = undefined
      opened = {}
      unkept = new Set()
      useCp.setState({ phase: 'closed', all: base, queue: [], notAdded: [], full: false, newest: false, hourly: false, latest: false, has: [] })
      void kv.clear().catch(() => {})
      return
    } else {
      // tried again soon at first, and then less and less often
      next = Math.min(60000, 3000 * 2 ** tries++)
      useCp.setState((s) => ({ online: false, phase: s.phase === 'loading' ? 'first' : s.phase }))
      if (loose === true && useCp.getState().queue.length) {
        loose = 'said'
        tellThem('This device has no storage left. Keep the app open until you have a connection, or what has not been uploaded will be lost.')
      }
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

/** When each photo and paper was last opened on this device, which is how long it stays on it. */
let opened: Opened = {}
let noting: ReturnType<typeof setTimeout> | undefined
/** Somebody is looking at this one. A page of photos is written down once, and not once for each. */
export function lookedAt(path: string): void {
  const day = dayNumber()
  if (opened[path] === day) return
  opened[path] = day
  clearTimeout(noting)
  const [to, days] = [kv, opened]
  noting = setTimeout(() => void to.set('opened', days).catch(() => {}), 800)
}

/** Photos and papers that need not be on the device are taken off it, and are fetched again if they are looked at. `short`: there is no room for a new one. */
export async function clearOut(short = false): Promise<void> {
  const mine = turn
  // asked for before looking at what is waiting, so that one just added is on one list or the other
  const kept = (await kv.keys('file:')).map((k) => k.slice(5))
  const { all, queue, notAdded } = useCp.getState()
  const stay = staying(all, [...queue.flatMap((o) => (o.do === 'up' ? [o.path] : [])), ...notAdded.flatMap((x) => ('path' in x ? [x.path, x.thumb ?? x.path] : []))], opened, short)
  for (const path of kept) if (mine === turn && !stay.has(path)) await kv.del(`file:${path}`)
  if (mine !== turn) return
  opened = Object.fromEntries(Object.entries(opened).filter(([path]) => stay.has(path)))
  await kv.set('opened', opened).catch(() => {})
}

const DAY = 86400000
/** Once a day. On the creator's own, those that were deleted are cleared out of the storage as well, and on everybody's the ones for their private tasks, which only they can find. */
async function tidy(): Promise<void> {
  const [to, mine] = [kv, turn]
  const last = await to.get<number>('tidied')
  if (mine !== turn || (last && Date.now() - last < DAY)) return
  // this first: on a device that is full there is no room to write down that it has been done until it has
  await clearOut()
  if (mine !== turn) return
  await to.set('tidied', Date.now())
  const { me, has } = useCp.getState()
  if (me.boss || has.includes('own_tasks')) await host.backend.tidy()
}

/** What the account has a place for. One that has not been brought up to date goes without what came later. Nothing, if that is all there was. */
function older(o: Change): Change | undefined {
  const { full, newest, hourly, latest, has } = useCp.getState()
  const came = SINCE_ALL[o.t]
  // without a place to say that it is private, everybody would be sent it
  const bare = o.t === 'todos' && o.do !== 'del' && !!o.row.private && !has.includes('own_tasks')
  if (bare || (came && !has.includes(came)) || (!full && LATER.includes(o.t)) || (!newest && NEWEST.includes(o.t)) || (!hourly && HOURLY.includes(o.t)) || (!latest && LATEST.includes(o.t))) throw new Refused('This needs the Certiphase account update, which has not been applied yet.')
  const off = [...((!full && LATER_IN[o.t]) || []), ...((!hourly && HOURLY_IN[o.t]) || []), ...((!latest && LATEST_IN[o.t]) || []), ...(Object.entries(SINCE_IN[o.t] ?? {}) as [Since, readonly string[]][]).flatMap(([k, those]) => (has.includes(k) ? [] : those)), ...(PRICED[o.t] ? ['untold'] : [])]
  if (o.do === 'del' || !off.some((k) => k in o.row)) return o
  const row = Object.fromEntries(Object.entries(o.row).filter(([k]) => !off.includes(k)))
  return o.do === 'set' && !Object.keys(row).length ? undefined : { ...o, row }
}

const isPhotoOf = (path: string) => (x: Doing) => x.do === 'add' && x.t === 'files' && x.row.path === path
/** What somebody wrote, or took a photo of, that is nowhere else once this has been refused. With a photo that goes for the photo itself, whatever becomes of the line about it. */
function ownWork(x: Doing): NotAdded | undefined {
  const { all, queue } = useCp.getState()
  const o = x.do === 'up' ? queue.find(isPhotoOf(x.path)) : x
  if (o?.do !== 'add' && o?.do !== 'set') return
  const job = (o.row.job_id ?? (all[o.t][o.key] as { job_id?: ID | null } | undefined)?.job_id) as ID | null | undefined
  const at = { id: newId(), at: o.at, on: job ? jobCalled(all.jobs[job]) : undefined }
  if (o.t === 'notes' && o.row.text) return { ...at, text: String(o.row.text) }
  const { path, thumb, name, type, kind } = o.row as Partial<Tables['files']>
  if (o.t === 'files' && o.do === 'add' && path) return { ...at, path, thumb: thumb ?? null, name: name ?? '', type: type ?? '', kind: kind ?? 'other' }
}
/** They have what they wanted of it, or do not want it. The way back puts it on the list again. */
export function doneWith(x: NotAdded): () => void {
  const to = kv
  const put = (notAdded: NotAdded[]) => (useCp.setState({ notAdded }), void to.set('notAdded', notAdded).catch(() => {}))
  put(useCp.getState().notAdded.filter((y) => y.id !== x.id))
  return () => to === kv && put([...useCp.getState().notAdded, x])
}

async function send(mine: number): Promise<void> {
  let said = false
  let saidKept = false
  let lost = false
  for (;;) {
    const o = useCp.getState().queue.find((x) => !x.sent)
    if (!o) return
    flying = o.id
    try {
      if (isChange(o)) {
        const change = older(o)
        if (change) await inTime(60_000, host.backend.send(change))
      } else {
        const file = await readKept(o.path)
        // long enough for a big one where there is hardly any signal
        if (file) await inTime(60_000 + file.size / 8, host.backend.putFile(o.path, file))
        else if (!lost) {
          lost = true
          const job = useCp.getState().all.jobs[o.path.split('/')[1]]
          tellThem(`A photo${job ? ` for ${job.number}` : ''} was no longer on this device and could not be uploaded. Add it again.`)
        }
      }
      if (mine !== turn) return
      taken(o.id)
    } catch (e) {
      if (mine !== turn) return
      if (!(e instanceof Refused)) throw e
      for (const w of watched) if (w.ids.has(o.id) && !w.refused.includes(e.message)) w.refused.push(e.message)
      // it would not have it: it is taken back off the screen, and they are told once, whatever else that brings down with it
      const own = ownWork(o)
      const queue = useCp.getState().queue.filter((x) => x.id !== o.id)
      const had = useCp.getState().notAdded
      // a photo goes up first and then its small copy and the line about it: one of them is enough
      const again = own && 'path' in own && had.some((x) => 'path' in x && x.path === own.path)
      const small = o.do === 'up' && had.some((x) => 'path' in x && x.thumb === o.path)
      const notAdded = own && !again ? [...had, own] : had
      useCp.setState({ queue, notAdded, all: seen(queue) })
      // kept first: closed between the two, it would be there twice and not nowhere
      if (notAdded !== had) await kv.set('notAdded', notAdded).catch(() => {})
      await kv.set('queue', queue).catch(() => {})
      if (own) {
        if (!saidKept && !again) tellThem(`${'text' in own ? 'A note' : /^image\//.test(own.type) ? 'A photo' : 'A document'}${own.on ? ` for ${own.on}` : ''} could not be added. It is still on this device.`, true)
        saidKept = true
      } else if (!said && !small) {
        tellThem(e.message)
        said = true
      }
    } finally {
      flying = undefined
    }
  }
}

/** A phone back from the background can leave a request that will never be answered, and nothing else would be sent or asked for until it was. */
export const inTime = <T>(ms: number, work: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Away()), ms)
    void work.then(resolve, reject).finally(() => clearTimeout(t))
  })

/** What has been fetched and there was no room for on the device yet. */
let unkept = new Set<Table>()
async function fetchIn(mine: number): Promise<void> {
  // only what had gone by the time it was asked is sure to be in the answer
  const gone = new Set(useCp.getState().queue.flatMap((o) => (o.sent ? [o.id] : [])))
  const got = await inTime(since ? 45_000 : 180_000, host.backend.pull(since))
  if (mine !== turn) return
  const changed = new Set<Table>()
  const next = { ...base } as Record<Table, Record<ID, Row>>
  for (const t of TABLES) {
    const rows = got.rows[t] as Row[] | undefined
    if (!rows?.length) continue
    next[t] = { ...next[t] }
    for (const r of rows) next[t][r.id] = arrived(t, r as never)
    changed.add(t)
  }
  const had = useCp.getState()
  const latest = LATEST.every((t) => got.counts[t] !== undefined)
  // what was kept here by an app that knew nothing of it does not say which prices they are not told of
  const unsaid = (t: Table) => latest && !had.latest && !had.me.boss && !!PRICED[t]
  // something has gone, or is no longer theirs to see: that table is fetched again from the beginning
  const off = since ? TABLES.filter((t) => got.counts[t] !== undefined && (unsaid(t) || Object.keys(next[t]).length !== got.counts[t])) : []
  if (off.length) {
    const all = await inTime(180_000, host.backend.pull(undefined, off))
    if (mine !== turn) return
    for (const t of off) {
      next[t] = Object.fromEntries(((all.rows[t] ?? []) as Row[]).map((r) => [r.id, arrived(t, r as never)]))
      changed.add(t)
    }
  }
  since = got.at
  const full = LATER.every((t) => got.counts[t] !== undefined)
  const newest = NEWEST.every((t) => got.counts[t] !== undefined)
  const hourly = HOURLY.every((t) => got.counts[t] !== undefined)
  const has = got.has ?? []
  if (full !== had.full || newest !== had.newest || hourly !== had.hourly || latest !== had.latest || has.join() !== had.has.join()) {
    useCp.setState({ full, newest, hourly, latest, has })
    void Promise.all([kv.set('full', full), kv.set('newest', newest), kv.set('hourly', hourly), kv.set('latest', latest), kv.set('has', has)]).catch(() => {})
  }
  if (!!got.papers !== makes) {
    makes = !!got.papers
    useCp.setState((s) => ({ me: asSaid(s.me) }))
    void kv.set('papers', makes).catch(() => {})
  }
  const queue = useCp.getState().queue.filter((o) => !gone.has(o.id))
  if (changed.size || queue.length !== useCp.getState().queue.length) {
    base = next as unknown as All
    useCp.setState({ queue, all: seen(queue) })
  }
  for (const t of changed) unkept.add(t)
  const [to, upto, rows, left] = [kv, since, base, unkept]
  // how far it has come is written down once all of it is there: a change that is missing would never be asked for again
  const put = async () => {
    await Promise.all([...left].map((t) => to.set(`base:${t}`, rows[t]).then(() => left.delete(t))))
    if (mine === turn) await to.set('since', upto)
  }
  // photos that can be fetched again make way for it
  const kept = put().catch((e: unknown) => ((e as Error)?.name === 'QuotaExceededError' && mine === turn ? clearOut(true).then(() => (mine === turn ? put() : undefined)) : undefined))
  await Promise.all([kept, ...(gone.size ? [to.set('queue', queue)] : [])]).catch(() => {})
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
/** Whether they can make quotes and invoices here: the creator, and an engineer who has EProject as well unless the creator has said not. */
export const useMakes = (): boolean => useCp((s) => s.me.boss || !!s.me.papers)
export const makesNow = (): boolean => {
  const { me } = useCp.getState()
  return me.boss || !!me.papers
}
/** Whether the account has been brought up to date with this version of the app. */
export const useFull = () => useCp((s) => s.full)
/** Whether it has tasks and equipment lists. */
export const useNewest = () => useCp((s) => s.newest)
/** Whether a job on it can be charged by the hour. */
export const useHourly = () => useCp((s) => s.hourly)
/** Whether it has rates from a day, private notes about a client, and the VAT in an expense. */
export const useLatest = () => useCp((s) => s.latest)
/** Whether it has one of the things that came after all of those. */
export const useHas = (what: Since) => useCp((s) => s.has.includes(what))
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
/** Change some of what is chosen, and leave the rest as it is at the time: an Undo can come after something else has been changed. */
export function putChoices(x: Partial<Choices> | ((now: Choices) => Partial<Choices>)): void {
  const now = settingsNow()
  if (now) set('settings', now.id, { data: { ...now.data, ...(typeof x === 'function' ? x(choicesOf(now)) : x) } })
}

export const accounts = (): Promise<Account[]> => host.backend.accounts()
export const measuresOf = (from: Day, to: Day): Promise<Measure[]> => host.backend.measures(from, to)
export const awayOn = (from: Day, to: Day) => host.backend.away(from, to)
export { Away, Refused }
