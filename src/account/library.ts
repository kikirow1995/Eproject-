// What a company has made for the library, and what everybody has been given, kept the same on this device as it is in the account. The
// device always comes first: what is made is here at once, with or without a signal, and is sent on when there is one. What there is of it
// is said in model/made.ts, which is where all the rest of the app asks, and everything done to it there comes here to be done.

import { create } from 'zustand'
import { LIMITS, loadShelf, thingsIn, type LibThing } from '../model/library'
import { anotherName, cannotKeep, dropMine, keepMine, mineNow, ofPhoto, useMade, type Asked, type Stand } from '../model/made'
import { nowIso } from '../model/ops'
import { words } from '../model/settle'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { storage, type KV } from '../platform/storage'
import { db, sorry, whichAccount } from './api'
import { clean, noSignal } from './decide'
import { type Standing, useAccount } from './state'
import { everything } from './sync'

/** One of them as the account has it. */
export interface Row {
  id: ID
  firm_id: ID
  by_id: ID | null
  kind: LibThing['kind']
  name: string
  words: string
  filed: string
  spec: LibThing['spec']
  made: 'you' | 'ai'
  v: number
  state: Stand['state']
  answer: string
  new_to_them: boolean
  /** Only of a copy that everybody has: what it was made from, while that is there, and which one of it. */
  from_id: ID | null
  from_v: number | null
  made_at: string
  changed_at: string
}
const COLS = 'id,firm_id,by_id,kind,name,words,filed,spec,made,v,state,answer,new_to_them,from_id,from_v,made_at,changed_at'
type Line = Pick<Row, 'id' | 'changed_at'>

/** Something done to one of them here that the account has not heard of yet. */
export interface Wait {
  id: ID
  /** When, and no two of them alike: it is told by this whether something more has been done to it since. */
  at: string
  /** It as it is to be. Not set: it is to go. */
  thing?: LibThing
  /** Which one it was made from. Not set: the account has never had it. */
  was?: number
  /** Marks of what has been sent of it from here so far. It may have got there with nothing heard back. */
  went?: string[]
  /** Why it would not go the last time that it was tried, where that was not for want of a signal, and when. */
  why?: string
  tried?: number
}

interface Kept {
  /** Whose are here: the company of whoever is signed in. Not set before what is on the device has been read. */
  firm?: ID
  rows: ReadonlyMap<ID, Row>
  waits: ReadonlyMap<ID, Wait>
  /** For the creator: what everybody is to have, if the creator says so. */
  asked?: Asked[]
}
const EMPTY: Kept = { rows: new Map(), waits: new Map() }
export const useLibrary = create<Kept>(() => EMPTY)
// with somebody else signed in, there is nothing of the last one's to be seen
useAccount.subscribe((s, was) => s.me?.id !== was.me?.id && useLibrary.setState({ ...EMPTY, firm: undefined, asked: undefined }))

const ROW = 'library:'
const WAIT = 'library-wait:'
const FIRM = 'library-of'
/** How long after it is done something is sent. What is thrown away waits for as long as there is an Undo for it. */
const SOON = 1200
const LATER = 7000
/** What the account would not take is not asked of it again every minute. */
const HOUR = 3600_000
const FEW = 20

// ───────────────────────── what there is ─────────────────────────

