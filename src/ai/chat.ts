// A chat with the AI, being gone on with. What is said goes to the server, which passes it to Claude, and what comes back comes a
// piece at a time. When Claude wants something done to the job it is done here, by tools.ts, and what came of it goes back; and so on
// until there is an answer. All of it carries on through a lost signal, the app being put away and brought back, and the app being
// closed: it asks again for what it missed, and nothing that has been done is ever done twice.

import { MOST_WORDS } from '../../supabase/functions/_shared/chatSay'
import type { Effort } from '../../supabase/functions/_shared/models'
import { ask, askLive, db, Refused, sorry, whichAccount } from '../account/api'
import { useAccount } from '../account/state'
import { lookingFrom } from '../features/camera'
import { closeJob, goThrough, lookFrom, setAside } from '../features/explaining'
import { uid } from '../model/ops'
import { isAside, type Layers, type UI, useStore } from '../model/store'
import type { Looked, Project } from '../model/types'
import { goToPlace, placeOf, type Place } from '../platform/back'
import { idleFor } from '../platform/beside'
import { keep as keepOn, kept } from '../platform/kept'
import { keepSmall, readSmall } from '../platform/small'
import { storage } from '../platform/storage'
import { groundLevel } from '../three/walk'
import { dialogOpen, oneDialog } from '../ui/kit'
import { lookForAi } from './ask'
import { clearDraft, handOver, keepDraft } from './attach'
import { doingOf, makesScenes } from './doing'
import { appSays } from './say'
import { besidePage, type ChatLine, openAi, type Said, stripAi, useAi } from './state'
import { DOING, notHere, runTool, type Told, WAS } from './tools'

const ai = () => useAi.getState()
const set = useAi.setState
const app = () => useStore.getState()
const whose = () => useAccount.getState().me?.id ?? ''
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
/** Which of Claude's tools this copy of the app can do: the server keeps the newer ones from one that was opened before they were made. 2: jobs, and builds and read_build by those names. */
const KNOWS = 2
/** What is remembered on the device is about the person's own chats: nothing of a made-up one is. */
const keep = (key: string, v: unknown) => void (isAside() || keepOn(key, v))

// ───────────────────────── who is asking, and what they can have ─────────────────────────

/** This phone or computer, so that what is asked for is done on the one it was asked on. */
function device(): string {
  const was = readSmall('eproject-device')
  if (was) return was
  const made = uid()
  keepSmall('eproject-device', made)
  return made
}
/** The chat this device had up last, to come back to for as long as it is likely to be the same thing that is on their mind. */
const LAST = () => `ai-chat:${whose()}`
const STILL = 6 * 3600_000
const remember = (id: string) => keep(LAST(), { id, at: Date.now() })
/** What is being done, in case the app is closed in the middle of it: which chat, and the job that it is about. */
const AT_IT = () => `ai-now:${whose()}`

export function pick(x: { model?: string; effort?: Effort }): void {
  set(x)
  const { model, effort } = ai()
  keep('ai-pick', { model, effort })
}

// ───────────────────────── the chats there have been ─────────────────────────

const COLS = 'id,title,status,device,pence,job_name,model,effort,last_at'
export async function lookForChats(): Promise<void> {
  const { data, error } = await db.from('ai_chats').select(COLS).order('last_at', { ascending: false }).limit(100)
  if (error) throw new Error(error.message)
  set({ list: data as unknown as ChatLine[] })
}

/** What has been said in one of them: the last of it, as far back as anybody goes, or all that came after a line of it. */
async function linesOf(chat: string, after = 0): Promise<Said[]> {
  const { data, error } = await db.from('ai_said').select('id,at,who,words,more').eq('chat_id', chat).gt('id', after).order('id', { ascending: after > 0 }).limit(1000)
  if (error) throw new Error(error.message)
  const lines = data as unknown as Said[]
  return after ? lines : lines.reverse()
}

