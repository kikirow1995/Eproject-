// Stands in for Anthropic while the account system is tried out on a computer: it answers in the same shapes, "reads" every photo as
// the same made-up board, and costs nothing. Run it beside cards.mjs, with ANTHROPIC_API in supabase/functions/.env set to where it is.
//   node supabase/tests/claude.mjs
// What is said along with the photos decides how it goes: "wrong first", "no board", "nothing put down", "no credit", "refuse", "for ever".
// It answers in the chat as well. What it is asked decides what it does there: see `toDo`. With "lose the end", word of the end of it does not arrive.
import { createServer } from 'node:http'
import { boardSaid } from '../../src/tour/aBoard.ts'
import { CHAIR, CHAIR_RIGHT } from '../../src/tour/aChair.ts'
import { LESSON, LESSON_RIGHT } from '../../src/tour/aLesson.ts'
import { EXAMPLE } from '../ai/agents.mjs'

const PORT = Number(process.env.PORT ?? 5198)
/** How long it takes over a reading. */
const PACE = Number(process.env.PACE ?? 2500)
/** How long a session still says that it is at work after it has sent word that it is not. At Anthropic it is a moment as well. */
const LAG = Number(process.env.LAG ?? 400)
const sessions = new Map()
const agents = []
const places = []
let n = 0
const id = (kind) => `${kind}_${String(++n).padStart(6, '0')}`
const now = () => new Date().toISOString()
const wrong = (status, type, message) => ({ status, body: { type: 'error', error: { type, message } } })

/** Whoever is listening to a session hears it as it happens. */
const tell = (s, e) => {
  for (const res of s.heard) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
}
const add = (s, type, more = {}) => {
  const e = { id: id('sevt'), type, processed_at: now(), ...more }
  s.events.push(e)
  // word of it can be lost on the way: it is in what has happened all the same
  if (!(type === 'session.status_idle' && more.stop_reason?.type === 'end_turn' && /lose the end/.test(JSON.stringify(s.said?.at(-1) ?? '')))) tell(s, e)
  if (type === 'session.status_idle' && s.status === 'running') s.late = Date.now() + LAG
  if (type === 'session.status_running') s.status = 'running'
  if (type === 'session.status_idle') s.status = 'idle'
}
/** How it says that it stands. */
const stands = (s) => (Date.now() < (s.late ?? 0) ? 'running' : s.status)
/** The next go at it, once something has been said to it. */
function read(s) {
  add(s, 'session.status_running')
  if (/for ever/.test(s.words)) return
  s.timer = setTimeout(() => {
    s.cents += 37
    s.goes++
    if (/no credit/.test(s.words)) {
      add(s, 'session.error', { error: { type: 'billing_error', message: 'Your credit balance is too low', retry_status: { type: 'terminal' } } })
      return add(s, 'session.status_idle', { stop_reason: { type: 'retries_exhausted' }, stop_details: null })
    }
    if (/refuse/.test(s.words)) return add(s, 'session.status_idle', { stop_reason: { type: 'refusal' }, stop_details: null })
    if (/nothing put down/.test(s.words) && s.goes === 1) {
      add(s, 'agent.message', { content: [{ type: 'text', text: 'I have read the board.' }] })
      return add(s, 'session.status_idle', { stop_reason: { type: 'end_turn' }, stop_details: null })
    }
    const input = boardSaid()
    if (/no board/.test(s.words)) Object.assign(input, { readable: false, circuits: [], say: 'The photo is of a wall. Take one with the board filling it, and its cover open.' })
    if (/wrong first/.test(s.words) && s.goes === 1) input.circuits[1].no = '1'
    const call = id('sevt')
    s.events.push({ id: call, type: 'agent.custom_tool_use', name: 'put_down', input, processed_at: now(), evaluated_permission: 'allow' })
    s.waits = call
    add(s, 'session.status_idle', { stop_reason: { type: 'requires_action', event_ids: [call] }, stop_details: null })
  }, PACE)
}

// ───────────────────────── the chat ─────────────────────────

