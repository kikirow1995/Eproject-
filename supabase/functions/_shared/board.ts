// The photos of a fuse board, read by Claude to fill in the circuit details on a certificate. A function here is stopped after two and
// a half minutes and a careful reading can take longer, so it goes on at Anthropic by itself: here it is started, asked after, and
// cleared away. What Claude is told, and what it can put down, is in supabase/board/agent.mjs.
import { aboutOf, askedOf, wrongWith } from './boardRead.ts'
// made by supabase/board/kit.mjs
import Claude from './claude.js'
import { Fail, type Kit, type Person } from './kit.ts'
import { gone, settled } from './session.ts'
import { takeDue } from './tab.ts'

interface Read {
  id: string
  owner_id: string
  about: unknown
  pics: number
  status: 'sending' | 'reading' | 'done' | 'failed' | 'stopped'
  session: string | null
  found: unknown
  why: string | null
  cents: number
  started_at: string | null
  ended_at: string | null
}
/** As much of what goes on in a reading as is looked at here. */
interface Happened {
  id: string
  type: string
  name?: string
  input?: unknown
  evaluated_permission?: string
  custom_tool_use_id?: string
  error?: { type: string; message?: string; retry_status?: { type: string } }
  stop_reason?: { type: string; event_ids?: string[] } | null
}

/** The most that one board may come to, in US cents. A usual one is nowhere near it: this is for if something goes round and round. */
const MOST = 400
/** How long one is given. */
const HOUR = 3600000
const MINUTE = 60000
const WATCHED = ['user.message', 'user.custom_tool_result', 'agent.custom_tool_use', 'session.error', 'session.status_idle', 'session.status_running', 'session.status_rescheduled', 'session.status_terminated']

const setUp = (k: Kit) => {
  const [key, agent, place] = ['ANTHROPIC_API_KEY', 'BOARD_AGENT', 'BOARD_PLACE'].map((x) => k.env(x)?.trim())
  return key && agent && place ? { key, agent, place } : undefined
}
function claudeOf(k: Kit) {
  const set = setUp(k)
  if (!set) throw new Fail('Reading a board from a photo has not been set up yet.', 503)
  return { ...set, claude: new Claude({ apiKey: set.key, baseURL: k.env('ANTHROPIC_API'), maxRetries: 2, timeout: 90000 }) }
}
type Its = ReturnType<typeof claudeOf>['claude']

/** What went wrong at the other end, in words. The rest of it is for the log. */
function inWords(e: unknown): string {
  const kind = (e as { error?: { error?: { type?: string } } })?.error?.error?.type
  const said = e instanceof Error ? e.message : String(e)
  if (e instanceof Claude.AuthenticationError || e instanceof Claude.PermissionDeniedError) return 'Anthropic did not accept the key that this app has. Whoever runs the app needs to put in a new one.'
  if (kind === 'billing_error' || /credit balance|spend limit|billing/i.test(said)) return NO_CREDIT
  if (e instanceof Claude.RateLimitError) return 'Too many are being read at once. Try again in a few minutes.'
  if (e instanceof Claude.InternalServerError || e instanceof Claude.APIConnectionError) return 'The AI is busy just now. Try again in a few minutes.'
  return 'It could not be read just now. Try again.'
}
const NO_CREDIT = 'There is no credit left for this at Anthropic. Whoever runs the app needs to add some.'

/** What the app is told of one. */
const said = (x: Read) => ({ id: x.id, status: x.status, found: x.found, why: x.why, cents: x.cents, started_at: x.started_at, ended_at: x.ended_at })
async function mine(k: Kit, who: Person, id: string): Promise<Read> {
  const [x] = await k.db<Read[]>(`board_reads?id=eq.${id}&owner_id=eq.${who.id}&select=*`)
  if (!x) throw new Fail('That could not be found.', 404)
  return x
}
/** A bit at a time: the whole of a photo at once is too much to hand over. */
function base64(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 24576) out += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)))
  return out
}
const files = (x: Pick<Read, 'id' | 'pics'>) => Array.from({ length: x.pics }, (_, n) => `boards/${x.id}/${n}`)

/** Whether it can be used, by whoever is asking, and how many more times this month. */
export async function boardState(k: Kit, who: Person) {
  const left = await k.db<number | null>('rpc/boards_left', { method: 'POST', body: { person: who.id } })
  return { on: !!setUp(k), may: typeof left === 'number', left: left ?? 0 }
}

