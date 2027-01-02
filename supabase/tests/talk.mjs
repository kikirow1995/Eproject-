// What the tests of the AI have in common: people who have signed up, and a way for each to talk to it and to hear what it says.
import { execFileSync } from 'node:child_process'

const API = process.env.API ?? 'http://127.0.0.1:54321'
export const { ANON, SERVICE, DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', CARDS = 'http://127.0.0.1:5199', CLAUDE = 'http://127.0.0.1:5198' } = process.env
const run = Date.now().toString(36)
const mail = (x) => `${x}-${run}@example.com`
const PASS = 'a long password 1'
let ok = 0
const bad = []
export const is = (what, got, want = true) => (JSON.stringify(got) === JSON.stringify(want) ? ok++ : bad.push(`${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`))
export const sql = (q) => execFileSync('psql', [DB, '-qtAc', q], { encoding: 'utf8' }).trim()
export const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export const call = async (path, { token = ANON, key = ANON, method = 'GET', body, headers = {} } = {}) => {
  const r = await fetch(API + path, { method, headers: { apikey: key, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  let data = text
  try {
    data = JSON.parse(text)
  } catch {
    // it was only words
  }
  return { status: r.status, ok: r.ok, data, rows: Array.isArray(data) ? data.length : -1 }
}
export async function join(name, meta = {}) {
  const email = mail(name)
  const made = await call('/auth/v1/admin/users', { token: SERVICE, key: SERVICE, method: 'POST', body: { email, password: PASS, email_confirm: true, user_metadata: { name, agreed: 'true', ...meta } } })
  if (!made.ok) throw new Error(`${name}: ${JSON.stringify(made.data)}`)
  return as(email, made.data.id)
}
/** Somebody who works for the creator's company and has nothing but Certiphase, asked to join as they would be. */
export async function employee(boss, name) {
  const email = mail(name)
  const asked = await boss.fn('people', { do: 'invite', role: 'employee', email, name, link: true })
  if (!asked.ok) throw new Error(`${name}: ${JSON.stringify(asked.data)}`)
  const id = sql(`select id from profiles where email='${email}'`)
  await call(`/auth/v1/admin/users/${id}`, { token: SERVICE, key: SERVICE, method: 'PUT', body: { password: PASS, email_confirm: true } })
  return as(email, id)
}
async function as(email, id) {
  const { data } = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: PASS } })
  const token = data.access_token
  const rest = (path, method, body) => call(`/rest/v1/${path}`, { token, method, body, headers: { prefer: 'return=representation' } })
  const fn = (name, body) => call(`/functions/v1/${name}`, { token, method: 'POST', body, headers: { origin: 'http://localhost:5190' } })
  return { email, id, token, get: (path) => rest(path), add: (path, body) => rest(path, 'POST', body), save: (path, body) => call(`/rest/v1/${path}`, { token, method: 'POST', body, headers: { prefer: 'return=representation,resolution=merge-duplicates' } }), set: (path, body) => rest(path, 'PATCH', body), del: (path) => rest(path, 'DELETE'), rpc: (f, body = {}) => rest(`rpc/${f}`, 'POST', body), fn, ai: (body) => fn('chat', body) }
}
/** Say something and listen until it is over, or until `until` has been heard. */
export async function talk(who, body, until) {
  const stop = new AbortController()
  const r = await fetch(`${API}/functions/v1/chat`, { method: 'POST', signal: stop.signal, headers: { apikey: ANON, authorization: `Bearer ${who.token}`, 'content-type': 'application/json', origin: 'http://localhost:5190' }, body: JSON.stringify(body) })
  if (!/event-stream/.test(r.headers.get('content-type') ?? '')) return { status: r.status, error: (await r.json()).error, all: [] }
  const all = []
  let left = ''
  const dec = new TextDecoder()
  try {
    for await (const bit of r.body) {
      left += dec.decode(bit, { stream: true })
      const lines = left.split('\n\n')
      left = lines.pop()
      for (const l of lines) if (l.startsWith('data: ')) all.push(JSON.parse(l.slice(6)))
      if (until && all.some(until)) break
    }
  } catch (e) {
    if (e.name !== 'AbortError') throw e
  }
  stop.abort()
  const last = all.filter((x) => x.t !== 'beat').at(-1)
  return { status: r.status, cors: r.headers.get('access-control-allow-origin'), all, last, chat: all.find((x) => x.t === 'chat')?.chat.id, calls: all.find((x) => x.t === 'calls')?.calls, live: all.filter((x) => x.t === 'text').map((x) => x.d).join(''), said: all.filter((x) => x.t === 'said').map((x) => x.m) }
}
/** `knows`: how much that copy of the app can do, as it says itself. Nothing said is one from before jobs could be made. */
export const say = (words, more = {}) => ({ do: 'send', words, model: 'claude-opus-5-6', effort: 'medium', device: 'phone', files: [], knows: 2, ...more })
export const did = (chat, calls, more = {}) => ({ do: 'results', chat, results: calls.map((c) => ({ id: c.id, name: c.name, text: `Done: ${c.name}.`, did: `Did ${c.name}`, pics: [], wrong: false, ...more })) })
// a line kept open from last time can be shut by the other end just as it is used again
export const fromClaude = async (what) => (await fetch(`${CLAUDE}/${what}`).catch(() => fetch(`${CLAUDE}/${what}`))).json()
export const seen = () => fromClaude('seen')
export const kept = () => fromClaude('kept')
export const session = (chat) => sql(`select coalesce(session, '') from ai_chats where id='${chat}'`)
export const at = async (chat) => (await seen()).find((s) => s.id === session(chat))
/** The smallest thing that starts and ends as a photo does. */
export const PHOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]).toString('base64')
/** The creator, two engineers of their own and of another company, and a customer, none of whom pays for anything. */
export async function everybody() {
  const boss = await join('boss', { role: 'engineer', company: 'Boss Electrical' })
  sql(`select private.make_creator('${boss.email}')`)
  const [anna, carol, oz, ben] = await Promise.all([join('anna', { role: 'engineer', company: 'Anna Ltd' }), join('carol', { role: 'customer' }), join('oz'), join('ben')])
  sql(`update firms set free = true where owner_id = '${anna.id}'; update profiles set free = true where id = '${carol.id}'`)
  const firm = sql(`select firm_id from profiles where id='${anna.id}'`)
  const own = sql(`select firm_id from profiles where id='${boss.id}'`)
  sql(`update profiles set role='engineer', firm_id='${own}', status='active' where id='${oz.id}'; update profiles set role='engineer', firm_id='${firm}', status='active' where id='${ben.id}'`)
  sql(`delete from ai_people; update ai_settings set company = true, engineers = false, customers = false, fee = 20, rate = 0.8, staff = false, models = '{claude-opus-5-6,claude-sonnet-5-6,claude-haiku-5-5}', effort = 'high', turn_cents = 300, month_cents = 5000`)
  return { boss, anna, carol, oz, ben, firm, own, state: async (who) => (await who.ai({ do: 'state' })).data }
}
// where it breaks off, what was found up to there is still told
process.on('uncaughtException', (e) => {
  bad.push(`it broke off here: ${e.stack?.split('\n').slice(0, 2).join(' ')}`)
  tell()
  process.exit(1)
})
export function tell() {
  console.log(`${ok} right, ${bad.length} wrong`)
  for (const x of bad) console.log(' ✗', x)
  process.exitCode = bad.length ? 1 : 0
}