/** What it does about what is said, one step after another. */
function toDo(words, s) {
  const said = words.at(-1) ?? ''
  if (/for ever/i.test(said)) return [{ thinks: 1e9 }]
  if (/no credit/i.test(said)) return [{ error: 'billing_error' }]
  if (/refuse/i.test(said)) return [{ stop: 'refusal', thinks: /think about it/i.test(said) ? 1500 : undefined }]
  const costs = /costs (\d+)/i.exec(said)
  if (costs) return [{ say: 'That is it.', cents: Number(costs[1]) }]
  // anything that the app can do for it, to try that through the account system: "do exactly [["cp_hours", {…}], …]"
  const these = /do exactly (\[.*\])/is.exec(said)
  if (these) return [{ calls: JSON.parse(these[1]) }, { say: 'That is what was asked for.' }]
  if (/very dear/i.test(said)) return [{ calls: [['read_build', { part: 'overview' }]], cents: 900 }, { say: 'That is all of it.' }]
  if (/what were you told/i.test(said)) return [{ say: JSON.stringify({ words, pictures: s.pictures.length, model: s.agent.model, budget: s.budget?.max_list_cost?.amount }) }]
  if (/\blesson\b/i.test(said))
    return [
      { calls: [['lesson', { do: 'list', words: LESSON.title }], ['lesson', { do: 'rules' }], ['lesson', { do: 'rules', build: LESSON.build, floor: 'Ground floor' }]] },
      { thinks: 900, calls: [['lesson', LESSON]], cents: 22 },
      { calls: [['lesson', LESSON_RIGHT]], cents: 5 },
      { calls: [['lesson', { do: 'send', id: LESSON.title }]], cents: 4 },
      { say: `“${LESSON.title}” is written, and waits under **Learning** for a yes. Nobody learns from it before that.\n\nIt is in ${LESSON.slides.length} slides, on the house at 8 Orchard Road: what the chart is for, how to find out what each switch turns off, and what to write down.\n\nThere is one thing in it to look over: it says to fix the chart **beside** the board. Some would sooner have it inside of the door.` },
    ]
  if (/\bmake\b.*\bchair\b/i.test(said))
    return [
      { calls: [['make', { do: 'list', words: CHAIR.name }], ['make', { do: 'rules', kind: CHAIR.kind }]] },
      { thinks: 900, calls: [['make', CHAIR]], cents: 12 },
      { calls: [['make', CHAIR_RIGHT]], cents: 6 },
      { say: 'It is in your library, under **Items**. Its back was too low the first time, so I put that right.\n\nThere was no photo to take its sizes from: they are what is usual for one.' },
    ]
  if (/draw|build/i.test(said))
    return [
      { thinks: 900, calls: [['build', /not? wir|without wir/i.test(said) ? { ...EXAMPLE, wiring: 'items' } : EXAMPLE]], cents: 41 },
      { calls: [['look', { view: 'plan', floor: 'First floor' }], ['look', { view: '3d', whole: true }]], cents: 9 },
      { say: 'There it is: a two-bedroom house on two floors, with a gable roof and a patio at the back.\n\nI had to judge these for myself:\n- the **ceilings**, at 2.4 m;\n- where the board goes, by the front door;\n- the bathroom, which you sent no photo of, so it has the usual things.\n\nLook over the kitchen first. **Undo** takes the whole of it back.', cents: 6 },
    ]
  if (/two things/i.test(said)) return [{ calls: [['read_build', { part: 'overview' }], ['find', { words: 'price list' }]] }, { say: 'I have looked at the build, and found your price list. It is in **Settings**.' }]
  if (/on today/i.test(said)) return [{ calls: [['cp_read', { what: 'today' }]] }, { say: 'There is one visit today. Nothing is waiting for you.' }]
  if (/where is|show me/i.test(said)) return [{ calls: [['find', { words: 'board' }]] }, { calls: [['show', { view: 'plan', floor: 'Ground floor' }]] }, { say: 'It is on your screen now.' }]
  if (/would like|socket here/i.test(said)) return [{ calls: [['suggest', { items: [{ kind: 'socket2', room: 'Living room', wall: 'left', words: 'For the television' }] }]] }, { say: 'It is marked on your home. Have a look, then press **Send** if it is what you want.' }]
  if (/slow/i.test(said)) return [{ say: 'One word at a time, so that there is time to press Stop before the end of it. '.repeat(12).trim(), pace: 120 }]
  if (/long/i.test(said)) return [{ say: Array.from({ length: 14 }, (_, i) => `This is paragraph ${i + 1}. It says nothing much, but it goes on for long enough to fill the screen of a phone.`).join('\n\n') }]
  return [{ say: `You said “${said.slice(0, 200)}”. This is only a stand-in for Claude, so that is all there is to say about it.` }]
}
const later = (s, ms, f) => {
  s.timer = setTimeout(f, ms)
}
const usage = (s) => add(s, 'session.usage', { usage: shown(s).usage })
const rest = (s, reason, more = {}) => {
  usage(s)
  add(s, 'session.status_idle', { stop_reason: { type: reason, ...more }, stop_details: null })
}
const overBudget = (s) => s.budget && s.cents >= Number(s.budget.max_list_cost.amount)
/** The next step of what is to be done, if there is one. */
function go(s) {
  const step = s.steps[0]
  if (!step) {
    if (s.queue.length) return begin(s, s.queue.shift())
    return rest(s, 'end_turn')
  }
  if (s.status !== 'running') add(s, 'session.status_running')
  if (overBudget(s)) return rest(s, 'budget_reached')
  const thought = id('sevt')
  tell(s, { type: 'event_start', event: { id: thought, type: 'agent.thinking' } })
  later(s, step.thinks ?? 250, () => {
    add(s, 'agent.thinking', { id: thought })
    s.cents += step.cents ?? 2
    s.steps.shift()
    if (step.error) {
      add(s, 'session.error', { error: { type: step.error, message: 'Your credit balance is too low', retry_status: { type: 'terminal' } } })
      return rest(s, 'retries_exhausted')
    }
    if (step.stop) return rest(s, step.stop)
    // what has been taken from it cannot be used, whatever it is asked for
    const mine = step.calls?.filter(([name]) => s.agent.tools.some((t) => t.name === name))
    if (step.calls && !mine.length) {
      s.steps = [{ say: 'I have no tool for that.' }]
      return go(s)
    }
    if (step.calls) {
      s.waits = mine.map(([name, input]) => {
        const call = id('sevt')
        add(s, 'agent.custom_tool_use', { id: call, name, input, evaluated_permission: 'allow' })
        return call
      })
      return rest(s, 'requires_action', { event_ids: s.waits })
    }
    const said = id('sevt')
    tell(s, { type: 'event_start', event: { id: said, type: 'agent.message' } })
    const bits = step.say.match(/\S+\s*/g)
    const next = (i) => {
      if (i >= bits.length) {
        add(s, 'agent.message', { id: said, content: [{ type: 'text', text: step.say }] })
        return go(s)
      }
      tell(s, { type: 'event_delta', event_id: said, delta: { type: 'content_delta', index: 0, content: { type: 'text', text: bits.slice(i, i + 3).join('') } } })
      later(s, step.pace ?? 30, () => next(i + 3))
    }
    next(0)
  })
}
function begin(s, e) {
  const content = Array.isArray(e.content) ? e.content : []
  s.pictures.push(...content.filter((b) => b.type === 'image').map((b) => b.source.file_id ?? 'its own'))
  s.said.push(content.filter((b) => b.type === 'text').map((b) => b.text))
  s.steps = toDo(s.said.at(-1), s)
  if (s.status !== 'running') add(s, 'session.status_running')
  go(s)
}
function chat(s, events) {
  const results = events.filter((e) => e.type === 'user.custom_tool_result')
  if (results.some((e) => !s.waits?.includes(e.custom_tool_use_id))) return wrong(400, 'invalid_request_error', 'there is no such call waiting')
  if (events.some((e) => e.type === 'user.message') && (s.waits?.length || (overBudget(s) && s.steps.length))) return wrong(400, 'invalid_request_error', 'only events that settle what is waiting are taken now')
  for (const e of events) for (const b of Array.isArray(e.content) ? e.content : []) if (b.type === 'image' && b.source.type === 'file' && !kept.has(b.source.file_id)) return wrong(404, 'not_found_error', 'no such file')
  const out = []
  for (const e of events) {
    if (e.type === 'user.interrupt') {
      clearTimeout(s.timer)
      s.steps = []
      s.queue = []
      if (s.status === 'running') rest(s, 'end_turn')
      continue
    }
    const put = { id: id('sevt'), processed_at: now(), ...e }
    out.push(put)
    s.events.push(put)
    tell(s, put)
    if (e.type === 'user.custom_tool_result') {
      s.waits = s.waits.filter((x) => x !== e.custom_tool_use_id)
      s.told.push({ words: wordsIn([e]), pictures: e.content.filter((b) => b.type === 'image').length, wrong: !!e.is_error })
      if (!s.waits.length) {
        add(s, 'session.status_running')
        go(s)
      }
    } else if (e.type === 'user.message') {
      if (s.status === 'running') s.queue.push(e)
      else begin(s, e)
    }
  }
  return { body: { data: out } }
}
/** The pictures it has been given to keep. */
const kept = new Map()

