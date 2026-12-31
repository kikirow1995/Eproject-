// The AI, played against the real account system running on this computer, with claude.mjs answering for Anthropic: who can use it, what
// it says and does, what it costs them, and what happens when somebody tries for more. See ACCOUNTS.md for how to start it all.
//   node supabase/tests/ai.mjs
import { execFileSync } from 'node:child_process'

const API = process.env.API ?? 'http://127.0.0.1:54321'
const { ANON, SERVICE, DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', CARDS = 'http://127.0.0.1:5199', CLAUDE = 'http://127.0.0.1:5198' } = process.env
const run = Date.now().toString(36)
const mail = (x) => `${x}-${run}@example.com`
const PASS = 'a long password 1'
let ok = 0
const bad = []
const is = (what, got, want = true) => (JSON.stringify(got) === JSON.stringify(want) ? ok++ : bad.push(`${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`))
const sql = (q) => execFileSync('psql', [DB, '-qtAc', q], { encoding: 'utf8' }).trim()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const call = async (path, { token = ANON, key = ANON, method = 'GET', body, headers = {} } = {}) => {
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
async function join(name, meta = {}) {
  const email = mail(name)
  const made = await call('/auth/v1/admin/users', { token: SERVICE, key: SERVICE, method: 'POST', body: { email, password: PASS, email_confirm: true, user_metadata: { name, agreed: 'true', ...meta } } })
  if (!made.ok) throw new Error(`${name}: ${JSON.stringify(made.data)}`)
  const { data } = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: PASS } })
  const token = data.access_token
  const rest = (path, method, body) => call(`/rest/v1/${path}`, { token, method, body, headers: { prefer: 'return=representation' } })
  const fn = (name, body) => call(`/functions/v1/${name}`, { token, method: 'POST', body, headers: { origin: 'http://localhost:5190' } })
  return { email, id: made.data.id, token, get: (path) => rest(path), add: (path, body) => rest(path, 'POST', body), set: (path, body) => rest(path, 'PATCH', body), del: (path) => rest(path, 'DELETE'), rpc: (f, body = {}) => rest(`rpc/${f}`, 'POST', body), fn, ai: (body) => fn('chat', body) }
}
/** Say something and listen until it is over, or until `until` has been heard. */
async function talk(who, body, until) {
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
const say = (words, more = {}) => ({ do: 'send', words, model: 'claude-opus-5-6', effort: 'medium', device: 'phone', files: [], ...more })
const did = (chat, calls, more = {}) => ({ do: 'results', chat, results: calls.map((c) => ({ id: c.id, name: c.name, text: `Done: ${c.name}.`, did: `Did ${c.name}`, pics: [], wrong: false, ...more })) })
// a line kept open from last time can be shut by the other end just as it is used again
const fromClaude = async (what) => (await fetch(`${CLAUDE}/${what}`).catch(() => fetch(`${CLAUDE}/${what}`))).json()
const seen = () => fromClaude('seen')
const kept = () => fromClaude('kept')
const session = (chat) => sql(`select coalesce(session, '') from ai_chats where id='${chat}'`)
const at = async (chat) => (await seen()).find((s) => s.id === session(chat))
/** The smallest thing that starts and ends as a photo does. */
const PHOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]).toString('base64')

const boss = await join('boss', { role: 'engineer', company: 'Boss Electrical' })
sql(`select private.make_creator('${boss.email}')`)
const [anna, carol] = await Promise.all([join('anna', { role: 'engineer', company: 'Anna Ltd' }), join('carol', { role: 'customer' })])
sql(`update firms set free = true where owner_id = '${anna.id}'; update profiles set free = true where id = '${carol.id}'`)
const firm = sql(`select firm_id from profiles where id='${anna.id}'`)
const own = sql(`select firm_id from profiles where id='${boss.id}'`)
const oz = await join('oz')
sql(`update profiles set role='engineer', firm_id='${own}', status='active' where id='${oz.id}'`)
const ben = await join('ben')
sql(`update profiles set role='engineer', firm_id='${firm}', status='active' where id='${ben.id}'`)
sql(`update ai_settings set company = true, engineers = false, customers = false, fee = 50, rate = 0.8, models = '{claude-opus-5-6,claude-sonnet-5-6,claude-haiku-5-5}', effort = 'high', turn_cents = 300, month_cents = 5000`)