/** Go back to a chat. If it is still at something it is gone on with, or watched where it is another device's. */
export async function openChat(id: string): Promise<void> {
  if (run) return
  set({ chat: id, title: ai().list?.find((c) => c.id === id)?.title ?? '', said: [], opening: true, trouble: undefined, spent: undefined, turn: undefined, coming: undefined })
  try {
    const [{ data, error }, said] = await Promise.all([db.from('ai_chats').select(COLS).eq('id', id).maybeSingle(), linesOf(id)])
    if (error) throw new Error(error.message)
    if (ai().chat !== id || run) return
    const c = data as unknown as ChatLine | null
    if (!c) return newChat()
    remember(id)
    set({ title: c.title, said, opening: false, spent: { all: Number(c.pence) } })
    if (c.status !== 'idle') return void goOn(id)
    // it came to its end without this one: what it says is there to be read
    if (kept<{ chat: string }>(AT_IT())?.chat === id) keep(AT_IT(), undefined)
    if (ai().up === 'strip') set({ news: true })
  } catch (e) {
    if (ai().chat === id) set({ opening: false, trouble: sorry(e) })
  }
}
/** Start afresh. What was being written stays: it is for whatever is said next. */
export function newChat(): void {
  if (run) return
  keep(LAST(), undefined)
  set({ chat: undefined, title: '', said: [], trouble: undefined, spent: undefined, turn: undefined, coming: undefined, opening: false })
}
export async function renameChat(id: string, title: string): Promise<void> {
  const { error } = await db.from('ai_chats').update({ title }).eq('id', id)
  if (error) throw new Error(error.message)
  set((s) => ({ ...(s.chat === id ? { title } : {}), list: s.list?.map((c) => (c.id === id ? { ...c, title } : c)) }))
}
export async function deleteChat(id: string): Promise<void> {
  if (run?.chat === id) await stop()
  await ask('chat', { do: 'delete', id })
  if (ai().chat === id) newChat()
  set((s) => ({ list: s.list?.filter((c) => c.id !== id) }))
}

let begun = ''
/** The first time it is brought up: what they can have, and the chat they were in the middle of. After that only the first. */
export async function begin(): Promise<void> {
  const me = whose()
  if (!me || begun === me) return void lookForAi()
  begun = me
  if (!(await lookForAi())) begun = ''
  const last = kept<{ id: string; at: number }>(LAST())
  if (last && Date.now() - last.at < STILL && !ai().chat && !run) void openChat(last.id)
}
/** The app has been opened again in the middle of something: that is gone on with, with a line of it in sight. */
export function pickUp(): void {
  const at = kept<{ chat: string }>(AT_IT())
  if (!at || run || ai().chat) return
  set({ up: 'strip' })
  void openChat(at.chat)
}

// ───────────────────────── a turn ─────────────────────────

interface Call {
  id: string
  name: string
  input: unknown
}
interface Run {
  chat?: string
  /** Which account was being asked as it was begun: what is wanted by one is never done as anybody of another. */
  of: number
  /** The line that is open to the server. */
  line: AbortController
  /** When it was begun, whether anything has gone to the server, and whether what was written is known to have got there. */
  at: number
  posted?: boolean
  sent?: boolean
  /** They want it to stop: nothing more is done here. */
  stop?: boolean
  /** It was another device's to do, and is to be this one's; and what cuts short the wait for the other. */
  take?: boolean
  wake?: () => void
  /** Where they were before anything was looked at, to be put back there. */
  was?: { place: Place; from?: Looked; back?: unknown; layers: Pick<Layers, 'allLevels' | 'roof'>; job: Pick<UI, 'through' | 'explainId' | 'explainAt'> }
  /** The last thing done took them somewhere on purpose, and that is where they stay. */
  took?: boolean
  /** A building was put up, so it is that which they want to see. */
  built?: boolean
  /** The floor that it was put on, where all of it is on the one. */
  floor?: string
}
let run: Run | undefined
export const atWork = (): boolean => !!run
/** It is still the one that is being waited for, by whoever began it. */
const still = (r: Run): boolean => run === r && r.of === whichAccount()
let asking = whichAccount()
// whoever it was for has gone, or is there again with everything as it was at first: it is let go of where it is, and nothing more is done here for it
useAccount.subscribe((s, was) => {
  if (s.me?.id === was.me?.id && asking === whichAccount()) return
  asking = whichAccount()
  run?.line.abort()
  run = undefined
  begun = ''
  done.clear()
  set({ busy: undefined, doing: undefined, coming: undefined, gone: undefined })
})

