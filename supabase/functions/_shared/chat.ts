// The chat with Claude that is inside the app. It goes on at Anthropic, in a session of its own for each chat: here it is begun, said
// something, listened to, and paid for. Claude can do nothing by itself there. What it wants done to a job it asks the app for, by one
// of the tools in supabase/ai/tools.mjs, and the app of whoever is asking does it on their own job and says how it went. Nothing it can
// ask for reaches the app's own code, this server, or anybody else's work.
import Claude from './claude.js'
import { clean, contentOf, endOf, filesIn, type Line, NO_MONEY, notFor, paidWords, type Pic, recapOf, resultContent, shut, tidyResults, tidySent, titleOf, type Why } from './chatSay.ts'
import { Fail, isId, type Kit, needId, type Person } from './kit.ts'
import { chosen, choices, EFFORTS, type Open } from './models.ts'
import { forOlder, isOlder, OLDER } from './older.ts'
import { gone as deleted, wait } from './session.ts'
import { isOff, type Side } from './skills.ts'
import { takeDue } from './tab.ts'

interface Chat {
  id: string
  owner_id: string
  /** Which of the two apps it is in. */
  side: Side
  title: string
  job_id: string | null
  job_name: string
  model: string
  effort: string
  session: string | null
  /** Which tools its session has been given: see toolsOf. */
  tools: string
  status: 'idle' | 'working' | 'asking'
  device: string | null
  turn_event: string | null
  turn_at: string | null
  stopped: boolean
  held_cents: number
  seen_cents: number
  cents: number
  pence: number
  last_at: string
}
interface Allowed {
  may: boolean
  pays?: boolean
  owner?: boolean
  pence?: number
  /** The most that the next thing asked for can come to, in US cents. */
  room?: number
  why?: Why | null
  /** Which models, and how hard each can think. Nothing said is all of it. */
  open?: Open | null
  /** What has been switched off for them: see skills.ts. */
  off?: string[]
  fee?: number
  rate?: number
  /** What has been used this week and the most that can be, in pence, and whether there is a card that it is taken from. */
  week?: number
  limit?: number
  card?: boolean
}
/** As much of what goes on in a session as is looked at here. */
interface Happened {
  id?: string
  type: string
  name?: string
  input?: unknown
  content?: { type: string; text?: string }[]
  evaluated_permission?: string
  error?: { type: string; message?: string; retry_status?: { type: string } }
  stop_reason?: { type: string; event_ids?: string[] } | null
  usage?: { list_cost?: { amount?: string } | null }
  event?: { id: string; type: string }
  event_id?: string
  delta?: { index?: number; content?: { text?: string } }
}

const MINUTE = 60000
const DAY = 86400000
/** A function is stopped after two and a half minutes: well before that the app is told to ask again, which it does at once. */
const LONG = 100000
/** When nothing at all has come for this long it is asked how it stands. Word of something can be lost on the way, and a line can go dead without either end of it knowing. */
const QUIET = 12000
/** Below this there is no use in starting. */
const LEAST = 5
const WATCHED = ['user.message', 'agent.message', 'agent.custom_tool_use', 'session.error', 'session.status_idle', 'session.status_running', 'session.status_terminated'] as const

const AGENTS: Partial<Record<Person['role'], string>> = { creator: 'CHAT_CREATOR', engineer: 'CHAT_ENGINEER', customer: 'CHAT_CUSTOMER' }
/** In Certiphase there are two of its own, which know of the company's jobs and hours: one for the creator, and one for whoever works there. */
const IN_TEAM = (who: Person) => (who.role === 'creator' ? 'CHAT_TEAM_BOSS' : 'CHAT_TEAM')
const setUp = (k: Kit, who: Person, side: Side) => {
  const which = side === 'certiphase' ? IN_TEAM(who) : (AGENTS[who.role] ?? '')
  const [key, place, agent] = ['ANTHROPIC_API_KEY', 'BOARD_PLACE', which].map((x) => (x ? k.env(x)?.trim() : undefined))
  // which of the assistant's versions it was that was put in last. With none said, nobody knows whether a chat is from before that
  const version = k.env(`${which}_V`)?.trim()
  return key && agent && place ? { key, agent, place, version } : undefined
}
function claudeOf(k: Kit, who: Person, side: Side) {
  const set = setUp(k, who, side)
  if (!set) throw new Fail('The AI has not been set up yet.', 503)
  return { ...set, claude: new Claude({ apiKey: set.key, baseURL: k.env('ANTHROPIC_API'), maxRetries: 2, timeout: 60000 }) }
}
type Its = ReturnType<typeof claudeOf>['claude']