// ── who it is for ──
const state = async (who) => (await who.ai({ do: 'state' })).data
is('the creator has it, with everything to choose from, and pays nothing', await state(boss).then((s) => [s.on, s.may, s.pays, s.models.length, s.efforts.at(-1), s.why]), [true, true, false, 4, 'max', null])
is('so does an engineer in the creator’s own company, with what the creator lets them have', await state(oz).then((s) => [s.on, s.may, s.pays, s.models.length, s.efforts.at(-1)]), [true, true, false, 3, 'high'])
is('nobody else does, until the creator says', [await state(anna), await state(carol)], [{ on: true, may: false }, { on: true, may: false }])
is('and they cannot get round that', [(await talk(anna, say('hello'))).error, (await anna.ai({ do: 'file', data: PHOTO })).data.error, (await talk(carol, say('hello'))).status], ['The AI has not been switched on for you.', 'The AI has not been switched on for you.', 403])
is('only the creator can say who, or see what is said', [(await anna.get('ai_settings?select=fee')).rows, (await anna.set('ai_settings?one=eq.true', { engineers: true })).rows, (await carol.set('ai_settings?one=eq.true', { customers: true })).rows, (await oz.get('ai_settings?select=fee')).rows], [0, 0, 0, 0])
is('somebody who is not signed in is nobody', (await call('/functions/v1/chat', { method: 'POST', body: { do: 'state' } })).status, 401)

// ── a word with it ──
const one = await talk(boss, say('Is a 32 A ring all right in the kitchen?', { app: 'They are signed in as the creator.' }))
is('what is said comes back as it is said, and then whole', [one.status, !!one.cors, one.said.map((m) => m.who), one.live === one.said[1].words, one.last.t, one.last.why], [200, true, ['you', 'ai'], true, 'end', 'done'])
is('the app’s own part of it goes with it, and is not shown to them', [(await at(one.chat)).said[0], one.said[0].words], [['<app>\nThey are signed in as the creator.\n</app>', 'Is a 32 A ring all right in the kitchen?'], 'Is a 32 A ring all right in the kitchen?'])
is('it is the model and the effort that were chosen', (await at(one.chat)).agent.model, { id: 'claude-opus-5-6', effort: 'medium' })
is('it cannot run away with the money', (await at(one.chat)).budget.max_list_cost.amount, '2000')
is('it is there on another of their devices', [(await boss.get(`ai_chats?id=eq.${one.chat}&select=title,status,pence`)).data, (await boss.get(`ai_said?chat_id=eq.${one.chat}&select=who&order=id`)).data.map((x) => x.who)], [[{ title: 'Is a 32 A ring all right in the kitchen?', status: 'idle', pence: 0 }], ['you', 'ai']])
is('and nobody else’s', [(await oz.get('ai_chats?select=id')).rows, (await oz.get('ai_said?select=id')).rows, (await oz.ai({ do: 'delete', id: one.chat })).status, (await talk(oz, say('hello', { chat: one.chat }))).status, (await talk(oz, { do: 'listen', chat: one.chat })).status], [0, 0, 404, 404, 404])
is('what it cost the creator’s company is put down, and nothing is charged', sql(`select cents || ' ' || pence::int from ai_credit where chat_id='${one.chat}'`), '2 0')
is('they can call it something else, and change nothing else', [(await boss.set(`ai_chats?id=eq.${one.chat}&select=id`, { title: 'The kitchen ring' })).ok, (await boss.set(`ai_chats?id=eq.${one.chat}&select=id`, { pence: 0 })).ok, (await boss.add('ai_said?select=id', { chat_id: one.chat, who: 'ai', words: 'x' })).ok, (await boss.get(`ai_chats?select=session`)).ok], [true, false, false, false])
const more = await talk(boss, say('And in the utility?', { chat: one.chat }))
is('it goes on in the same place', [more.chat, more.last.why, (await at(one.chat)).said.length, (await at(one.chat)).budget.max_list_cost.amount], [one.chat, 'done', 2, '2002'])
is('paid for once each', sql(`select string_agg(cents::text, ' ' order by id) from ai_credit where chat_id='${one.chat}'`), '2 2')

