// A chat with the AI, being gone on with. What is said goes to the server, which passes it to Claude, and what comes back comes a
// piece at a time. When Claude wants something done it is done here, by whichever side of the app it is on, and what came of it goes
// back; and so on until there is an answer. All of it carries on through a lost signal, the app being put away and brought back, and
// the app being closed: it asks again for what it missed, and nothing that has been done is ever done twice.
//
// There is one of these for each side, EProject (chat.ts) and Certiphase (team/chat.ts), and both can be at work at once. What is
// not the same for the two is the desk's: what is done and how, what is said of what is on the screen, and where they are put back.

import type { StoreApi, UseBoundStore } from 'zustand'
import { MOST_WORDS } from '../../supabase/functions/_shared/chatSay'
import type { Effort } from '../../supabase/functions/_shared/models'
import { isOff, type Side } from '../../supabase/functions/_shared/skills'
import { ask, askLive, db, Refused, sorry, whichAccount } from '../account/api'
import { useAccount } from '../account/state'
import { uid } from '../model/ops'
import { isAside } from '../model/store'
import { keep as keepOn, kept } from '../platform/kept'
import { keepSmall, readSmall } from '../platform/small'
import { storage } from '../platform/storage'
import type { Holding } from './holding'
import type { AiState, Can, ChatLine, Said, Turn } from './state'

/** Which of Claude's tools this copy of the app can do: the server keeps the newer ones from one that was opened before they were made. 2: jobs, and builds and read_build by those names. */
const KNOWS = 2

/** Something that it wants done. */
export interface Call {
  id: string
  name: string
  input: unknown
}
/** What came of one thing done. */
export interface Told {
  /** For Claude. */
  text: string
  pics?: readonly { data: string }[]
  wrong?: boolean
  /** The same in a line for whoever is looking: nothing, where there is nothing to say. */
  did?: string
  /** Which one it made or changed, to be shown under the line. */
  made?: string
}
/** One thing that has been asked, until it is over. */
export interface Run<W> {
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
  /** What the desk keeps about it, from one thing done to the next. */
  own: W
}

/** What a chat is for one side of the app. */
export interface Desk<W> {
  side: Side
  store: UseBoundStore<StoreApi<AiState>>
  hold: Pick<Holding, 'clearDraft' | 'handOver' | 'keepDraft'>
  /** What is kept on the device goes by these. Whose it is goes after the first two. */
  keys: {
    /** The chat that was up last. */
    last: string
    /** What is being done, in case the app is closed in the middle of it. */
    now: string
    pick: string
    /** What has been done, in case the line drops before it has got there. */
    done: string
    /** Only one window of the app does things at a time. */
    lock: string
  }
  /** What whoever is signed in can have of it. */
  look: () => Promise<Can | undefined>
  /** What goes with what they say, for Claude: who they are, and what is on their screen. */
  says: () => string
  /** What it is about, where it is about one thing. */
  about?: () => { id: string; name: string } | undefined
  /** Nothing has been done yet for what is about to be asked, or gone on with. */
  turn: () => Turn
  fresh: () => W
  /** In a word or two, what is being done. */
  doing: (c: Call) => string
  /** For Claude, where the app was closed in the middle of something: how to see whether it was done. */
  unsure: string
  run: (r: Run<W>, c: Call) => Promise<Told>
  /** It is over: they are put back where they were. `made`: something was made or changed. */
  back?: (r: Run<W>, made: boolean) => unknown
  /** It has come to an end while they were not looking, and this is a way to it. */
  tell: (words: string) => void
}

const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
const whose = () => useAccount.getState().me?.id ?? ''
/** What is remembered on the device is about the person's own chats: nothing of a made-up one is. */
const keep = (key: string, v: unknown) => void (isAside() || keepOn(key, v))

/** This phone or computer, so that what is asked for is done on the one it was asked on. */
function device(): string {
  const was = readSmall('eproject-device')
  if (was) return was
  const made = uid()
  keepSmall('eproject-device', made)
  return made
}

/** Once the app is in front of them again. */
export const inSight = () =>
  new Promise<void>((ok) => {
    if (!document.hidden) return ok()
    const on = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', on)
      ok()
    }
    document.addEventListener('visibilitychange', on)
  })