type Heard = { t: 'calls'; calls: Call[]; device?: string | null } | { t: 'end'; why: string; pence?: number } | { t: 'again' } | { t: 'lost'; e: unknown }

/** One line held open to the server, until it comes to something. */
async function once(r: Run, body: Record<string, unknown>): Promise<Heard> {
  let got: Heard | undefined
  r.line = new AbortController()
  const hear = (x: Record<string, unknown>) => {
    if (!still(r)) return
    switch (x.t) {
      case 'chat': {
        const c = x.chat as { id: string; title: string }
        r.chat = c.id
        remember(c.id)
        keep(AT_IT(), { chat: c.id, job: ai().turn?.job })
        set((s) => ({ chat: c.id, title: c.title, ...(s.busy === 'stopping' ? {} : { busy: 'thinking' as const }) }))
        return gotThere(r)
      }
      case 'said': {
        const m = x.m as Said
        if (m.who === 'you') gotThere(r)
        return hearSaid(m)
      }
      case 'thinking':
        return set((s) => (s.busy === 'stopping' ? {} : { busy: 'thinking' }))
      case 'text':
        return set((s) => ({
          ...(s.busy === 'stopping' ? {} : { busy: 'writing' as const }),
          coming: s.coming?.id === x.id ? { id: s.coming!.id, text: s.coming!.text + String(x.d) } : { id: String(x.id), text: String(x.d) },
        }))
      case 'calls':
      case 'end':
      case 'again':
        got = x as unknown as Heard
    }
  }
  try {
    await askLive('chat', body, hear, r.line)
  } catch (e) {
    if (!got) return { t: 'lost', e }
  }
  return got ?? { t: 'lost', e: new TypeError('The line dropped.') }
}
/** What was written is there now, so it need not be kept here. */
function gotThere(r: Run): void {
  if (r.sent) return
  r.sent = true
  void clearDraft()
}
function hearSaid(m: Said): void {
  set((s) => {
    if (s.said.some((x) => x.id === m.id)) return {}
    return { said: [...s.said, m].sort((a, b) => a.id - b.id), ...(m.who === 'ai' ? { coming: undefined } : {}) }
  })
}
const lastSaid = () => Math.floor(ai().said.at(-1)?.id ?? 0)
/** Once the app is in front of them again. */
const inSight = () =>
  new Promise<void>((ok) => {
    if (!document.hidden) return ok()
    const on = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', on)
      ok()
    }
    document.addEventListener('visibilitychange', on)
  })