/** Which tools a chat ought to have, in a word: those of the assistant as it is now, less what is switched off for them. */
const toolsOf = (version: string | number, off: readonly string[], older: boolean): string => [version, ...(older ? ['older'] : []), ...[...off].sort()].join(' ')
/** The assistant's tools as they are now, less those, and as that copy of the app has them. */
async function theTools(claude: Its, agent: string, off: readonly string[], older: boolean) {
  const now = await claude.beta.agents.retrieve(agent)
  const has = now.tools.flatMap((t) => (t.type === 'custom' && !isOff(t.name, off) ? [t] : []))
  return older ? forOlder(has) : has
}

/** What went wrong at the other end, in words. The rest of it is for the log. */
function inWords(e: unknown): string {
  if (e instanceof Fail) return e.message
  const kind = (e as { error?: { error?: { type?: string } } })?.error?.error?.type
  const said = e instanceof Error ? e.message : String(e)
  if (e instanceof Claude.AuthenticationError || e instanceof Claude.PermissionDeniedError) return 'Anthropic did not accept the key that this app has. Whoever runs the app needs to put in a new one.'
  if (kind === 'billing_error' || /credit balance|spend limit|billing/i.test(said)) return NO_MONEY
  if (e instanceof Claude.RateLimitError) return 'Too many people are asking at once. Try again in a minute.'
  if (e instanceof Claude.InternalServerError || e instanceof Claude.APIConnectionError) return 'Claude is busy just now. Try again in a minute.'
  return 'That did not go through. Try again.'
}

const allowed = (k: Kit, who: string, side: Side) => k.db<Allowed>('rpc/ai_allowed', { method: 'POST', body: { person: who, side } })
const short = (a: Allowed): boolean => (a.room ?? 0) < LEAST

/** Whether the AI is there for whoever is asking, what they can choose between, what it can do for them, and how they stand. */
export async function chatState(k: Kit, who: Person, side: Side = 'eproject') {
  const on = !!setUp(k, who, side)
  const a = await allowed(k, who.id, side)
  // said, so that an app that is ahead of this server by a few minutes is not told of the other one and takes it for this
  const of = side === 'certiphase' ? { side } : {}
  if (!a.may) return { on, may: false, ...of }
  const { models, efforts } = choices(a.open)
  return {
    on,
    may: true,
    ...of,
    pays: !!a.pays,
    owner: !!a.owner,
    pence: a.pence ?? 0,
    why: short(a) ? (a.why ?? 'credit') : null,
    said: short(a) ? shut(a) : undefined,
    models: models.map((m) => m.id),
    // for an app from before each model had its own: whatever any of them can have
    efforts: EFFORTS.filter((e) => models.some((m) => efforts[m.id].includes(e))),
    open: efforts,
    off: a.off ?? [],
    ...(a.pays ? { week: a.week ?? 0, limit: a.limit ?? 0, card: !!a.card } : {}),
  }
}

async function mine(k: Kit, who: Person, id: string): Promise<Chat> {
  const [c] = await k.db<Chat[]>(`ai_chats?id=eq.${id}&owner_id=eq.${who.id}&select=*`)
  if (!c) throw new Fail('That chat could not be found.', 404)
  return c
}
const patch = async (k: Kit, id: string, body: object, only = '') => (await k.db<Chat[]>(`ai_chats?id=eq.${id}${only}`, { method: 'PATCH', body }))[0] as Chat | undefined
const lines = (k: Kit, id: string, more = '') => k.db<Line[]>(`ai_said?chat_id=eq.${id}&select=id,at,who,words,more,event&order=id.asc${more}`)

/** Put down something that was said or done, once however often it is heard. Gives back the line, whoever was first to put it there: whoever is listening here has yet to be told. */
async function put(k: Kit, chat: string, who: string, words: string, event: string | null, more: object = {}): Promise<Line | undefined> {
  const there = async () => (await k.db<Line[]>(`ai_said?chat_id=eq.${chat}&event=eq.${encodeURIComponent(event!)}&select=id,at,who,words,more`))[0]
  if (event) {
    const was = await there()
    if (was) return was
  }
  try {
    return (await k.db<Line[]>('ai_said', { method: 'POST', body: { chat_id: chat, who, words: clean(words.slice(0, 200000)), more, event } }))[0]
  } catch (e) {
    // another of their devices was listening too, and got there first
    if (event && /23505/.test(String(e))) return there()
    throw e
  }
}