// ── another model takes over ──
const swap = await talk(boss, say('What were you told?', { chat: one.chat, model: 'claude-sonnet-5-6', effort: 'high' }))
const told = JSON.parse(swap.said[1].words)
is('it is told what has been said so far', [/Them: Is a 32 A ring all right in the kitchen\?/.test(told.words[0]), /You: You said/.test(told.words[0]), told.model, told.budget], [true, true, { id: 'claude-sonnet-5-6', effort: 'high' }, '2000'])
is('and what it was in before is not left at Anthropic', (await seen()).filter((s) => s.said?.flat().includes('Is a 32 A ring all right in the kitchen?')).length, 0)
is('what somebody may not have, they do not get', (await at((await talk(oz, say('hello', { model: 'claude-fable-5-2', effort: 'max' }))).chat)).agent.model, { id: 'claude-opus-5-6', effort: 'medium' })

// ── it has the app do things ──
const two = await talk(boss, say('two things, please'))
is('it asks the app, and waits', [two.last.t, two.calls.map((c) => c.name), two.last.device, sql(`select status from ai_chats where id='${two.chat}'`)], ['calls', ['read_job', 'find'], 'phone', 'asking'])
const again = await talk(boss, { do: 'listen', chat: two.chat, after: 0 })
is('opened again, it is still asking for the same', [again.last.t, again.calls.map((c) => c.id), again.said.map((m) => m.who)], ['calls', two.calls.map((c) => c.id), ['you']])
const half = await talk(boss, did(two.chat, two.calls.slice(0, 1)), (e) => e.t === 'said')
is('half of it done', half.said.map((m) => [m.who, m.words, m.more.name]), [['did', 'Did read_job', 'read_job']])
const rest = await talk(boss, { do: 'listen', chat: two.chat, after: 1e9 })
is('only the other half is asked for', rest.calls?.map((c) => c.name), ['find'])
const [done, twice] = await Promise.all([talk(boss, did(two.chat, two.calls)), wait(150).then(() => talk(boss, did(two.chat, two.calls)))])
is('done, it goes on from there', [done.last.t, done.last.why, /price list/.test(done.said.find((m) => m.who === 'ai')?.words)], ['end', 'done', true])
is('told twice, it is done once', [twice.last.t, (await at(two.chat)).told.length, sql(`select count(*) from ai_said where chat_id='${two.chat}' and who='did'`), sql(`select count(*) from ai_said where chat_id='${two.chat}' and who='ai'`)], ['end', 2, '2', '1'])
is('whoever is listening is told all of it, once', [done, twice].map((x) => ['did', 'ai'].map((who) => x.said.filter((m) => m.who === who).length)), [[2, 1], [2, 1]])
is('nothing is waiting any more', (await talk(boss, did(two.chat, two.calls))).last.why, 'done')
const pics = await talk(boss, say('two things'))
await talk(boss, did(pics.chat, pics.calls, { pics: [PHOTO], wrong: true, text: 'It could not be done.' }))
is('a picture and a refusal get there too', (await at(pics.chat)).told.map((t) => [t.pictures, t.wrong, t.words]), [[1, true, 'It could not be done.'], [1, true, 'It could not be done.']])

// ── it writes a lesson ──
const chart = await talk(boss, say('Write a lesson on the chart at a board'))
is('it sees which there are, and how one is written, before it writes one', chart.calls.map((c) => [c.name, c.input.do]), [['lesson', 'list'], ['lesson', 'rules'], ['lesson', 'rules']])
const lesson1 = await talk(boss, did(chart.chat, chart.calls))
is('it writes all of it down', lesson1.calls.map((c) => [c.name, c.input.do, c.input.slides.length > 5]), [['lesson', 'new', true]])
const lesson2 = await talk(boss, did(chart.chat, lesson1.calls, { wrong: true, text: 'Not kept yet. This is to be put right:\n- Slide 4: there is no Boiler spur in the Utility.' }))
const lesson3 = await talk(boss, did(chart.chat, lesson2.calls, { pics: [PHOTO, PHOTO] }))
const lesson4 = await talk(boss, did(chart.chat, lesson3.calls))
is('it puts right what it was told of, sees it, and sends it', [lesson2.calls.map((c) => [c.input.do, c.input.slides.length]), lesson3.calls.map((c) => c.input.do), (await at(chart.chat)).told.map((t) => [t.wrong, t.pictures]), lesson4.last.why], [[['change', 1]], ['send'], [[false, 0], [false, 0], [false, 0], [true, 0], [false, 2], [false, 0]], 'done'])