/** From one line to the next, until it is over. `alone`: this window is the one that does things. */
async function follow(r: Run, first: Record<string, unknown>, alone: boolean): Promise<void> {
  let body = first
  let fails = 0
  const listen = () => ({ do: 'listen', chat: r.chat, after: lastSaid(), ...(r.take && alone ? { take: true, device: device() } : {}) })
  for (;;) {
    const got = await once(r, body)
    if (!still(r)) return
    if (got.t === 'end') return r.sent ? finish(r, got.why, got.pence) : giveUp(r, 'The line dropped before that got there. Press Send to try again.')
    if (r.stop) return
    if (got.t === 'again') {
      fails = 0
      body = listen()
      continue
    }
    if (got.t === 'calls') {
      fails = 0
      if (!alone || (got.device && got.device !== device())) {
        set({ busy: 'there', doing: undefined })
        await Promise.race([wait(4000), new Promise<void>((ok) => (r.wake = ok))])
        if (!still(r) || r.stop) return
        if (!alone) {
          // the other window may have been closed since: whether it has is found out by beginning again
          run = undefined
          return void goOn(r.chat!, r.take)
        }
        body = listen()
        continue
      }
      r.take = false
      const results: Done[] = []
      for (const c of got.calls) {
        results.push(await oneCall(r, c))
        if (!still(r) || r.stop) return
      }
      set({ busy: 'thinking', doing: undefined })
      body = { do: 'results', chat: r.chat, results }
      continue
    }
    // turned away, or never got there
    if (got.e instanceof Refused && (!r.sent || (got.e.status !== 409 && got.e.status < 500))) return giveUp(r, got.e.message, got.e.status === 409 && !!r.chat)
    if (!r.chat && !(await wasItHeard(r))) return giveUp(r, sorry(got.e))
    if (!still(r) || r.stop) return
    if (++fails > 8) return giveUp(r, 'The line keeps dropping. It may still be going on, so look again when you have signal.', true)
    set((s) => (s.busy === 'stopping' ? {} : { busy: 'line' }))
    await inSight()
    await wait(Math.min(15000, 700 * 2 ** (fails - 1)))
    if (!still(r) || r.stop) return
    // whether the last thing done was heard about is the server's to say: if not, it asks for it again
    body = listen()
  }
}
/** The line dropped before anything was heard of a chat that is new. It may have been begun all the same: then this is it. */
async function wasItHeard(r: Run): Promise<boolean> {
  for (const ms of [0, 1500, 4000]) {
    await wait(ms)
    if (!still(r) || r.stop) return false
    const { data, error } = await db.from('ai_chats').select(COLS).eq('device', device()).gt('made_at', new Date(r.at - 30000).toISOString()).order('made_at', { ascending: false }).limit(1)
    if (error) continue
    const c = (data as unknown as ChatLine[])[0]
    if (!c) return false
    r.chat = c.id
    remember(c.id)
    set({ chat: c.id, title: c.title })
    gotThere(r)
    return true
  }
  return false
}
/** `again`: it may be going on all the same, and can be looked for. */
function giveUp(r: Run, words: string, again = false): void {
  if (!still(r)) return
  run = undefined
  set({ busy: undefined, doing: undefined, coming: undefined, gone: undefined, trouble: words || undefined, again })
  void putBack(r, !!ai().turn?.made)
}

/** Only one window of the app does things at a time: another that is open on the same device looks on. */
async function mine(fn: (alone: boolean) => Promise<void>): Promise<void> {
  if (!navigator.locks) return fn(true)
  let went = false
  await navigator.locks.request('eproject-ai', { ifAvailable: true }, async (got) => {
    if (!got) return
    went = true
    await fn(true)
  })
  if (!went) await fn(false)
}

/** Say what has been written, with whatever goes with it. */
export async function send(): Promise<void> {
  const { draft, chat, model, effort, spent } = ai()
  const words = draft.words.trim()
  if (run || (!words && !draft.pics.length)) return
  // the rest of it would be left behind, and nobody would know
  if (words.length > MOST_WORDS) return set({ trouble: `That is ${words.length.toLocaleString('en-GB')} letters, and ${MOST_WORDS.toLocaleString('en-GB')} is the most that can go at once. Send it in parts, or add it as a PDF.`, again: false })
  const p = app().project
  const r: Run = { chat, of: whichAccount(), line: new AbortController(), at: Date.now() }
  run = r
  set({ busy: 'sending', since: r.at, trouble: undefined, coming: undefined, gone: draft.pics.length ? [0, draft.pics.length] : undefined, turn: { job: p?.id, steps: 0 }, spent: spent && { all: spent.all } })
  void stayOn()
  await keepDraft(true)
  await mine(async (first) => {
    if (!first) return giveUp(r, 'The AI is at work in another window of the app. Go to that one, or wait for it to finish.')
    let files
    try {
      files = await handOver(draft.pics, (n) => still(r) && set({ gone: [n, draft.pics.length] }), r.line.signal)
    } catch (e) {
      return r.stop ? undefined : giveUp(r, sorry(e))
    }
    if (!still(r) || r.stop) return
    set({ gone: undefined })
    r.posted = true
    await follow(r, { do: 'send', chat, model, effort, words, files, app: appSays(), ...(p ? { job: { id: p.id, name: p.name } } : {}), device: device(), knows: KNOWS }, true)
  }).catch((e) => giveUp(r, sorry(e)))
}

