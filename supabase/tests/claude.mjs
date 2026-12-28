// Stands in for Anthropic while the account system is tried out on a computer: it answers in the same shapes, "reads" every photo as
// the same made-up board, and costs nothing. Run it beside cards.mjs, with ANTHROPIC_API in supabase/functions/.env set to where it is.
//   node supabase/tests/claude.mjs
// What is said along with the photos decides how it goes: "wrong first", "no board", "nothing put down", "no credit", "refuse", "for ever".
import { createServer } from 'node:http'
import { boardSaid } from '../../src/tour/aBoard.ts'

const PORT = Number(process.env.PORT ?? 5198)
/** How long it takes over a reading. */
const PACE = Number(process.env.PACE ?? 2500)
const sessions = new Map()
const agents = []
const places = []
let n = 0
const id = (kind) => `${kind}_${String(++n).padStart(6, '0')}`
const now = () => new Date().toISOString()
const wrong = (status, type, message) => ({ status, body: { type: 'error', error: { type, message } } })

const add = (s, type, more = {}) => {
  s.events.push({ id: id('sevt'), type, processed_at: now(), ...more })
  if (type === 'session.status_running') s.status = 'running'
  if (type === 'session.status_idle') s.status = 'idle'
}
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

const shown = (s) => ({ id: s.id, type: 'session', status: s.status, title: s.title, created_at: s.made, environment_id: s.place, budget: s.budget ?? null, usage: { list_cost: { amount: String(s.cents), currency: 'USD' }, active_seconds: 9 } })
const page = (data) => ({ data, next_page: null })

function answer(method, path, q, body) {
  let m
  if (method === 'GET' && path === '/seen') return { body: [...sessions.values()].map((s) => ({ ...shown(s), words: s.words, pictures: s.pictures, told: s.told, agent: s.agent })) }
  if (method === 'GET' && (m = /^\/v1\/models\/([\w.-]+)$/.exec(path))) return m[1].startsWith('claude-opus') ? { body: { id: m[1], type: 'model', display_name: m[1], created_at: now() } } : wrong(404, 'not_found_error', 'no such model')
  for (const [name, of, kind] of [['agents', agents, 'agent'], ['environments', places, 'env']]) {
    if (path === `/v1/${name}` && method === 'GET') return { body: page(of) }
    if (path === `/v1/${name}` && method === 'POST') {
      const x = { id: id(kind), type: kind === 'env' ? 'environment' : 'agent', version: 1, archived_at: null, created_at: now(), updated_at: now(), ...body }
      of.push(x)
      return { body: x }
    }
    const one = of.find((x) => path === `/v1/${name}/${x.id}`)
    if (one && method === 'GET') return { body: one }
    if (one && method === 'POST') return { body: Object.assign(one, body, { version: one.version + 1 }) }
  }
  if (path === '/v1/sessions' && method === 'POST') {
    if (!body.agent || !body.environment_id) return wrong(400, 'invalid_request_error', 'agent and environment_id are needed')
    const content = body.initial_events?.[0]?.content ?? []
    const s = { id: id('sesn'), title: body.title, agent: body.agent, place: body.environment_id, budget: body.budget, made: now(), status: 'idle', cents: 0, goes: 0, events: [], told: [], words: wordsIn(body.initial_events ?? []) }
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
      return { body: page(s.events.filter((e) => !types.length || types.includes(e.type))) }
    }
    if (m[2] && method === 'POST') return take(s, body.events) ?? { body: { data: s.events.slice(-body.events.length) } }
    if (method === 'GET') return { body: shown(s) }
    if (method === 'DELETE') {
      if (s.status === 'running') return wrong(400, 'invalid_request_error', 'a session that is running cannot be deleted')
      sessions.delete(s.id)
      return { body: { id: s.id, type: 'session_deleted' } }
    }
  }
  return wrong(404, 'not_found_error', `${method} ${path}`)
}

createServer((req, res) => {
  const got = []
  req.on('data', (d) => got.push(d))
  req.on('end', () => {
    const url = new URL(req.url, 'http://x')
    const key = req.headers['x-api-key'] ?? req.headers.authorization?.replace(/^Bearer /, '')
    let out
    try {
      out = url.pathname !== '/seen' && key !== 'a-test-key' ? wrong(401, 'authentication_error', 'invalid x-api-key') : answer(req.method, url.pathname, url.searchParams, got.length ? JSON.parse(Buffer.concat(got).toString()) : undefined)
    } catch (e) {
      out = wrong(500, 'api_error', String(e))
    }
    res.writeHead(out.status ?? 200, { 'content-type': 'application/json' }).end(JSON.stringify(out.body))
  })
}).listen(PORT, '0.0.0.0', () => console.log(`standing in for Anthropic at http://localhost:${PORT}`))