/** How long the chat this device had up last is likely to be the same thing that is on their mind. */
const STILL = 6 * 3600_000
const COLS = 'id,title,status,device,pence,job_name,model,effort,last_at'

type Heard = { t: 'calls'; calls: Call[]; device?: string | null } | { t: 'end'; why: string; pence?: number } | { t: 'again' } | { t: 'lost'; e: unknown }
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
type Noted = Record<string, { out?: Omit<Done, 'pics'>; pics?: number }>
const bare = (data: string) => data.slice(data.indexOf(',') + 1)

/** What the panel does with one of them. */
export interface Engine {
  atWork: () => boolean
  pick: (x: { model?: string; effort?: Effort }) => void
  begin: () => Promise<void>
  pickUp: () => void
  lookForChats: () => Promise<void>
  openChat: (id: string) => Promise<void>
  newChat: () => void
  renameChat: (id: string, title: string) => Promise<void>
  deleteChat: (id: string) => Promise<void>
  send: () => Promise<void>
  goOn: (chat: string, take?: boolean) => Promise<void>
  takeOver: () => void
  lookAgain: () => void
  stop: () => Promise<void>
}
/** And what the desk itself does with it. */
export interface Own<W> {
  /** It is still the one that is being waited for, by whoever began it. */
  still: (r: Run<W>) => boolean
  /** What is done from here on is about another one. */
  turnTo: (r: Run<W>, job: string) => void
}