const things = new WeakMap<Row, LibThing>()
/** One of them as a thing. It has not been read: whoever has a use for it does that (see thingsIn), and once is enough. */
function thingOf(r: Row): LibThing {
  let t = things.get(r)
  if (!t) things.set(r, (t = { id: r.id, v: r.v, kind: r.kind, name: r.name, ...(r.words ? { words: r.words } : {}), group: r.filed, spec: r.spec, made: r.made, updated: r.changed_at }))
  return t
}
const contentOf = (t: LibThing) => ({ kind: t.kind, name: t.name, words: t.words ?? '', filed: t.group, spec: t.spec })
/** All that there is to one, written down: the account keeps its parts in an order of its own. */
const all = (t: LibThing): string => words(contentOf(t))
/** Whether what the account has is this already. */
const isSame = (r: Row, t: LibThing): boolean => all(thingOf(r)) === all(t)
/** A short mark of all that there is to one, to know it by when it is seen again. */
function markOf(t: LibThing): string {
  const text = all(t)
  let [a, b] = [0x811c9dc5, 0x1000193]
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193)
    b = Math.imul(b + text.charCodeAt(i), 0x85ebca6b) ^ (b >>> 13)
  }
  return `${text.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`
}
/** Those as a list that nobody changes: the one that there was, if they are the same ones, so that nothing is drawn again for a change to something else. */
const list = (xs: LibThing[], had: LibThing[] | undefined): LibThing[] => (had?.length === xs.length && xs.every((x, i) => x === had[i]) ? had : (Object.freeze(xs) as LibThing[]))
const last = (t: LibThing): string => t.updated ?? ''

/** Say what there is, for all that anything is chosen from. */
function tell({ firm, rows, waits, asked }: Kept): void {
  const me = useAccount.getState().me
  const stands = new Map<ID, Stand>()
  const own: LibThing[] = []
  const everybody: LibThing[] = []
  const isOwn = (r: Row | undefined): boolean => !!r && r.firm_id === firm && r.from_v === null && !gone(waits.get(r.id))
  /** The copies that everybody has, by what each was made from. */
  const given = new Map<ID, Row>()
  for (const r of rows.values()) if (r.state === 'shared' && r.from_id) given.set(r.from_id, r)
  for (const r of rows.values()) {
    const w = waits.get(r.id)
    if (gone(w)) continue
    const t = w?.thing ?? thingOf(r)
    const waiting = w && { waits: true as const, ...(w.why ? { why: w.why } : {}) }
    if (!isOwn(r)) {
      stands.set(r.id, { state: 'shared', everybody: 'this', ...waiting })
      // whoever made it has their own, which may be a later one
      if (!isOwn(rows.get(r.from_id ?? ''))) everybody.push(t)
      continue
    }
    own.push(t)
    const copy = given.get(r.id)
    // one that has been changed since is to be offered again, whatever was said of it before
    const state = w && r.state !== 'shared' ? 'mine' : r.state
    stands.set(r.id, {
      state,
      ...(state === r.state && r.answer ? { answer: r.answer } : {}),
      ...(r.state === 'shared' ? { everybody: 'this' } : copy ? { everybody: copy.from_v === t.v ? 'this' : 'before' } : {}),
      ...waiting,
      ...(r.new_to_them && r.by_id === me?.id && state === r.state ? { news: true } : {}),
    })
  }
  for (const w of waits.values())
    if (w.thing && !rows.has(w.id)) {
      own.push(w.thing)
      stands.set(w.id, { state: 'mine', waits: true, ...(w.why ? { why: w.why } : {}) })
    }
  // what was made or changed last is what is most likely to be wanted
  const byLast = (a: LibThing, b: LibThing) => (last(a) < last(b) ? 1 : last(a) > last(b) ? -1 : 0)
  // something may be made before what is on the device has been read
  useMade.setState((s) => ({ own: firm || own.length ? list(own.sort(byLast), s.own) : undefined, everybody: list(everybody.sort(byLast), s.everybody), stands, asked }))
  const toSee = me?.role === 'creator' ? (asked?.length ?? 0) : [...stands.values()].filter((x) => x.news).length
  if (toSee !== (useAccount.getState().things ?? 0)) useAccount.setState({ things: toSee })
}
const gone = (w: Wait | undefined): boolean => !!w && !w.thing
useLibrary.subscribe(tell)

// ───────────────────────── done here ─────────────────────────