/** Go on with one that was left in the middle of something. `take`: it was another device's to do, and is this one's from now on. */
export async function goOn(chat: string, take = false): Promise<void> {
  if (run) return
  const r: Run = { chat, of: whichAccount(), line: new AbortController(), at: Date.now(), posted: true, sent: true, take }
  run = r
  void stayOn()
  const at = kept<{ chat: string; job?: string }>(AT_IT())
  set((s) => ({ busy: s.busy === 'there' ? 'there' : 'thinking', since: s.busy ? s.since : r.at, trouble: undefined, turn: s.turn ?? { job: at?.chat === chat ? at.job : app().project?.id, steps: 0, mixed: true } }))
  await mine((alone) => follow(r, { do: 'listen', chat, after: lastSaid(), ...(take && alone ? { take, device: device() } : {}) }, alone)).catch((e) => giveUp(r, sorry(e)))
}
/** What the other device was asked to do is done on this one instead. */
export function takeOver(): void {
  if (!run) return
  run.take = true
  run.wake?.()
}
export const lookAgain = (): void => {
  const { chat } = ai()
  if (chat && !run) void goOn(chat)
}

/** A phone left on the table goes dark after half a minute, and everything on it stops with it. While something is going on it is kept lit. */
async function stayOn(): Promise<void> {
  const r = run
  const lit = await navigator.wakeLock?.request('screen').catch(() => undefined)
  if (!lit) return
  while (r && still(r) && !lit.released) await wait(1000)
  if (!lit.released) return void lit.release().catch(() => {})
  // the app was put away in the middle of it, and it went out by itself
  await inSight()
  if (r && still(r)) void stayOn()
}

/** That is enough: nothing more is done, here or there. */
export async function stop(): Promise<void> {
  const r = run
  if (!r || r.stop) return
  r.stop = true
  if (!r.posted) {
    // nothing has been said yet: what was written is still there to be sent
    r.line.abort()
    run = undefined
    return set({ busy: undefined, gone: undefined })
  }
  set({ busy: 'stopping', doing: undefined })
  // it may be on its way to being begun, and cannot be stopped until it has been
  for (let i = 0; i < 40 && !r.chat && still(r); i++) await wait(250)
  if (!still(r)) return
  if (!r.chat) return giveUp(r, '')
  try {
    const got = await ask<{ pence?: number }>('chat', { do: 'stop', id: r.chat })
    for (const m of await linesOf(r.chat, lastSaid()).catch(() => [])) hearSaid(m)
    finish(r, 'stopped', got.pence)
  } catch (e) {
    r.line.abort()
    giveUp(r, sorry(e), true)
  }
}