// ── it makes something for the library ──
const chair = await talk(boss, say('Make me a chair'))
is('it sees what there is, and asks how it is done, before it makes anything', chair.calls.map((c) => [c.name, c.input.do]), [['make', 'list'], ['make', 'rules']])
const first = await talk(boss, did(chair.chat, chair.calls))
is('it writes one down, all of it', first.calls.map((c) => [c.name, c.input.do, c.input.spec.parts.length > 5]), [['make', 'new', true]])
const better = await talk(boss, did(chair.chat, first.calls, { made: 'a-chair-1', pics: [PHOTO] }))
const ended = await talk(boss, did(chair.chat, better.calls, { made: '<img src=x>' }))
is('it sees what it made, puts it right, and says so', [(await at(chair.chat)).told.map((t) => t.pictures), better.calls.map((c) => c.input.do), ended.last.why], [[0, 0, 1, 0], ['change'], 'done'])
is('which one it was is kept with the line about it, for the chat to show, and nothing but which one', sql(`select string_agg(coalesce(more->>'made', '-'), ' ' order by id) from ai_said where chat_id='${chair.chat}' and who='did'`), '- - a-chair-1 -')

// ── a chat from before it could do something that it can do now ──
const tools = async (chat) => (await at(chat)).agent.tools.map((t) => t.name)
const all = await tools(one.chat)
await fromClaude(`older/${session(one.chat)}`)
is('one like that has only what it was begun with', [all.includes('make'), await tools(one.chat)], [true, all.slice(0, 1)])
is('gone on with, it has what there is now, and is the same chat', [(await talk(boss, say('And now?', { chat: one.chat, model: 'claude-sonnet-5-6', effort: 'high' }))).last.why, await tools(one.chat), (await at(one.chat)).said.length > 1], ['done', all, true])
await talk(boss, say('And again?', { chat: one.chat, model: 'claude-sonnet-5-6', effort: 'high' }))
is('that is done the once', (await at(one.chat)).given, 1)
const fresh = await talk(boss, say('hello'))
await talk(boss, say('hello again', { chat: fresh.chat }))
is('and one that was begun with all of it is left as it is', (await at(fresh.chat)).given, 0)

// ── stopping, and leaving ──
const long = talk(boss, say('go on for ever'))
await wait(900)
const [left] = (await boss.get(`ai_chats?status=eq.working&select=id,status`)).data
is('while it is at it, nothing else can be said', (await talk(boss, say('and another thing', { chat: left.id }))).status, 409)
is('stopped, it stops', [(await boss.ai({ do: 'stop', id: left.id })).status, (await long).last.why, (await boss.get(`ai_chats?id=eq.${left.id}&select=status`)).data[0].status], [200, 'stopped', 'idle'])
is('and can be talked to again', (await talk(boss, say('hello again', { chat: left.id }))).last.why, 'done')
const gone = await talk(boss, say('two things'))
is('stopped while it waits, it is told that it will not be done', [(await boss.ai({ do: 'stop', id: gone.chat })).status, (await at(gone.chat)).told.map((t) => t.wrong)], [200, [true, true]])
const away = await talk(boss, say('two things'))
sql(`update ai_chats set last_at = now() - interval '10 minutes' where id='${away.chat}'`)
is('walked away from, something else can be said', [(await talk(boss, say('never mind that', { chat: away.chat }))).last.why, (await at(away.chat)).told[0].wrong], ['done', true])

// ── when it does not go well ──
is('no credit at Anthropic: it says so', await talk(boss, say('no credit')).then((x) => [x.last.why, x.said.at(-1).who, /credit that this app has with Anthropic/.test(x.said.at(-1).words)]), ['billing', 'note', true])
is('a refusal is said too', await talk(boss, say('refuse')).then((x) => [x.last.why, x.said.at(-1).words]), ['refusal', 'Claude would not go on with that. Try asking for it another way.'])
const both = await talk(boss, say('refuse, but think about it first'), (e) => e.t === 'said')
const ends = await Promise.all([0, 0].map(() => talk(boss, { do: 'listen', chat: both.chat, after: 0 })))
is('two of their devices are both told how it ended, and it is put down once', [ends.map((x) => x.said.filter((m) => m.who === 'note').length), sql(`select count(*) from ai_said where chat_id='${both.chat}' and who='note'`)], [[1, 1], '1'])
is('nothing said is nothing sent', (await talk(boss, say('  '))).status, 400)