const centsOf = (s: { usage?: { list_cost?: { amount?: string } | null } | null } | undefined): number => Math.round(Number(s?.usage?.list_cost?.amount ?? 0)) || 0
const settle = (k: Kit, c: Pick<Chat, 'id' | 'session'>, total: number, now: Chat['status'] | null) => k.db('rpc/ai_settle', { method: 'POST', body: { chat: c.id, its: c.session, total, now_is: now } })
/** What is due for it is paid for, and they are told in the chat when it is, or when it could not be. Nothing of this stops what they were doing. Gives back whether there was anything to say. */
async function payFor(k: Kit, c: Pick<Chat, 'id' | 'owner_id' | 'side'>): Promise<boolean> {
  if (c.side !== 'eproject') return false
  try {
    const took = await takeDue(k, c.owner_id)
    if (took.how === 'nothing') return false
    const say = paidWords(took, !!(await allowed(k, c.owner_id, c.side)).owner)
    if (say) await put(k, c.id, 'note', say, `paid ${took.id} ${took.how}`)
    return !!say
  } catch (e) {
    console.error(e)
    return false
  }
}
/** What a chat has come to by now is put down, and it is asked for nothing more. */
async function close(k: Kit, claude: Its, c: Chat): Promise<void> {
  if (!c.session) return void (await patch(k, c.id, { status: 'idle', held_cents: 0 }))
  const s = await claude.beta.sessions.retrieve(c.session).catch((e: unknown) => {
    if (e instanceof Claude.NotFoundError) return undefined
    throw e
  })
  await settle(k, c, centsOf(s), 'idle')
  await payFor(k, c)
}

// ───────────────────────── pictures ─────────────────────────