/** Those that this window has written down as waiting, or found there: one that is not there any more has been sent from another window, and one that this window has done with is not to be taken for a new one. */
const written = new Set<string>()
const mark = (w: Wait) => `${w.id} ${w.at}`
let nth = 0
const stamp = (): string => `${nowIso()}#${++nth}`
const sinceIt = (w: Wait): number => Date.now() - Date.parse(w.at.split('#')[0])

function setWait(w: Wait): void {
  useLibrary.setState((s) => ({ waits: new Map(s.waits).set(w.id, w) }))
  void storage()
    .then((kv) => kv.set(WAIT + w.id, w))
    .then(
      () => void written.add(mark(w)),
      (e: unknown) => console.warn('That could not be kept on this device:', e),
    )
}
function dropWait(id: ID): void {
  useLibrary.setState((s) => {
    const waits = new Map(s.waits)
    waits.delete(id)
    return { waits }
  })
  void storage()
    .then((kv) => kv.del(WAIT + id))
    .catch(() => {})
}

let timer: ReturnType<typeof setTimeout> | undefined
function soon(ms: number): void {
  clearTimeout(timer)
  const turn = whichAccount()
  timer = setTimeout(() => void (turn === whichAccount() && lookForLibrary().catch((e: unknown) => console.warn('The library is not in step with the account yet:', e))), ms)
}

function keep(t: LibThing): void {
  const { rows, waits } = useLibrary.getState()
  const r = rows.get(t.id)
  const had = waits.get(t.id)
  // thrown away, and thought better of: it is as the account has it. But for where something was sent and nothing heard back: it may have that
  if (r && isSame(r, t) && !had?.went?.length) return dropWait(t.id)
  setWait({ ...basis(had, r, t), id: t.id, at: stamp(), thing: t })
  soon(SOON)
}
/** What one that is changed again is still made from. A colleague's may have come in while it was open to be changed here, and it is not made from that one: `t` is numbered on from the one that it is. */
const basis = (had: Wait | undefined, r: Row | undefined, t?: LibThing): Pick<Wait, 'was' | 'went'> => (had ? { ...(had.was === undefined ? {} : { was: had.was }), ...(had.went ? { went: had.went } : {}) } : r ? { was: t ? Math.min(r.v, t.v - 1) : r.v } : {})

function drop(id: ID): void {
  const { rows, waits } = useLibrary.getState()
  if (!rows.has(id) && !waits.has(id)) return
  setWait({ ...basis(waits.get(id), rows.get(id)), id, at: stamp() })
  soon(LATER)
}

/** Those that whoever is signed in has made since this time yesterday: the account takes sixty. */
function cannot(): string | undefined {
  const { me } = useAccount.getState()
  if (!me || me.role === 'creator') return undefined
  const { rows, waits } = useLibrary.getState()
  const day = Date.now() - 86400_000
  const n = [...rows.values()].filter((r) => r.by_id === me.id && r.from_v === null && Date.parse(r.made_at) > day).length + [...waits.values()].filter((w) => w.thing && !rows.has(w.id)).length
  return n >= 60 ? 'That is a lot in one day. More can be made tomorrow.' : undefined
}

// ───────────────────────── the account ─────────────────────────

/** The account is from before there was a library in it. What is made stays here until there is. */
class NotYet extends Error {}
/** Somebody else is signed in now, or a demo is on: what was begun for the last one is not gone on with. */
class Over extends Error {}

type Answer<T> = { data: T; error: { message: string; code?: string } | null }
const fine = <T>(r: Answer<T>): T => {
  if (r.error?.code === 'PGRST205' || r.error?.code === '42P01') throw new NotYet()
  if (r.error) throw Object.assign(new Error(r.error.message), { code: r.error.code })
  return r.data
}