const wordsIn = (events) => events.flatMap((e) => (Array.isArray(e.content) ? e.content : [])).filter((b) => b.type === 'text').map((b) => b.text).join('\n')

function take(s, events) {
  for (const e of events) {
    if (e.type === 'user.interrupt') {
      clearTimeout(s.timer)
      if (s.status === 'running') add(s, 'session.status_idle', { stop_reason: { type: 'end_turn' }, stop_details: null })
      continue
    }
    if (s.waits && e.type === 'user.message') return wrong(400, 'invalid_request_error', 'the session is waiting for a tool result')
    if (e.type === 'user.custom_tool_result') {
      if (e.custom_tool_use_id !== s.waits) return wrong(400, 'invalid_request_error', 'there is no such call')
      s.waits = undefined
      s.told.push(wordsIn([e]))
    }
    s.events.push({ id: id('sevt'), processed_at: now(), ...e })
    read(s)
  }
}

const shown = (s) => ({ id: s.id, type: 'session', status: stands(s), title: s.title, created_at: s.made, environment_id: s.place, metadata: s.metadata, agent: { type: 'agent', id: s.agent.id ?? s.agent, version: s.agent.version, tools: s.agent.tools ?? [] }, budget: s.budget ?? null, usage: { list_cost: { amount: String(s.cents), currency: 'USD' }, active_seconds: 9 } })
const page = (data) => ({ data, next_page: null })