export function engineOf<W>(desk: Desk<W>): Engine & Own<W> {
  const { side, hold, keys } = desk
  const ai = () => desk.store.getState()
  const set = desk.store.setState
  /** Said to the server only where it is not the first of the two, which is what it takes one to be. */
  const on = side === 'eproject' ? {} : { side }

  // ───────────────────────── who is asking, and what they can have ─────────────────────────

  /** The chat this device had up last, to come back to. */
  const LAST = () => `${keys.last}:${whose()}`
  const remember = (id: string) => keep(LAST(), { id, at: Date.now() })
  /** What is being done, in case the app is closed in the middle of it: which chat, and the job that it is about. */
  const AT_IT = () => `${keys.now}:${whose()}`

  const pick: Engine['pick'] = (x) => {
    set(x)
    const { model, effort } = ai()
    keep(keys.pick, { model, effort })
  }

  // ───────────────────────── the chats there have been ─────────────────────────

  async function lookForChats(): Promise<void> {
    const { data, error } = await db.from('ai_chats').select(COLS).eq('side', side).order('last_at', { ascending: false }).limit(100)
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
  async function openChat(id: string): Promise<void> {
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
  function newChat(): void {
    if (run) return
    keep(LAST(), undefined)
    set({ chat: undefined, title: '', said: [], trouble: undefined, spent: undefined, turn: undefined, coming: undefined, opening: false })
  }
  async function renameChat(id: string, title: string): Promise<void> {
    const { error } = await db.from('ai_chats').update({ title }).eq('id', id)
    if (error) throw new Error(error.message)
    set((s) => ({ ...(s.chat === id ? { title } : {}), list: s.list?.map((c) => (c.id === id ? { ...c, title } : c)) }))
  }
  async function deleteChat(id: string): Promise<void> {
    if (run?.chat === id) await stop()
    await ask('chat', { do: 'delete', id })
    if (ai().chat === id) newChat()
    set((s) => ({ list: s.list?.filter((c) => c.id !== id) }))
  }

  let begun = ''
  /** The first time it is brought up: what they can have, and the chat they were in the middle of. After that only the first. */
  async function begin(): Promise<void> {
    const me = whose()
    if (!me || begun === me) return void desk.look()
    begun = me
    if (!(await desk.look())) begun = ''
    const last = kept<{ id: string; at: number }>(LAST())
    if (last && Date.now() - last.at < STILL && !ai().chat && !run) void openChat(last.id)
  }
  /** The app has been opened again in the middle of something: that is gone on with, with a line of it in sight. */
  function pickUp(): void {
    const at = kept<{ chat: string }>(AT_IT())
    if (!at || run || ai().chat) return
    set({ up: 'strip' })
    void openChat(at.chat)
  }

  // ───────────────────────── a turn ─────────────────────────

  let run: Run<W> | undefined
  const still = (r: Run<W>): boolean => run === r && r.of === whichAccount()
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

  /** One line held open to the server, until it comes to something. */
  async function once(r: Run<W>, body: Record<string, unknown>): Promise<Heard> {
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
  function gotThere(r: Run<W>): void {
    if (r.sent) return
    r.sent = true
    void hold.clearDraft()
  }
  function hearSaid(m: Said): void {
    set((s) => {
      if (s.said.some((x) => x.id === m.id)) return {}
      return { said: [...s.said, m].sort((a, b) => a.id - b.id), ...(m.who === 'ai' ? { coming: undefined } : {}) }
    })
  }
  const lastSaid = () => Math.floor(ai().said.at(-1)?.id ?? 0)

  /** From one line to the next, until it is over. `alone`: this window is the one that does things. */
  async function follow(r: Run<W>, first: Record<string, unknown>, alone: boolean): Promise<void> {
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
  async function wasItHeard(r: Run<W>): Promise<boolean> {
    for (const ms of [0, 1500, 4000]) {
      await wait(ms)
      if (!still(r) || r.stop) return false
      const { data, error } = await db.from('ai_chats').select(COLS).eq('side', side).eq('device', device()).gt('made_at', new Date(r.at - 30000).toISOString()).order('made_at', { ascending: false }).limit(1)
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
  function giveUp(r: Run<W>, words: string, again = false): void {
    if (!still(r)) return
    run = undefined
    set({ busy: undefined, doing: undefined, coming: undefined, gone: undefined, trouble: words || undefined, again })
    void desk.back?.(r, !!ai().turn?.made)
  }

  /** Only one window of the app does things at a time: another that is open on the same device looks on. */
  async function mine(fn: (alone: boolean) => Promise<void>): Promise<void> {
    if (!navigator.locks) return fn(true)
    let went = false
    await navigator.locks.request(keys.lock, { ifAvailable: true }, async (got) => {
      if (!got) return
      went = true
      await fn(true)
    })
    if (!went) await fn(false)
  }

  const begins = (x: Pick<Run<W>, 'chat'> & Partial<Run<W>>): Run<W> => ({ of: whichAccount(), line: new AbortController(), at: Date.now(), own: desk.fresh(), ...x })

  /** Say what has been written, with whatever goes with it. */
  async function send(): Promise<void> {
    const { draft, chat, model, effort, spent } = ai()
    const words = draft.words.trim()
    if (run || (!words && !draft.pics.length)) return
    // the rest of it would be left behind, and nobody would know
    if (words.length > MOST_WORDS) return set({ trouble: `That is ${words.length.toLocaleString('en-GB')} letters, and ${MOST_WORDS.toLocaleString('en-GB')} is the most that can go at once. Send it in parts, or add it as a PDF.`, again: false })
    const r = begins({ chat })
    run = r
    const turn = desk.turn()
    set({ busy: 'sending', since: r.at, trouble: undefined, coming: undefined, gone: draft.pics.length ? [0, draft.pics.length] : undefined, turn, spent: spent && { all: spent.all } })
    void stayOn()
    const job = desk.about?.()
    await hold.keepDraft(true)
    await mine(async (first) => {
      if (!first) return giveUp(r, 'The AI is at work in another window of the app. Go to that one, or wait for it to finish.')
      let files
      try {
        files = await hold.handOver(draft.pics, (n) => still(r) && set({ gone: [n, draft.pics.length] }), r.line.signal)
      } catch (e) {
        return r.stop ? undefined : giveUp(r, sorry(e))
      }
      if (!still(r) || r.stop) return
      set({ gone: undefined })
      r.posted = true
      await follow(r, { do: 'send', ...on, chat, model, effort, words, files, app: desk.says(), ...(job ? { job } : {}), device: device(), knows: KNOWS }, true)
    }).catch((e) => giveUp(r, sorry(e)))
  }

  /** Go on with one that was left in the middle of something. `take`: it was another device's to do, and is this one's from now on. */
  async function goOn(chat: string, take = false): Promise<void> {
    if (run) return
    const r = begins({ chat, posted: true, sent: true, take })
    run = r
    void stayOn()
    const at = kept<{ chat: string; job?: string }>(AT_IT())
    set((s) => ({ busy: s.busy === 'there' ? 'there' : 'thinking', since: s.busy ? s.since : r.at, trouble: undefined, turn: s.turn ?? { ...desk.turn(), ...(at?.chat === chat ? { job: at.job } : {}), mixed: true } }))
    await mine((alone) => follow(r, { do: 'listen', chat, after: lastSaid(), ...(take && alone ? { take, device: device() } : {}) }, alone)).catch((e) => giveUp(r, sorry(e)))
  }
  /** What the other device was asked to do is done on this one instead. */
  function takeOver(): void {
    if (!run) return
    run.take = true
    run.wake?.()
  }
  const lookAgain = (): void => {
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
  async function stop(): Promise<void> {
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
  function finish(r: Run<W>, why: string, pence?: number): void {
    if (!still(r)) return
    run = undefined
    r.line.abort()
    keep(AT_IT(), undefined)
    if (r.chat) remember(r.chat)
    done.clear()
    void storage().then((kv) => kv.del(keys.done)).catch(() => {})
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
    void desk.back?.(r, !!turn?.made)
    void desk.look()
    if (ai().list) void lookForChats().catch(() => {})
    if (why === 'stopped' || (up === 'open' && !document.hidden)) return
    set({ news: true })
    if (up !== 'strip') desk.tell(why === 'done' ? (turn?.made ? 'The AI has finished.' : 'The AI has answered.') : 'The AI has stopped, and says why.')
  }

  // ───────────────────────── one thing done ─────────────────────────

  /** What has been done in this window, with its pictures, in case the line drops before it has got there. */
  const done = new Map<string, Done>()
  /** The same on the device, without the pictures, in case the app is closed. */
  async function note(r: Run<W>, id: string, x: Noted[string]): Promise<void> {
    const kv = await storage()
    const all = await kv.get<Noted>(keys.done).catch(() => undefined)
    if (still(r)) await kv.set(keys.done, { ...all, [id]: x })
  }

  async function oneCall(r: Run<W>, c: Call): Promise<Done> {
    const had = done.get(c.id)
    if (had) return had
    const out = (t: Told): Done => ({ id: c.id, name: c.name, text: t.text, pics: (t.pics ?? []).map((q) => bare(q.data)), wrong: !!t.wrong, did: t.did ?? '', ...(t.made ? { made: t.made } : {}) })
    const was = (await (await storage()).get<Noted>(keys.done).catch(() => undefined))?.[c.id]
    if (was?.out) return { ...was.out, pics: [], text: was.pics ? `${was.out.text}\n(The app was closed since, and the picture that went with this is gone. Look again if you need it.)` : was.out.text }
    if (was) return out({ wrong: true, text: desk.unsure })
    await note(r, c.id, {}).catch(() => {})
    set((s) => (s.busy === 'stopping' ? {} : { busy: 'doing', doing: desk.doing(c) }))
    // Claude has no tool for what is switched off for them from the next thing that they say. Said of it in the middle of this one, it is not done here either
    if (isOff(c.name, ai().can?.off)) return out({ wrong: true, text: 'NOT done. Whoever runs the app has just switched this off for them. Tell them so, and do not try it some other way.' })
    const { pics, ...words } = out(await desk.run(r, c))
    const got = { ...words, pics }
    done.set(c.id, got)
    await note(r, c.id, { out: words, pics: pics.length }).catch(() => {})
    return got
  }

  return {
    atWork: () => !!run,
    turnTo: (r, job) => void (r.chat && keep(AT_IT(), { chat: r.chat, job })),
    still,
    pick,
    begin,
    pickUp,
    lookForChats,
    openChat,
    newChat,
    renameChat,
    deleteChat,
    send,
    goOn,
    takeOver,
    lookAgain,
    stop,
  }
}