/** That is the end of it. They are put back where they were, unless they were taken somewhere for a reason. */
function finish(r: Run, why: string, pence?: number): void {
  if (!still(r)) return
  run = undefined
  r.line.abort()
  keep(AT_IT(), undefined)
  if (r.chat) remember(r.chat)
  done.clear()
  void storage().then((kv) => kv.del(NOTED)).catch(() => {})
  const { spent, up, turn, said, coming } = ai()
  // something half said when it stopped is still worth reading
  const left = coming?.text.trim()
  if (why === 'stopped' && left && !said.some((m) => m.who === 'ai' && m.words.includes(left))) hearSaid({ id: lastSaid() + 0.5, at: new Date().toISOString(), who: 'ai', words: left })
  set({
    busy: undefined,
    doing: undefined,
    coming: undefined,
    ...(pence === undefined ? {} : { spent: { all: pence, last: Math.max(0, pence - (spent?.all ?? 0)) } }),
  })
  void putBack(r, !!turn?.made)
  void lookForAi()
  if (ai().list) void lookForChats().catch(() => {})
  if (why === 'stopped' || (up === 'open' && !document.hidden)) return
  set({ news: true })
  if (up !== 'strip') app().toastWith(why === 'done' ? (turn?.made ? 'The AI has finished.' : 'The AI has answered.') : 'The AI has stopped, and says why.', { label: 'Read it', run: openAi })
}
async function putBack(r: Run, made: boolean): Promise<void> {
  const p = app().project
  if (!r.was) return
  const { place, from, back, layers, job } = r.was
  // a look from above has the roof on or off and one floor or all of them, which is for them to choose. A scene that is up has its own floors
  app().setLayers(app().ui.through ? { roof: layers.roof } : layers)
  // whoever has opened another job since is where they want to be on it
  if (r.took || place.project !== p?.id) return
  // something was put up on the job they have open: that is what they want to see next
  if (made && p && (r.built || place.ui.screen !== 'project' || place.ui.tab !== 'model')) {
    const { ui, setUi } = app()
    const b = p.buildings.find((x) => x.id === ui.buildingId)
    // two sockets in a bedroom are upstairs, and a house is looked at from the ground up
    const l = b?.levels.find((x) => x.id === r.floor) ?? (b && groundLevel(b))
    return setUi({ screen: 'project', tab: 'model', mode: '2d', face: 'plan', selection: null, ...(l ? { levelId: l.id } : {}), fitNonce: (ui.fitNonce ?? 0) + 1, from: undefined })
  }
  await goToPlace(place)
  const now = app().project
  const has = (id?: string) => !!id && !!now?.explains?.some((e) => e.id === id)
  const scene = has(job.through?.id) ? job.through : undefined
  const drawing = place.ui.screen === 'project' && place.ui.tab === 'model'
  // a job that was being gone through goes on from the same scene, and the page of one that was open is open again
  if (scene && drawing) goThrough(scene.id, scene.i, !!scene.edit)
  else if (now && drawing) lookFrom(now, from)
  app().setUi({ from: back as never, ...(scene && !drawing ? { through: scene } : {}), ...(has(job.explainId) ? { explainId: job.explainId, explainAt: job.explainAt } : {}) })
}

// ───────────────────────── one thing done ─────────────────────────

/** What can be done whatever job is open, or with none. */
const ANY = new Set(['builds', 'find', 'how', 'work_out', 'make', 'lesson', 'open_page', 'feedback', 'ask_for_job'])
/** What is done on the screen, in front of whoever is looking. */
const SEEN = new Set(['look', 'show', 'build', 'open_page', 'suggest', 'ask_for_job', 'feedback'])
/** What takes somebody somewhere on purpose. */
const TAKES = new Set(['show', 'open_page', 'ask_for_job', 'feedback'])
/** A certificate or a quote that is begun comes up on the screen, and is where they are from then on. */
const begins = (c: Call): boolean => (c.name === 'certificate' || c.name === 'quote') && (c.input as { do?: unknown } | null)?.do === 'start'
/** Scenes of a job are made in front of them, each where it is looked at from, and they are left at the first of them to go through it. */
const films = (c: Call): boolean => c.name === 'jobs' && makesScenes(c.input)
const goes = (c: Call): boolean => c.name === 'jobs' && doingOf(c.input) === 'go'

interface Done {
  id: string
  name: string
  text: string
  pics: string[]
  wrong: boolean
  did: string
  /** Which one in the library it was about. */
  made?: string
}
/** What has been done in this window, with its pictures, in case the line drops before it has got there. */
const done = new Map<string, Done>()
type Noted = Record<string, { out?: Omit<Done, 'pics'>; pics?: number }>
const NOTED = 'ai-done'
/** The same on the device, without the pictures, in case the app is closed. */
async function note(r: Run, id: string, x: Noted[string]): Promise<void> {
  const kv = await storage()
  const all = await kv.get<Noted>(NOTED).catch(() => undefined)
  if (still(r)) await kv.set(NOTED, { ...all, [id]: x })
}
const bare = (data: string) => data.slice(data.indexOf(',') + 1)