/** One go at it, for whoever is signed in as it starts: with their lists and with their device, whoever may come in meanwhile. */
interface Go {
  me: Standing & { firm: NonNullable<Standing['firm']> }
  kv: KV
  /** What the account is asked by. Throws where it is not theirs any more. */
  at: () => typeof db
}
async function goFor(): Promise<Go | undefined> {
  const { me } = useAccount.getState()
  if (!me?.firm || (me.role !== 'creator' && me.role !== 'engineer')) return undefined
  const [turn, mine] = [whichAccount(), db]
  const kv = await storage()
  return {
    me: me as Go['me'],
    kv,
    at: () => {
      if (turn !== whichAccount() || useAccount.getState().me?.id !== me.id) throw new Over()
      return mine
    },
  }
}

/** What is on this device already, so that it is all there with no signal. */
async function bring({ me, kv, at }: Go): Promise<void> {
  const firm = me.firm.id
  if (useLibrary.getState().firm === firm) return
  const [of, rows, waits] = await Promise.all([kv.get<ID>(FIRM), kv.all<Row>(ROW), kv.all<Wait>(WAIT)])
  at()
  for (const w of waits.values()) written.add(mark(w))
  let all = [...waits.values()]
  if (of && of !== firm) {
    // they are in another company now. What was the last one's is not theirs any more, but for what they had made or changed and not sent yet
    all = all.flatMap((w) => (w.thing ? { id: w.id, at: w.at, thing: w.thing } : []))
    for (const k of [...rows.keys(), ...waits.keys()]) await kv.del(k)
    for (const w of all) await kv.set(WAIT + w.id, w)
    rows.clear()
  }
  if (of !== firm) await kv.set(FIRM, firm)
  at()
  // something may have been done here while that was being read
  useLibrary.setState((s) => ({ firm, rows: new Map([...rows.values()].map((r) => [r.id, r])), waits: new Map([...all.map((w) => [w.id, w] as const), ...(s.firm ? [] : s.waits)]) }))
}