// ── pictures ──
const file = async (who, data = PHOTO) => (await who.ai({ do: 'file', data })).data
const [kitchen, hall] = [await file(boss), await file(boss)]
is('something that is not a picture is not taken', [(await file(boss, 'aGVsbG8=')).error, (await file(boss, '***')).error], ['That is not a picture.', 'That picture could not be read.'])
const shown = await talk(boss, say('', { files: [{ id: kitchen.id, name: 'IMG_1.jpg', label: 'Kitchen', note: 'Taken from the door', kind: 'photo', thumb: `data:image/jpeg;base64,${PHOTO}` }] }))
is('a picture goes under what it is of', [(await at(shown.chat)).said[0], (await at(shown.chat)).pictures], [['Photo 1: Kitchen. They say: "Taken from the door"', 'These are for you to look at.'], [kitchen.id]])
is('and is there to look at afterwards', shown.said[0].more.files.map((f) => [f.label, f.note, f.thumb.length > 20]), [['Kitchen', 'Taken from the door', true]])
is('the chat goes by what was sent', (await boss.get(`ai_chats?id=eq.${shown.chat}&select=title`)).data[0].title, 'Kitchen')
is('somebody else’s picture cannot be had by saying its number', (await talk(oz, say('look', { files: [{ id: kitchen.id, kind: 'photo' }] }))).status, 400)
await talk(boss, say('What were you told?', { chat: shown.chat, model: 'claude-haiku-5-5' }))
is('one that takes over is shown the pictures again', (await at(shown.chat)).pictures, [kitchen.id])
is('deleted, there is nothing left of any of it', [(await boss.ai({ do: 'delete', id: shown.chat })).status, (await kept()).includes(kitchen.id), (await kept()).includes(hall.id), (await boss.get(`ai_said?chat_id=eq.${shown.chat}&select=id`)).rows, sql(`select count(*) from ai_files where id='${kitchen.id}'`)], [200, false, true, 0, '0'])
is('what it cost stays put down', sql(`select count(*) from ai_credit where by_id='${boss.id}' and chat_id is null`) !== '0')
sql(`update ai_files set made_at = now() - interval '2 days' where id='${hall.id}'`)
await talk(boss, say('hello'))
await wait(600)
is('a picture that was never sent is cleared away', [(await kept()).includes(hall.id), sql(`select count(*) from ai_files where id='${hall.id}'`)], [false, '0'])

// ── others pay for it ──
is('the creator switches it on for engineers and customers', (await boss.set('ai_settings?one=eq.true', { engineers: true, customers: true })).rows, 1)
is('with no credit they can see it, and not use it', [await state(anna).then((s) => [s.may, s.pays, s.owner, s.pence, s.why]), (await talk(anna, say('hello'))).error, (await talk(carol, say('hello'))).status], [[true, true, true, 0, 'credit'], 'There is no AI credit left. Put some more in to carry on.', 402])
is('nobody can give themselves any', [(await anna.rpc('give_ai_credit', { firm, customer: null, pence: 1000, how: 'given' })).ok, (await anna.add('ai_credit?select=id', { firm_id: firm, what: 'given', pence: 1000 })).ok, (await carol.rpc('ai_allowed', { person: carol.id })).ok, (await carol.rpc('ai_settle', { chat: one.chat, its: '', total: 0, now_is: 'idle' })).ok], [false, false, false, false])
is('the creator can', [(await boss.rpc('give_ai_credit', { firm, customer: null, pence: 200, how: 'given', note: 'To try it' })).ok, (await boss.rpc('give_ai_credit', { firm: null, customer: carol.id, pence: 100, how: 'paid' })).ok, (await boss.rpc('give_ai_credit', { firm, customer: carol.id, pence: 100, how: 'paid' })).ok], [true, true, false])
is('all of a company’s engineers use the same', [await state(anna).then((s) => [s.pence, s.why]), await state(ben).then((s) => [s.pence, s.owner])], [[200, null], [200, false]])
const paid = await talk(anna, say('hello'))
is('they are charged what Anthropic charges, in pounds, with the fee on top', [paid.last.pence, sql(`select pence::real || ' ' || cents from ai_credit where chat_id='${paid.chat}'`), (await state(ben)).pence], [2.4, '-2.4 2', 197.6])
is('it cannot come to more than they have', (await at(paid.chat)).budget.max_list_cost.amount, '166')
is('what Anthropic charges is not theirs to know, nor what the fee is', [(await anna.get('ai_credit?select=pence,cents')).ok, (await anna.get('ai_chats?select=cents')).ok, (await anna.get('ai_credit?select=what,pence,said&order=id')).data], [false, false, [{ what: 'given', pence: 200, said: 'To try it' }, { what: 'used', pence: -2.4, said: '' }]])
is('nor what others have', [(await carol.get('ai_credit?select=pence')).data, (await anna.rpc('ai_money')).data], [[{ pence: 100 }], null])
const dear = await talk(carol, say('very dear'))
const spent = await talk(carol, did(dear.chat, dear.calls))
is('at the end of what they have, it stops where it is', [spent.last.why, spent.said.at(-1).who, (await state(carol)).why, (await talk(carol, say('carry on', { chat: dear.chat }))).status], ['budget', 'note', 'credit', 402])
is('more is put in, and it carries on', [(await boss.rpc('give_ai_credit', { firm: null, customer: carol.id, pence: 7000, how: 'paid' })).ok, (await talk(carol, say('carry on', { chat: dear.chat }))).last.why], [true, 'done'])
sql(`update ai_settings set month_cents = 1`)
is('there is a most for a month too', [(await state(anna)).why, (await talk(anna, say('hello'))).error], ['month', 'You have used the AI as much as you can this month.'])
is('the creator’s own is not counted by it', (await state(boss)).why, null)
sql(`update ai_settings set month_cents = 5000`)
const money = (await boss.rpc('ai_money')).data
is('the creator sees who has used what, and what each has left', [[money.month.find((x) => x.firm === 'Anna Ltd' && x.pence === 2.4)].map((x) => [x?.name, x?.role, x?.cents, x?.boards]), [money.purses.find((x) => x.firm === firm)].map((x) => [x?.name, x?.pence, x?.paid])], [[['anna', 'engineer', 2, 0]], [['Anna Ltd', 197.6, 0]]])