/** The end of one, however it went: what it cost is put down, and nothing of it is left at Anthropic. */
async function end(k: Kit, claude: Its, x: Read, how: Partial<Read>): Promise<ReturnType<typeof said>> {
  // one that is stopped in the middle of it has cost what it has up to then
  const s = !x.session ? undefined : how.status === 'stopped' ? await claude.beta.sessions.retrieve(x.session).catch(() => undefined) : await settled(claude, x.session)
  const [now] = await k.db<Read[]>(`board_reads?id=eq.${x.id}&status=eq.reading`, { method: 'PATCH', body: { ...how, cents: Math.round(Number(s?.usage?.list_cost?.amount ?? 0)) || 0, ended_at: new Date().toISOString() } })
  if (now) {
    await k.db('rpc/ai_charge_board', { method: 'POST', body: { read: x.id } }).catch((e) => console.error(e))
    // it goes on the same tab as everything else, and may be what makes the £10
    await takeDue(k, x.owner_id).catch((e) => console.error(e))
  }
  if (x.session) await clear(k, claude, x)
  // another device of theirs may have been told just before
  return said(now ?? (await k.db<Read[]>(`board_reads?id=eq.${x.id}&select=*`))[0])
}

/** Delete what there is of it at Anthropic. If that cannot be done yet it is tried again the next time anybody has one read. */
async function clear(k: Kit, claude: Its, x: Pick<Read, 'id' | 'session'>): Promise<void> {
  const session = x.session!
  // it may be in the middle of something
  if ((await claude.beta.sessions.retrieve(session).catch(() => undefined))?.status === 'running') await claude.beta.sessions.events.send(session, { events: [{ type: 'user.interrupt' }] }).catch(() => {})
  if (!(await gone(claude, session))) return
  await k.db(`board_reads?id=eq.${x.id}`, { method: 'PATCH', body: { session: null } })
}

/** What was left behind by others: pictures that were never sent on, and readings that nobody came back for. */
async function sweep(k: Kit, claude: Its): Promise<void> {
  const before = (ms: number) => encodeURIComponent(new Date(Date.now() - ms).toISOString())
  for (const x of await k.db<Read[]>(`board_reads?status=eq.sending&made_at=lt.${before(HOUR)}&select=id,pics&limit=5`)) {
    await k.noFiles(files(x))
    await k.db(`board_reads?id=eq.${x.id}`, { method: 'DELETE' })
  }
  for (const x of await k.db<Read[]>(`board_reads?session=not.is.null&ended_at=lt.${before(MINUTE)}&select=id,session&limit=5`)) await clear(k, claude, x)
  for (const x of await k.db<Read[]>(`board_reads?status=eq.reading&started_at=lt.${before(24 * HOUR)}&select=*&limit=5`)) await end(k, claude, x, { status: 'failed', why: 'Nobody came back for it, so it was put away.' })
}

/** The pictures are all there: have them read. Asked for twice, it is done once. */
export async function startBoard(k: Kit, who: Person, id: string) {
  const { claude, agent, place } = claudeOf(k)
  const [x] = await k.db<Read[]>(`board_reads?id=eq.${id}&owner_id=eq.${who.id}&status=eq.sending`, { method: 'PATCH', body: { status: 'reading', started_at: new Date().toISOString() } })
  if (!x) return said(await mine(k, who, id))
  const fail = (why: string) => k.db<Read[]>(`board_reads?id=eq.${id}&status=eq.reading`, { method: 'PATCH', body: { status: 'failed', why, ended_at: new Date().toISOString() } })
  try {
    const about = aboutOf(x.about, x.pics)
    if (!about) throw new Fail('Those pictures do not go together. Try again.')
    const pics = await Promise.all(
      files(x).map(async (path) => {
        const r = await k.file(path)
        if (!r) throw new Fail('Not all of the pictures arrived. Try again.')
        return base64(new Uint8Array(await r.arrayBuffer()))
      }),
    )
    // whoever pays for it can have as much as they have said can be used
    const means = await k.db<number | null>('rpc/ai_means', { method: 'POST', body: { person: who.id } })
    const session = await claude.beta.sessions.create({
      agent,
      environment_id: place,
      title: 'A board',
      budget: { type: 'limit', max_list_cost: { amount: String(Math.max(10, Math.min(MOST, means ?? MOST))), currency: 'USD' } },
      initial_events: [{ type: 'user.message', content: askedOf(about, pics) }],
    })
    await k.db(`board_reads?id=eq.${id}`, { method: 'PATCH', body: { session: session.id } })
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e)
    const why = e instanceof Fail ? e.message : inWords(e)
    await fail(why)
    throw new Fail(why, e instanceof Fail ? e.status : 502)
  } finally {
    // they have been sent, or are of no more use: a copy of each photo is on the job
    await k.noFiles(files(x)).catch((e) => console.error(e))
    await sweep(k, claude).catch((e) => console.error(e))
  }
  return said(await mine(k, who, id))
}