function answer(method, path, q, body) {
  let m
  if (method === 'GET' && path === '/seen') return { body: [...sessions.values()].map((s) => ({ ...shown(s), words: s.words, pictures: s.pictures, told: s.told, agent: s.agent, given: s.given, said: s.said, chat: !!s.chat })) }
  if (method === 'GET' && path === '/kept') return { body: [...kept.keys()] }
  // a chat as it would be that was begun before the last of its tools was added
  if (method === 'GET' && (m = /^\/older\/(\w+)$/.exec(path))) {
    const s = sessions.get(m[1])
    s.agent = { ...s.agent, version: 0, tools: s.agent.tools.slice(0, 1) }
    return { body: shown(s) }
  }
  if (method === 'GET' && (m = /^\/v1\/models\/([\w.-]+)$/.exec(path))) return m[1].startsWith('claude-opus') ? { body: { id: m[1], type: 'model', display_name: m[1], created_at: now() } } : wrong(404, 'not_found_error', 'no such model')
  for (const [name, of, kind] of [['agents', agents, 'agent'], ['environments', places, 'env']]) {
    if (path === `/v1/${name}` && method === 'GET') return { body: page(of.filter((x) => !x.archived_at)) }
    if (path === `/v1/${name}` && method === 'POST') {
      const x = { id: id(kind), type: kind === 'env' ? 'environment' : 'agent', version: 1, archived_at: null, created_at: now(), updated_at: now(), ...body }
      of.push(x)
      return { body: x }
    }
    const one = of.find((x) => path === `/v1/${name}/${x.id}`)
    const old = of.find((x) => path === `/v1/${name}/${x.id}/archive`)
    if (old && method === 'POST') return { body: Object.assign(old, { archived_at: now() }) }
    if (one && method === 'GET') return { body: one }
    if (one && method === 'POST') return { body: Object.assign(one, body, { version: one.version + 1 }) }
  }
  if (path === '/v1/sessions' && method === 'POST') {
    if (!body.agent || !body.environment_id) return wrong(400, 'invalid_request_error', 'agent and environment_id are needed')
    const content = body.initial_events?.[0]?.content ?? []
    const s = { id: id('sesn'), title: body.title, agent: body.agent, place: body.environment_id, budget: body.budget, made: now(), status: 'idle', metadata: body.metadata ?? {}, given: 0, cents: 0, goes: 0, events: [], told: [], words: wordsIn(body.initial_events ?? []), heard: new Set(), steps: [], queue: [], said: [] }
    if (typeof body.agent === 'object') {
      const of = agents.find((a) => a.id === body.agent.id)
      if (!of) return wrong(404, 'not_found_error', 'no such agent')
      // it keeps what the assistant can do as it is now, whatever becomes of that
      s.agent = { version: of.version, tools: of.tools, ...body.agent }
      s.chat = true
      s.pictures = []
      sessions.set(s.id, s)
      return { body: shown(s) }
    }
    // enough to see that each arrived whole: its size, and that it starts and ends as a picture does
    s.pictures = content.filter((b) => b.type === 'image').map((b) => {
      const bytes = Buffer.from(b.source.data, 'base64')
      return { size: bytes.length, whole: bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9 }
    })
    sessions.set(s.id, s)
    const no = take(s, body.initial_events ?? [])
    return no ?? { body: shown(s) }
  }
  if ((m = /^\/v1\/sessions\/(\w+)(\/events)?$/.exec(path))) {
    const s = sessions.get(m[1])
    if (!s) return wrong(404, 'not_found_error', 'no such session')
    if (m[2] && method === 'GET') {
      const types = q.getAll('types').concat(q.getAll('types[]'))
      const from = q.get('created_at[gte]') ?? ''
      return { body: page(s.events.filter((e) => (!types.length || types.includes(e.type)) && e.processed_at >= from)) }
    }
    if (m[2] && method === 'POST' && s.chat) return chat(s, body.events)
    if (m[2] && method === 'POST') return take(s, body.events) ?? { body: { data: s.events.slice(-body.events.length) } }
    if (method === 'GET') return { body: shown(s) }
    if (method === 'POST') {
      if (body.budget && Number(body.budget.max_list_cost.amount) <= s.cents) return wrong(400, 'invalid_request_error', "budget.max_list_cost must be greater than the session's consumed list cost")
      if (body.agent) {
        if (stands(s) !== 'idle') return wrong(400, 'invalid_request_error', 'the tools of a session can only be changed while it is idle')
        if (Object.keys(body.agent).some((k) => k !== 'tools')) return wrong(400, 'invalid_request_error', 'only the tools of a session can be changed')
        s.agent = { ...s.agent, tools: body.agent.tools }
        s.given++
      }
      Object.assign(s.metadata, body.metadata)
      const paused = overBudget(s) && s.steps.length && !s.waits?.length
      if ('budget' in body) s.budget = body.budget
      if (paused) go(s)
      return { body: shown(s) }
    }
    if (method === 'DELETE') {
      if (stands(s) === 'running') return wrong(400, 'invalid_request_error', 'a session that is running cannot be deleted')
      sessions.delete(s.id)
      return { body: { id: s.id, type: 'session_deleted' } }
    }
  }
  if (path === '/v1/files' && method === 'POST') {
    const file = { id: id('file'), type: 'file', filename: 'picture.jpg', mime_type: 'image/jpeg', size_bytes: body.size, created_at: now(), downloadable: false }
    kept.set(file.id, file)
    return { body: file }
  }
  if ((m = /^\/v1\/files\/(\w+)$/.exec(path)) && method === 'DELETE') return kept.delete(m[1]) ? { body: { id: m[1], type: 'file_deleted' } } : wrong(404, 'not_found_error', 'no such file')
  return wrong(404, 'not_found_error', `${method} ${path}`)
}