/** What was kept with the settings, from before there was an account or out of a backup, goes with the rest. */
async function moveIn(): Promise<void> {
  if (!useStore.getState().settings.myThings?.length) return
  await loadShelf()
  const { settings, setSettings } = useStore.getState()
  const { rows, waits } = useLibrary.getState()
  const moved = new Set<ID>()
  for (const t of thingsIn(settings.myThings)) {
    if (ofPhoto(t)) continue
    moved.add(t.id)
    const w = waits.get(t.id)
    const r = rows.get(t.id)
    const here = w?.thing ?? (r && !w ? thingOf(r) : undefined)
    // the account numbers them its own way
    if (!here || t.v > here.v) keep(UUID.test(t.id) ? t : { ...t, id: crypto.randomUUID() })
  }
  if (moved.size)
    setSettings((s) => {
      s.myThings = s.myThings?.filter((x) => !moved.has(x?.id))
      if (!s.myThings?.length) delete s.myThings
    })
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** How the account has it from now on, or that it has not got it: here, and on the device. */
async function setRows(kv: KV, now: readonly Row[], not: readonly ID[] = []): Promise<void> {
  if (!now.length && !not.length) return
  useLibrary.setState((s) => {
    const rows = new Map(s.rows)
    for (const r of now) rows.set(r.id, r)
    for (const id of not) rows.delete(id)
    return { rows }
  })
  // where there is no room for it here, it is fetched again the next time
  try {
    await kv.setMany(now.map((r) => [ROW + r.id, r]))
    for (const id of not) await kv.del(ROW + id)
  } catch (e) {
    console.warn('The library could not be kept on this device:', e)
  }
}

/** It has got there, as `r`, or it has gone from there. Something more may have been done to it here meanwhile, which is then done on top of that. */
async function sent(go: Go, w: Wait, r: Row | undefined): Promise<void> {
  const had = useLibrary.getState().rows.get(w.id)
  await setRows(go.kv, r ? [r] : [], r ? [] : [w.id])
  const now = useLibrary.getState().waits.get(w.id)
  if (now?.at === w.at) return dropWait(w.id)
  // with nothing waiting any more it was put back as it had been, by an Undo that came too late to stop it
  const thing = now ? now.thing : had && { ...thingOf(had), v: (r?.v ?? had.v) + 1 }
  if (!now && !thing) return
  setWait({ id: w.id, at: now?.at ?? stamp(), ...(thing ? { thing } : {}), ...(r ? { was: r.v } : {}) })
  again = true
}

/** Send one of them. */
async function send(go: Go, w: Wait): Promise<void> {
  const t = w.thing
  if (!t) {
    // what was sent of it last may have got there with nothing heard back, and is to go as well
    const there = w.went?.length ? (fine(await go.at().from('library').select(COLS).eq('id', w.id).maybeSingle()) as Row | null) : null
    const was = there && w.went?.includes(markOf(thingOf(there))) ? there.v : w.was
    // one that somebody has changed since is not theirs to throw away without having seen that. It is here again with the rest
    if (was !== undefined) fine(await go.at().from('library').delete().eq('id', w.id).eq('v', was))
    return sent(go, w, undefined)
  }
  const content = clean({ ...contentOf(t), made: t.made === 'ai' ? 'ai' : 'you', v: t.v })
  // written down before it goes: where nothing is heard back, what is there can then be told from somebody else's
  const went = markOf(t)
  if (!w.went?.includes(went)) setWait((w = { ...w, went: [...(w.went ?? []), went].slice(-8) }))
  const put = w.was === undefined ? await go.at().from('library').insert({ ...content, id: t.id }).select(COLS) : await go.at().from('library').update(content).eq('id', t.id).eq('v', w.was).select(COLS)
  const taken = put.error?.code === '23505'
  const got = taken ? undefined : (fine(put) as Row[])[0]
  if (got) return sent(go, w, got)
  // nothing was heard back the last time, or it is not the one that this was made from
  const there = fine(await go.at().from('library').select(COLS).eq('id', t.id).maybeSingle()) as Row | null
  if (there && isSame(there, t)) return sent(go, w, there)
  // what is there was sent from here, and was changed here again before that was known. Or it was thrown away on another device: what has
  // been done to it here is work, and is not thrown away with it
  if (there ? w.went?.includes(markOf(thingOf(there))) : !taken) {
    await setRows(go.kv, there ? [there] : [], there ? [] : [w.id])
    const now = useLibrary.getState().waits.get(w.id)
    if (now) setWait({ id: now.id, at: now.at, ...(now.thing ? { thing: now.thing } : {}), ...(there ? { was: there.v } : {}) })
    return void (again = true)
  }
  // changed on another device as well: nobody's work is thrown away, and this one goes on by a name of its own. Or it came out of
  // somebody else's backup, and the number that it has is theirs
  const mine: LibThing = { ...t, id: crypto.randomUUID(), v: 1, ...(there ? { name: anotherName(t.name) } : {}) }
  setWait({ id: mine.id, at: stamp(), thing: mine })
  dropWait(w.id)
  again = true
  if (!there) return
  await setRows(go.kv, [there])
  useStore.getState().toast(`${t.name} was changed on another device as well. Both are kept: the one from here is now called ${mine.name}.`, 9000)
}

async function sendAll(go: Go): Promise<void> {
  const stored = await go.kv.all<Wait>(WAIT)
  go.at()
  // another window may have sent one of them since, or have some of its own
  const waits = new Map(useLibrary.getState().waits)
  for (const [id, w] of waits) if (!stored.has(WAIT + id) && written.has(mark(w))) waits.delete(id)
  for (const w of stored.values()) {
    if (written.has(mark(w))) continue
    written.add(mark(w))
    if ((waits.get(w.id)?.at ?? '') < w.at) waits.set(w.id, w)
  }
  if (waits.size || useLibrary.getState().waits.size) useLibrary.setState({ waits })
  for (const w of [...waits.values()].sort((a, b) => (a.at < b.at ? -1 : 1))) {
    // it may have been changed again, or put back, while the ones before it were going
    if (useLibrary.getState().waits.get(w.id)?.at !== w.at) continue
    if (w.why && Date.now() - (w.tried ?? 0) < HOUR) continue
    if (!w.thing && sinceIt(w) < LATER - 1000) {
      soon(LATER)
      continue
    }
    try {
      await send(go, w)
    } catch (e) {
      if (noSignal(e) || e instanceof NotYet || e instanceof Over) throw e
      // one that the account will not take is no reason to keep the others waiting. What it says of its own accord is for people to read
      const own = (e as { code?: string }).code === 'P0001'
      console.warn(`${w.thing?.name ?? 'Something'} is not in the account's library:`, e)
      const now = useLibrary.getState().waits.get(w.id)
      if (now) setWait({ ...now, why: own ? (e as Error).message : 'Your account would not take this one.', tried: Date.now() })
    }
  }
}

/** See what has changed there. Nearly always that is nothing, and one short question says so. */
async function fetchAll(go: Go): Promise<void> {
  const theirs = `firm_id.eq.${go.me.firm.id},state.eq.shared`
  const { count, ...r } = await go.at().from('library').select('id,changed_at', { count: 'exact' }).or(theirs).order('changed_at', { ascending: false }).limit(FEW)
  const top = fine(r as Answer<Line[]>)
  go.at()
  const { rows } = useLibrary.getState()
  const other = (x: Line) => rows.get(x.id)?.changed_at !== x.changed_at
  let want = top.filter(other)
  let not: ID[] = []
  const byWhen = (a: Line, b: Line) => (a.changed_at < b.changed_at ? -1 : 1)
  // more has changed than is at the top, or something has gone: all of them are gone through, by when each was changed
  if ((want.length === top.length && (count ?? 0) > top.length) || rows.size + top.filter((x) => !rows.has(x.id)).length !== count) {
    const lines = await everything<Line>((a, b) => go.at().from('library').select('id,changed_at').or(theirs).order('id').range(a, b))
    go.at()
    const there = new Set(lines.map((x) => x.id))
    want = lines.filter(other)
    not = [...rows.keys()].filter((id) => !there.has(id))
  }
  await setRows(go.kv, [], not)
  // the oldest first: if it stops half way, those still to come are the ones at the top, where they are seen the next time
  want.sort(byWhen)
  for (let i = 0; i < want.length; i += FEW) {
    const some = want.slice(i, i + FEW).map((x) => x.id)
    const got = fine(await go.at().from('library').select(COLS).in('id', some)) as Row[]
    go.at()
    await setRows(go.kv, got)
  }
}

/** For the creator: what everybody is to have, and who made it. */
async function fetchAsked(go: Go): Promise<void> {
  const lines = fine(await go.at().from('library').select('id,changed_at').eq('state', 'offered').order('changed_at').limit(200)) as Line[]
  const had = useLibrary.getState().asked
  if (had && had.length === lines.length && lines.every((x, i) => had[i].thing.id === x.id && had[i].seen === x.changed_at)) return
  const got = lines.length ? (fine(await go.at().from('library').select(COLS).in('id', lines.map((x) => x.id)).order('changed_at')) as Row[]) : []
  const [people, firms] = got.length
    ? await Promise.all([
        go.at().from('profiles').select('id,name,email').in('id', [...new Set(got.flatMap((r) => r.by_id ?? []))]),
        go.at().from('firms').select('id,name').in('id', [...new Set(got.map((r) => r.firm_id))]),
      ])
    : []
  go.at()
  const { rows } = useLibrary.getState()
  const given = new Set([...rows.values()].flatMap((r) => (r.state === 'shared' && r.from_id ? [r.from_id] : [])))
  const asked = got.map((r): Asked => {
    const who = (people?.data as { id: ID; name: string; email: string }[] | null)?.find((x) => x.id === r.by_id)
    const firm = (firms?.data as { id: ID; name: string }[] | null)?.find((x) => x.id === r.firm_id)
    return { thing: thingOf(r), seen: r.changed_at, ...(given.has(r.id) ? { before: true } : {}), name: who?.name ?? '', email: who?.email ?? '', firm: firm?.name ?? '' }
  })
  useLibrary.setState({ asked })
}

let going: Promise<void> | undefined
let again = false
/** Bring the library here and the one in the account together. Never two at once: asked again meanwhile, it goes round once more. */
export function lookForLibrary(): Promise<void> {
  if (going) {
    again = true
    return going
  }
  going = (async () => {
    let n = 0
    do {
      again = false
      const go = await goFor()
      if (!go) return
      try {
        await bring(go)
        if (go.me.may) {
          // what comes out of a backup may be there already, and have been changed since
          if (useStore.getState().settings.myThings?.length) await fetchAll(go)
          await moveIn()
          await sendAll(go)
        }
        await fetchAll(go)
        if (go.me.role === 'creator') await fetchAsked(go)
      } catch (e) {
        if (!(e instanceof NotYet || e instanceof Over)) throw e
      }
    } while (again && ++n < 6)
  })().finally(() => (going = undefined))
  return going
}

/** What is on this device, before the account has been asked for anything. */
export async function libraryHere(): Promise<void> {
  const go = await goFor()
  if (go)
    await bring(go).catch((e: unknown) => {
      if (!(e instanceof Over)) throw e
    })
}

// ───────────────────────── everybody ─────────────────────────

/** Have the account do something about one of them, and then see how things stand. What is wrong is said in words. */
async function tellIt(fn: 'offer_library' | 'decide_library' | 'unshare_library' | 'seen_library', what: Record<string, unknown>): Promise<void> {
  const { error } = await db.rpc(fn, what)
  // it may be that somebody else got in first: how it is now is there to be seen either way
  const looked = lookForLibrary().catch(() => {})
  if (error) throw new Error(sorry(error))
  await looked
}

async function offer(id: ID, ask = true): Promise<void> {
  if (useLibrary.getState().waits.has(id)) await lookForLibrary().catch((e: unknown) => Promise.reject(new Error(sorry(e))))
  const w = useLibrary.getState().waits.get(id)
  if (w || !useLibrary.getState().rows.has(id)) throw new Error(w?.why ?? 'It is not in your account yet, so nobody can be asked. Try again in a minute.')
  await tellIt('offer_library', { item: id, ask })
}

const ways = {
  keep,
  drop,
  cannot,
  look: () => lookForLibrary(),
  offer: (id: ID) => offer(id),
  unoffer: (id: ID) => offer(id, false),
  read: () => {
    if ([...useMade.getState().stands.values()].some((x) => x.news)) void tellIt('seen_library', {}).catch(() => {})
  },
  decide: (x: Asked, yes: boolean, said: string) => tellIt('decide_library', { item: x.thing.id, seen: x.seen, yes, said: said.trim().slice(0, LIMITS.words) }),
  takeBack: (id: ID, said: string) => tellIt('unshare_library', { item: id, said: said.trim().slice(0, LIMITS.words) }),
}
useMade.setState({ ways })

// ───────────────────────── for the AI ─────────────────────────

/** Theirs, which are their company's, with how each stands. */
export const madeThings = (): LibThing[] =>
  thingsIn(mineNow()).map((t) => {
    const x = useMade.getState().stands.get(t.id)
    return x ? { ...t, state: x.state, ...(x.answer ? { answer: x.answer } : {}) } : t
  })
/** What everybody has that does not come with the app. */
export const everybodys = (): LibThing[] => thingsIn(useMade.getState().everybody)
export const keepThing = keepMine
export const dropThing = dropMine
export const offerThing = (id: ID): Promise<void> => offer(id)
export { cannotKeep }