// ── credit by card ──
const buy = (who, pounds) => who.fn('billing', { do: 'ai-credit', pounds })
is('only whoever pays for the company can', [(await buy(ben, 20)).data.error, (await buy(oz, 20)).data.error, (await buy(boss, 20)).ok], ['Whoever set up your company’s account puts in the credit for the AI.', 'There is nothing for you to pay for the AI.', false])
is('and not any amount', [(await buy(anna, 2)).status, (await buy(anna, 20.5)).status, (await buy(anna, 5000)).status], [400, 400, 400])
const card = async (path) => (await fetch(CARDS + path)).json()
const page = new URL((await buy(anna, 20)).data.url).pathname
await card(`${page}?quiet`)
is('paid for, it is there', [(await state(anna)).pence, sql(`select what || ' ' || pence::int from ai_credit where firm_id='${firm}' and stripe is not null`)], [2197.6, 'bought 2000'])
await buy(anna)
is('heard of twice, it is put in once', (await state(anna)).pence, 2197.6)
const lost = new URL((await buy(anna, 10)).data.url).pathname
await card(`${lost}?quiet&silent`)
is('where the card company’s message never came, looking finds it', [(await state(anna)).pence, (await buy(anna)).data.done, (await state(anna)).pence], [2197.6, true, 3197.6])

// ── and nothing is left lying about ──
const old = await talk(oz, say('two things'))
sql(`update ai_chats set last_at = now() - interval '1 hour' where id='${old.chat}'`)
await talk(boss, say('hello'))
await wait(2500)
is('one that nobody came back to is put away', sql(`select status || ' ' || held_cents from ai_chats where id='${old.chat}'`), 'idle 0')
sql(`update ai_chats set last_at = now() - interval '61 days' where id='${old.chat}'`)
const was = session(old.chat)
await talk(boss, say('hello'))
await wait(900)
is('and after two months there is none of it at Anthropic, but it can still be gone on with', [(await seen()).some((s) => s.id === was), session(old.chat), (await talk(oz, say('What were you told?', { chat: old.chat }))).last.why], [false, '', 'done'])
sql(`update ai_settings set engineers = false, customers = false`)
is('switched off again, it is off', [(await state(anna)).may, (await state(carol)).may, (await state(oz)).may], [false, false, true])

console.log(`${ok} right, ${bad.length} wrong`)
for (const x of bad) console.log(' ✗', x)
process.exitCode = bad.length ? 1 : 0