createServer((req, res) => {
  const got = []
  req.on('data', (d) => got.push(d))
  req.on('end', () => {
    const url = new URL(req.url, 'http://x')
    const key = req.headers['x-api-key'] ?? req.headers.authorization?.replace(/^Bearer /, '')
    const heard = /^\/v1\/sessions\/(\w+)\/events\/stream$/.exec(url.pathname)
    const s = heard && key === 'a-test-key' ? sessions.get(heard[1]) : undefined
    if (s) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
      res.flushHeaders()
      s.heard.add(res)
      return void req.socket.on('close', () => s.heard.delete(res))
    }
    let out
    try {
      const all = Buffer.concat(got)
      const body = !got.length ? undefined : /^multipart/.test(req.headers['content-type'] ?? '') ? { size: all.length } : JSON.parse(all.toString())
      out = !/^\/(seen|kept|older)\b/.test(url.pathname) && key !== 'a-test-key' ? wrong(401, 'authentication_error', 'invalid x-api-key') : answer(req.method, url.pathname, url.searchParams, body)
    } catch (e) {
      out = wrong(500, 'api_error', String(e))
    }
    res.writeHead(out.status ?? 200, { 'content-type': 'application/json' }).end(JSON.stringify(out.body))
  })
}).listen(PORT, '0.0.0.0', () => console.log(`standing in for Anthropic at http://localhost:${PORT}`))