/** One picture, handed on to Anthropic. It is said by its number from then on, and is let go of by itself after two months. */
export async function chatFile(k: Kit, who: Person, body: Record<string, unknown>) {
  const side = sideOf(body.side)
  const { claude } = claudeOf(k, who, side)
  const a = await allowed(k, who.id, side)
  if (!a.may) throw new Fail('The AI has not been switched on for you.', 403)
  if (short(a)) throw new Fail(shut(a), 402)
  const data = typeof body.data === 'string' ? body.data : ''
  if (!data || data.length > 9000000) throw new Fail('That picture is too big to send.')
  let bytes: Uint8Array<ArrayBuffer>
  try {
    const raw = atob(data)
    bytes = Uint8Array.from(raw, (x) => x.charCodeAt(0))
  } catch {
    throw new Fail('That picture could not be read.')
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Fail('That is not a picture.')
  try {
    // what it is called says nothing about whose it is
    const f = await claude.files.upload({ file: new File([bytes], 'picture.jpg', { type: 'image/jpeg' }), expires_in_seconds: (60 * DAY) / 1000 })
    await k.db('ai_files', { method: 'POST', body: { id: f.id, owner_id: who.id } })
    return { id: f.id }
  } catch (e) {
    console.error(e)
    throw new Fail(inWords(e), 502)
  }
}
const sideOf = (x: unknown): Side => (x === 'certiphase' ? 'certiphase' : 'eproject')

// ───────────────────────── saying something ─────────────────────────

/** What comes of it, or nothing where that takes longer than this. */
function within<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([p, new Promise<undefined>((ok) => (timer = setTimeout(() => ok(undefined), ms)))]).finally(() => clearTimeout(timer))
}
type Write = (e: Record<string, unknown>) => void
/** An answer made as it goes, a line of it at a time. `go` is over when it is. */
function live(go: (write: Write, gone: AbortSignal) => Promise<void>): Response {
  const enc = new TextEncoder()
  const left = new AbortController()
  let beat: ReturnType<typeof setInterval> | undefined
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      const told = new Set<unknown>()
      const write: Write = (e) => {
        if (e.t === 'said') {
          const { id } = e.m as Line
          if (told.has(id)) return
          told.add(id)
        }
        try {
          c.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`))
        } catch {
          // they have gone: what is said is put down all the same
        }
      }
      // something has to come every so often, or the line is taken to be dead
      beat = setInterval(() => write({ t: 'beat' }), 10000)
      try {
        await go(write, left.signal)
      } catch (e) {
        console.error(e)
        write({ t: 'end', why: 'trouble', words: inWords(e) })
      }
      clearInterval(beat)
      try {
        c.close()
      } catch {
        // already
      }
    },
    cancel() {
      clearInterval(beat)
      left.abort()
    },
  })
  return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } })
}

/** Where a session has got to, from what has happened since the last thing was said in it. */
async function since(claude: Its, c: Chat): Promise<{ all: Happened[]; last?: Happened }> {
  const all: Happened[] = []
  const from = new Date(Date.parse(c.turn_at ?? c.last_at) - 2 * MINUTE).toISOString()
  for await (const e of claude.beta.sessions.events.list(c.session!, { types: [...WATCHED], order: 'asc', limit: 100, 'created_at[gte]': from })) all.push(e as Happened)
  const at = c.turn_event ? all.findIndex((e) => e.id === c.turn_event) : -1
  const now = all.slice(at + 1)
  return { all: now, last: now.filter((e) => e.type.startsWith('session.status_')).at(-1) }
}

/** What Claude is waiting to have done, less what has been. */
function waiting(all: readonly Happened[], ids: readonly string[] | undefined): { id: string; name: string; input: unknown }[] {
  return all.filter((e) => e.type === 'agent.custom_tool_use' && e.id && ids?.includes(e.id)).map((e) => ({ id: e.id!, name: e.name ?? '', input: e.input }))
}

/** Listen to a session until it comes to something: the end of what it was asked, or something for the app to do. */
async function follow(k: Kit, claude: Its, chat: Chat, a: Allowed, write: Write, gone: AbortSignal, o: { say?: () => Promise<void>; caught?: boolean }): Promise<void> {
  const c = chat
  const stream = await claude.beta.sessions.events.stream(c.session!, { event_deltas: ['agent.message', 'agent.thinking'] }, { timeout: LONG + MINUTE })
  const stop = () => stream.controller.abort()
  const timer = setTimeout(stop, LONG)
  gone.addEventListener('abort', stop)
  const seen = new Set<string>()
  const calls = new Map<string, Happened>()
  let error: Happened['error']
  let cents = 0
  /** Why it came to a stop, by the word that it sent of it, while it still says of itself that it is at work. That is so for a moment after every stop. */
  let over: string | undefined
  // another of their devices may be in on it too, and what that one did is told here as well before this is over
  const lately = new Date(Date.parse(c.turn_at ?? c.last_at) - 2 * MINUTE).toISOString()
  const catchUp = async () => {
    for (const m of await lines(k, c.id, `&at=gte.${lately}`)) write({ t: 'said', m })
  }
  /** Whether that was the end of it. */
  const take = async (e: Happened): Promise<boolean> => {
    // it is at work again, so what looked like the end was that of something before this
    if (/^(agent\.|event_)|^session\.status_(running|rescheduled)$/.test(e.type)) over = undefined
    if (e.type === 'event_start') {
      if (e.event?.type === 'agent.thinking') write({ t: 'thinking' })
      return false
    }
    if (e.type === 'event_delta') {
      const d = e.delta?.content?.text
      if (d) write({ t: 'text', id: e.event_id, i: e.delta?.index ?? 0, d })
      return false
    }
    if (e.id && seen.has(e.id) && !e.type.startsWith('session.status_')) return false
    if (e.id) seen.add(e.id)
    switch (e.type) {
      case 'agent.thinking':
        write({ t: 'thinking' })
        return false
      case 'agent.message': {
        const words = (e.content ?? []).map((b) => (b.type === 'text' ? (b.text ?? '') : '')).filter(Boolean).join('\n\n')
        if (words) {
          const line = await put(k, c.id, 'ai', words, e.id ?? null)
          if (line) write({ t: 'said', m: line })
        }
        return false
      }
      case 'agent.custom_tool_use':
        if (e.id) calls.set(e.id, e)
        return false
      case 'session.usage':
        cents = centsOf(e)
        return false
      case 'session.error':
        // it goes on by itself where it is only having another go
        if (e.error?.retry_status?.type !== 'retrying') error = e.error
        return false
      case 'session.status_idle': {
        const why = e.stop_reason?.type ?? 'end_turn'
        if (why === 'requires_action') {
          // one that was asked for before this began to listen
          if (e.stop_reason?.event_ids?.some((id) => !calls.has(id))) for (const x of (await since(claude, c)).all) if (x.type === 'agent.custom_tool_use' && x.id) calls.set(x.id, x)
          const asked = waiting([...calls.values()], e.stop_reason?.event_ids)
          const done = asked.length ? await k.db<Line[]>(`ai_said?chat_id=eq.${c.id}&who=eq.did&event=in.(${asked.map((x) => `"${x.id}"`).join(',')})&select=event`) : []
          const left = asked.filter((x) => !done.some((d) => (d as { event?: string }).event === x.id))
          // the last of what was done is only now getting there
          if (!left.length) return false
          await (cents ? settle(k, c, cents, 'asking') : patch(k, c.id, { status: 'asking', last_at: new Date().toISOString() }))
          await catchUp()
          write({ t: 'calls', calls: left, device: c.device })
          return true
        }
        return finish(why)
      }
      case 'session.status_terminated':
        return finish('terminated')
      default:
        return false
    }
  }
  const finish = async (stopReason: string): Promise<boolean> => {
    const s = await claude.beta.sessions.retrieve(c.session!).catch(() => undefined)
    // either it has not caught up with itself yet, and is asked again in a moment, or that was the end of something before this and it has gone straight on, and then word of that comes next
    if (stopReason === 'end_turn' && s?.status === 'running') {
      over = stopReason
      return false
    }
    await settle(k, c, Math.max(cents, centsOf(s)), 'idle')
    // they may have pressed Stop since this began to listen, or it may have begun to before what they said had gone
    const [was] = await k.db<Pick<Chat, 'stopped' | 'turn_event'>[]>(`ai_chats?id=eq.${c.id}&select=stopped,turn_event`)
    if (stopReason === 'terminated') await patch(k, c.id, { session: null, seen_cents: 0 })
    const told = a.pays && (await payFor(k, c))
    // whether anything more can be asked for now, and if not, why. Where that is the card, it has just been said
    const now = await allowed(k, c.owner_id, c.side)
    const no = !now.may || !short(now) || now.why === 'busy' ? undefined : told && now.why === 'card' ? '' : shut(now)
    const end = endOf(stopReason, error, { stopped: !!was?.stopped, no })
    // one note of it, however many are listening
    const words = end.words ?? (end.why === 'done' ? no : undefined)
    if (words) await put(k, c.id, 'note', words, was?.turn_event ? `end ${was.turn_event}` : null)
    await catchUp()
    write({ t: 'end', why: end.why, ...(await moneyOf(k, c.id, a)) })
    return true
  }
  /** What has happened up to now, of which not all may have been heard here, and whether that was the end of it. */
  const look = async (): Promise<boolean> => {
    const { all, last } = await since(claude, c)
    // where it stands is said last, whatever order things were heard in
    for (const e of all.filter((x) => !x.type.startsWith('session.status_'))) await take(e)
    return !!last && last.type !== 'session.status_running' && take(last)
  }
  /** From here on it is under way there, whatever becomes of this line to it. */
  let begun = !o.say
  try {
    if (o.say) await o.say()
    begun = true
    if (o.caught && (await look())) return
    const heard = stream[Symbol.asyncIterator]()
    const more = () => {
      const next = heard.next()
      // the line may be let go of with one still asked for, and that it does not come is no trouble then
      next.catch(() => undefined)
      return next
    }
    for (let next = more(), asked = 0; ; ) {
      const e = await within(next, over ? Math.min(250 * ++asked, 2000) : QUIET)
      if (!e) {
        if (over ? await finish(over) : await look()) return
        continue
      }
      if (e.done) break
      if (await take(e.value as unknown as Happened)) return
      next = more()
      asked = 0
    }
  } catch (e) {
    if (!stream.controller.signal.aborted) {
      if (!begun || e instanceof Claude.NotFoundError) throw e
      // it goes on without us: the app asks again, and is told what was missed
      console.error(e)
    }
  } finally {
    clearTimeout(timer)
    gone.removeEventListener('abort', stop)
    if (!stream.controller.signal.aborted) stop()
  }
  write({ t: 'again' })
}
/** What the whole chat has come to: what was charged for it, or for those who pay nothing, what it cost the creator. */
const moneyOf = async (k: Kit, id: string, a: Allowed) => {
  const [c] = await k.db<Pick<Chat, 'pence' | 'cents'>[]>(`ai_chats?id=eq.${id}&select=pence,cents`)
  return { pence: a.pays ? Number(c?.pence ?? 0) : Math.round((c?.cents ?? 0) * (a.rate ?? 0) * 100) / 100 }
}

/** Something that it was waiting for is not coming: it is told so, and stops there, so that something else can be said. */
async function letGo(k: Kit, claude: Its, c: Chat, why: string): Promise<void> {
  const { all, last } = await since(claude, c)
  if (last?.type === 'session.status_idle' && last.stop_reason?.type === 'requires_action') {
    const asked = waiting(all, last.stop_reason.event_ids)
    await claude.beta.sessions.events.send(c.session!, {
      events: [...asked.map((x) => ({ type: 'user.custom_tool_result' as const, custom_tool_use_id: x.id, is_error: true, content: [{ type: 'text' as const, text: why }] })), { type: 'user.interrupt' as const }],
    })
    for (const x of asked) await put(k, c.id, 'did', '', x.id, { name: x.name, dropped: true })
  } else if (last?.type === 'session.status_running') await claude.beta.sessions.events.send(c.session!, { events: [{ type: 'user.interrupt' }] })
  for (let i = 0; i < 20; i++) {
    const s = await claude.beta.sessions.retrieve(c.session!)
    if (s.status !== 'running' && s.status !== 'rescheduling') return
    await wait(400)
  }
}

/** Say something in a chat, or begin one with it. What comes back is what Claude says, as it says it. */
export async function send(k: Kit, who: Person, body: Record<string, unknown>): Promise<Response> {
  const old = isId(body.chat) ? await mine(k, who, body.chat) : undefined
  const side = old?.side ?? sideOf(body.side)
  const { claude, agent, place, version } = claudeOf(k, who, side)
  const a = await allowed(k, who.id, side)
  if (!a.may) throw new Fail('The AI has not been switched on for you.', 403)
  if (short(a)) throw new Fail(shut(a), 402)
  const s = tidySent(body)
  if (!s.words && !s.files.length) throw new Fail('There is nothing to send.')
  const off = a.off ?? []
  const older = isOlder(body.knows)
  if (off.length || older) s.app = [s.app, off.length ? notFor(off) : '', older ? OLDER : ''].filter(Boolean).join('\n')
  const pick = chosen(a.open, body.model, body.effort)
  if (!pick) throw new Fail('The AI has not been switched on for you.', 403)
  const { model, effort } = pick
  if (s.files.length) {
    const own = await k.db<{ id: string }[]>(`ai_files?owner_id=eq.${who.id}&id=in.(${s.files.map((f) => `"${f.id}"`).join(',')})&select=id`)
    if (own.length !== new Set(s.files.map((f) => f.id)).size) throw new Fail('One of the pictures is not there any more. Take it off and add it again.')
  }
  const device = typeof body.device === 'string' ? body.device.slice(0, 80) : ''
  const now = new Date().toISOString()
  const working = { status: 'working', device, stopped: false, held_cents: a.room, last_at: now, turn_at: now, turn_event: null, ...(s.job ? { job_id: s.job.id, job_name: s.job.name } : {}) }

  let c: Chat
  let before: { recap: string; files: Pic[] } | undefined
  if (old) {
    c = old
    if (c.status === 'working' && Date.now() - Date.parse(c.last_at) < 5 * MINUTE) throw new Fail('Claude is still at work on the last thing. Press Stop first, or wait for it.', 409)
    if (c.status !== 'idle') {
      // it was left in the middle of something: that is over with first
      if (c.session) await letGo(k, claude, c, 'The app was closed before this was done. Nothing more is to be done about it for now.').catch((e) => console.error(e))
      await close(k, claude, c)
      c = await mine(k, who, c.id)
    }
    if (c.session && (c.model !== model || c.effort !== effort)) {
      // how it thinks is settled for as long as a session lasts: this goes on in a new one, which is told what has been said
      await close(k, claude, c)
      await clear(k, claude, c)
      c = { ...c, session: null }
    }
    if (!c.session) {
      const was = await lines(k, c.id)
      before = { recap: recapOf(was), files: filesIn(was) }
    }
    const got = await patch(k, c.id, { ...working, model, effort }, '&status=eq.idle')
    if (!got) throw new Fail('Claude is still at work on the last thing. Press Stop first, or wait for it.', 409)
    c = got
  } else {
    c = (await k.db<Chat[]>('ai_chats', { method: 'POST', body: { owner_id: who.id, side, title: titleOf(s), model, effort, ...working } }))[0]
  }
  let line: Line | undefined
  try {
    line = await put(k, c.id, 'you', s.words, null, s.files.length ? { files: s.files } : {})
    if (s.files.length) await k.db(`ai_files?owner_id=eq.${who.id}&id=in.(${s.files.map((f) => `"${f.id}"`).join(',')})`, { method: 'PATCH', body: { chat_id: c.id } })
  } catch (e) {
    // it was never asked: nothing is held for it, something else can be said, and one that was begun for this is not left behind with nothing in it
    await (old ? patch(k, c.id, { status: 'idle', held_cents: 0 }) : k.db(`ai_chats?id=eq.${c.id}`, { method: 'DELETE' })).catch((x) => console.error(x))
    throw e
  }

  return live(async (write, gone) => {
    write({ t: 'chat', chat: { id: c.id, title: c.title, model, effort } })
    write({ t: 'said', m: line })
    try {
      const room = Math.max(LEAST, Math.floor(a.room ?? LEAST))
      if (!c.session) {
        const made = await claude.beta.sessions.create({
          // what has been switched off for them is not there to be used at all
          agent: { type: 'agent_with_overrides', id: agent, model: { id: model, effort }, ...(off.length || older ? { tools: await theTools(claude, agent, off, older) } : {}) },
          environment_id: place,
          title: 'A chat',
          budget: { type: 'limit', max_list_cost: { amount: String(room), currency: 'USD' } },
        })
        const its = { session: made.id, seen_cents: 0, tools: toolsOf(made.agent.version, off, older) }
        c = (await patch(k, c.id, its)) ?? { ...c, ...its }
      } else {
        const is = await claude.beta.sessions.retrieve(c.session)
        await settle(k, c, centsOf(is), null)
        const budget = { type: 'limit' as const, max_list_cost: { amount: String(centsOf(is) + room), currency: 'USD' as const } }
        // it keeps the tools that it was begun with, until there are others, or some are switched off for them or on again. What it was told at the start stays as it was
        const want = toolsOf(version ?? is.agent.version, off, older)
        const has = c.tools || is.metadata?.tools || String(is.agent.version)
        if (want === has) await claude.beta.sessions.update(c.session, { budget })
        else {
          try {
            await claude.beta.sessions.update(c.session, { budget, agent: { tools: await theTools(claude, agent, off, older) } })
            await patch(k, c.id, { tools: want })
          } catch (e) {
            // it can go on without what is new. Not with what has been taken from them
            if (off.some((x) => !has.split(' ').includes(x))) throw e
            console.error(e)
            await claude.beta.sessions.update(c.session, { budget })
          }
        }
      }
      await follow(k, claude, c, a, write, gone, {
        say: async () => {
          const got = await claude.beta.sessions.events.send(c.session!, { events: [{ type: 'user.message', content: contentOf(s, before) }] })
          const id = (got.data?.[0] as { id?: string } | undefined)?.id
          c.turn_event = id ?? null
          await patch(k, c.id, { turn_event: id ?? null })
        },
      })
    } catch (e) {
      console.error(e)
      const lost = e instanceof Claude.NotFoundError
      if (c.session && !lost) await close(k, claude, c).catch(() => patch(k, c.id, { status: 'idle', held_cents: 0 }))
      else await patch(k, c.id, { status: 'idle', held_cents: 0, ...(lost ? { session: null, seen_cents: 0 } : {}) })
      const words = lost ? 'This chat had been put away. Send that again and it will carry on from what was said.' : inWords(e)
      await put(k, c.id, 'note', words, null).then((m) => m && write({ t: 'said', m }))
      write({ t: 'end', why: 'trouble' })
    }
    await sweep(k, claude).catch((e) => console.error(e))
  })
}

/** Go on listening: after a while away, or because the last answer had gone on as long as one can. `take`: what it asks for is done on this device from now on. */
export async function listen(k: Kit, who: Person, body: Record<string, unknown>): Promise<Response> {
  let c = await mine(k, who, needId(body.chat))
  if (body.take === true && typeof body.device === 'string') c = (await patch(k, c.id, { device: body.device.slice(0, 80) })) ?? c
  const after = Number.isInteger(body.after) ? (body.after as number) : 0
  const { claude } = claudeOf(k, who, c.side)
  const a = await allowed(k, who.id, c.side)
  return live(async (write, gone) => {
    for (const m of await lines(k, c.id, `&id=gt.${after}`)) write({ t: 'said', m })
    if (c.status === 'idle' || !c.session) {
      // one that never got as far as being begun
      if (c.status !== 'idle' && Date.now() - Date.parse(c.last_at) > MINUTE) await patch(k, c.id, { status: 'idle', held_cents: 0 })
      return write({ t: 'end', why: 'done', ...(await moneyOf(k, c.id, a)) })
    }
    await follow(k, claude, c, a, write, gone, { caught: true })
  })
}

/** What came of what the app was asked to do. Claude goes on from it, and that is what comes back. */
export async function results(k: Kit, who: Person, body: Record<string, unknown>): Promise<Response> {
  const c = await mine(k, who, needId(body.chat))
  const { claude } = claudeOf(k, who, c.side)
  const got = tidyResults(body.results)
  if (!c.session || !got.length) throw new Fail('There is nothing waiting for that any more.', 409)
  const a = await allowed(k, who.id, c.side)
  const names = new Map((Array.isArray(body.results) ? body.results : []).map((r) => [String((r as Row).id), String((r as Row).name ?? '').slice(0, 60)]))
  return live(async (write, gone) => {
    const done = await k.db<{ event: string }[]>(`ai_said?chat_id=eq.${c.id}&who=eq.did&event=in.(${got.map((r) => `"${r.id}"`).join(',')})&select=event`)
    const fresh = got.filter((r) => !done.some((d) => d.event === r.id))
    let told = false
    const tell = async () => {
      await claude.beta.sessions.events.send(c.session!, { events: fresh.map((r) => ({ type: 'user.custom_tool_result' as const, custom_tool_use_id: r.id, content: resultContent(r), is_error: r.wrong })) })
      told = true
      await patch(k, c.id, { status: 'working', last_at: new Date().toISOString() }, '&status=eq.asking')
      // put down only now that it is there: one that is not down as done is asked for again
      for (const r of fresh) {
        const line = await put(k, c.id, 'did', r.did, r.id, { name: names.get(r.id) ?? '', ...(r.wrong ? { wrong: true } : {}), ...(r.made ? { made: r.made } : {}) })
        if (line) write({ t: 'said', m: line })
      }
    }
    try {
      await follow(k, claude, c, a, write, gone, fresh.length ? { say: tell } : { caught: true })
    } catch (e) {
      // it was told already, by this device or another, and is getting on with it
      if (told || !(e instanceof Claude.BadRequestError)) throw e
      await follow(k, claude, c, a, write, gone, { caught: true })
    }
  })
}
type Row = Record<string, unknown>

/** That is enough. */
export async function stopChat(k: Kit, who: Person, id: string) {
  const c = await mine(k, who, id)
  if (c.status === 'idle') return { ok: true }
  const { claude } = claudeOf(k, who, c.side)
  await patch(k, c.id, { stopped: true })
  if (c.session) await letGo(k, claude, c, 'They pressed Stop. Leave it there and wait for what they say next.')
  await close(k, claude, c)
  return { ok: true, ...(await moneyOf(k, c.id, await allowed(k, who.id, c.side))) }
}

/** A chat that is not wanted any more: nothing of it is left, here or at Anthropic. */
export async function deleteChat(k: Kit, who: Person, id: string) {
  const c = await mine(k, who, id)
  const set = setUp(k, who, c.side)
  if (set && c.session) {
    const { claude } = claudeOf(k, who, c.side)
    if (c.status !== 'idle') await letGo(k, claude, c, 'They have deleted this chat.').catch((e) => console.error(e))
    await close(k, claude, c).catch((e) => console.error(e))
    if (!(await clear(k, claude, c))) throw new Fail('It could not be deleted just now. Try again in a minute.', 503)
  }
  if (set) await dropFiles(k, claudeOf(k, who, c.side).claude, `chat_id=eq.${c.id}`)
  await k.db(`ai_chats?id=eq.${c.id}`, { method: 'DELETE' })
  return { ok: true }
}

/** Take a session away at Anthropic. What it came to has to have been put down first. */
async function clear(k: Kit, claude: Its, c: Pick<Chat, 'id' | 'session'>): Promise<boolean> {
  if (!c.session) return true
  if (!(await deleted(claude, c.session))) return false
  await patch(k, c.id, { session: null, seen_cents: 0 })
  return true
}
async function dropFiles(k: Kit, claude: Its, which: string): Promise<void> {
  for (const f of await k.db<{ id: string }[]>(`ai_files?${which}&select=id&limit=60`)) {
    const gone = await claude.files.delete(f.id).then(
      () => true,
      (e: unknown) => e instanceof Claude.NotFoundError,
    )
    if (gone) await k.db(`ai_files?id=eq.${encodeURIComponent(f.id)}`, { method: 'DELETE' })
  }
}

/** What others left behind them: chats that were walked away from, pictures that were never sent, and what has not been touched for two months. */
async function sweep(k: Kit, claude: Its): Promise<void> {
  const before = (ms: number) => encodeURIComponent(new Date(Date.now() - ms).toISOString())
  for (const c of await k.db<Chat[]>(`ai_chats?status=neq.idle&last_at=lt.${before(20 * MINUTE)}&select=*&limit=3`)) {
    if (c.session) await letGo(k, claude, c, 'Nobody came back to do this.').catch((e) => console.error(e))
    await close(k, claude, c).catch((e) => console.error(e))
  }
  await dropFiles(k, claude, `chat_id=is.null&made_at=lt.${before(DAY)}`)
  for (const c of await k.db<Chat[]>(`ai_chats?status=eq.idle&session=not.is.null&last_at=lt.${before(60 * DAY)}&select=*&limit=3`)) await clear(k, claude, c)
}