async function oneCall(r: Run, c: Call): Promise<Done> {
  const had = done.get(c.id)
  if (had) return had
  const out = (t: Told): Done => ({ id: c.id, name: c.name, text: t.text, pics: (t.pics ?? []).map((q) => bare(q.data)), wrong: !!t.wrong, did: t.did ?? '', ...(t.made ? { made: t.made } : {}) })
  const was = (await (await storage()).get<Noted>(NOTED).catch(() => undefined))?.[c.id]
  if (was?.out) return { ...was.out, pics: [], text: was.pics ? `${was.out.text}\n(The app was closed since, and the picture that went with this is gone. Look again if you need it.)` : was.out.text }
  if (was) return out({ wrong: true, text: 'The app was closed while this was being done. It may have been done, or only in part, or not at all. Read the build again to see before you do anything else to it.' })
  await note(r, c.id, {}).catch(() => {})
  set((s) => (s.busy === 'stopping' ? {} : { busy: 'doing', doing: DOING[WAS[c.name] ?? c.name] ?? 'Working on it' }))
  const { pics, ...words } = out(await doIt(r, c))
  const got = { ...words, pics }
  done.set(c.id, got)
  await note(r, c.id, { out: words, pics: pics.length }).catch(() => {})
  return got
}

async function doIt(r: Run, call: Call): Promise<Told> {
  const c = { ...call, name: WAS[call.name] ?? call.name }
  const turn = ai().turn
  let up: UI['through']
  const elsewhere = () => !ANY.has(c.name) && !!turn && turn.job !== app().project?.id
  if (elsewhere()) return notHere(turn?.job)
  if (SEEN.has(c.name) || begins(c) || films(c) || goes(c)) {
    await inSight()
    const stays = begins(c) || films(c)
    if (c.name === 'look' || c.name === 'build' || stays) {
      const page = { explainId: app().ui.explainId, explainAt: app().ui.explainAt }
      if (!(await quiet(r)))
        return {
          wrong: true,
          text:
            c.name === 'look'
              ? 'They are in the middle of something else on the screen, so nothing could be looked at. Go by the words (read_build) instead.'
              : 'NOT done: they are in the middle of something else on the screen. Tell them what you have ready, and to say "carry on" when they are.',
        }
      if (elsewhere()) return notHere(turn?.job)
      const s = app()
      // wherever they were taken to on purpose, as to a certificate that was begun, is where they are from then on
      if (!stays && (!r.was || r.took)) {
        r.was = { place: placeOf(s), from: s.ui.screen === 'project' && s.ui.tab === 'model' ? lookingFrom() : undefined, back: s.ui.from, layers: r.was?.layers ?? { allLevels: s.ui.layers.allLevels, roof: s.ui.layers.roof }, job: { through: s.ui.through, ...page } }
        r.built = false
      }
      // a scene that is up is put down before anything else is looked at: that would be taken for where it is looked at from
      up = films(c) ? s.ui.through : undefined
      if (c.name === 'build') closeJob()
      else if (!begins(c)) setAside()
      // and one is not made with the roof as it was left by a look round
      if (films(c) && r.was) s.setLayers(r.was.layers)
    }
    // there is not the room for both of them, and what is about to be done is to be seen
    if (c.name !== 'look' && !besidePage()) stripAi()
  }
  // it was waited for, and it may be somebody else who is there by now, or another job that is open
  if (!still(r)) return { wrong: true, text: 'NOT done: whoever asked for it has gone.' }
  if (elsewhere()) return notHere(turn?.job)
  const { project: before, past: had } = app()
  const told = await runTool(c.name, c.input)
  if (TAKES.has(c.name) || goes(c) || ((begins(c) || films(c)) && told.changed)) r.took = !told.wrong || r.took
  if (c.name === 'build' && told.changed) {
    r.built = true
    r.floor = oneFloor(before, app().project)
  }
  if (c.name === 'look' || c.name === 'build') {
    r.took = false
    // somebody who was on another page is back on it at once: it was only looked at
    if (r.was && !r.built && (r.was.place.ui.screen !== 'project' || r.was.place.ui.tab !== 'model')) {
      await putBack(r, false)
      r.was = undefined
    }
  }
  // nothing was made after all, and the scene that was put down for it is up again
  if (up && !told.changed && !app().ui.through && app().project?.id === before?.id) goThrough(up.id, up.i, !!up.edit)
  if (told.changed) count(before, had, c.name !== 'jobs')
  if (c.name === 'builds' && !told.wrong) {
    // what is said from here on is about the one it has opened
    const now = app().project
    if (now && now.id !== turn?.job) {
      set({ turn: { job: now.id, steps: 0 } })
      r.was = undefined
      if (r.chat) keep(AT_IT(), { chat: r.chat, job: now.id })
    }
  }
  return told
}