/** How it is getting on, and what was read once it is there. */
export async function lookAtBoard(k: Kit, who: Person, id: string) {
  const x = await mine(k, who, id)
  if (x.status !== 'reading') return said(x)
  const { claude } = claudeOf(k)
  const age = Date.now() - Date.parse(x.started_at ?? '')
  if (!x.session) return age > 3 * MINUTE ? end(k, claude, x, { status: 'failed', why: 'It did not get as far as being read. Try again.' }) : said(x)
  const all: Happened[] = []
  try {
    for await (const e of claude.beta.sessions.events.list(x.session, { types: WATCHED, limit: 100 })) all.push(e as Happened)
  } catch (e) {
    if (e instanceof Claude.NotFoundError) return end(k, claude, x, { status: 'failed', why: 'It could not be found any more. Try again.' })
    // no answer this time: it is asked again in a few seconds
    if (e instanceof Claude.RateLimitError || e instanceof Claude.InternalServerError || e instanceof Claude.APIConnectionError) return said(x)
    throw e
  }
  const tell = (type: string, more: Record<string, unknown>) => claude.beta.sessions.events.send(x.session!, { events: [{ type, ...more }] })
  const fail = (why: string) => end(k, claude, x, { status: 'failed', why })

  const idle = all.at(-1)?.type === 'session.status_idle' ? all.at(-1)!.stop_reason : undefined
  const put = all.filter((e) => e.type === 'agent.custom_tool_use' && e.name === 'put_down' && (e.evaluated_permission === 'allow' || idle?.event_ids?.includes(e.id)))
  const last = put.at(-1)
  if (last && !all.some((e) => e.custom_tool_use_id === last.id)) {
    const wrong = wrongWith(last.input, aboutOf(x.about, x.pics)!)
    const got = last.input as { readable?: boolean; circuits?: unknown; say?: string }
    // after two goes at putting it right it is good enough, as long as there are circuits in it: every line is gone through by hand
    if (!wrong.length || (put.length > 2 && Array.isArray(got.circuits) && got.circuits.length)) {
      if (got.readable === false) return fail(got.say || 'No board could be made out in the photo.')
      // a picture that did not open was left out of the reading
      const missed = all.filter((e) => e.type === 'session.error' && /^(media|image)_/.test(e.error?.type ?? '')).length
      return end(k, claude, x, { status: 'done', found: got, why: missed ? 'One of the pictures could not be opened, so it was read without it.' : null })
    }
    if (put.length > 2) return fail('It was not read in a way that could be used. Try again.')
    await tell('user.custom_tool_result', { custom_tool_use_id: last.id, is_error: true, content: [{ type: 'text', text: wrong.join('\n') }] })
    return said(x)
  }
  if (all.at(-1)?.type === 'session.status_terminated') return fail('It came to a stop before it was finished. Try again.')
  if (idle) {
    const error = all.filter((e) => e.type === 'session.error').at(-1)?.error
    if (error?.type === 'billing_error') return fail(NO_CREDIT)
    if (idle.type === 'retries_exhausted') return fail('The AI is busy just now. Try again in a few minutes.')
    if (idle.type === 'budget_reached') return fail('It took more working out than is allowed for one board. Try with fewer photos, or clearer ones.')
    if (idle.type === 'refusal') return fail('The AI would not read these photos. Try with ones that show only the board.')
    if (idle.type === 'end_turn') {
      // it has said something, and put nothing down
      if (all.filter((e) => e.type === 'user.message').length > 1) return fail('No board could be made out in the photo.')
      await tell('user.message', { content: [{ type: 'text', text: 'Put down what you have read by calling put_down. Nothing else that you write is seen.' }] })
    }
  }
  if (age > HOUR) return fail('It was taking too long, so it was stopped. Try again.')
  return said(x)
}

/** Not wanted any more. */
export async function stopBoard(k: Kit, who: Person, id: string) {
  const x = await mine(k, who, id)
  if (x.status === 'sending') {
    await k.noFiles(files(x))
    await k.db(`board_reads?id=eq.${x.id}&status=eq.sending`, { method: 'DELETE' })
    return { ...said(x), status: 'stopped' as const }
  }
  return x.status === 'reading' ? end(k, claudeOf(k).claude, x, { status: 'stopped' }) : said(x)
}