/** The floor that has all of what is new on it. None, where more than one of them has something. */
function oneFloor(was: Project | null, now: Project | null): string | undefined {
  if (!was || !now) return undefined
  const levels = (p: Project) => p.buildings.flatMap((b) => b.levels)
  const had = new Set<unknown>([...levels(was), ...[...was.points, ...was.boards].map((x) => x.id)])
  const on = new Set([...levels(now).filter((l) => !had.has(l)).map((l) => l.id), ...[...now.points, ...now.boards].filter((x) => !had.has(x.id)).map((x) => x.levelId)])
  return on.size === 1 ? [...on][0] : undefined
}
/** How many steps back it is to how the job was, as long as nobody else has done anything to it in between. `had`: the steps there were already. */
function count(before: Project | null, had: readonly Project[], drawn: boolean): void {
  const { turn } = ai()
  const { past } = app()
  if (!turn || !before) return
  // (the picture of a scene may have been put by since it was asked for, and that is no step: it goes from the first that is new)
  const at = past.findIndex((q) => !had.includes(q))
  // the last of it was taken back again
  if (at < 0) return set({ turn: { ...turn, steps: Math.max(0, turn.steps - 1), made: turn.steps > 1, mixed: turn.mixed || !turn.steps } })
  const first = turn.steps ? (turn.before as Project) : past[at]
  const steps = turn.steps + past.length - at
  set({ turn: { ...turn, before: first, steps, made: true, drawn: turn.drawn || drawn, mixed: turn.mixed || past.length - past.indexOf(first) !== steps } })
}
/** Whether all that was done can still be taken back in one go: nothing else has been done to the job since. */
export function canUndo(): boolean {
  const { turn } = ai()
  const { past, project } = app()
  return !!turn?.made && !turn.mixed && !!turn.steps && !run && project?.id === turn.job && past.length - past.indexOf(turn.before as Project) === turn.steps
}
/** Everything it did for the last thing asked, taken back. */
export function undoAll(): void {
  if (!canUndo()) return
  const n = ai().turn!.steps
  for (let i = 0; i < n; i++) app().undo()
  set((s) => ({ turn: s.turn && { ...s.turn, steps: 0, made: false } }))
  app().toast('All that the AI did has been taken back. Redo puts it back again.', 5000)
}

/** Nothing is taken off the screen that somebody is in the middle of. False: they went on with it too long to wait for. */
async function quiet(r: Run): Promise<boolean> {
  const inHand = () => {
    const el = document.activeElement as HTMLElement | null
    const typing = !!el && !el.closest('.ai') && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/checkbox|radio|range|button/.test((el as HTMLInputElement).type)))
    if (typing && idleFor() < 6000) return true
    // the page of a job can be put away for this: whatever is written on it is kept as it is written, and it is open again afterwards
    if (app().ui.explainId && oneDialog()) app().setUi({ explainId: undefined })
    return dialogOpen()
  }
  for (let i = 0; i < 90 && inHand(); i++) {
    if (r.stop) return false
    await wait(500)
  }
  return !inHand()
}
