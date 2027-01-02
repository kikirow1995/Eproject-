// The Certiphase section, played against the real account system running on this computer: what the creator
// and the employees can each see and do, and what happens when anybody tries for more. ACCOUNTS.md says how to
// start it. The card company is not needed for this one.
//   ANON=… SERVICE=… node supabase/tests/certiphase.mjs
import { execFileSync } from 'node:child_process'
import { randomUUID as id } from 'node:crypto'

const API = process.env.API ?? 'http://127.0.0.1:54321'
const { ANON, SERVICE, DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' } = process.env
const run = Date.now().toString(36)
const mail = (x) => `${x}-${run}@example.com`
let ok = 0
const bad = []
const is = (what, got, want = true) => (JSON.stringify(got) === JSON.stringify(want) ? ok++ : bad.push(`${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`))

const call = async (path, { token = ANON, key = ANON, method = 'GET', body, headers = {} } = {}) => {
  const r = await fetch(API + path, { method, headers: { apikey: key, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) })
  const text = await r.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }
  return { status: r.status, ok: r.ok, data, rows: Array.isArray(data) ? data.length : -1 }
}
const sql = (q) => execFileSync('psql', [DB, '-qtAc', q], { encoding: 'utf8' }).trim()
// what these hold of prices, and of what is only the creator's, comes with cp_pull to whoever may know it, and never as the answer to a change. So what is wanted back is asked for by name
const OPEN = { cp_settings: 'id,job_next', cp_bills: 'id,state,file_id,pages', cp_materials: 'id,name', cp_pay: 'id,hour_pence,shown', cp_rates: 'id,staff_id,from_on,hour_pence', cp_money: 'id,basis,quote_pence,rate_pence,markup,vat_rate,invoice_number,invoice_pence,vat_pence,invoiced_on,paid_on,po_number,due_on,invoice_words,reverse_rate,reminded_on,papers,billed_by' }
const named = (path) => (!OPEN[path.split('?')[0]] || /[?&]select=/.test(path) ? path : `${path}${path.includes('?') ? '&' : '?'}select=${OPEN[path.split('?')[0]]}`)
/** What the app is told that there is a place for. */
const PLACES = ['record_only', 'scenes', 'invoices', 'own_tasks', 'ranks', 'quotes', 'numbers']
const PASS = 'a long password 1'

async function join(name, meta = {}) {
  const email = mail(name)
  const made = await call('/auth/v1/admin/users', { token: SERVICE, key: SERVICE, method: 'POST', body: { email, password: PASS, email_confirm: true, user_metadata: { name, agreed: 'true', ...meta } } })
  if (!made.ok) throw new Error(`${name}: ${JSON.stringify(made.data)}`)
  return as(email, made.data.id)
}
async function as(email, uid) {
  const { data } = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: PASS } })
  const token = data.access_token
  const rest = (path, method, body) => call(`/rest/v1/${named(path)}`, { token, method, body, headers: { prefer: 'return=representation' } })
  return {
    email, id: uid ?? data.user?.id, token, signedIn: !!token,
    get: (path) => rest(path),
    add: (path, body) => rest(path, 'POST', body),
    set: (path, body) => rest(path, 'PATCH', body),
    del: (path) => rest(path, 'DELETE'),
    rpc: (fn, body = {}) => rest(`rpc/${fn}`, 'POST', body),
    fn: (name, body) => call(`/functions/v1/${name}`, { token, method: 'POST', body, headers: { origin: 'http://localhost:5190' } }),
    put: (path, type = 'image/png') => call(`/storage/v1/object/certiphase/${path}`, { token, method: 'POST', body: 'picture', headers: { 'content-type': type } }),
    // the way the app does it. It answers with what it took away: nothing, for somebody who may not
    async drop(path) {
      const r = await call('/storage/v1/object/certiphase', { token, method: 'DELETE', body: { prefixes: [path] } })
      return { ...r, ok: r.ok && r.rows === 1 }
    },
    file: (path) => call(`/storage/v1/object/authenticated/certiphase/${path}`, { token }),
    async told(kind) {
      return (await rest(`cp_alerts?kind=eq.${kind}&select=title,text,page&order=at.desc`)).data
    },
    async stand() {
      return (await rest('rpc/standing', 'POST', {})).data
    },
  }
}
const at = (day, time) => new Date(`${day}T${time}:00Z`).toISOString()
const ago = (h) => new Date(Date.now() - h * 3600000).toISOString()
const today = (n = 0) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)

// what the last run left behind, which some of the counts below would take for their own
sql('delete from cp_quotes; delete from cp_links; delete from cp_todos; delete from cp_handovers; delete from cp_bonuses; delete from cp_posts; delete from cp_kit; delete from cp_reviews; delete from cp_awards; delete from cp_leave; delete from cp_times; delete from cp_certs; delete from cp_jobs; delete from cp_files; delete from cp_clients; delete from cp_visits; update cp_staff set above = null where above is not null')

// nor is a creator out of another of these files told of what goes on in this one, as though there were two; nor are there two of anybody else, by name
sql('set session_replication_role = replica; update cp_staff set active = false')

// ── the creator adds people ──
const boss = await join('boss', { role: 'engineer', company: 'Certiphase Electrical' })
const outsider = await join('outsider', { role: 'engineer', company: 'Somebody Else Ltd' })
const customer = await join('customer', { role: 'customer' })
is('the creator is made from the database page', /is now the creator/.test(sql(`select private.make_creator('${boss.email}')`)))
is('and is on the staff at once', (await boss.get(`cp_staff?id=eq.${boss.id}&select=boss,active`)).data, [{ boss: true, active: true }])
is('with the whole of this year’s holiday', (await boss.get(`cp_people?id=eq.${boss.id}&select=started_on`)).data, [{ started_on: null }])
is('and is let in', (await boss.stand()).team)
is('nobody else is', [(await outsider.stand()).team, (await customer.stand()).team], [false, false])
is('an engineer cannot add an employee', (await outsider.fn('people', { do: 'invite', role: 'employee', email: mail('x') })).status, 403)
is('nor a customer', (await customer.fn('people', { do: 'invite', role: 'employee', email: mail('x') })).status, 403)
is('nobody can sign themselves up as one', (await (await join('sneak', { role: 'employee' })).stand()).role, 'customer')

const sent = await boss.fn('people', { do: 'invite', role: 'employee', email: mail('sam'), name: 'Sam Carter', link: true })
is('the creator adds somebody, and gets a link to send them', [sent.ok, sent.data.kind, /#join=[\w-]{32}$/.test(sent.data.link ?? ''), !!sent.data.id], [true, 'join', true, true])
const samId = sent.data.id
is('they are on the staff before they have opened it', (await boss.get(`cp_staff?id=eq.${samId}&select=name,boss,active`)).data, [{ name: 'Sam Carter', boss: false, active: true }])
is('with terms and a rate to fill in', [(await boss.get(`cp_people?id=eq.${samId}&select=email,leave_days`)).data, (await boss.get(`cp_pay?id=eq.${samId}&select=hour_pence,shown`)).data], [[{ email: mail('sam'), leave_days: 28 }], [{ hour_pence: 0, shown: false }]])
const code = /#join=(.*)$/.exec(sent.data.link)[1]
const whose = await call('/functions/v1/join', { method: 'POST', body: { code }, headers: { origin: 'http://localhost:5190' } })
is('the link knows it is for the team', [whose.data.name, whose.data.team], ['Sam Carter', true])
const pass = await call('/functions/v1/join', { method: 'POST', body: { code, go: true }, headers: { origin: 'http://localhost:5190' } })
const inNow = await call('/auth/v1/verify', { method: 'POST', body: { type: pass.data.type, token_hash: pass.data.token_hash } })
is('and lets them in', !!inNow.data.access_token)
await call('/auth/v1/user', { token: inNow.data.access_token, method: 'PUT', body: { password: PASS } })
await call('/rest/v1/rpc/agree', { token: inNow.data.access_token, method: 'POST', body: {} })
const sam = await as(mail('sam'), samId)
is('they are an employee, and in', [(await sam.stand()).role, (await sam.stand()).team, (await sam.stand()).firm, (await sam.stand()).may], ['employee', true, null, false])
is('asked again, once they are in, says so', (await boss.fn('people', { do: 'invite', role: 'employee', email: mail('sam') })).data.error, 'This person is already an employee.')
is('an address with another account is refused', [(await boss.fn('people', { do: 'invite', role: 'employee', email: customer.email })).status, (await boss.fn('people', { do: 'invite', role: 'employee', email: outsider.email })).status], [400, 400])
const jo = await (async () => {
  const r = await boss.fn('people', { do: 'invite', role: 'employee', email: mail('jo'), name: 'Jo Bright', link: true })
  await call(`/auth/v1/admin/users/${r.data.id}`, { token: SERVICE, key: SERVICE, method: 'PUT', body: { password: PASS, email_confirm: true } })
  sql(`update profiles set agreed_at = now() where id = '${r.data.id}'`)
  return as(mail('jo'), r.data.id)
})()

// ── training: whoever works here has the lessons that the creator has approved, and nobody outside has any ──
{
  const data = { title: 'Isolate one circuit', about: 'x', sort: 'safety', level: 1, build: 'home', slides: Array.from({ length: 6 }, (_, i) => ({ title: `Slide ${i}`, words: 'Do this.', look: { view: 'plan' } })) }
  is('an employee cannot approve one', (await sam.rpc('use_lessons', { items: [{ ready: 'for-them', data }], yes: true })).ok, false)
  is('the creator does', (await boss.rpc('use_lessons', { items: [{ ready: 'for-them', data }], yes: true })).ok)
  const has = await sam.get('lessons?ready=eq.for-them&select=id,state')
  is('an employee has it', has.data.map((x) => x.state), ['used'])
  const lesson = has.data[0]?.id
  is('and completes it, which is for them and the creator to know', [(await sam.add('lessons_done', { lesson, v: 1 })).ok, (await sam.get('lessons_done?select=v')).rows, (await boss.get(`lessons_done?lesson=eq.${lesson}&select=who`)).data, (await jo.get('lessons_done?select=v')).rows], [true, 1, [{ who: sam.id }], 0])
  is('not for anybody else', (await jo.add('lessons_done', { lesson, v: 1, who: sam.id })).ok, false)
  is('nobody outside has it, or can say that they have completed it', [(await outsider.get('lessons?select=id')).rows, (await customer.get('lessons?select=id')).rows, (await outsider.add('lessons_done', { lesson, v: 1 })).ok, (await customer.add('lessons_done', { lesson, v: 1 })).ok], [0, 0, false, false])
  is('undone, they have it no more', [(await boss.rpc('undo_lessons', { items: [lesson] })).ok, (await sam.get('lessons?ready=eq.for-them&select=id')).rows], [true, 0])
}

// ── nobody else gets anywhere near it ──
const tables = ['settings', 'staff', 'people', 'pay', 'clients', 'jobs', 'money', 'payments', 'charges', 'tasks', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'links', 'leave', 'bonuses', 'targets', 'counts', 'answers', 'ticks', 'awards', 'reviews', 'todos', 'dones', 'passes', 'posts', 'seen', 'quals', 'kit', 'handovers', 'costs', 'alerts', 'log', 'rates', 'client_notes', 'withheld', 'scenes', 'quotes']
for (const t of tables) {
  is(`signed out: nothing in ${t}`, (await call(`/rest/v1/cp_${t}?select=*`)).ok, false)
  is(`an outsider: nothing in ${t}`, [(await outsider.get(`cp_${t}?select=id`)).rows, (await customer.get(`cp_${t}?select=id`)).rows], [0, 0])
}
is('nor can they fetch it all', [(await outsider.rpc('cp_pull')).status, (await customer.rpc('cp_pull')).status], [403, 403])
is('nor how anybody has done', [(await outsider.rpc('cp_measures', { from_on: today(-30), to_on: today() })).rows, (await outsider.rpc('cp_away', { from_on: today(-30), to_on: today() })).rows], [0, 0])
is('nor put anything in', [(await outsider.add('cp_jobs', { title: 'x' })).ok, (await customer.add('cp_times', { staff_id: customer.id, starts: ago(1) })).ok, (await outsider.add('cp_staff', { id: outsider.id })).ok], [false, false, false])
is('nor put themselves on the staff', (await customer.add('cp_staff', { id: customer.id })).ok, false)
is('an employee sees nothing of the rest of the app', [(await sam.get('jobs?select=id')).rows, (await sam.get('firms?select=id')).rows, (await sam.get('profiles?select=id')).rows, (await sam.get('copies?select=id')).rows, (await sam.rpc('contacts')).rows], [0, 0, 1, 0, 0])
is('and is not somebody a job can be sent to', (await boss.rpc('contacts')).data.filter((x) => x.email === sam.email).length, 0)
is('an employee cannot start paying for something', (await sam.fn('billing', { do: 'start' })).ok, false)
is('or invite customers', (await sam.fn('billing', { do: 'invite-customer', email: mail('z') })).status, 403)
is('or engineers', (await sam.fn('billing', { do: 'add-engineer', email: mail('z') })).status, 403)
is('or anybody', (await sam.fn('people', { do: 'invite', role: 'employee', email: mail('z') })).status, 403)

// ── job numbers ──
const yy = String(new Date().getFullYear() % 100).padStart(2, '0')
is('the creator chooses how they look', (await boss.set('cp_settings?only_row=eq.true', { job_prefix: `T${run.slice(-4)}-`, job_digits: 3, job_next: 7 })).data[0].job_next, 7)
const client = (await boss.add('cp_clients', { name: 'Mrs Patel', phone: '07700 900123', address: '4 Elm Road', postcode: 'LS1 4AB' })).data[0]
const j1 = (await boss.add('cp_jobs', { title: 'New consumer unit', client_id: client.id, kind: 'Consumer unit', due_on: today(3) })).data[0]
is('a job is given the next number', j1.number, `T${run.slice(-4)}-${yy}-007`)
const many = await Promise.all(Array.from({ length: 6 }, (_, i) => boss.add('cp_jobs', { title: `At once ${i}` })))
is('six asked for at the same moment are all different', new Set(many.map((x) => x.data[0]?.number)).size, 6)
is('and follow on', many.map((x) => x.data[0].number).sort().pop(), `T${run.slice(-4)}-${yy}-013`)
is('one typed by hand is kept', (await boss.add('cp_jobs', { number: `OLD-${run}`, title: 'From before' })).data[0].number, `OLD-${run}`)
is('and cannot be used twice', (await boss.add('cp_jobs', { number: `old-${run}` })).status, 409)
is('several in one go are numbered in order', (await boss.add('cp_jobs', [{ title: 'a' }, { title: 'b' }])).data.map((x) => x.number.slice(-3)), ['014', '015'])
await boss.set('cp_settings?only_row=eq.true', { job_next: 14 })
is('a number that is taken is stepped over', (await boss.add('cp_jobs', { title: 'c' })).data[0].number.slice(-3), '016')
sql(`update cp_settings set job_counted = job_counted - 1`)
is('and it starts again in the new year', (await boss.add('cp_jobs', { title: 'd' })).data[0].number.slice(-3), '001')
is('an employee cannot make a job', (await sam.add('cp_jobs', { title: 'mine' })).ok, false)
is('or change the numbers', (await sam.set('cp_settings?only_row=eq.true', { job_next: 1 })).rows, 0)
is('but can see how things are done', (await sam.get('cp_settings?select=job_digits')).data, [{ job_digits: 3 }])

// ── the calendar ──
{
  const j = (await boss.add('cp_jobs', { title: 'Told once', staff: [sam.id] })).data[0]
  is('put on a job by name, they are told', (await sam.told('job')).map((x) => x.title), [`You have been assigned to ${j.number}`])
  const v = (await boss.add('cp_visits', { job_id: j.id, starts: at(today(1), '08:00'), ends: at(today(1), '09:00'), staff: [sam.id] })).data[0]
  is('and booked in for it straight after, only of that', [(await sam.told('job')).length, (await sam.told('booked')).map((x) => x.title)], [0, [`${j.number} Told once`]])
  await boss.del(`cp_visits?id=eq.${v.id}`)
  await boss.del(`cp_jobs?id=eq.${j.id}`)
  sql('delete from cp_alerts')
}
is('no jobs until they are put on one', [(await sam.get('cp_jobs?select=id')).rows, (await sam.get('cp_clients?select=id')).rows], [0, 0])
const v1 = (await boss.add('cp_visits', { job_id: j1.id, starts: at(today(1), '08:00'), ends: at(today(1), '12:00'), staff: [sam.id] })).data[0]
is('booked in, the job is theirs', (await sam.get('cp_jobs?select=number,status')).data, [{ number: j1.number, status: 'booked' }])
is('with who it is for', (await sam.get('cp_clients?select=name,phone')).data, [{ name: 'Mrs Patel', phone: '07700 900123' }])
is('and they are told', (await sam.told('booked')).map((x) => x.title), [`${j1.number} New consumer unit`])
is('nobody else sees it', [(await jo.get('cp_visits?select=id')).rows, (await jo.get('cp_jobs?select=id')).rows, (await jo.get('cp_clients?select=id')).rows], [0, 0, 0])
is('they cannot move what the creator booked', (await sam.set(`cp_visits?id=eq.${v1.id}`, { starts: at(today(2), '08:00') })).rows, 0)
is('or take it out', (await sam.del(`cp_visits?id=eq.${v1.id}`)).rows, 0)
await boss.set(`cp_visits?id=eq.${v1.id}`, { starts: at(today(1), '09:00'), ends: at(today(1), '13:00') })
await boss.set(`cp_visits?id=eq.${v1.id}`, { starts: at(today(1), '10:00'), ends: at(today(1), '14:00') })
is('moved about, they are told once, as it stands', (await sam.told('booked')).map((x) => /rescheduled/.test(x.title)), [true])
is('and so is the job’s own history', (await sam.get(`cp_log?job_id=eq.${j1.id}&what=in.(booked,moved)&select=detail`)).rows, 1)
await boss.set(`cp_visits?id=eq.${v1.id}`, { staff: [sam.id, jo.id] })
is('a second pair of hands', [(await jo.get('cp_visits?select=id')).rows, (await jo.get('cp_jobs?select=id')).rows], [1, 1])
const own = await sam.add('cp_visits', { title: 'Dentist', starts: at(today(2), '15:00'), ends: at(today(2), '16:00'), staff: [jo.id, sam.id], kind: 'meeting' })
is('something of their own goes in their own calendar and no other', [own.ok, own.data[0]?.staff, own.data[0]?.kind], [true, [sam.id], 'own'])
is('where the creator sees it too', (await boss.get(`cp_visits?id=eq.${own.data[0].id}&select=title`)).data, [{ title: 'Dentist' }])
is('and can change it', (await boss.set(`cp_visits?id=eq.${own.data[0].id}`, { notes: 'ok' })).rows, 1)
is('they can take theirs out again', (await sam.del(`cp_visits?id=eq.${own.data[0].id}`)).rows, 1)
is('not on a job that is not theirs', (await sam.add('cp_visits', { job_id: many[0].data[0].id, starts: at(today(2), '15:00'), ends: at(today(2), '16:00'), staff: [sam.id] })).ok, false)
const mine = (await boss.add('cp_visits', { kind: 'other', title: 'Bank', starts: at(today(2), '09:00'), ends: at(today(2), '10:00'), staff: [boss.id] })).data[0]
is('the creator’s own calendar is their own', (await sam.get(`cp_visits?id=eq.${mine.id}`)).rows, 0)

// ── doing the job ──
is('they cannot change what a job is', (await sam.set(`cp_jobs?id=eq.${j1.id}`, { title: 'Hacked', staff: [sam.id], due_on: today(90) })).data[0]?.title, 'New consumer unit')
is('or close it', (await sam.set(`cp_jobs?id=eq.${j1.id}`, { status: 'closed' })).ok, false)
is('or anything about one that is not theirs', (await sam.set(`cp_jobs?id=eq.${many[1].data[0].id}`, { status: 'finished' })).rows, 0)
const t1 = (await sam.add('cp_times', { staff_id: sam.id, job_id: j1.id, starts: ago(5) })).data[0]
is('clocked on, the job is under way', (await boss.get(`cp_jobs?id=eq.${j1.id}&select=status`)).data[0].status, 'going')
is('and only once at a time', (await sam.add('cp_times', { staff_id: sam.id, starts: ago(1) })).status, 409)
is('not for somebody else', (await sam.add('cp_times', { staff_id: jo.id, starts: ago(1) })).ok, false)
is('not in time to come', (await sam.add('cp_times', { staff_id: sam.id, starts: at(today(2), '08:00'), ends: at(today(2), '10:00') })).ok, false)
is('nor more than a day of it', (await sam.add('cp_times', { staff_id: sam.id, starts: ago(60), ends: ago(20) })).ok, false)
await sam.set(`cp_times?id=eq.${t1.id}`, { ends: ago(1), break_mins: 30, outcome: 'unfinished', note: 'Waiting on a part' })
is('not finished, and nobody booked to go back: somebody has to be', (await boss.get(`cp_jobs?id=eq.${j1.id}&select=status,returns`)).data[0], { status: 'going', returns: 0 })
is('(there was more of it in the calendar, so it is only under way)', (await boss.told('unfinished')).length, 0)
await boss.del(`cp_visits?id=eq.${v1.id}`)
await sam.set(`cp_jobs?id=eq.${j1.id}`, { status: 'unfinished' })
is('with nothing more in the calendar it needs another visit', (await boss.get(`cp_jobs?id=eq.${j1.id}&select=status,returns`)).data[0], { status: 'unfinished', returns: 1 })
is('and the creator is told', (await boss.told('unfinished'))[0]?.title, `${j1.number} needs a return visit`)
{
  // left before the visit was due to end: what is left of today is not another visit
  const j = (await boss.add('cp_jobs', { title: 'Left early' })).data[0]
  const v = (await boss.add('cp_visits', { job_id: j.id, starts: at(today(), '00:00'), ends: at(today(), '23:59'), staff: [jo.id] })).data[0]
  await jo.add('cp_times', { staff_id: jo.id, job_id: j.id, starts: ago(0.02), ends: ago(0.01), outcome: 'unfinished', note: 'Part needed' })
  is('left before the end of the visit, it needs another', [(await boss.get(`cp_jobs?id=eq.${j.id}&select=status`)).data[0].status, (await boss.told('unfinished'))[0]?.title], ['unfinished', `${j.number} needs a return visit`])
  await boss.del(`cp_visits?id=eq.${v.id}`)
  sql(`delete from cp_times where job_id = '${j.id}'`)
  await boss.del(`cp_jobs?id=eq.${j.id}`)
}
await sam.set(`cp_jobs?id=eq.${j1.id}`, { status: 'finished' })
is('said by mistake and put right, nobody had to go back', (await boss.get(`cp_jobs?id=eq.${j1.id}&select=status,returns,finished_by`)).data[0], { status: 'finished', returns: 0, finished_by: sam.id })
await sam.set(`cp_jobs?id=eq.${j1.id}`, { status: 'unfinished' })
const v2 = (await boss.add('cp_visits', { job_id: j1.id, starts: at(today(3), '08:00'), ends: at(today(3), '12:00'), staff: [sam.id] })).data[0]
is('booked to go back', (await boss.get(`cp_jobs?id=eq.${j1.id}&select=status`)).data[0].status, 'booked')
await boss.del(`cp_visits?id=eq.${v2.id}`)
is('and not after all', (await boss.get(`cp_jobs?id=eq.${j1.id}&select=status,returns`)).data[0], { status: 'unfinished', returns: 1 })
// that was yesterday, so this is somebody going back
sql(`set session_replication_role = replica; update cp_log set created_at = now() - interval '1 day' where job_id = '${j1.id}' and detail = 'unfinished'`)
const t2 = (await sam.add('cp_times', { staff_id: sam.id, job_id: j1.id, starts: ago(0.9), ends: ago(0.2), outcome: 'finished' })).data[0]
is('finished from the timesheet', [(await boss.get(`cp_jobs?id=eq.${j1.id}&select=status,finished_by`)).data[0], (await boss.told('finished'))[0]?.title], [{ status: 'finished', finished_by: sam.id }, `${j1.number} completed by Sam`])
is('at the time they said', Math.abs(Date.parse((await boss.get(`cp_jobs?id=eq.${j1.id}&select=finished_at`)).data[0].finished_at) - Date.parse(t2.ends)) < 1000)
{
  // what they say as they finish comes in the same message, and only once
  const j = (await boss.add('cp_jobs', { title: 'Told once', staff: [sam.id] })).data[0]
  await sam.add('cp_notes', { job_id: j.id, text: 'All tested', outcome: 'finished' })
  await sam.set(`cp_jobs?id=eq.${j.id}`, { status: 'finished' })
  const about = async () => (await boss.get(`cp_alerts?ref=eq.${j.id}&select=kind,text&order=at`)).data
  is('finished, with what was said about it, in one message', await about(), [{ kind: 'finished', text: 'Told once · All tested' }])
  await sam.add('cp_notes', { job_id: j.id, text: 'Left the key next door' })
  is('a note after that is one of its own', (await about()).map((x) => x.kind).sort(), ['finished', 'note'])
  await boss.del(`cp_jobs?id=eq.${j.id}`)
  sql(`delete from cp_alerts where ref = '${j.id}'`)
}
is('nobody sees anybody else’s hours', (await jo.get('cp_times?select=id')).rows, 0)
is('the creator sees them all', (await boss.get(`cp_times?staff_id=eq.${sam.id}&select=id`)).rows, 2)

// ── handing hours in ──
is('they cannot agree their own', (await sam.set(`cp_times?id=eq.${t1.id}`, { state: 'agreed' })).data[0].state, 'open')
await sam.set(`cp_times?staff_id=eq.${sam.id}`, { state: 'sent' })
is('handed in, the creator is told once', (await boss.told('times')).map((x) => x.title), ['Sam submitted a timesheet'])
await boss.set(`cp_times?id=eq.${t1.id}`, { state: 'queried', query: 'Was that with lunch?' })
is('a question goes back', (await sam.told('times'))[0]?.text.includes('Was that with lunch?'), true)
is('it is theirs to put right, and hand in again', (await sam.set(`cp_times?id=eq.${t1.id}`, { break_mins: 45, state: 'sent' })).data[0].query, '')
await boss.set(`cp_times?staff_id=eq.${sam.id}`, { state: 'agreed' })
is('once agreed they are fixed', [(await sam.set(`cp_times?id=eq.${t1.id}`, { break_mins: 0 })).rows, (await sam.del(`cp_times?id=eq.${t1.id}`)).rows], [0, 0])
is('and say who agreed them', (await sam.get(`cp_times?id=eq.${t1.id}&select=state,agreed_by`)).data[0], { state: 'agreed', agreed_by: boss.id })

// ── notes, photos, materials, invoices, certificates ──
const n1 = (await sam.add('cp_notes', { job_id: j1.id, text: 'Board swapped, all circuits tested', outcome: 'finished', by_id: jo.id, hidden: true })).data[0]
is('a note is theirs, whoever they say it is from', [n1.by_id, n1.hidden], [sam.id, false])
is('and the creator is told', (await boss.told('note'))[0]?.text, 'Board swapped, all circuits tested')
is('whoever else is on the job reads it', (await jo.get(`cp_notes?job_id=eq.${j1.id}&select=text`)).rows, 1)
is('and cannot change it', [(await jo.set(`cp_notes?id=eq.${n1.id}`, { text: 'x' })).rows, (await jo.del(`cp_notes?id=eq.${n1.id}`)).rows], [0, 0])
await boss.add('cp_notes', { job_id: j1.id, text: 'Quote was tight', hidden: true })
is('the creator’s private notes stay private', (await sam.get(`cp_notes?job_id=eq.${j1.id}&select=text`)).rows, 1)
is('not on a job that is not theirs', (await sam.add('cp_notes', { job_id: many[0].data[0].id, text: 'x' })).ok, false)
const f = id()
is('a photo goes on their job', (await sam.put(`jobs/${j1.id}/${f}.jpg`, 'image/jpeg')).ok)
const f1 = (await sam.add('cp_files', { id: f, job_id: j1.id, kind: 'before', path: `jobs/${j1.id}/${f}.jpg`, name: 'board.jpg', type: 'image/jpeg' })).data[0]
is('and is listed', f1?.by_id, sam.id)
is('others on the job can open it', (await jo.file(`jobs/${j1.id}/${f}.jpg`)).ok)
is('and not take it off', [(await jo.drop(`jobs/${j1.id}/${f}.jpg`)).ok, (await jo.del(`cp_files?id=eq.${f}`)).rows], [false, 0])
is('nobody outside can', [(await outsider.file(`jobs/${j1.id}/${f}.jpg`)).ok, (await customer.file(`jobs/${j1.id}/${f}.jpg`)).ok, (await call(`/storage/v1/object/public/certiphase/jobs/${j1.id}/${f}.jpg`)).ok], [false, false, false])
is('nor on a job that is not theirs', (await sam.put(`jobs/${many[0].data[0].id}/x.jpg`, 'image/jpeg')).ok, false)
is('nor a web page', (await sam.put(`jobs/${j1.id}/x.html`, 'text/html')).ok, false)
const secret = id()
await boss.put(`jobs/${j1.id}/${secret}.pdf`, 'application/pdf')
await boss.add('cp_files', { id: secret, job_id: j1.id, kind: 'other', path: `jobs/${j1.id}/${secret}.pdf`, name: 'quote.pdf', hidden: true })
is('one the creator has hidden cannot be seen or opened', [(await sam.get(`cp_files?id=eq.${secret}`)).rows, (await sam.file(`jobs/${j1.id}/${secret}.pdf`)).ok], [0, false])
const b1 = (await sam.add('cp_bills', { supplier: 'City Electrical', number: 'INV-9', dated: today(), net_pence: 8420, vat_pence: 1684, job_id: j1.id, file_id: f, state: 'paid' })).data[0]
is('an invoice is put on the job, to be checked', [b1?.state, (await boss.told('bill'))[0]?.text], ['new', 'City Electrical · £101.04'])
const m1 = (await sam.add('cp_materials', { job_id: j1.id, bill_id: b1.id, name: '10-way consumer unit', qty: 1, pence: 8420 })).data[0]
is('with what was on it', m1?.name, '10-way consumer unit')
const b2 = (await sam.add('cp_bills', { supplier: 'Trade Counter', dated: today(), net_pence: 1000, vat_pence: 200, card: true, pages: [f] })).data[0]
is('one the company’s card paid for is said to be so', [(await boss.told('bill'))[0]?.title, b2.state], ['Sam added a company card receipt', 'new'])
is('and once checked is not waiting to be paid', (await boss.set(`cp_bills?id=eq.${b2.id}`, { state: 'checked' })).data[0].state, 'paid')
await boss.set(`cp_bills?id=eq.${b1.id}`, { state: 'checked' })
is('once checked it is not theirs to change', (await sam.set(`cp_bills?id=eq.${b1.id}`, { net_pence: 1 })).rows, 0)
is('a certificate', (await sam.add('cp_certs', { job_id: j1.id, kind: 'EIC', number: 'EIC-1', outcome: 'satisfactory', issued_on: today() })).ok)
is('seen by the others on the job', (await jo.get('cp_certs?select=number')).data, [{ number: 'EIC-1' }])
await boss.add('cp_tasks', [{ job_id: j1.id, text: 'Isolate and prove dead', sort: 1 }, { job_id: j1.id, text: 'Label the board', sort: 2 }])
const task = (await sam.get(`cp_tasks?job_id=eq.${j1.id}&order=sort&select=id,text`)).data[0]
is('a thing to do is ticked off, by whoever did it', (await sam.set(`cp_tasks?id=eq.${task.id}`, { done_at: new Date().toISOString(), text: 'changed', done_by: jo.id })).data.map((x) => [x.text, x.done_by])[0], ['Isolate and prove dead', sam.id])
await boss.add('cp_money', { id: j1.id, quote_pence: 90000 })
is('what a job is worth is the creator’s alone', [(await sam.get('cp_money?select=id')).rows, (await sam.add('cp_money', { id: many[0].data[0].id, quote_pence: 1 })).ok], [0, false])

// ── leave and sickness ──
const l1 = (await sam.add('cp_leave', { staff_id: sam.id, kind: 'holiday', from_on: today(20), to_on: today(24), state: 'agreed', days: 0 })).data[0]
is('a holiday is asked for, not taken', [l1.state, l1.days], ['asked', null])
is('and the creator is told', (await boss.told('leave'))[0]?.title, 'Sam requested leave')
is('they cannot agree it themselves', (await sam.set(`cp_leave?id=eq.${l1.id}`, { state: 'agreed' })).data[0].state, 'asked')
is('nor ask for somebody else', (await sam.add('cp_leave', { staff_id: jo.id, kind: 'holiday', from_on: today(1), to_on: today(1) })).ok, false)
is('nobody else can see it', (await jo.get('cp_leave?select=id')).rows, 0)
await boss.set(`cp_leave?id=eq.${l1.id}`, { state: 'agreed', days: 5, reply: 'Enjoy it' })
is('agreed, with a word back', (await sam.told('leave')).map((x) => [x.title, /Enjoy it/.test(x.text)])[0], ['Leave request approved', true])
is('somebody else choosing dates is told that one is off, and not who', (await jo.rpc('cp_away', { from_on: today(19), to_on: today(21) })).data, [{ day: today(20), n: 1 }, { day: today(21), n: 1 }])
is('it can be called off before it starts', (await sam.set(`cp_leave?id=eq.${l1.id}`, { state: 'cancelled', to_on: today(30) })).data.map((x) => [x.state, x.to_on])[0], ['cancelled', today(24)])
const s1 = (await sam.add('cp_leave', { staff_id: sam.id, kind: 'sick', from_on: today(), to_on: today(), note: 'Bad back' })).data[0]
is('being ill is not something to ask for', s1.state, 'agreed')
is('they can say when they will be back', (await sam.set(`cp_leave?id=eq.${s1.id}`, { to_on: today(2) })).data[0].to_on, today(2))
is('why is between them and the creator', [(await jo.get(`cp_leave?id=eq.${s1.id}`)).rows, (await boss.get(`cp_leave?id=eq.${s1.id}&select=note`)).data], [0, [{ note: 'Bad back' }]])
const l2 = (await boss.add('cp_leave', { staff_id: jo.id, kind: 'holiday', from_on: today(40), to_on: today(41), state: 'agreed', days: 2 })).data[0]
is('the creator can put some in for them', [(await jo.get(`cp_leave?id=eq.${l2.id}`)).rows, (await jo.told('leave'))[0]?.title], [1, 'Leave has been added for you'])

// ── bonuses ──
const bonus = (await boss.add('cp_bonuses', { name: 'Jobs finished', metric: 'jobs', period: 'month', steps: [{ at: 1, pence: 5000, name: 'Bronze' }] })).data[0]
await boss.add('cp_bonuses', { name: 'Certificates', metric: 'certs', period: 'month', staff: [jo.id], steps: [{ at: 1, pence: 1000 }] })
await boss.add('cp_bonuses', { name: 'All of us', metric: 'reviews', who: 'team', period: 'month', steps: [{ at: 1, pence: 1000 }] })
is('they see the bonuses they can earn', (await sam.get('cp_bonuses?select=name&order=name')).data.map((x) => x.name), ['All of us', 'Jobs finished'])
is('and cannot change them', [(await sam.set(`cp_bonuses?id=eq.${bonus.id}`, { steps: [{ at: 0, pence: 999999 }] })).rows, (await sam.add('cp_bonuses', { name: 'x', metric: 'jobs' })).ok], [0, false])
await boss.add('cp_targets', [{ bonus_id: bonus.id, staff_id: sam.id, steps: [{ at: 2, pence: 9000 }] }, { bonus_id: bonus.id, staff_id: jo.id, steps: [{ at: 1, pence: 100 }] }])
is('a target of their own is seen only by them', (await sam.get('cp_targets?select=staff_id')).data, [{ staff_id: sam.id }])
await boss.add('cp_reviews', { job_id: j1.id, staff: [sam.id, jo.id], stars: 5, text: 'Spotless work', who: 'Mrs Patel', on_day: today() })
is('praise reaches whoever earned it', (await sam.told('review')).map((x) => [x.title, x.text]), [['5-star review from Mrs Patel', 'Spotless work']])
const span = { from_on: today(-2), to_on: today() }
const all = (await boss.rpc('cp_measures', span)).data
const fig = (who, what) => all.find((x) => x.staff_id === who && x.metric === what)?.value
is('how they did, for the creator', { jobs: fig(sam.id, 'jobs'), value: fig(sam.id, 'value'), first: fig(sam.id, 'first_time'), prompt: fig(sam.id, 'on_time'), certs: fig(sam.id, 'certs'), reviews: fig(sam.id, 'reviews') }, { jobs: 1, value: 900, first: 0, prompt: 100, certs: 1, reviews: 1 })
is('hours, less the breaks', Math.abs(fig(sam.id, 'hours') - 3.95) < 0.05)
is('somebody on the job who put no hours in has no share of it', fig(jo.id, 'jobs') === undefined)
is('a review for two is one for the team', [fig(null, 'reviews') >= 1, all.filter((x) => x.metric === 'reviews' && x.staff_id === jo.id).length], [true, 1])
const sams = (await sam.rpc('cp_measures', span)).data
is('they are told their own, by what their bonuses go by, and the team’s where it is shared', sams.map((x) => `${x.staff_id === sam.id ? 'me' : x.staff_id === null ? 'team' : 'other'} ${x.metric}`).sort(), ['me jobs', 'me reviews', 'team reviews'])
await boss.add('cp_awards', { staff_id: sam.id, bonus_id: bonus.id, title: 'Jobs finished', pence: 9000, from_on: today(-2), to_on: today() })
is('a bonus is given', [(await sam.get('cp_awards?select=pence')).data, (await sam.told('award'))[0]?.title], [[{ pence: 9000 }], 'Bonus awarded: £90.00'])
is('and how it will be paid', [(await sam.get('cp_awards?select=paid_by')).data, (await sam.told('award'))[0]?.text], [[{ paid_by: 'wages' }], 'Jobs finished · With wages'])
const gift = (await boss.add('cp_awards', { staff_id: sam.id, title: 'Exam', pence: 2500, paid_by: 'voucher', paid_how: 'Screwfix' })).data[0]
is('or in some other way', (await sam.told('award'))[0]?.text, 'Exam · Voucher, Screwfix')
is('and in no way there is not', (await boss.add('cp_awards', { staff_id: sam.id, title: 'x', pence: 1, paid_by: 'shares' })).ok, false)
await boss.set(`cp_awards?id=eq.${gift.id}`, { paid_on: today() })
is('they are told when it is paid', (await sam.told('award'))[0]?.title, 'Bonus paid: £25.00')
await boss.del(`cp_awards?id=eq.${gift.id}`)
is('how a bonus is paid is the creator’s to say', [(await sam.set(`cp_bonuses?id=eq.${bonus.id}`, { paid_by: 'cash' })).rows, (await boss.set(`cp_bonuses?id=eq.${bonus.id}`, { paid_by: 'bank', paid_how: 'Fridays' })).data[0].paid_how], [0, 'Fridays'])
is('once for the same days', (await boss.add('cp_awards', { staff_id: sam.id, bonus_id: bonus.id, title: 'Jobs finished', pence: 9000, from_on: today(-2), to_on: today() })).status, 409)
is('and seen by nobody else', (await jo.get('cp_awards?select=id')).rows, 0)
is('nor given to themselves', (await jo.add('cp_awards', { staff_id: jo.id, title: 'Me', pence: 100 })).ok, false)

// ── papers, notices, cards, kit, expenses ──
const slip = id()
await boss.put(`staff/${sam.id}/${slip}.pdf`, 'application/pdf')
await boss.add('cp_files', { id: slip, staff_id: sam.id, kind: 'payslip', path: `staff/${sam.id}/${slip}.pdf`, name: 'December' })
is('a payslip is seen by them alone', [(await sam.file(`staff/${sam.id}/${slip}.pdf`)).ok, (await jo.file(`staff/${sam.id}/${slip}.pdf`)).ok, (await jo.get(`cp_files?id=eq.${slip}`)).rows, (await sam.told('paper'))[0]?.title], [true, false, 0, 'New payslip'])
is('they cannot take it off', (await sam.del(`cp_files?id=eq.${slip}`)).rows, 0)
const rule = id()
await boss.put(`team/all/${rule}.pdf`, 'application/pdf')
await boss.add('cp_files', { id: rule, kind: 'policy', path: `team/all/${rule}.pdf`, name: 'Safe isolation', must_read: true })
is('what is for everybody, everybody can open', [(await jo.file(`team/all/${rule}.pdf`)).ok, (await jo.told('paper'))[0]?.title, (await jo.put('team/all/x.pdf', 'application/pdf')).ok], [true, 'Document to read and acknowledge', false])
is('and say they have read it', [(await jo.add('cp_seen', { what: rule, staff_id: jo.id })).ok, (await jo.add('cp_seen', { what: rule, staff_id: sam.id })).ok, (await boss.get(`cp_seen?what=eq.${rule}&select=staff_id`)).data], [true, false, [{ staff_id: jo.id }]])
is('their own papers they can add', [(await jo.put(`staff/${jo.id}/${id()}.jpg`, 'image/jpeg')).ok, (await jo.put(`staff/${sam.id}/${id()}.jpg`, 'image/jpeg')).ok, (await jo.put(`boss/x/${id()}.jpg`, 'image/jpeg')).ok], [true, false, false])
const face = `staff/${jo.id}/face.jpg`
await jo.put(face, 'image/jpeg')
is('a face is private', (await sam.file(face)).ok, false)
is('until it goes beside a name', [(await jo.set(`cp_staff?id=eq.${jo.id}`, { photo: face, title: 'Director', boss: true, colour: 5, phone: '07700 900456' })).data.map((x) => [x.title, x.boss, x.phone])[0], (await sam.file(face)).ok], [['', false, '07700 900456'], true])
await boss.add('cp_posts', { title: 'Van day', text: 'Clear them out by Friday' })
await boss.add('cp_posts', { title: 'Jo only', text: 'x', staff: [jo.id] })
is('notices reach whoever they are for', [(await sam.get('cp_posts?select=title')).data.map((x) => x.title), (await jo.get('cp_posts?select=title')).rows, (await sam.told('post')).map((x) => x.title)], [['Van day'], 2, ['Van day']])
is('and are not theirs to put up', (await sam.add('cp_posts', { title: 'x' })).ok, false)
is('cards are their own', [(await sam.add('cp_quals', { staff_id: sam.id, name: 'ECS gold card', until_on: today(400) })).ok, (await sam.add('cp_quals', { staff_id: jo.id, name: 'x' })).ok, (await jo.get('cp_quals?select=id')).rows], [true, false, 0])
const van = (await boss.add('cp_kit', { kind: 'van', name: 'Transit', ident: 'AB12 CDE', staff_id: sam.id, dates: [{ name: 'MOT', on: today(30) }] })).data[0]
is('everybody sees who has the van', (await jo.get('cp_kit?select=name')).data, [{ name: 'Transit' }])
is('nobody but the creator changes it', (await sam.set(`cp_kit?id=eq.${van.id}`, { staff_id: null })).rows, 0)
is('but anybody can say what is wrong with it', [(await sam.rpc('cp_fault', { kit: van.id, words: 'Knocking noise' })).ok, (await boss.told('kit'))[0]?.text], [true, 'Knocking noise'])
const cost = (await sam.add('cp_costs', { staff_id: sam.id, kind: 'parking', on_day: today(), pence: 850, job_id: j1.id, state: 'paid' })).data[0]
is('an expense is asked for', [cost.state, (await boss.told('cost'))[0]?.text], ['asked', '£8.50'])
await boss.set(`cp_costs?id=eq.${cost.id}`, { state: 'agreed' })
is('and once agreed is fixed', [(await sam.set(`cp_costs?id=eq.${cost.id}`, { pence: 99999 })).rows, (await sam.told('cost'))[0]?.title], [0, 'Expense approved'])

// ── what is private to each ──
await boss.set(`cp_pay?id=eq.${sam.id}`, { hour_pence: 2100, cost_pence: 2900 })
is('nobody sees a rate unless it is shown to them', (await sam.get('cp_pay?select=hour_pence')).rows, 0)
await boss.set(`cp_pay?id=eq.${sam.id}`, { shown: true })
is('and then only their own', [(await sam.get('cp_pay?select=hour_pence')).data, (await jo.get('cp_pay?select=id')).rows], [[{ hour_pence: 2100 }], 0])
is('details are kept by the person, and terms by the creator', (await sam.set(`cp_people?id=eq.${sam.id}`, { kin_name: 'Alex', kin_phone: '07700 900789', leave_days: 99, day_start: '11:00' })).data.map((x) => [x.kin_name, x.leave_days, x.day_start])[0], ['Alex', 28, '08:00:00'])
is('nobody else sees them', (await jo.get(`cp_people?id=eq.${sam.id}`)).rows, 0)
is('what somebody is told is theirs alone', [(await jo.get(`cp_alerts?to_id=eq.${sam.id}`)).rows, (await boss.get(`cp_alerts?to_id=eq.${sam.id}`)).rows], [0, 0])
is('they can mark it as seen, and write none', [(await sam.set(`cp_alerts?to_id=eq.${sam.id}`, { read_at: new Date().toISOString() })).rows > 3, (await sam.set(`cp_alerts?to_id=eq.${sam.id}`, { title: 'x' })).ok, (await sam.add('cp_alerts', { to_id: boss.id, kind: 'x', title: 'x' })).ok], [true, false, false])
is('the history of a job cannot be written by hand', [(await boss.add('cp_log', { job_id: j1.id, what: 'x' })).ok, (await sam.del(`cp_log?job_id=eq.${j1.id}`)).ok], [false, false])

// ── fetching it all ──
const first = (await sam.rpc('cp_pull')).data
is('an employee fetches what is theirs', [first.boss, first.me, first.counts.jobs, first.rows.jobs.length, first.counts.money, first.rows.money], [false, sam.id, 1, 1, 0, undefined])
const count = Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await sam.get(`cp_${t}?select=id`)).rows])))
is('and is told how many there are of each', tables.map((t) => [t, first.counts[t]]), tables.map((t) => [t, count[t]]))
sql('select pg_sleep(0.1)')
const later = (await sam.rpc('cp_pull', { since: new Date(Date.now() + 5000).toISOString() })).data
is('nothing new, nothing sent', [later.rows, later.counts.jobs], [{}, 1])
is('one table at a time', Object.keys((await sam.rpc('cp_pull', { only_these: ['jobs'] })).data.counts), ['jobs'])
const bosses = (await boss.rpc('cp_pull')).data
is('the creator fetches everything', [bosses.boss, bosses.counts.staff >= 3, bosses.rows.money.length >= 1], [true, true, true])

// ── using the rest of the app as well ──
is('an employee cannot let themselves in', (await sam.rpc('cp_access', { who: sam.id, let_in: true })).ok, false)
is('the creator can', (await boss.rpc('cp_access', { who: jo.id, let_in: true })).ok)
is('then they are one of the creator’s engineers, for nothing', [(await jo.stand()).role, (await jo.stand()).may, (await jo.stand()).free, (await jo.stand()).firm.id === (await boss.stand()).firm.id, (await jo.stand()).team], ['engineer', true, true, true, true])
is('the creator sees who can use what', (await boss.rpc('cp_accounts')).data.filter((x) => [sam.id, jo.id].includes(x.id)).map((x) => [x.email.split('-')[0], x.engineer, x.joined]).sort(), [['jo', true, true], ['sam', false, true]])
is('and nobody else is told', (await sam.rpc('cp_accounts')).rows, 0)
await boss.rpc('cp_access', { who: jo.id, let_in: false })
is('taken away again, they are still on the team', [(await jo.stand()).role, (await jo.stand()).firm, (await jo.stand()).team], ['employee', null, true])
is('somebody outside cannot be brought in that way', [(await boss.rpc('cp_access', { who: outsider.id, let_in: true })).ok, (await boss.add('cp_staff', { id: outsider.id })).ok], [false, false])
const eng = await boss.fn('billing', { do: 'add-engineer', email: mail('eng'), name: 'Eng', link: true })
const engId = sql(`select id from profiles where email = '${mail('eng')}'`)
is('one of the creator’s own engineers is not on the team until they are added', [eng.ok, (await boss.get(`cp_staff?id=eq.${engId}`)).rows], [true, 0])
is('and can be', [(await boss.fn('people', { do: 'invite', role: 'employee', email: mail('eng'), link: true })).ok, (await boss.get(`cp_staff?id=eq.${engId}&select=name,active`)).data], [true, [{ name: 'Eng', active: true }]])

// ── each of the two apps on its own ──
const list = async () => (await boss.rpc('access_list')).data
const has = async (x) => (await list()).filter((r) => r.id === x).map((r) => [r.certiphase, r.eproject])[0]
const give = (x, to) => boss.fn('people', { do: 'access', id: x, ...to })
const inTeam = async (x) => (await x.rpc('cp_pull')).ok
const mates = `profiles?firm_id=eq.${(await boss.stand()).firm.id}&id=eq.${boss.id}&select=id`
is('added to one, they have that one and not the other', [await has(sam.id), await has(outsider.id), await has(customer.id)], [[true, false], [false, true], [false, true]])
is('nobody but the creator can say who has what', [(await sam.fn('people', { do: 'access', id: sam.id, eproject: true })).status, (await outsider.fn('people', { do: 'access', id: outsider.id, certiphase: true })).status, (await customer.fn('people', { do: 'access', id: customer.id, certiphase: true })).status], [403, 403, 403])
is('or by going round the server', [(await sam.rpc('give_access', { who: sam.id, certiphase: true, eproject: true, company: null })).ok, (await outsider.rpc('give_access', { who: outsider.id, certiphase: true, eproject: true, company: null })).ok, (await outsider.add('cp_staff', { id: outsider.id })).ok, (await sam.set(`profiles?id=eq.${sam.id}`, { role: 'engineer' })).ok], [false, false, false, false])
is('or see the list', [(await sam.rpc('access_list')).rows, (await outsider.rpc('access_list')).rows, (await customer.rpc('access_list')).rows], [0, 0, 0])
is('the creator is not on it, and cannot be taken off', [(await list()).some((r) => r.id === boss.id), (await give(boss.id, { certiphase: false })).ok], [false, false])

const lee = await (async () => {
  const r = await boss.fn('people', { do: 'invite', role: 'employee', email: mail('lee'), name: 'Lee Fox', link: true })
  await call(`/auth/v1/admin/users/${r.data.id}`, { token: SERVICE, key: SERVICE, method: 'PUT', body: { password: PASS, email_confirm: true, user_metadata: { name: 'Lee Fox', agreed: 'true' } } })
  return as(mail('lee'), r.data.id)
})()
is('a new employee has only Certiphase', [await has(lee.id), await inTeam(lee), (await lee.get(mates)).rows], [[true, false], true, 0])
is('given EProject as well', [(await give(lee.id, { eproject: true })).ok, await has(lee.id), (await lee.stand()).role, (await lee.stand()).ours, await inTeam(lee), (await lee.get(mates)).rows], [true, [true, true], 'engineer', true, true, 1])
is('Certiphase taken away, they keep EProject and are still signed in', [(await give(lee.id, { certiphase: false })).ok, await has(lee.id), (await lee.stand()).role, (await lee.stand()).team, await inTeam(lee), (await lee.get('cp_staff?select=id')).rows, (await as(lee.email)).signedIn], [true, [false, true], 'engineer', false, false, 0, true])
is('a change to their name does not put them back', [(await lee.set(`profiles?id=eq.${lee.id}`, { name: 'Lee A Fox' })).ok, await has(lee.id)], [true, [false, true]])
await boss.rpc('cp_access', { who: lee.id, let_in: false })
is('nor does an older app taking EProject away as well: that leaves them with nothing', [await has(lee.id), await inTeam(lee), (await lee.get(mates)).rows], [[false, false], false, 0])
is('Certiphase given back alone', [(await give(lee.id, { certiphase: true })).ok, await has(lee.id), (await lee.stand()).role, await inTeam(lee), (await lee.get(mates)).rows, (await as(lee.email)).signedIn], [true, [true, false], 'employee', true, 0, true])
is('and with both gone, the account is closed', [(await give(lee.id, { certiphase: false })).ok, await has(lee.id), await inTeam(lee), (await as(lee.email)).signedIn], [true, [false, false], false, false])
is('it can be opened again with either', [(await give(lee.id, { eproject: true })).ok, await has(lee.id), (await as(lee.email)).signedIn, (await lee.stand()).team], [true, [false, true], true, false])
await give(lee.id, { certiphase: true })
is('taken off the company in EProject, they keep Certiphase', [(await boss.fn('billing', { do: 'engineer', id: lee.id, on: false })).ok, await has(lee.id), await inTeam(lee)], [true, [true, false], true])

const known = await boss.fn('people', { do: 'invite', role: 'employee', email: outsider.email, asks: true })
is('somebody with an account of their own is not let in without being asked about', [known.data.there?.kind, known.data.there?.email, await has(outsider.id)], ['engineer', outsider.email, [false, true]])
const theirFirm = (await outsider.stand()).firm.id
is('and is, once the creator has said yes', [(await boss.fn('people', { do: 'invite', role: 'employee', email: outsider.email, asks: true, sure: true })).data.already, await has(outsider.id), await inTeam(outsider), (await outsider.stand()).firm.id === theirFirm, (await outsider.stand()).ours, (await outsider.get(mates)).rows], [true, [true, true], true, true, false, 0])
is('EProject taken away, they have only Certiphase', [(await give(outsider.id, { eproject: false })).ok, await has(outsider.id), (await outsider.stand()).firm, await inTeam(outsider)], [true, [true, false], null, true])
is('given back, it is their own company again and not the creator’s', [(await give(outsider.id, { eproject: true })).ok, (await outsider.stand()).firm.id === theirFirm, (await outsider.get(mates)).rows, await has(outsider.id)], [true, true, 0, [true, true]])
is('their company removed under People, they keep Certiphase', [(await boss.fn('people', { do: 'remove', firm: theirFirm })).ok, await has(outsider.id), await inTeam(outsider)], [true, [true, false], true])
is('and let back in', [(await boss.fn('people', { do: 'restore', firm: theirFirm })).ok, await has(outsider.id), (await outsider.stand()).firm.id === theirFirm], [true, [true, true], true])
is('out of Certiphase again', [(await give(outsider.id, { certiphase: false })).ok, await has(outsider.id), await inTeam(outsider), (await outsider.stand()).firm.id === theirFirm], [true, [false, true], false, true])

is('a customer can be given it too, and is still a customer', [(await boss.fn('people', { do: 'invite', role: 'employee', email: customer.email, asks: true })).data.there.kind, (await give(customer.id, { certiphase: true })).ok, await has(customer.id), (await customer.stand()).role, await inTeam(customer), (await customer.get('cp_clients?select=id')).rows, (await customer.get('cp_money?select=id')).rows], ['customer', true, [true, true], 'customer', true, 0, 0])
is('with only that, and then as they were', [(await give(customer.id, { eproject: false })).ok, (await customer.stand()).role, (await give(customer.id, { eproject: true, certiphase: false })).ok, (await customer.stand()).role, await has(customer.id), await inTeam(customer)], [true, 'employee', true, 'customer', [false, true], false])

const pat = await boss.fn('people', { do: 'invite', role: 'employee', email: mail('pat'), name: 'Pat', link: true, eproject: true })
is('both at once, when they are added in Certiphase', [pat.ok, !!pat.data.link, await has(pat.data.id)], [true, true, [true, true]])
const kim = await boss.fn('billing', { do: 'add-engineer', email: mail('kim'), name: 'Kim', link: true, certiphase: true })
const kimId = sql(`select id from profiles where email = '${mail('kim')}'`)
is('or in EProject', [kim.ok, !!kim.data.link, await has(kimId)], [true, true, [true, true]])
is('an employee added in EProject is let into it', [(await boss.fn('billing', { do: 'add-engineer', email: sam.email, name: 'Sam', link: true })).data.already, await has(sam.id)], [true, [true, true]])
await give(sam.id, { eproject: false })
is('another company cannot let its engineers into Certiphase', (await (async () => {
  sql(`update firms set free = true where id = '${theirFirm}'`)
  await outsider.fn('billing', { do: 'add-engineer', email: mail('max'), name: 'Max', certiphase: true })
  return has(sql(`select id from profiles where email = '${mail('max')}'`))
})()), [false, true])

// ── what they say about the app ──
const idea = { id: id(), kind: 'improvement', words: 'Show the postcode on the calendar', place: 'Certiphase: Calendar', device: 'Test', trouble: '', pictures: 0 }
is('an employee can say something about the app', [(await sam.add('feedback', idea)).ok, (await sam.get('feedback?select=id')).rows, (await lee.get('feedback?select=id')).rows], [true, 1, 0])
is('the creator is told, and sees it', [(await boss.told('feedback'))[0]?.title, (await boss.get(`feedback?id=eq.${idea.id}&select=words`)).rows], ['Sam suggested an improvement to Certiphase', 1])
const unread = async (who) => (await who.get('cp_alerts?kind=eq.feedback&read_at=is.null&select=id')).rows
is('it is one to be read', await unread(boss), 1)
await boss.rpc('seen_feedback', { item: idea.id })
is('read in the one app, it is not still waiting in the other', await unread(boss), 0)
await boss.rpc('say_feedback', { item: idea.id, said: 'Good idea' })
is('and they are told of the answer', (await sam.told('feedback'))[0]?.text, 'Good idea')
is('where it has got to is only the creator’s to say', [(await sam.rpc('mark_feedback', { item: idea.id, step: 'done' })).ok, (await boss.rpc('mark_feedback', { item: idea.id, step: 'done' })).ok, (await sam.told('feedback'))[0]?.title], [false, true, 'Your feedback on Certiphase has been dealt with'])
is('nobody in Certiphase is told of what is said by anybody else', [(await outsider.add('feedback', { ...idea, id: id() })).ok, (await boss.told('feedback')).length], [true, 1])
is('the same goes for what comes back', [await unread(sam), (await sam.rpc('seen_feedback', { item: idea.id })).ok, await unread(sam)], [1, true, 0])
// Lee has EProject as well: what is said about that is for the page it has there, and is not told here
const about = { ...idea, id: id(), kind: 'problem', words: 'The plan will not zoom', place: 'Plan' }
is('what somebody says about EProject is not told in Certiphase', [(await give(lee.id, { eproject: true })).ok, (await lee.add('feedback', about)).ok, (await boss.told('feedback')).length], [true, true, 1])
await boss.rpc('say_feedback', { item: about.id, said: 'Which phone?' })
is('nor is the answer, where they have EProject to see it in', [(await lee.told('feedback')).length, (await lee.get(`feedback?id=eq.${about.id}&select=new_to_them`)).data], [0, [{ new_to_them: true }]])
await give(lee.id, { eproject: false })
await boss.rpc('mark_feedback', { item: about.id, step: 'done' })
is('without it any more, they are told here, and which app it was about', (await lee.told('feedback')).map((x) => x.title), ['Your feedback on EProject has been dealt with'])
await lee.add('feedback', { ...idea, id: id(), kind: 'problem', place: 'Certiphase' })
is('about Certiphase in general, it is about Certiphase', (await boss.told('feedback'))[0].title, 'Lee reported a problem with Certiphase')

// ── somebody leaves ──
await sam.add('cp_times', { staff_id: sam.id, starts: ago(0.1) })
is('the creator takes somebody off', (await boss.fn('people', { do: 'remove', id: sam.id })).ok)
is('they see nothing at once', [(await sam.rpc('cp_pull')).status, (await sam.get('cp_jobs?select=id')).rows, (await sam.file(`staff/${sam.id}/${slip}.pdf`)).ok, (await sam.get('cp_staff?select=id')).rows], [403, 0, false, 0])
is('and cannot sign in', (await as(sam.email)).signedIn, false)
is('what they did is kept', [(await boss.get(`cp_times?staff_id=eq.${sam.id}&select=id`)).rows, (await boss.get(`cp_staff?id=eq.${sam.id}&select=active,name`)).data, (await boss.get(`cp_people?id=eq.${sam.id}&select=left_on`)).data], [2, [{ active: false, name: 'Sam Carter' }], [{ left_on: today() }]])
is('let back in', [(await boss.fn('people', { do: 'restore', id: sam.id })).ok, (await as(sam.email)).signedIn, (await (await as(sam.email, sam.id)).stand()).team], [true, true, true])
is('nobody can take the creator off', (await boss.fn('people', { do: 'remove', id: boss.id })).ok, false)
is('nor can they take themselves off', (await boss.set(`cp_staff?id=eq.${boss.id}`, { active: false, boss: false })).data.map((x) => [x.active, x.boss])[0], [true, true])

// ── what customers pay ──
const sam2 = await as(sam.email, sam.id)
{
  const j = (await boss.add('cp_jobs', { title: 'To be paid for', client_id: client.id, staff: [sam.id] })).data[0]
  const paid = async () => (await boss.get(`cp_money?id=eq.${j.id}&select=paid_on`)).data[0]?.paid_on ?? null
  await boss.add('cp_money', { id: j.id, invoice_pence: 10000, vat_pence: 2000, invoiced_on: today(-9) })
  await boss.add('cp_payments', { job_id: j.id, on_day: today(-8), pence: 4000, note: 'Deposit' })
  is('a deposit is not the whole of it', await paid(), null)
  const last = (await boss.add('cp_payments', { job_id: j.id, on_day: today(-2), pence: 8000, how: 'card' })).data[0]
  is('it is paid on the day that the last of it came in', await paid(), today(-2))
  is('and who wrote it down is kept', last.by_id, boss.id)
  const back = (await boss.add('cp_payments', { job_id: j.id, on_day: today(-1), pence: -1000 })).data[0]
  is('and not once some has been given back', await paid(), null)
  await boss.del(`cp_payments?id=eq.${back.id}`)
  is('or it has been put right', await paid(), today(-2))
  await boss.set(`cp_money?id=eq.${j.id}`, { invoice_pence: 20000 })
  is('a bigger invoice is not paid by it', await paid(), null)
  await boss.set(`cp_money?id=eq.${j.id}`, { invoice_pence: 10000, paid_on: null })
  is('the payments say so, and not a date typed in beside them', await paid(), today(-2))
  await boss.del(`cp_payments?job_id=eq.${j.id}`)
  is('with none left it is unpaid again', await paid(), null)
  await boss.set(`cp_money?id=eq.${j.id}`, { paid_on: today(-3) })
  is('with none ever kept, the date is as it was typed', await paid(), today(-3))
  is('nothing is not a payment', (await boss.add('cp_payments', { job_id: j.id, on_day: today(), pence: 0 })).ok, false)
  await boss.add('cp_payments', { job_id: j.id, on_day: today(), pence: 12000 })
  is('an employee on the job sees none of it, and cannot add to it', [(await sam2.get('cp_payments?select=id')).rows, (await sam2.add('cp_payments', { job_id: j.id, on_day: today(), pence: 1 })).ok, (await sam2.set(`cp_payments?job_id=eq.${j.id}`, { pence: 1 })).rows, (await sam2.del(`cp_payments?job_id=eq.${j.id}`)).rows], [0, false, 0, 0])
}

// ── jobs charged by the hour ──
{
  const j = (await boss.add('cp_jobs', { title: 'Fault finding', client_id: client.id, staff: [sam.id] })).data[0]
  const money = async () => (await boss.get(`cp_money?id=eq.${j.id}`)).data[0]
  const worth = () => Number(sql(`select private.cp_worth('${j.id}')`))
  is('a job has an agreed price until somebody says otherwise', (await boss.add('cp_money', { id: j.id, quote_pence: 9900 })).data[0].basis, 'price')
  is('and is worth that', worth(), 9900)
  is('it can be charged by the hour instead', (await boss.set(`cp_money?id=eq.${j.id}`, { basis: 'hourly', rate_pence: 4500, markup: 15, vat_rate: 20 })).rows, 1)
  is('but not in some other way', (await boss.set(`cp_money?id=eq.${j.id}`, { basis: 'daily' })).ok, false)
  is('nor for less than nothing', [(await boss.set(`cp_money?id=eq.${j.id}`, { rate_pence: -1 })).ok, (await boss.set(`cp_money?id=eq.${j.id}`, { markup: -1 })).ok, (await boss.set(`cp_money?id=eq.${j.id}`, { vat_rate: 101 })).ok], [false, false, false])
  is('with nothing on it, it comes to nothing', worth(), 0)
  const day = today(-6)
  // three and a half hours, less half an hour, at £45; and one still going, which is not counted yet
  const t = (await boss.add('cp_times', { staff_id: sam.id, job_id: j.id, starts: `${day}T09:00:20Z`, ends: `${day}T12:30:10Z`, break_mins: 30 })).data[0]
  const going = (await boss.add('cp_times', { staff_id: boss.id, job_id: j.id, starts: ago(1) })).data[0]
  is('the time on it is charged for, to the minute', [going?.ends, worth()], [null, 13500])
  await boss.del(`cp_times?id=eq.${going?.id}`)
  const b = (await boss.add('cp_bills', { supplier: 'Wholesaler', job_id: j.id, net_pence: 6200, vat_pence: 1240, dated: day })).data[0]
  is('and the materials, with the mark-up', worth(), 13500 + 7130)
  await boss.add('cp_materials', { job_id: j.id, bill_id: b.id, name: 'On the invoice', qty: 1, pence: 700, state: 'used' })
  await boss.add('cp_materials', { job_id: j.id, name: 'Not here yet', qty: 1, pence: 700, state: 'ordered' })
  is('but not twice, and not what has not come', worth(), 13500 + 7130)
  await boss.add('cp_materials', { job_id: j.id, name: 'From the van', qty: 3, pence: 333, state: 'used' })
  await boss.add('cp_costs', { staff_id: boss.id, job_id: j.id, kind: 'materials', on_day: day, pence: 2400, state: 'agreed' })
  await boss.add('cp_costs', { staff_id: boss.id, job_id: j.id, kind: 'parking', on_day: day, pence: 500, state: 'agreed' })
  is('with what came from the van, and what somebody paid for themselves', worth(), 13500 + 7130 + 1149 + 2300)
  await boss.set(`cp_money?id=eq.${j.id}`, { vat_rate: null })
  is('with no VAT to claim back, what was paid is what it cost', worth(), 13500 + 8556 + 1149 + 2760)
  await boss.set(`cp_money?id=eq.${j.id}`, { vat_rate: 20 })
  // one that is only kept with the job is not added to what it has cost: what was bought with it goes by its own price
  const own = (await boss.get(`cp_costs?job_id=eq.${j.id}&kind=eq.materials&select=id`)).data[0]
  is('an invoice is added to it unless the creator says otherwise', (await boss.get(`cp_bills?id=eq.${b.id}&select=record_only`)).data, [{ record_only: false }])
  await boss.set(`cp_bills?id=eq.${b.id}`, { record_only: true })
  is('one that is kept as a record is not, and what was on it goes by its own price', worth(), 13500 + 805 + 1149 + 2300)
  await boss.set(`cp_costs?id=eq.${own.id}`, { record_only: true })
  is('nor is what somebody paid for themselves', worth(), 13500 + 805 + 1149)
  is('an employee cannot say which it is', [(await sam.add('cp_bills', { supplier: 'City Electrical', dated: day, net_pence: 100, vat_pence: 20, job_id: j.id, record_only: true })).ok, worth(), sql(`select record_only from cp_bills where job_id = '${j.id}' and by_id = '${sam.id}'`)], [true, 13500 + 805 + 1149 + 115, 'f'])
  await sam.set(`cp_bills?job_id=eq.${j.id}&by_id=eq.${sam.id}`, { record_only: true, note: 'Changed' })
  is('of one that is theirs either', sql(`select record_only, note from cp_bills where job_id = '${j.id}' and by_id = '${sam.id}'`), 'f|Changed')
  await boss.set(`cp_bills?job_id=eq.${j.id}&by_id=eq.${sam.id}`, { record_only: true })
  await sam.set(`cp_bills?job_id=eq.${j.id}&by_id=eq.${sam.id}`, { record_only: false, note: 'Again' })
  is('or undo what the creator chose', sql(`select record_only, note from cp_bills where job_id = '${j.id}' and by_id = '${sam.id}'`), 't|Again')
  await boss.del(`cp_bills?job_id=eq.${j.id}&by_id=eq.${sam.id}`)
  is('the app is told that there is a place for it', (await sam.rpc('cp_pull')).data.has, PLACES)
  await boss.set(`cp_bills?id=eq.${b.id}`, { record_only: false })
  await boss.set(`cp_costs?id=eq.${own.id}`, { record_only: false })
  is('and it can be added again', worth(), 13500 + 7130 + 1149 + 2300)

  const one = (await boss.add('cp_charges', { job_id: j.id, on_day: day, number: j.number, labour_pence: 13500, material_pence: 7130, vat_pence: 4126 })).data[0]
  let m = await money()
  is('the job says what it has been invoiced for', [m.invoice_pence, m.vat_pence, m.invoiced_on, m.invoice_number, one.by_id], [20630, 4126, day, j.number, boss.id])
  await boss.add('cp_payments', { job_id: j.id, on_day: today(-5), pence: 24756 })
  is('and that it is paid', (await money()).paid_on, today(-5))
  const two = (await boss.add('cp_charges', { job_id: j.id, on_day: today(-1), number: `${j.number}-2`, material_pence: 3449, other_pence: 1000, other_for: 'Call-out', vat_pence: 890 })).data[0]
  m = await money()
  is('another invoice is added to it, and it is unpaid again', [m.invoice_pence, m.vat_pence, m.invoiced_on, m.invoice_number, m.paid_on], [25079, 5016, today(-1), `${j.number}, ${j.number}-2`, null])
  is('an extra charge is part of what it is worth', worth(), 13500 + 7130 + 1149 + 2300 + 1000)
  await boss.set(`cp_charges?id=eq.${two.id}`, { other_pence: -449, vat_pence: 600 })
  is('a changed invoice is added up again', (await money()).invoice_pence, 23630)
  is('a discount cannot be more than the rest of it', (await boss.set(`cp_charges?id=eq.${two.id}`, { other_pence: -5000 })).ok, false)
  is('an employee on the job sees none of it, and cannot add to it', [(await sam2.get('cp_charges?select=id')).rows, (await sam2.get('cp_money?select=id')).rows, (await sam2.add('cp_charges', { job_id: j.id, on_day: day, labour_pence: 1 })).ok, (await sam2.set(`cp_charges?id=eq.${one.id}`, { labour_pence: 1 })).rows, (await sam2.del(`cp_charges?id=eq.${one.id}`)).rows, (await sam2.rpc('cp_pull')).data.counts.charges], [0, 0, false, 0, 0, 0])
  is('nor ask what it is worth', (await sam2.rpc('cp_worth', { job: j.id })).ok, false)
  await boss.del(`cp_charges?id=eq.${two.id}`)
  is('one that is taken out is taken off, and the rest is paid', [(await money()).invoice_pence, (await money()).paid_on], [20630, today(-5)])
  // it counts towards a bonus at what it comes to
  const value = async () => Number((await boss.rpc('cp_measures', { from_on: today(-1), to_on: today() })).data.find((x) => x.staff_id === sam.id && x.metric === 'value')?.value ?? 0)
  const was = await value()
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'finished' })
  is('it counts towards a bonus at what it comes to', Math.round(((await value()) - was) * 100), 13500 + 7130 + 1149 + 2300)
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'closed' })
  is('and once it is put away, at what was invoiced', worth(), 20630)
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'finished' })
  await boss.del(`cp_charges?id=eq.${one.id}`)
  m = await money()
  is('with none left it has not been invoiced', [m.basis, m.invoice_pence, m.vat_pence, m.invoiced_on, m.invoice_number, m.paid_on], ['hourly', null, null, null, '', null])
  await boss.add('cp_charges', { job_id: j.id, on_day: day, labour_pence: 100 })
  await boss.del(`cp_times?id=eq.${t.id}`)
  await boss.del(`cp_jobs?id=eq.${j.id}`)
  is('they go with the job', sql(`select count(*) from cp_charges where job_id = '${j.id}'`), '0')
}

// ── invoices that are sent ──
{
  const j = (await boss.add('cp_jobs', { title: 'Two sockets', client_id: client.id, staff: [sam.id] })).data[0]
  const SEEN = 'due_on,invoice_words,reverse_rate,reminded_on,papers'
  const money = async () => (await boss.get(`cp_money?id=eq.${j.id}&select=${SEEN}`)).data[0]
  // what an app from before this sends
  await boss.add('cp_money', { id: j.id, quote_pence: 24000, invoice_pence: 24000, vat_pence: 4800, invoiced_on: today(-20) })
  is('one from before says nothing of when it is to be paid', await money(), { due_on: null, invoice_words: '', reverse_rate: null, reminded_on: null, papers: [] })
  const whole = { due_on: today(-6), invoice_words: 'Two double sockets, and the chasing out for them', reverse_rate: 20, reminded_on: today(-2), papers: ['q1', 'q1:invoice'] }
  is('it has the day that it is due, what it is for and the rest', (await boss.set(`cp_money?id=eq.${j.id}`, whole)).rows, 1)
  is('and keeps them', await money(), whole)
  await boss.set(`cp_money?id=eq.${j.id}`, { note: 'Rang them', invoice_pence: 25000 })
  is('whatever an app that knows nothing of them changes', await money(), whole)
  is('within reason', [
    (await boss.set(`cp_money?id=eq.${j.id}`, { invoice_words: 'x'.repeat(2001) })).ok,
    (await boss.set(`cp_money?id=eq.${j.id}`, { reverse_rate: 101 })).ok,
    (await boss.set(`cp_money?id=eq.${j.id}`, { reverse_rate: -1 })).ok,
    (await boss.set(`cp_money?id=eq.${j.id}`, { papers: Array.from({ length: 201 }, (_, i) => `q${i}`) })).ok,
    (await boss.set(`cp_money?id=eq.${j.id}`, { due_on: 'soon' })).ok,
  ], [false, false, false, false, false])
  const fetched = async (who, t) => (await who.rpc('cp_pull', { only_these: [t] })).data.rows[t]
  is('they come with everything else that is fetched', (await fetched(boss, 'money')).filter((m) => m.id === j.id).map((m) => [m.due_on, m.invoice_words, Number(m.reverse_rate), m.reminded_on, m.papers]), [Object.values(whole)])
  is('and not to an employee on the job, who cannot change them', [await fetched(sam2, 'money'), (await sam2.set(`cp_money?id=eq.${j.id}`, { due_on: today(30) })).rows, (await money()).due_on], [undefined, 0, today(-6)])
  await boss.del(`cp_money?id=eq.${j.id}`)
  // and each of several, on a job by the hour
  await boss.add('cp_money', { id: j.id, basis: 'hourly', rate_pence: 4500, markup: 15, vat_rate: 20 })
  const one = (await boss.add('cp_charges', { job_id: j.id, on_day: today(-3), number: `${j.number}-1`, labour_pence: 9000, vat_pence: 1800 })).data[0]
  const two = (await boss.add('cp_charges', { job_id: j.id, on_day: today(-1), number: `${j.number}-2`, labour_pence: 4500, due_on: today(13), words: 'The second visit', reverse_rate: 20, reminded_on: today() })).data[0]
  const charge = async (x) => (await boss.get(`cp_charges?id=eq.${x.id}&select=due_on,words,reverse_rate,reminded_on`)).data[0]
  is('each of several has its own', [await charge(one), await charge(two)], [{ due_on: null, words: '', reverse_rate: null, reminded_on: null }, { due_on: today(13), words: 'The second visit', reverse_rate: 20, reminded_on: today() }])
  await boss.set(`cp_charges?id=eq.${one.id}`, { due_on: today(4), reminded_on: today() })
  is('and being reminded of one changes nothing of what has been invoiced', (await boss.get(`cp_money?id=eq.${j.id}&select=invoice_pence,vat_pence,invoiced_on,due_on`)).data, [{ invoice_pence: 13500, vat_pence: 1800, invoiced_on: today(-1), due_on: null }])
  is('within reason, those as well', [(await boss.set(`cp_charges?id=eq.${two.id}`, { words: 'x'.repeat(2001) })).ok, (await boss.set(`cp_charges?id=eq.${two.id}`, { reverse_rate: 101 })).ok], [false, false])
  is('an employee has none of them', [await fetched(sam2, 'charges'), (await sam2.set(`cp_charges?id=eq.${two.id}`, { words: 'Free' })).rows], [undefined, 0])
  // when somebody was asked about a certificate that is due again
  const c = (await boss.add('cp_certs', { job_id: j.id, kind: 'EICR', number: 'E-90', next_on: today(20) })).data[0]
  is('nobody has been asked about a certificate until they have', c.asked_on ?? (await boss.get(`cp_certs?id=eq.${c.id}&select=asked_on`)).data[0].asked_on, null)
  await boss.set(`cp_certs?id=eq.${c.id}`, { asked_on: today() })
  is('and the day that they were is kept', (await fetched(boss, 'certs')).find((x) => x.id === c.id)?.asked_on, today())
  await boss.del(`cp_jobs?id=eq.${j.id}`)
}

// ── the archive ──
{
  const c = (await boss.add('cp_clients', { name: 'Miss Winters', phone: '07700 900456', address: '9 Mill Lane', postcode: 'LS2 7AA' })).data[0]
  const j = (await boss.add('cp_jobs', { title: 'Garden lights', client_id: c.id, staff: [sam.id] })).data[0]
  const filed = async () => (await boss.get(`cp_jobs?id=eq.${j.id}&select=filed`)).data[0].filed
  const note = (await sam2.add('cp_notes', { job_id: j.id, text: 'Keys are with next door' })).data[0]
  const path = `jobs/${j.id}/${id()}.jpg`
  await sam2.put(path, 'image/jpeg')
  const photo = (await sam2.add('cp_files', { job_id: j.id, kind: 'after', path, name: 'After.jpg', type: 'image/jpeg' })).data[0]
  is('a job that is going on has its client as they are', await filed(), null)
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'finished' })
  is('and one that is finished', await filed(), null)
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'closed' })
  is('put away, it keeps them as they were', [(await filed()).name, (await filed()).phone, (await filed()).postcode], ['Miss Winters', '07700 900456', 'LS2 7AA'])
  await boss.set(`cp_clients?id=eq.${c.id}`, { name: 'Mrs Hill', phone: '07700 900789' })
  await boss.set(`cp_jobs?id=eq.${j.id}`, { access: 'Side gate', filed: { name: 'Made up' } })
  is('whatever happens to them, or to the job, afterwards', (await filed()).name, 'Miss Winters')
  is('what is on it cannot be changed by whoever did it', [(await sam2.set(`cp_notes?id=eq.${note.id}`, { text: 'x' })).ok, (await sam2.del(`cp_notes?id=eq.${note.id}`)).ok, (await sam2.del(`cp_files?id=eq.${photo.id}`)).ok, (await sam2.set(`cp_files?id=eq.${photo.id}`, { caption: 'x' })).ok], [false, false, false, false])
  is('nor its photos taken out of the store', [(await sam2.drop(path)).ok, (await sam2.file(path)).ok], [false, true])
  is('and they are told why', /archived, so its records/.test((await sam2.del(`cp_notes?id=eq.${note.id}`)).data.message ?? ''))
  is('one that was written with no signal still goes in', (await sam2.add('cp_notes', { job_id: j.id, text: 'Late' })).ok)
  is('the creator can still add a certificate and put things right', [(await boss.add('cp_certs', { job_id: j.id, kind: 'EIC' })).ok, (await boss.set(`cp_notes?id=eq.${note.id}`, { text: 'Keys are with number 7' })).rows], [true, 1])
  const no = await boss.del(`cp_jobs?id=eq.${j.id}`)
  is('it cannot be deleted, even by the creator, until it is brought back out', [no.ok, /Restore it before/.test(no.data.message ?? ''), (await boss.get(`cp_jobs?id=eq.${j.id}`)).rows], [false, true, 1])
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'finished' })
  is('brought back out, it goes by the client as they are now', await filed(), null)
  is('and is theirs to change again', (await sam2.set(`cp_notes?id=eq.${note.id}`, { text: 'Keys are back' })).rows, 1)
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'closed' })
  is('put away again, it is as they are by then', (await filed()).name, 'Mrs Hill')
  const gone = await boss.del(`cp_clients?id=eq.${c.id}`)
  is('nor can whoever it was for', [gone.ok, /Archive the client instead/.test(gone.data.message ?? '')], [false, true])
}

// ── certificates that are for a client, and what is linked ──
{
  const c = (await boss.add('cp_clients', { name: 'Dr Shaw' })).data[0]
  const j = (await boss.add('cp_jobs', { title: 'EICR', client_id: c.id, staff: [sam.id] })).data[0]
  const path = `boss/certs/${id()}.pdf`
  await boss.put(path, 'application/pdf')
  const f = (await boss.add('cp_files', { kind: 'certificate', path, name: 'EICR.pdf', type: 'application/pdf', hidden: true })).data[0]
  const x = (await boss.add('cp_certs', { client_id: c.id, kind: 'EICR', number: 'E-1', file_id: f.id, eproject: 'ep-1' })).data[0]
  is('one can be on file for a client with no job', [x.job_id, x.client_id], [null, c.id])
  is('it is for one or the other', [(await boss.add('cp_certs', { kind: 'EICR' })).ok, (await boss.add('cp_certs', { kind: 'EICR', client_id: c.id, job_id: j.id })).ok], [false, false])
  is('and nobody else sees it, or its PDF', [(await sam2.get(`cp_certs?id=eq.${x.id}`)).rows, (await sam2.get(`cp_files?id=eq.${f.id}`)).rows, (await sam2.file(path)).ok], [0, 0, false])
  await boss.set(`cp_certs?id=eq.${x.id}`, { client_id: null, job_id: j.id })
  is('put with a job, whoever is on it can read it', [(await sam2.get(`cp_certs?id=eq.${x.id}`)).rows, (await sam2.get(`cp_files?id=eq.${f.id}&select=job_id,hidden`)).data, (await sam2.file(path)).ok], [1, [{ job_id: j.id, hidden: false }], true])
  await boss.set(`cp_certs?id=eq.${x.id}`, { client_id: c.id, job_id: null })
  is('and taken off it again, they cannot', [(await sam2.get(`cp_files?id=eq.${f.id}`)).rows, (await sam2.file(path)).ok], [0, false])
  is('a client with a certificate stays', (await boss.del(`cp_clients?id=eq.${c.id}`)).ok, false)
  const link = (await boss.add('cp_links', { kind: 'cert', eproject: 'ep-1', cert_id: x.id })).data[0]
  is('the same thing is linked once', (await boss.add('cp_links', { kind: 'cert', eproject: 'ep-1' })).ok, false)
  await boss.del(`cp_certs?id=eq.${x.id}`)
  is('and the link stays when it has been deleted, so that it is not brought back', (await boss.get(`cp_links?id=eq.${link.id}&select=eproject,cert_id`)).data, [{ eproject: 'ep-1', cert_id: null }])
  is('employees are told nothing of links', [(await sam2.get('cp_links?select=id')).rows, (await sam2.add('cp_links', { kind: 'cert', eproject: 'mine' })).ok], [0, false])
}

// ── measures ──
{
  await sql('delete from cp_alerts')
  const [van, tools, count] = [id(), id(), id()]
  const from_on = `${today().slice(0, 8)}01`
  const checks = [{ id: van, name: 'Van clean', about: '', photo: true, pence: 1000 }, { id: tools, name: 'Tools tagged', about: '', photo: false, pence: 500 }, { id: count, name: 'Ten certificates', about: '', photo: false, pence: 0, metric: 'certs', at: 10 }]
  const b = (await boss.add('cp_bonuses', { name: 'Standards', metric: 'count', steps: [{ at: 3, pence: 0 }], checks })).data[0]
  const one = { bonus_id: b.id, check_id: van, staff_id: sam.id, from_on }
  is('an employee sees the measures', (await sam2.get(`cp_bonuses?id=eq.${b.id}&select=checks`)).data[0].checks.map((c) => c.name), ['Van clean', 'Tools tagged', 'Ten certificates'])
  is('but cannot change them', (await sam2.set(`cp_bonuses?id=eq.${b.id}`, { checks: [] })).rows, 0)
  is('and is told how they are doing at the ones that are counted', (await sam2.rpc('cp_measures', { from_on: today(-30), to_on: today() })).data.some((m) => m.metric === 'certs'), (await boss.rpc('cp_measures', { from_on: today(-30), to_on: today() })).data.some((m) => m.metric === 'certs' && m.staff_id === sam.id))
  const said = await sam2.add('cp_answers', { ...one, said: 'not', note: 'Rained off' })
  is('they say that it is not done', [said.ok, (await boss.told('measure')).map((x) => [x.title, x.text])], [true, [['Sam did not complete: Van clean', 'Rained off']]])
  const a = said.data[0]
  is('and then that it is', [(await sam2.set(`cp_answers?id=eq.${a.id}`, { said: 'done', note: '' })).rows, (await boss.told('measure'))[0].title], [1, 'Sam completed: Van clean'])
  const path = `staff/${sam.id}/${id()}.jpg`
  await sam2.put(path, 'image/jpeg')
  const photo = await sam2.add('cp_files', { staff_id: sam.id, kind: 'photo', path, name: 'Van.jpg', type: 'image/jpeg', for_id: a.id })
  is('with a photo to show it, which the creator sees', [photo.ok, (await boss.get(`cp_files?for_id=eq.${a.id}`)).rows, (await boss.file(path)).ok], [true, 1, true])
  is('and the others do not', [(await jo.get(`cp_files?for_id=eq.${a.id}`)).rows, (await jo.file(path)).ok, (await jo.get(`cp_answers?id=eq.${a.id}`)).rows], [0, false, 0])
  is('they cannot tick it off themselves', [(await sam2.add('cp_ticks', { ...one, passed: true })).ok, (await boss.get(`cp_ticks?bonus_id=eq.${b.id}`)).rows], [false, 0])
  is('or say it for somebody else', (await sam2.add('cp_answers', { ...one, staff_id: jo.id, said: 'done' })).ok, false)
  is('or for one that is counted, or that there is not', [(await sam2.add('cp_answers', { ...one, check_id: count, said: 'done' })).ok, (await sam2.add('cp_answers', { ...one, check_id: id(), said: 'done' })).ok], [false, false])
  const t = (await boss.add('cp_ticks', { ...one, passed: false, reply: 'The racking is still untidy' })).data[0]
  is('sent back, they are told why', [t.by_id, (await sam2.told('measure')).map((x) => [x.title, x.text])], [boss.id, [['Not signed off: Van clean', 'The racking is still untidy']]])
  is('and cannot change what was said', [(await sam2.set(`cp_ticks?id=eq.${t.id}`, { passed: true })).rows, (await sam2.del(`cp_ticks?id=eq.${t.id}`)).rows, (await boss.get(`cp_ticks?id=eq.${t.id}&select=passed`)).data[0].passed], [0, 0, false])
  is('they can answer it again', (await sam2.set(`cp_answers?id=eq.${a.id}`, { note: 'Tidied' })).rows, 1)
  await boss.set(`cp_ticks?id=eq.${t.id}`, { passed: true, reply: '' })
  is('ticked off, they are told', (await sam2.told('measure'))[0].title, 'Signed off: Van clean')
  is('and it is as it was from then on, with its photos', [(await sam2.set(`cp_answers?id=eq.${a.id}`, { said: 'not' })).ok, (await sam2.del(`cp_files?id=eq.${photo.data[0].id}`)).ok, (await sam2.drop(path)).ok, (await boss.file(path)).ok], [false, false, false, true])
  is('nobody else is told how they did', (await jo.get(`cp_ticks?bonus_id=eq.${b.id}`)).rows, 0)
  await boss.set(`cp_bonuses?id=eq.${b.id}`, { who: 'team' })
  is('unless the team shares it', [(await jo.get(`cp_ticks?bonus_id=eq.${b.id}`)).rows, (await jo.get(`cp_answers?bonus_id=eq.${b.id}`)).rows], [1, 1])
  await boss.set(`cp_bonuses?id=eq.${b.id}`, { who: 'each', staff: [jo.id] })
  is('one that is not for them is not theirs to answer', (await sam2.add('cp_answers', { ...one, check_id: tools, said: 'done' })).ok, false)
  await boss.del(`cp_bonuses?id=eq.${b.id}`)
  is('with the bonus gone, so is all that was said about it', [(await boss.get('cp_answers?select=id')).rows, (await boss.get('cp_ticks?select=id')).rows], [0, 0])
}

// ── measures that are done every day, and the creator's own ──
{
  await sql('delete from cp_alerts')
  const [van, ppe] = [id(), id()]
  const since = today(-20)
  const checks = [{ id: van, name: 'Van check', about: '', photo: false, pence: 200, days: [1, 2, 3, 4, 5, 6, 7], since }, { id: ppe, name: 'Helmet worn', about: '', photo: false, pence: 0, days: [1, 3], since }]
  const b = (await boss.add('cp_bonuses', { name: 'Daily standards', metric: 'count', steps: [{ at: 2, pence: 0 }], pays: 'per', per_pence: 500, checks })).data[0]
  is('which days one is due on is kept with it', (await sam2.get(`cp_bonuses?id=eq.${b.id}&select=checks`)).data[0].checks.map((c) => [c.days, c.since]), checks.map((c) => [c.days, c.since]))
  const on = (n, check_id = van) => ({ bonus_id: b.id, check_id, staff_id: sam.id, from_on: today(-n) })
  const said = [await sam2.add('cp_answers', { ...on(3), said: 'done' }), await sam2.add('cp_answers', { ...on(2), said: 'done' }), await sam2.add('cp_answers', { ...on(2, ppe), said: 'done' })]
  is('each day is answered by itself', [said.map((x) => x.ok), (await boss.get(`cp_answers?bonus_id=eq.${b.id}`)).rows], [[true, true, true], 3])
  is('and the creator is told once, however many there are', (await boss.told('measure')).map((x) => [x.title, x.text, x.page]), [['Sam has daily measures to sign off', 'Check them whenever it suits you', 'bonus']])
  await sql('update cp_alerts set read_at = now()')
  await sam2.add('cp_answers', { ...on(1), said: 'done' })
  is('and again once that has been read', [(await boss.told('measure')).length, await sql(`select count(*) from cp_alerts where kind = 'measure' and read_at is null and to_id = '${boss.id}'`)], [1, '1'])
  const day = await sql(`select to_char('${today(-4)}'::date, 'Dy FMDD Mon')`)
  await sam2.add('cp_answers', { ...on(4), said: 'not', note: 'Van in the garage' })
  is('one that was not done is told of with its day', (await boss.told('measure')).map((x) => [x.title, x.text])[0], [`Sam did not complete: Van check, ${day}`, 'Van in the garage'])
  is('days gone by can be ticked off at any time, answered or not', [(await boss.add('cp_ticks', [{ ...on(3), passed: true }, { ...on(2), passed: true }, { ...on(9), passed: true }])).rows, (await sam2.told('measure')).map((x) => [x.title, x.text])], [3, [['Daily measures signed off', 'Daily standards']]])
  is('one day ticked off leaves the others to be changed', [(await sam2.set(`cp_answers?bonus_id=eq.${b.id}&from_on=eq.${today(-3)}`, { said: 'not' })).ok, (await sam2.set(`cp_answers?bonus_id=eq.${b.id}&from_on=eq.${today(-1)}`, { note: 'Tyre pumped up' })).rows], [false, 1])
  await boss.add('cp_ticks', { ...on(1), passed: false, reply: 'No sign of the racking' })
  const last = await sql(`select to_char('${today(-1)}'::date, 'Dy FMDD Mon')`)
  is('one that is sent back is told of with its day', (await sam2.told('measure')).map((x) => [x.title, x.text])[0], [`Not signed off: Van check, ${last}`, 'No sign of the racking'])
  is('they still cannot tick one off', (await sam2.add('cp_ticks', { ...on(5), passed: true })).ok, false)
  is('or the same day twice', (await boss.add('cp_ticks', { ...on(3), passed: true })).ok, false)

  await sql('delete from cp_alerts')
  const own = (await boss.add('cp_bonuses', { name: 'My own', metric: 'jobs', steps: [{ at: 5, pence: 10000 }], staff: [boss.id] })).data[0]
  const mine = (await boss.add('cp_bonuses', { name: 'My day', metric: 'count', steps: [{ at: 1, pence: 1000 }], staff: [boss.id], checks: [checks[0]] })).data[0]
  is('the creator can have targets of their own, which nobody else sees', [!!own, (await sam2.get(`cp_bonuses?id=in.(${own.id},${mine.id})`)).rows, (await jo.get(`cp_bonuses?id=in.(${own.id},${mine.id})`)).rows], [true, 0, 0])
  const me = { bonus_id: mine.id, check_id: van, staff_id: boss.id, from_on: today() }
  is('say that it is done and tick it off in one go', [(await boss.add('cp_answers', { ...me, said: 'done' })).ok, (await boss.add('cp_ticks', { ...me, passed: true })).ok], [true, true])
  is('open it again', [(await boss.del(`cp_ticks?bonus_id=eq.${mine.id}`)).rows, (await boss.del(`cp_answers?bonus_id=eq.${mine.id}`)).rows], [1, 1])
  is('and be given what they have earned', (await boss.add('cp_awards', { staff_id: boss.id, bonus_id: own.id, title: 'My own', pence: 10000, from_on: today(-30), to_on: today() })).ok)
  is('without being told what they have just done', (await boss.get('cp_alerts?select=title')).rows, 0)
  is('and nobody else sees what they were given', (await sam2.get(`cp_awards?bonus_id=eq.${own.id}`)).rows, 0)
  for (const x of [b, own, mine]) await boss.del(`cp_bonuses?id=eq.${x.id}`)
  await sql(`delete from cp_awards where title = 'My own'`)
}
// ── tasks ──
{
  await sql('delete from cp_alerts')
  const b = (await boss.add('cp_bonuses', { name: 'Monthly', metric: 'jobs', steps: [{ at: 1, pence: 5000 }] })).data[0]
  const t = (await boss.add('cp_todos', { title: 'Clean the van', about: 'Inside and out', staff: [sam.id], every: 'week', starts_on: today(3), bonus_id: b.id })).data[0]
  is('the creator sends somebody a task, with a photo wanted unless they say not', [t.photo, t.by_id, t.since], [true, boss.id, {}])
  is('who is told of it, and when it is due', (await sam2.told('task')).map((x) => [x.title, /^Every week, next due \w{3} \d/.test(x.text), x.page]), [['New task: Clean the van', true, 'tasks']])
  is('and sees it', (await sam2.get(`cp_todos?id=eq.${t.id}`)).rows, 1)
  is('and nobody else does', [(await jo.get(`cp_todos?id=eq.${t.id}`)).rows, (await jo.told('task')).length], [0, 0])
  is('an employee cannot set one, change one or take one away', [(await sam2.add('cp_todos', { title: 'Mine', starts_on: today() })).ok, (await sam2.set(`cp_todos?id=eq.${t.id}`, { photo: false })).rows, (await sam2.del(`cp_todos?id=eq.${t.id}`)).rows], [false, 0, 0])
  is('it is needed for a bonus or pays by itself, and not both', (await boss.add('cp_todos', { title: 'Both', starts_on: today(), bonus_id: b.id, pence: 100 })).ok, false)
  const one = { todo_id: t.id, staff_id: sam.id, due_on: today(3) }
  const mark = id()
  const early = await sam2.add('cp_dones', { ...one, id: mark, said: 'done' })
  is('it cannot be sent as done with no photo', [early.ok, early.data.message], [false, 'This task needs a photo before it can be sent as completed.'])
  is('but they can say that it is not', (await sam2.add('cp_dones', { ...one, id: mark, said: 'not', note: 'Away' })).ok)
  const path = `staff/${sam.id}/${id()}.jpg`
  await sam2.put(path, 'image/jpeg')
  const photo = await sam2.add('cp_files', { staff_id: sam.id, kind: 'photo', path, name: 'Van.jpg', type: 'image/jpeg', for_id: mark })
  is('with a photo it can', [photo.ok, (await sam2.set(`cp_dones?id=eq.${mark}`, { said: 'done', note: '' })).rows], [true, 1])
  is('and the creator is told', (await boss.told('task')).map((x) => [x.title, x.text]), [['Sam completed: Clean the van', 'Ready for you to check and sign off']])
  is('they are not told of their own photo', (await sam2.told('paper')).length, 0)
  is('nobody else sees any of that', [(await jo.get(`cp_dones?id=eq.${mark}`)).rows, (await jo.get(`cp_files?for_id=eq.${mark}`)).rows, (await jo.file(path)).ok, (await boss.file(path)).ok], [0, 0, false, true])
  is('they cannot say it for somebody else, or for a task that is not theirs', [(await sam2.add('cp_dones', { ...one, staff_id: jo.id, said: 'not' })).ok, (await jo.add('cp_dones', { ...one, staff_id: jo.id, said: 'not' })).ok], [false, false])
  is('and cannot sign it off themselves', [(await sam2.add('cp_passes', { ...one, passed: true })).ok, (await boss.get(`cp_passes?todo_id=eq.${t.id}`)).rows], [false, 0])
  const p = (await boss.add('cp_passes', { ...one, passed: false, reply: 'The back is still full' })).data[0]
  is('sent back, they are told why', [p.by_id, (await sam2.told('task'))[0].title, (await sam2.told('task'))[0].text], [boss.id, 'Returned to you: Clean the van', 'The back is still full'])
  is('and can send it again', [(await sam2.set(`cp_dones?id=eq.${mark}`, { note: 'Emptied' })).rows, (await sam2.set(`cp_passes?id=eq.${p.id}`, { passed: true })).rows], [1, 0])
  await boss.set(`cp_passes?id=eq.${p.id}`, { passed: true, reply: '' })
  is('signed off, they are told', (await sam2.told('task'))[0].title, 'Signed off: Clean the van')
  const after = await sam2.set(`cp_dones?id=eq.${mark}`, { said: 'not' })
  is('and it stays as it was, with its photo', [after.data.message, (await sam2.del(`cp_files?id=eq.${photo.data[0].id}`)).ok, (await sam2.drop(path)).ok, (await boss.file(path)).ok], ['This task has been signed off, so it can no longer be changed.', false, false, true])
  is('it pays nothing by itself', (await boss.get(`cp_awards?id=eq.${p.id}`)).rows, 0)
  // somebody added later is asked for nothing from before
  await boss.set(`cp_todos?id=eq.${t.id}`, { staff: [sam.id, jo.id] })
  is('whoever is added is told, from that day on', [(await jo.told('task')).map((x) => x.title), Object.keys((await boss.get(`cp_todos?id=eq.${t.id}`)).data[0].since)], [['New task: Clean the van'], [jo.id]])
  await sql('delete from cp_alerts')
  await boss.set(`cp_todos?id=eq.${t.id}`, { bonus_id: null, ends_on: today(60) })
  is('what does not change what they do is not told of', (await sam2.told('task')).length, 0)
  await boss.set(`cp_todos?id=eq.${t.id}`, { title: 'Clean the van and the racking' })
  is('and what does is', (await sam2.told('task')).map((x) => x.title), ['Task updated: Clean the van and the racking'])
  // one that pays by itself
  const paid = (await boss.add('cp_todos', { title: 'Label the board', staff: [sam.id], starts_on: today(), photo: false, pence: 2500, paid_by: 'cash' })).data[0]
  is('one that wants no photo is sent without', (await sam2.add('cp_dones', { todo_id: paid.id, staff_id: sam.id, due_on: today(), said: 'done' })).ok)
  const q = (await boss.add('cp_passes', { todo_id: paid.id, staff_id: sam.id, due_on: today(), passed: true })).data[0]
  is('and pays as it is signed off', (await sam2.get(`cp_awards?id=eq.${q.id}&select=title,pence,paid_by,paid_on`)).data, [{ title: 'Task: Label the board', pence: 2500, paid_by: 'cash', paid_on: null }])
  await boss.set(`cp_passes?id=eq.${q.id}`, { passed: false })
  is('taken back, so is that', (await boss.get(`cp_awards?id=eq.${q.id}`)).rows, 0)
  await boss.set(`cp_passes?id=eq.${q.id}`, { passed: true })
  await boss.set(`cp_awards?id=eq.${q.id}`, { paid_on: today() })
  await boss.del(`cp_passes?id=eq.${q.id}`)
  is('unless it has been paid', (await boss.get(`cp_awards?id=eq.${q.id}`)).rows, 1)
  const more = (await boss.add('cp_todos', { title: 'Tidy the store', staff: [sam.id], starts_on: today(), photo: false, pence: 500 })).data[0]
  const done = (await boss.add('cp_passes', { todo_id: more.id, staff_id: sam.id, due_on: today(), passed: true })).data[0]
  await boss.del(`cp_todos?id=eq.${more.id}`)
  is('and with the task itself deleted they keep it, paid or not', [(await boss.get(`cp_passes?id=eq.${done.id}`)).rows, (await sam2.get(`cp_awards?id=eq.${done.id}&select=title,pence,paid_on`)).data], [0, [{ title: 'Task: Tidy the store', pence: 500, paid_on: null }]])
  // one for everybody
  const every = (await boss.add('cp_todos', { title: 'Read the new rules', starts_on: today(7) })).data[0]
  is('one for everybody is for every employee, and not for the creator', [(await sam2.get(`cp_todos?id=eq.${every.id}`)).rows, (await jo.get(`cp_todos?id=eq.${every.id}`)).rows, (await jo.told('task'))[0]?.title, (await boss.told('task')).some((x) => /new rules/.test(x.title))], [1, 1, 'New task: Read the new rules', false])
  // one of the creator's own
  await sql('delete from cp_alerts')
  const own = (await boss.add('cp_todos', { title: 'Send the VAT return', staff: [boss.id], starts_on: today(), pence: 500 })).data[0]
  is('the creator can send one to themselves, and nobody is told', [own.staff, (await boss.told('task')).length, (await sam2.told('task')).length], [[boss.id], 0, 0])
  is('no employee can see it', [(await sam2.get(`cp_todos?id=eq.${own.id}`)).rows, (await jo.get(`cp_todos?id=eq.${own.id}`)).rows], [0, 0])
  const did = (await boss.add('cp_dones', { todo_id: own.id, staff_id: boss.id, due_on: today(), said: 'done', note: 'Sent' })).data[0]
  is('they say that it is done, which is told to nobody and pays nothing', [did.said, (await boss.told('task')).length, (await boss.get(`cp_awards?staff_id=eq.${boss.id}`)).rows], ['done', 0, 0])
  is('no employee can see that either, or say it for them', [(await sam2.get(`cp_dones?id=eq.${did.id}`)).rows, (await sam2.add('cp_dones', { todo_id: own.id, staff_id: boss.id, due_on: today(1), said: 'done' })).ok], [0, false])
  is('and can take it back', (await boss.del(`cp_dones?id=eq.${did.id}`)).rows, 1)
  await boss.del(`cp_bonuses?id=eq.${b.id}`)
  await boss.del(`cp_todos?id=eq.${t.id}`)
  is('with the task gone, so is all that was said about it', [(await boss.get(`cp_dones?todo_id=eq.${t.id}`)).rows, (await boss.get(`cp_passes?todo_id=eq.${t.id}`)).rows], [0, 0])
  sql('delete from cp_todos; delete from cp_awards')
}

// ── equipment lists ──
{
  await sql('delete from cp_alerts')
  const kit = (await boss.add('cp_kit', { kind: 'tester', name: 'Multifunction tester' })).data[0]
  const items = [{ id: id(), name: 'Multifunction tester', ident: 'SN 1', qty: 1, state: 'good', note: '', given_on: today(), back_on: null, kit_id: kit.id }, { id: id(), name: 'Van keys', ident: '', qty: 2, state: 'good', note: '', given_on: today(), back_on: null, kit_id: null }]
  const h = (await boss.add('cp_handovers', { staff_id: sam.id, items, words: 'I have been given all of this.', signed_name: 'Forged', signed_at: today() })).data[0]
  is('a new list is signed by nobody, whatever it says', [h.rev, h.signed_name, h.signed_at], [1, '', null])
  is('whoever it is for is told', (await sam2.told('handover')).map((x) => [x.title, x.text, x.page]), [['Equipment list to check and sign', '2 items', 'kit']])
  await boss.set(`cp_kit?id=eq.${kit.id}`, { staff_id: sam.id })
  is('and is not told again of each thing on it', (await sam2.told('kit')).length, 0)
  is('nobody else sees it', [(await sam2.get(`cp_handovers?id=eq.${h.id}`)).rows, (await jo.get(`cp_handovers?id=eq.${h.id}`)).rows], [1, 0])
  is('only one at a time can be waiting', (await boss.add('cp_handovers', { staff_id: sam.id, items })).ok, false)
  is('an employee cannot make one, or take one away', [(await jo.add('cp_handovers', { staff_id: jo.id, items: [] })).ok, (await sam2.del(`cp_handovers?id=eq.${h.id}`)).rows], [false, 0])
  await sam2.set(`cp_handovers?id=eq.${h.id}`, { items: [], words: 'Nothing', query: 'I only have one key' })
  is('or change what is on it, but can say what is wrong', (await boss.get(`cp_handovers?id=eq.${h.id}&select=items,words,rev,query`)).data.map((x) => [x.items.map((i) => [i.name, i.qty]), x.words, x.rev, x.query]), [[[['Multifunction tester', 1], ['Van keys', 2]], 'I have been given all of this.', 1, 'I only have one key']])
  is('which the creator is told', (await boss.told('handover')).map((x) => [x.title, x.text]), [['Sam has a query about their equipment list', 'I only have one key']])
  const sign = async (who, whose, list, rev) => {
    const path = `staff/${whose}/${id()}.png`
    await who.put(path)
    const f = (await who.add('cp_files', { staff_id: whose, kind: 'signature', path, name: 'Signature.png', type: 'image/png', for_id: list })).data[0]
    return { f, path, done: await who.set(`cp_handovers?id=eq.${list}`, { signed_name: 'Sam Carter', sign_id: f.id, signed_rev: rev }) }
  }
  items[1].qty = 1
  await boss.set(`cp_handovers?id=eq.${h.id}`, { items })
  is('put right, it is another one to look at', (await boss.get(`cp_handovers?id=eq.${h.id}&select=rev,query`)).data, [{ rev: 2, query: '' }])
  is('so what they were looking at before cannot be signed', (await sign(sam2, sam.id, h.id, 1)).done.data.message, 'This equipment list was changed before it was signed. Check the latest version and sign it again.')
  is('nor can it be signed with no signature', (await sam2.set(`cp_handovers?id=eq.${h.id}`, { signed_name: 'Sam Carter', sign_id: kit.id, signed_rev: 2 })).ok, false)
  const { f, path, done } = await sign(sam2, sam.id, h.id, 2)
  is('they sign it', [done.ok, done.data[0].signed_name, done.data[0].signed_by, Date.now() - Date.parse(done.data[0].signed_at) < 60000], [true, 'Sam Carter', sam.id, true])
  is('and the creator is told', (await boss.told('handover'))[0].title, 'Sam signed their equipment list')
  is('from then on nobody can change it, the creator included', [(await sam2.set(`cp_handovers?id=eq.${h.id}`, { signed_name: 'x' })).ok, (await boss.set(`cp_handovers?id=eq.${h.id}`, { items: [] })).ok, (await boss.del(`cp_handovers?id=eq.${h.id}`)).ok], [false, false, false])
  is('or its signature', [(await sam2.del(`cp_files?id=eq.${f.id}`)).ok, (await boss.del(`cp_files?id=eq.${f.id}`)).ok, (await sam2.drop(path)).ok, (await boss.file(path)).ok, (await jo.file(path)).ok], [false, false, false, true, false])
  // changed since: a new one
  const next = (await boss.add('cp_handovers', { staff_id: sam.id, items: items.slice(0, 1), words: 'I have been given all of this.' })).data[0]
  is('to change it is to make a new one, with the old one kept', [(await sam2.get('cp_handovers?select=id')).rows, next.signed_at], [2, null])
  await sql('delete from cp_alerts')
  const here = await sign(boss, sam.id, next.id, 1)
  is('it can be signed on the creator’s own device, which it says', [here.done.data[0].signed_by, (await sam2.told('handover')).map((x) => [x.title, x.text])], [boss.id, [['Your equipment list has been signed', '1 item, signed in person as Sam Carter']]])
  const third = (await boss.add('cp_handovers', { staff_id: sam.id, items: [] })).data[0]
  is('one that nobody has signed can be thrown away', (await boss.del(`cp_handovers?id=eq.${third.id}`)).rows, 1)
  sql(`alter table cp_files disable trigger user; update cp_files set created_at = now() - interval '15 days' where id = '${f.id}'; alter table cp_files enable trigger user`)
  await boss.rpc('cp_loose')
  is('and its signature is not cleared away', (await boss.get(`cp_files?id=eq.${f.id}`)).rows, 1)
  const gone = await join('leaver')
  sql(`insert into cp_staff (id, name) values ('${gone.id}', 'Leaver') on conflict do nothing; insert into cp_files (id, staff_id, kind, path) values ('${third.id}', '${gone.id}', 'signature', 'staff/x/y.png'); insert into cp_handovers (staff_id, signed_name, signed_at, sign_id) values ('${gone.id}', 'Leaver', now(), '${third.id}')`)
  is('somebody whose account is deleted takes theirs with them', [(await call(`/auth/v1/admin/users/${gone.id}`, { token: SERVICE, key: SERVICE, method: 'DELETE' })).ok, sql(`select count(*) from cp_handovers where staff_id = '${gone.id}'`)], [true, '0'])
}
{
  const got = (await boss.rpc('cp_pull')).data
  is('all of it is fetched at once', ['payments', 'charges', 'links', 'answers', 'ticks', 'todos', 'dones', 'passes', 'handovers'].every((t) => t in got.counts))
}

// ── what a customer asks for in EProject, and the calendar here ──
{
  const creators = sql('select private.creators_firm()')
  const ahead = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
  const [d1, d2, d3, d4] = [20, 21, 22, 23].map(ahead)
  const wendy = await join('wendy', { role: 'customer' })
  sql(`update profiles set phone = '01632 960555' where id = '${wendy.id}'`)
  const ask = async (more = {}) => {
    const r = (await wendy.add('requests', { kind: 'work', firm_id: creators, title: 'Car charger', details: 'On the drive', place: '4 Test Lane', ...more })).data[0]
    await wendy.rpc('send_request', { request: r.id })
    return r
  }
  const how = async (r, what = 'status,day,half') => (await boss.get(`requests?id=eq.${r.id}&select=${what}`)).data[0]
  const jobOf = async (r) => (await boss.get(`cp_jobs?id=eq.${r.id}&select=title,status,urgent,address,due_on,client_id,about,number`)).data[0]
  const visits = async (r) => (await boss.get(`cp_visits?job_id=eq.${r.id}&select=id,starts,ends,staff&order=starts`)).data
  const local = (v) => sql(`select to_char('${v.starts}'::timestamptz at time zone 'Europe/London', 'YYYY-MM-DD HH24:MI') || '-' || to_char('${v.ends}'::timestamptz at time zone 'Europe/London', 'HH24:MI')`)
  sql('delete from cp_alerts where kind = \'request\'')
  const r1 = await ask({ days: [{ day: d1, half: 'am' }, { day: d2, half: '' }], priority: true })
  const told = async () => (await boss.get('cp_alerts?kind=eq.request&select=title,text,page,read_at&order=at.desc')).data
  is('the creator is told of it here, with the days', (await told()).map((a) => [a.title, a.page, a.read_at, /^Priority · Wendy · Would like .+, in the morning or .+ · 4 Test Lane$/i.test(a.text)]), [['Customer request: Car charger', 'requests', null, true]])
  is('it is not a job until it is said yes to', !!(await jobOf(r1)), false)
  is('said yes to for a day, it is a job for that customer, put first', [(await boss.rpc('move_request', { request: r1.id, what: { day: d1, half: 'am' } })).ok, await jobOf(r1).then((j) => [j?.title, j?.status, j?.urgent, j?.address, j?.due_on, /^Requested by the customer in EProject\.\nOn the drive$/.test(j?.about), !!j?.number])], [true, ['Car charger', 'booked', true, '4 Test Lane', d1, true, true]])
  const made = (await boss.get(`cp_clients?email=eq.${encodeURIComponent(wendy.email)}&select=id,phone,address`)).data
  is('and they are a client here', [made.length, made[0]?.phone, made[0]?.id === (await jobOf(r1)).client_id], [1, '01632 960555', true])
  is('it is in the calendar, that morning, for the creator', (await visits(r1)).map((v) => [local(v), v.staff]), [[`${d1} 08:00-12:00`, [boss.id]]])
  is('and there is nothing left to be told of', (await told()).filter((a) => !a.read_at).length, 0)
  const v = (await visits(r1))[0]
  is('moved in the calendar, the customer has the new day', [(await boss.set(`cp_visits?id=eq.${v.id}`, { starts: at(d3, '13:00'), ends: at(d3, '15:00') })).rows, (await wendy.get(`requests?id=eq.${r1.id}&select=status,day,half`)).data], [1, [{ status: 'accepted', day: d3, half: 'pm' }]])
  is('given to somebody else, it is the same day', [(await boss.set(`cp_visits?id=eq.${v.id}`, { staff: [sam.id] })).rows, await how(r1)], [1, { status: 'accepted', day: d3, half: 'pm' }])
  is('they ask for it to be moved, and it is still there', [(await wendy.rpc('other_days', { request: r1.id, suit: [{ day: d4, half: 'pm' }] })).ok, (await told())[0]?.title, (await visits(r1)).map(local)], [true, 'Request to reschedule: Car charger', [`${d3} 13:00-15:00`]])
  is('moved for them, it keeps its time and who is going', [(await boss.rpc('move_request', { request: r1.id, what: { day: d4, half: 'pm' } })).ok, (await visits(r1)).map((x) => [local(x), x.staff])], [true, [[`${d4} 13:00-15:00`, [sam.id]]]])
  is('other days are offered, and it stands until they choose', [(await boss.rpc('move_request', { request: r1.id, what: { offers: [{ day: d1, half: '' }, { day: d2, half: '' }] } })).ok, (await visits(r1)).map(local)], [true, [`${d4} 13:00-15:00`]])
  is('they choose, and it is there on that day', [(await wendy.rpc('choose_day', { request: r1.id, chosen: d2 })).ok, (await visits(r1)).map((x) => [local(x), x.staff]), (await told())[0]?.title], [true, [[`${d2} 08:00-16:30`, [sam.id]]], 'Date confirmed by the customer: Car charger'])
  is('taken out of the calendar, there is no day', [(await boss.del(`cp_visits?id=eq.${v.id}`)).rows, await how(r1), (await jobOf(r1)).status], [1, { status: 'accepted', day: null, half: '' }, 'new'])
  const own = (await (await as(sam.email, sam.id)).add('cp_visits', { job_id: r1.id, starts: at(d1, '09:00'), ends: at(d1, '10:00'), staff: [sam.id] }))
  is('what an employee puts in their own calendar is not a day for the customer', [own.ok, (await how(r1)).day], [true, null])
  const again = (await boss.add('cp_visits', { job_id: r1.id, kind: 'job', starts: at(d2, '09:00'), ends: at(d2, '11:00'), staff: [boss.id, sam.id] })).data[0]
  is('booked in again there, they have a day again', [await how(r1), (await how(r1, 'cp_visit')).cp_visit === again.id], [{ status: 'accepted', day: d2, half: 'am' }, true])
  is('finished there, it is done for them', [(await boss.set(`cp_jobs?id=eq.${r1.id}`, { status: 'finished' })).rows, !!(await how(r1, 'done_at')).done_at], [1, true])
  is('and not, if it was not', [(await boss.set(`cp_jobs?id=eq.${r1.id}`, { status: 'going' })).rows, (await how(r1, 'done_at')).done_at], [1, null])

  const r2 = await ask({ title: 'Garden lights' })
  await boss.rpc('answer_request', { request: r2.id, outcome: 'accepted' })
  is('said yes to with no day, it waits to be booked in', [(await jobOf(r2))?.status, (await visits(r2)).length, (await jobOf(r2))?.client_id === made[0]?.id], ['new', 0, true])
  await boss.rpc('answer_request', { request: r2.id, outcome: 'declined' })
  is('said no to after all, it is cancelled', (await jobOf(r2)).status, 'cancelled')
  await boss.rpc('move_request', { request: r2.id, what: { day: d1 } })
  is('and yes again, it is back', [(await jobOf(r2)).status, (await visits(r2)).length], ['booked', 1])
  is('the job deleted there, they have no day, and it is not made again', [(await boss.del(`cp_jobs?id=eq.${r2.id}`)).rows, await how(r2, 'status,day,cp_job,cp_visit'), await jobOf(r2)], [1, { status: 'accepted', day: null, cp_job: null, cp_visit: null }, undefined])
  await boss.rpc('move_request', { request: r2.id, what: { day: d2 } })
  is('until it is given a day here', [(await jobOf(r2))?.status, (await visits(r2)).length], ['booked', 1])

  await boss.add('jobs', { firm_id: creators, id: `drawn-${run}`, meta: { id: `drawn-${run}`, name: 'Drawn', siteAddress: '9 Drawn Road', postcode: 'AB1 2CD' }, data: { id: `drawn-${run}` }, updated: new Date().toISOString() })
  const before = (await boss.add('cp_jobs', { title: 'There before', eproject: `drawn-${run}` })).data[0]
  const r3 = await ask({ title: 'More sockets', kind: 'fault' })
  const j = (await boss.add('cp_jobs', { title: 'Drawn here', eproject: `drawn-${run}` })).data[0]
  await boss.rpc('move_request', { request: r3.id, what: { job: `drawn-${run}`, name: 'Drawn' } })
  await boss.rpc('move_request', { request: r3.id, what: { day: d3 } })
  is('on a job that has been made for it, that is the one booked in', [await jobOf(r3), (await boss.get(`cp_visits?job_id=eq.${j.id}&select=id`)).rows, (await how(r3, 'cp_job')).cp_job === j.id], [undefined, 1, true])
  await boss.rpc('answer_request', { request: r3.id, outcome: 'declined' })
  is('and it is not cancelled with the request', (await boss.get(`cp_jobs?id=eq.${j.id}&select=status`)).data[0].status, 'new')
  const r4 = await ask({ title: 'A light in the hall' })
  await boss.rpc('move_request', { request: r4.id, what: { job: `drawn-${run}`, name: 'Drawn' } })
  await boss.rpc('move_request', { request: r4.id, what: { day: d3 } })
  is('something else about the same place is a job of its own, by its own name', [(await boss.get(`cp_jobs?id=eq.${r4.id}&select=title,eproject`)).data[0], (await how(r4, 'cp_job')).cp_job === r4.id, (await boss.get(`cp_visits?job_id=eq.${before.id}&select=id`)).rows], [{ title: 'A light in the hall', eproject: `drawn-${run}` }, true, 0])

  // work by somebody else, which has to be looked at before it is said yes to. Only the server makes one of those
  const r5 = await ask({ title: 'A shower that was fitted before' })
  sql(`update requests set kind = 'add' where id = '${r5.id}'`)
  await boss.rpc('answer_request', { request: r5.id, outcome: 'visit', visit: 6000 })
  await boss.rpc('move_request', { request: r5.id, what: { day: d1, half: 'am' } })
  const look = (await boss.get(`cp_visits?job_id=eq.${r5.id}`)).data
  is('a day to look at something first is in the calendar as well', [await how(r5), look.map(local)], [{ status: 'visit', day: d1, half: 'am' }, [`${d1} 08:00-12:00`]])
  await boss.del(`cp_visits?id=eq.${look[0].id}`)
  is('taken out, they have no day', await how(r5), { status: 'visit', day: null, half: '' })
  await boss.add('cp_visits', look[0])
  is('put back, they have it again', [await how(r5), (await how(r5, 'cp_visit')).cp_visit === look[0].id], [{ status: 'visit', day: d1, half: 'am' }, true])

  // another company's customers are nothing to do with this one
  const evan = await join('evan', { role: 'engineer' })
  await evan.fn('join', {})
  const evansFirm = sql(`select firm_id from profiles where id='${evan.id}'`)
  if (evansFirm) {
    sql(`insert into papers (firm_id, job_id, paper_id, kind, number, title, total_pence, customer_email, by_name, ready) values ('${evansFirm}', 'x', 'x', 'quote', 'Q', 'x', 1, '${wendy.email}', 'Evan', true)`)
    sql(`insert into jobs (firm_id, id, meta, data, updated) values ('${evansFirm}', 'x', '{}', '{}', '2026-01-01')`)
  }
  sql('delete from cp_alerts where kind = \'request\'')
  const other = evansFirm && (await wendy.add('requests', { kind: 'fault', firm_id: evansFirm, title: 'Not for this company', days: [{ day: d1, half: '' }] })).data[0]
  if (other) await wendy.rpc('send_request', { request: other.id })
  if (other) sql(`update requests set status = 'accepted', day = '${d1}' where id = '${other.id}'`)
  is('what another company is asked for is not in here', [!!other, (await told()).length, other && (await jobOf(other))], [true, 0, undefined])
}

// ── two more who are only employees, for what follows ──
const employ = async (name) => {
  const called = `${name[0].toUpperCase()}${name.slice(1)} Hale`
  const r = await boss.fn('people', { do: 'invite', role: 'employee', email: mail(name), name: called, link: true })
  await call(`/auth/v1/admin/users/${r.data.id}`, { token: SERVICE, key: SERVICE, method: 'PUT', body: { password: PASS, email_confirm: true, user_metadata: { name: called, agreed: 'true' } } })
  return as(mail(name), r.data.id)
}
const [ben, amy] = [await employ('ben'), await employ('amy')]
const pull = async (who, t, since) => (await who.rpc('cp_pull', { only_these: [t], ...(since ? { since } : {}) })).data.rows[t] ?? []
const line = async (who, t, key) => (await pull(who, t)).find((x) => x.id === key)
/** What is said of a price: how much, that there is none, or nothing at all about it. */
const price = (row, k = 'pence') => (row ? (k in row ? row[k] : 'not said') : 'no such line')
const one = async (who, t, row) => (await who.add(`cp_${t}`, row)).data[0]
const jobFor = async (staff, more = {}) => one(boss, 'jobs', { title: 'Try', staff, ...more })
const stands = async (j) => (await boss.get(`cp_jobs?id=eq.${j.id}&select=status,returns`)).data.map((x) => [x.status, x.returns])[0]
/** What somebody has been told about something, latest first. */
const news = async (who, ref) => JSON.parse(sql(`select coalesce(json_agg(a.title order by a.at desc), '[]') from cp_alerts a where a.to_id = '${who.id}' and a.ref = '${ref}'`))
/** As if that much time had gone by since. */
const longAgo = (t, key, columns, by) => sql(`set session_replication_role = replica; update cp_${t} set ${columns.map((c) => `${c} = ${c} - interval '${by}'`).join(', ')} where ${key}`)

// ── the jobs on a build, which are jobs here as well ──
{
  // the company's own builds are those of the creator who has been here the longest: this one, and not one that another of these files has made
  sql(`set session_replication_role = replica; update profiles set created_at = (select min(created_at) from profiles) - interval '1 day' where id = '${boss.id}'`)
  const creators = sql('select private.creators_firm()')
  /** Somebody who draws for the company, on the team or not. */
  const draws = async (name, team) => {
    const called = `${name[0].toUpperCase()}${name.slice(1)} Field`
    await boss.fn('billing', { do: 'add-engineer', email: mail(name), name: called, link: true })
    const key = sql(`select id from profiles where email = '${mail(name)}'`)
    await call(`/auth/v1/admin/users/${key}`, { token: SERVICE, key: SERVICE, method: 'PUT', body: { password: PASS, email_confirm: true, user_metadata: { name: called, agreed: 'true' } } })
    sql(`update profiles set agreed_at = now() where id = '${key}'`)
    if (team) await boss.fn('people', { do: 'invite', role: 'employee', email: mail(name), name: called, link: true })
    return as(mail(name), key)
  }
  const [mat, una] = [await draws('mat', true), await draws('una', false)]
  is('two who draw for the company, and only one of them on the team', [(await mat.stand()).firm?.id, (await mat.stand()).team, (await una.stand()).firm?.id, (await una.stand()).team], [creators, true, creators, false])

  const here = `home-${run}`
  const day = today()
  const step = (n, more = {}) => ({ id: `s${n}`, pic: `p${n}-${run}`, w: 4, h: 3, view: 'plan', marks: [], words: `Do part ${n}. Then tidy up.`, ...more })
  const work = (key, more = {}) => ({ id: key, name: '', created: ago(0), steps: [step(1), step(2)], ...more })
  const about = { id: here, name: '4 Orchard Way', client: { name: `Robin Ash ${run}`, email: mail('robin'), phone: '01632 960111', address: '4 Orchard Way', postcode: 'BA13 4QQ' }, siteAddress: '4 Orchard Way\nWestbury', sitePostcode: 'BA13 4QQ' }
  let now = []
  /** The build as somebody's app saves it. */
  const save = async (who, explains, more = {}, build = here) => {
    const row = { meta: { id: build, name: about.name }, data: { ...about, ...more, id: build, explains }, updated: new Date().toISOString(), deleted_at: null }
    const r = sql(`select count(*) from jobs where firm_id = '${creators}' and id = '${build}'`) === '0' ? await who.add('jobs?select=id', { firm_id: creators, id: build, ...row }) : await who.set(`jobs?firm_id=eq.${creators}&id=eq.${build}&select=id`, row)
    if (build === here) now = explains
    return r.ok && r.rows === 1
  }
  /** The same jobs, with something changed about one of them, or about a scene of it. */
  const but = (key, fn) => now.map((e) => (e.id === key ? fn(structuredClone(e)) : e))
  const scene = (key, n, fn) => but(key, (e) => ({ ...e, steps: e.steps.map((s) => (s.id === `s${n}` ? fn(s) : s)) }))
  const job = async (key, what = 'title,status,about') => (await boss.get(`cp_jobs?id=eq.${key}&select=${what}`)).data[0]
  const rows = async (explain, what = 'step,words,done_at', build = here) => (await boss.get(`cp_scenes?eproject=eq.${build}&explain=eq.${explain}&select=${what}&order=sort`)).data
  const ticked = async (explain) => (await rows(explain)).map((x) => !!x.done_at)
  /** Which of its scenes the build is still to be told something about. */
  const untold = async (explain) => (await rows(explain, 'to_hear')).map((x) => x.to_hear)
  const heard = (s, x) => ({ ...s, done: x.done_at ? day : undefined, told: { at: x.ticked_at, done: !!x.done_at } })

  const one1 = id()
  is('a build is saved with a job that nobody has said anything about', [await save(mat, [work('e1')]), (await rows('e1')).length], [true, 0])
  is('or that is still being made: it is not here', [await save(mat, [work('e1', { over: 'soon' })]), (await rows('e1')).length], [true, 0])
  sql('delete from cp_alerts')
  is('it is to be here', await save(mat, [work('e1', { over: one1, say: 'Key is with the neighbour', urgent: true, due: today(3), who: `Sam Carter and ben` })]))
  const made = await job(one1, 'number,title,status,about,urgent,due_on,site,address,postcode,staff,eproject,explain,by_id,client_id')
  is('it has a number, what it is called, and where it is', [!!made.number, made.title, made.status, made.about, made.urgent, made.due_on, made.site, made.address, made.postcode, made.eproject, made.explain], [true, 'Do part 1', 'new', 'Key is with the neighbour', true, today(3), '', '4 Orchard Way\nWestbury', 'BA13 4QQ', here, 'e1'])
  is('those who are to do it are on it, and whoever made it', [made.staff.length, [sam, ben, mat].every((x) => made.staff.includes(x.id)), made.by_id === mat.id], [3, true, true])
  is('whoever it is for is a client, once', [(await boss.get(`cp_clients?email=eq.${encodeURIComponent(mail('robin'))}&select=id,name,phone,address`)).data], [[{ id: made.client_id, name: `Robin Ash ${run}`, phone: '01632 960111', address: '4 Orchard Way' }]])
  is('they are told, and so is the creator', [await news(sam, one1), await news(ben, one1), await news(mat, one1), await news(boss, one1)], [[`You have been assigned to ${made.number}`], [`You have been assigned to ${made.number}`], [], [`New job from Mat: ${made.number}`]])
  is('it has both of its scenes, in turn', await rows('e1', 'step,sort,called,say,words,view,pic,w,h,done_at,closed_at'), [1, 2].map((n) => ({ step: `s${n}`, sort: n, called: 'Do part 1', say: n === 1 ? 'Key is with the neighbour' : '', words: `Do part ${n}. Then tidy up.`, view: 'plan', pic: `jobs/${creators}/p${n}-${run}`, w: 4, h: 3, done_at: null, closed_at: null })))
  is('whoever is on it has them, and nobody else', [(await sam.get(`cp_scenes?job_id=eq.${one1}&select=id`)).rows, (await jo.get(`cp_scenes?job_id=eq.${one1}&select=id`)).rows, (await amy.get('cp_scenes?select=id')).rows, (await una.get('cp_scenes?select=id')).rows, (await outsider.get('cp_scenes?select=id')).rows, (await customer.get('cp_scenes?select=id')).rows, (await call('/rest/v1/cp_scenes?select=id')).ok], [2, 0, 0, 0, 0, 0, false])
  is('they come with everything else that is on a job', [(await pull(sam, 'scenes')).filter((x) => x.job_id === one1).length, (await sam.rpc('cp_pull')).data.has], [2, PLACES])
  is('saved again as it is, nothing is sent again', [await save(mat, but('e1', (e) => ({ ...e, folder: 'Kitchen' }))), (await pull(sam, 'scenes', new Date(Date.now() + 1000).toISOString())).length], [true, 0])

  // the pictures
  const photo = (who, path, method = 'GET') => call(`/storage/v1/object/${method === 'GET' ? 'authenticated/' : ''}files/${path}`, { token: who.token, method, ...(method === 'POST' ? { body: 'picture', headers: { 'content-type': 'image/jpeg' } } : {}) })
  for (const p of ['p1', 'p2', 'loose', 'extra']) await photo(mat, `jobs/${creators}/${p}-${run}`, 'POST')
  is('an employee can see the picture of a scene that they are to do', [(await photo(sam, `jobs/${creators}/p1-${run}`)).ok, (await photo(ben, `jobs/${creators}/p2-${run}`)).ok], [true, true])
  is('and nothing else of the build, nor can anybody who is not on it', [(await photo(sam, `jobs/${creators}/loose-${run}`)).ok, (await photo(amy, `jobs/${creators}/p1-${run}`)).ok, (await photo(customer, `jobs/${creators}/p1-${run}`)).ok, (await photo(outsider, `jobs/${creators}/p1-${run}`)).ok], [false, false, false, false])
  is('nor put another in its place', (await photo(sam, `jobs/${creators}/p1-${run}`, 'POST')).ok, false)
  is('a photo that goes with a scene as well', [(await photo(sam, `jobs/${creators}/extra-${run}`)).ok, await save(mat, scene('e1', 2, (s) => ({ ...s, photos: [{ id: `extra-${run}`, w: 3, h: 4 }] }))), (await photo(sam, `jobs/${creators}/extra-${run}`)).ok, (await rows('e1', 'photos'))[1].photos], [false, true, true, [{ h: 4, w: 3, path: `jobs/${creators}/extra-${run}`, marks: [] }]])

  // ticking them
  const [r1] = await rows('e1', 'id')
  is('whoever is on it ticks one off', [(await sam.set(`cp_scenes?id=eq.${r1.id}`, { done_at: new Date().toISOString() })).rows, (await rows('e1', 'done_by')).map((x) => x.done_by)], [1, [sam.id, null]])
  is('and can change nothing else', [(await sam.set(`cp_scenes?id=eq.${r1.id}`, { words: 'x' })).ok, (await boss.set(`cp_scenes?id=eq.${r1.id}`, { ticked_at: null })).ok, (await sam.del(`cp_scenes?id=eq.${r1.id}`)).ok, (await boss.add('cp_scenes', { job_id: one1, eproject: here, explain: 'e1', step: 'x' })).ok], [false, false, false, false])
  is('nor can anybody who is not on it', [(await amy.set(`cp_scenes?id=eq.${r1.id}`, { done_at: null })).rows, (await una.set(`cp_scenes?id=eq.${r1.id}`, { done_at: null })).rows], [0, 0])
  is('that is for the build to hear', await untold('e1'), [true, false])
  is('a build that has not heard of it yet does not undo it', [await save(una, scene('e1', 2, (s) => ({ ...s, words: 'Do part 2 again.' }))), await ticked('e1'), (await rows('e1'))[1].words], [true, [true, false], 'Do part 2 again.'])
  is('and it is still to hear', await untold('e1'), [true, false])
  let t = (await rows('e1', 'done_at,ticked_at'))[0]
  is('it hears of it, and that is no news here', [!!t.ticked_at, await save(mat, scene('e1', 1, (s) => heard(s, t))), await ticked('e1'), (await rows('e1', 'done_by,ticked_at'))[0].done_by === sam.id, (await rows('e1', 'ticked_at'))[0].ticked_at === t.ticked_at], [true, true, [true, false], true, true])
  is('and has nothing more to hear', await untold('e1'), [false, false])
  is('not done after all, said on the build', [await save(mat, scene('e1', 1, ({ done: _, ...s }) => s)), await ticked('e1'), await untold('e1')], [true, [false, false], [false, false]])
  is('and then it is', [await save(mat, scene('e1', 1, (s) => ({ ...s, done: day }))), await ticked('e1'), (await rows('e1', 'done_by'))[0].done_by === mat.id], [true, [true, false], true])
  await sam.set(`cp_scenes?id=eq.${r1.id}`, { done_at: null })
  is('taken off again here, a device that is behind says what it said before', [await save(una, but('e1', (e) => ({ ...e, folder: 'Hall' }))), await ticked('e1')], [true, [false, false]])
  t = (await rows('e1', 'done_at,ticked_at'))[0]
  is('it hears of that', [await save(mat, scene('e1', 1, (s) => heard(s, t))), await ticked('e1')], [true, [false, false]])
  const older = now
  await sam.set(`cp_scenes?id=eq.${r1.id}`, { done_at: new Date().toISOString() })
  t = (await rows('e1', 'done_at,ticked_at'))[0]
  await save(mat, scene('e1', 1, (s) => heard(s, t)))
  is('one that heard less than the last is not taken to have said so', [await save(una, older), await ticked('e1')], [true, [true, false]])
  await save(mat, scene('e1', 1, (s) => heard(s, t)))
  is('with nobody signed in to it, it is the same', [sql(`update jobs set data = jsonb_set(data, '{explains,0,steps,1,done}', '"${day}"') where firm_id = '${creators}' and id = '${here}'; select count(*) from cp_scenes where eproject = '${here}' and explain = 'e1' and done_at is not null`)], ['2'])
  now = JSON.parse(sql(`select data -> 'explains' from jobs where firm_id = '${creators}' and id = '${here}'`))

  // all of it
  is('the last of them, and the job is finished', [(await job(one1)).status, (await job(one1, 'finished_by')).finished_by], ['finished', null])
  is('which the creator is told', (await news(boss, one1))[0], `${made.number} completed`)
  is('one not done after all, and it is open again, as it was', [await save(mat, scene('e1', 2, ({ done: _, ...s }) => s)), (await job(one1)).status, await ticked('e1')], [true, 'new', [true, false]])
  is('closed as it is, it is finished', [await save(mat, but('e1', (e) => ({ ...e, closed: day }))), (await job(one1, 'status,finished_by')), await ticked('e1'), (await rows('e1', 'closed_at,shut_at')).map((x) => [!!x.closed_at, x.shut_at])], [true, { status: 'finished', finished_by: mat.id }, [true, false], [[true, null], [true, null]]])
  is('by name', (await news(boss, one1))[0], `${made.number} completed by Mat`)
  is('and opened', [await save(mat, but('e1', ({ closed: _, ...e }) => e)), (await job(one1)).status, (await rows('e1', 'closed_at')).map((x) => x.closed_at)], [true, 'new', [null, null]])
  await boss.set(`cp_jobs?id=eq.${one1}`, { status: 'going' })
  is('finished here, that is kept for the build', [(await sam.set(`cp_jobs?id=eq.${one1}`, { status: 'finished' })).rows, (await rows('e1', 'closed_at,shut_at')).map((x) => [!!x.closed_at, !!x.shut_at])], [1, [[true, true], [true, true]]])
  let c = (await rows('e1', 'closed_at,shut_at'))[0]
  is('all of it is to be told', [await untold('e1'), await save(una, but('e1', (e) => ({ ...e, folder: 'Kitchen' }))), await untold('e1'), (await job(one1)).status], [[true, true], true, [true, true], 'finished'])
  is('it hears of it, and nothing comes of that', [await save(una, but('e1', (e) => ({ ...e, closed: day, told: { at: c.shut_at, done: true } }))), (await job(one1, 'status,finished_by'))], [true, { status: 'finished', finished_by: sam.id }])
  is('which was the last it had to hear', await untold('e1'), [false, false])
  is('not finished after all, said on the build', [await save(mat, but('e1', ({ closed: _, ...e }) => e)), (await job(one1)).status, (await rows('e1', 'closed_at')).map((x) => x.closed_at)], [true, 'going', [null, null]])

  // finished here with all of it ticked, and one of those is not done after all
  await save(mat, but('e1', (e) => ({ ...e, steps: e.steps.map((s) => ({ ...s, done: day })) })))
  await boss.set(`cp_jobs?id=eq.${one1}`, { status: 'going' })
  c = (await rows('e1', 'closed_at,shut_at'))[0]
  await save(mat, but('e1', (e) => ({ ...e, told: { at: c.shut_at, done: false } })))
  is('all of it ticked there and finished here', [(await boss.set(`cp_jobs?id=eq.${one1}`, { status: 'finished' })).rows, await ticked('e1'), (await rows('e1', 'closed_at')).every((x) => x.closed_at)], [1, [true, true], true])
  is('which the build has already: there is nothing to tell it', [await save(una, but('e1', (e) => ({ ...e, folder: 'Hall' }))), await untold('e1')], [true, [false, false]])
  c = (await rows('e1', 'closed_at,shut_at'))[0]
  is('the build hears of that with nothing more to put down', [await save(una, but('e1', (e) => ({ ...e, told: { at: c.shut_at, done: false } }))), (await job(one1)).status], [true, 'finished'])
  is('and then one is not done after all: the job is open, and nothing says that it is finished with', [await save(mat, scene('e1', 2, ({ done: _, ...s }) => s)), (await job(one1)).status, await ticked('e1'), (await rows('e1', 'closed_at')).map((x) => x.closed_at)], [true, 'going', [true, false], [null, null]])

  // what is said of it there is said of it here
  is('called something else there, and for another day', [await save(mat, but('e1', (e) => ({ ...e, name: 'Move two sockets', due: today(5), urgent: undefined, say: 'Key is in the safe' }))), await job(one1, 'title,due_on,urgent,about'), [...new Set((await rows('e1', 'called')).map((x) => x.called))]], [true, { title: 'Move two sockets', due_on: today(5), urgent: false, about: 'Key is in the safe' }, ['Move two sockets']])
  await boss.set(`cp_jobs?id=eq.${one1}`, { title: 'Sockets, 4 Orchard Way', due_on: today(9) })
  is('what has been put another way here stays', [await save(mat, but('e1', (e) => ({ ...e, name: 'Move three sockets', due: today(6), say: 'No key' }))), await job(one1, 'title,due_on,about')], [true, { title: 'Sockets, 4 Orchard Way', due_on: today(9), about: 'No key' }])
  is('somebody else is to do it', [await save(mat, but('e1', (e) => ({ ...e, who: 'Amy Hale, Ben Hale' }))), (await job(one1, 'staff')).staff.map((x) => [sam, ben, mat, amy].findIndex((p) => p.id === x)).sort(), (await news(amy, one1)).length, (await news(ben, one1)).length], [true, [1, 2, 3], 1, 1])
  is('a scene more, and one less', [await save(mat, but('e1', (e) => ({ ...e, steps: [step(3, { view: 'walk', name: 'Cooker', words: '' }), e.steps[0]] }))), await rows('e1', 'step,sort,view,name'), await ticked('e1')], [true, [{ step: 's3', sort: 1, view: 'walk', name: 'Cooker' }, { step: 's1', sort: 2, view: 'plan', name: '' }], [false, true]])

  // part of another, out of here, and back
  const other = await one(boss, 'jobs', { title: 'The whole kitchen', eproject: here })
  const e2 = id()
  sql(`delete from cp_alerts`)
  is('an engineer cannot put one with a job that they are not on', [await save(mat, [...now, work('e2', { within: other.id })]), (await rows('e2')).length], [true, 0])
  is('the creator can', [await save(boss, but('e2', (e) => ({ ...e, folder: 'Kitchen' }))), (await rows('e2', 'job_id')).map((x) => x.job_id)], [true, [other.id, other.id]])
  is('and it is called what it was, and finished when that is', [await save(boss, but('e2', (e) => ({ ...e, name: 'Under the sink', closed: day }))), await job(other.id, 'title,status')], [true, { title: 'The whole kitchen', status: 'new' }])
  is('finished here, all of what it is made of is', [(await boss.set(`cp_jobs?id=eq.${other.id}`, { status: 'finished' })).rows, (await rows('e2', 'shut_at')).every((x) => x.shut_at)], [1, true])
  await boss.set(`cp_jobs?id=eq.${other.id}`, { status: 'new' })
  is('a job of its own instead', [await save(boss, but('e2', ({ within: _, closed: _c, ...e }) => ({ ...e, over: e2 }))), await job(e2, 'title,status,staff'), (await rows('e2', 'job_id')).every((x) => x.job_id === e2)], [true, { title: 'Under the sink', status: 'new', staff: [] }, true])
  is('nobody is told of what the creator does', [await news(boss, e2)], [[]])
  is('not to be here: it is gone, and the job with it', [await save(mat, but('e2', (e) => ({ ...e, over: '' }))), (await rows('e2')).length, (await job(e2)).status], [true, 0, 'cancelled'])
  is('to be here after all', [await save(mat, but('e2', (e) => ({ ...e, over: e2 }))), (await rows('e2')).length, (await job(e2)).status], [true, 2, 'new'])
  const without = now.filter((e) => e.id !== 'e2')
  const withIt = now
  is('deleted on the build, and put back', [await save(mat, without), (await rows('e2')).length, (await job(e2)).status, await save(mat, withIt), (await rows('e2')).length, (await job(e2)).status], [true, 0, 'cancelled', true, 2, 'new'])
  await one(boss, 'notes', { job_id: e2, text: 'Been to look' })
  is('deleted there once something has been done here, the job stays', [await save(mat, without), (await rows('e2')).length, (await job(e2)).status], [true, 0, 'new'])
  await save(mat, withIt)
  await boss.set(`cp_jobs?id=eq.${e2}`, { status: 'finished' })
  is('and what has been finished keeps its scenes', [await save(mat, without), (await rows('e2')).length, (await job(e2)).status], [true, 2, 'finished'])
  await save(mat, withIt)
  await boss.set(`cp_jobs?id=eq.${e2}`, { status: 'closed' })
  const put = (await rows('e2', 'id,step'))[0]
  is('put away, it is kept as it was', [await save(mat, but('e2', (e) => ({ ...e, name: 'Something else', steps: [step(2)] }))), (await rows('e2')).length, (await job(e2)).title, (await boss.set(`cp_jobs?id=eq.${e2}`, { staff: [sam.id] })).rows, (await sam.set(`cp_scenes?id=eq.${put.id}`, { done_at: new Date().toISOString() })).ok], [true, 2, 'Under the sink', 1, false])
  await boss.set(`cp_scenes?id=eq.${put.id}`, { done_at: new Date().toISOString() })
  const [late] = await rows('e2', 'step,done_at,ticked_at')
  is('the build is still told of it', [await untold('e2'), await save(mat, but('e2', (e) => ({ ...e, closed: day, told: { at: new Date(Date.now() + 1000).toISOString(), done: true }, steps: [step(1), step(2)].map((s) => (s.id === late.step ? heard(s, late) : s)) }))), await untold('e2')], [[true, true], true, [false, false]])
  await boss.set(`cp_jobs?id=eq.${e2}`, { status: 'finished' })
  is('deleted here, it is not made again', [(await boss.del(`cp_jobs?id=eq.${e2}`)).rows, await save(mat, but('e2', (e) => ({ ...e, name: 'Once more' }))), (await rows('e2')).length, await job(e2)], [1, true, 0, undefined])

  // who can put one here
  const [e3, e4] = [id(), id()]
  is('somebody who only draws for the company cannot', [await save(una, [...now, work('e3', { over: e3 })]), await job(e3), (await rows('e3')).length], [true, undefined, 0])
  is('though it goes the next time that somebody on the team saves it', [await save(mat, but('e3', (e) => ({ ...e, who: 'nobody here' }))), (await job(e3, 'staff')).staff], [true, [mat.id]])
  is('and then what they change is changed here', [await save(una, scene('e3', 1, (s) => ({ ...s, words: 'Said by Una' }))), (await rows('e3'))[0].words], [true, 'Said by Una'])
  is('another build of the same is not one more of its jobs', [await save(mat, now, {}, `${here}-2`), sql(`select count(*) from cp_scenes where eproject = '${here}-2'`), (await rows('e3')).length], [true, '0', 2])
  is('another company’s are nothing to do with this one', [(await outsider.add('jobs?select=id', { firm_id: (await outsider.stand()).firm.id, id: `theirs-${run}`, meta: {}, data: { ...about, explains: [work('e4', { over: e4 })] }, updated: ago(0) })).ok, await job(e4)], [true, undefined])
  is('done before it is here, it is finished', [await save(mat, [...now, work('e5', { over: e4, steps: [step(1, { done: today(-3) }), step(2, { done: today(-2) })] })]), await job(e4, 'status').then((x) => x.status), (await job(e4, 'finished_at')).finished_at.slice(0, 10)], [true, 'finished', today(-2)])

  // nobody's work is turned away for the sake of any of this
  const odd = [null, 3, 'x', [], {}, { id: 7, over: id() }, { id: 'a b', over: id() }, { id: 'o1', over: id(), steps: 'none' }, { id: 'o2', over: id(), name: { x: 1 }, who: 4, due: '2027-02-31', say: ['x'], steps: [null, 3, 'x', {}, { id: 's1', words: 5, w: 'big', h: -1, marks: {}, photos: [null, { id: 'not one' }, { id: 'ok' }], done: 'yes', told: { at: 'never' } }] }, { id: 'o3', over: 'x'.repeat(300), within: 'nobody', steps: [] }, { id: 'o4', over: id(), name: 'n'.repeat(5000), say: 's'.repeat(50000), steps: [step(1, { words: 'w'.repeat(50000), name: 'n'.repeat(999) })] }]
  const was = now
  is('whatever is on a build, it is saved', [await save(mat, [...now, ...odd]), (await rows('o2', 'step,words,w,h,photos')), (await rows('o4', 'called,words')).map((x) => [x.called.length, x.words.length])], [true, [{ step: 's1', words: '', w: 4, h: 3, photos: [{ h: 3, w: 4, path: `jobs/${creators}/ok`, marks: [] }] }], [[200, 8000]]])
  is('with no jobs on it at all too', [await save(mat, 'none'), await save(mat, null), await save(mat, undefined), await save(mat, was)], [true, true, true, true])
  sql('alter table cp_scenes rename to cp_scenes_gone')
  is('and if this were broken', await save(mat, but('e3', (e) => ({ ...e, name: 'Still saved' }))))
  sql('alter table cp_scenes_gone rename to cp_scenes')

  // what a customer asks for
  const pip = await join('pip', { role: 'customer' })
  const ask = async (title) => {
    const r = (await pip.add('requests', { kind: 'work', firm_id: creators, title, details: '', place: '4 Orchard Way', days: [{ day: today(12), half: '' }] })).data[0]
    await pip.rpc('send_request', { request: r.id })
    return r
  }
  const q = await ask('A light by the shed')
  const mine = id()
  is('put on the build, it is not here until it is said yes to', [await save(boss, [...now, work('q1', { ask: q.id }), work('e6', { over: mine })]), (await rows('q1')).length, (await rows('e6')).length], [true, 0, 2])
  await boss.rpc('move_request', { request: q.id, what: { job: here, name: '4 Orchard Way' } })
  await boss.rpc('move_request', { request: q.id, what: { day: today(12) } })
  is('said yes to, its scenes are on the job that is made for it, and not on one for something else on that build', [(await boss.get(`requests?id=eq.${q.id}&select=cp_job`)).data[0].cp_job === q.id, (await rows('q1', 'job_id')).map((x) => x.job_id === q.id), (await job(q.id)).title, (await job(mine)).title], [true, [true, true], 'A light by the shed', 'Do part 1'])
  const done = async () => !!(await boss.get(`requests?id=eq.${q.id}&select=done_at`)).data[0].done_at
  is('ticked off on the build, it is finished here and done for them', [await save(boss, but('q1', (e) => ({ ...e, steps: e.steps.map((s) => ({ ...s, done: day })) }))), (await job(q.id)).status, await done()], [true, 'finished', true])
  is('and not after all', [await save(boss, scene('q1', 1, ({ done: _, ...s }) => s)), (await job(q.id)).status, await done()], [true, 'booked', false])
  is('done, said of what they asked for, it is finished here', [(await boss.rpc('move_request', { request: q.id, what: { done: true } })).ok, (await job(q.id)).status, (await rows('q1', 'closed_at,shut_at')).every((x) => x.closed_at && x.shut_at)], [true, 'finished', true])
  is('and not', [(await boss.rpc('move_request', { request: q.id, what: { done: false } })).ok, (await job(q.id)).status], [true, 'booked'])
  is('the customer sees none of it', [(await pip.get('cp_scenes?select=id')).rows, (await pip.get('cp_jobs?select=id')).rows], [0, 0])

  // put on a job after it was made, somebody has its scenes with the rest of it
  const since = new Date(Date.now() + 15000).toISOString()
  is('whoever is put on a job later has its scenes', [(await pull(jo, 'scenes')).length, (await boss.set(`cp_jobs?id=eq.${mine}`, { staff: [jo.id] })).rows, (await pull(jo, 'scenes')).map((x) => x.explain), sql(`select count(*) from cp_scenes where job_id = '${mine}' and updated_at > '${since}'`)], [0, 1, ['e6', 'e6'], '0'])
  const clock = async (what) => {
    const t = (await jo.add('cp_times', { staff_id: jo.id, job_id: mine, starts: ago(0.01) })).data[0]
    await what?.()
    await jo.del(`cp_times?id=eq.${t.id}`)
    return (await job(mine)).status
  }
  is('their time on it taken out again, the job is as it was, but for one that they have ticked a scene of', [await clock(), await clock(() => jo.set(`cp_scenes?explain=eq.e6&eproject=eq.${here}&step=eq.s1`, { done_at: new Date().toISOString() }))], ['new', 'going'])
  is('something ticked', await untold('e6'), [true, false])
  is('the build deleted, the jobs stay', [(await boss.set(`jobs?firm_id=eq.${creators}&id=eq.${here}&select=id`, { deleted_at: new Date().toISOString() })).rows, (await rows('e6')).length, (await job(mine)).status], [1, 2, 'going'])
  is('and there is nothing left to tell it', await untold('e6'), [false, false])
}

// ── what things cost is the creator's ──
{
  const j = await jobFor([ben.id, amy.id], { client_id: client.id })
  const scan = async (who, job) => {
    const x = id()
    await who.put(`jobs/${job.id}/${x}.jpg`, 'image/jpeg')
    await who.add('cp_files', { id: x, job_id: job.id, kind: 'invoice', path: `jobs/${job.id}/${x}.jpg`, type: 'image/jpeg' })
    return x
  }
  const [bensScan, bossScan] = [await scan(ben, j), await scan(boss, j)]
  const bens = await one(ben, 'bills', { supplier: 'City Supplies', job_id: j.id, net_pence: 5000, vat_pence: 1000, file_id: bensScan })
  const bosss = await one(boss, 'bills', { supplier: 'Wholesale Ltd', job_id: j.id, net_pence: 7000, vat_pence: null, file_id: bossScan })
  const priced = await one(boss, 'materials', { job_id: j.id, name: 'Cable', qty: 10, unit: 'm', pence: 250 })
  const plain = await one(boss, 'materials', { job_id: j.id, name: 'Clips', pence: null })
  const bensOwn = await one(ben, 'materials', { job_id: j.id, name: 'Socket', pence: 399 })
  const amys = async () => [price(await line(amy, 'bills', bens.id), 'net_pence'), price(await line(amy, 'bills', bosss.id), 'net_pence'), price(await line(amy, 'bills', bosss.id), 'vat_pence'), price(await line(amy, 'materials', priced.id)), price(await line(amy, 'materials', plain.id)), price(await line(amy, 'materials', bensOwn.id))]
  is('somebody else on the job sees what there is and not what it cost, or that no price is known', await amys(), ['not said', 'not said', null, 'not said', null, 'not said'])
  is('but everything else about it', [(await line(amy, 'bills', bosss.id)).supplier, (await line(amy, 'materials', priced.id)).qty], ['Wholesale Ltd', 10])
  is('whoever put it in sees what they put', [price(await line(ben, 'bills', bens.id), 'net_pence'), price(await line(ben, 'bills', bens.id), 'vat_pence'), price(await line(ben, 'materials', bensOwn.id)), price(await line(ben, 'materials', priced.id)), price(await line(ben, 'bills', bosss.id), 'net_pence')], [5000, 1000, 399, 'not said', 'not said'])
  is('the creator sees all of it', [price(await line(boss, 'bills', bens.id), 'net_pence'), price(await line(boss, 'bills', bosss.id), 'vat_pence'), price(await line(boss, 'materials', bensOwn.id)), price(await line(boss, 'materials', priced.id))], [5000, null, 399, 250])
  is('it cannot be asked for some other way', (await Promise.all(['cp_bills?select=net_pence', 'cp_bills?select=*', 'cp_materials?select=pence', 'cp_materials?select=id&pence=gt.200', 'cp_bills?select=id&order=net_pence', 'cp_settings?select=data', 'cp_pay?select=cost_pence', 'cp_rates?select=cost_pence'].map((x) => amy.get(x)))).map((x) => x.status), Array(8).fill(403))
  is('or had back as the answer to a change', [(await amy.set(`cp_materials?id=eq.${priced.id}&select=id,pence`, { qty: 11 })).ok, sql(`select qty from cp_materials where id = '${priced.id}'`)], [false, '10'])
  is('a scan of it says the same, so that is not theirs to open either', [(await amy.get(`cp_files?id=in.(${bensScan},${bossScan})&select=id`)).rows, (await amy.file(`jobs/${j.id}/${bensScan}.jpg`)).ok, (await amy.file(`jobs/${j.id}/${bossScan}.jpg`)).ok, (await line(amy, 'files', bensScan)) ?? null], [0, false, false, null])
  is('but is for whoever put it in, and for the creator', [(await ben.get(`cp_files?id=in.(${bensScan},${bossScan})&select=id`)).data.map((x) => x.id), (await ben.file(`jobs/${j.id}/${bensScan}.jpg`)).ok, (await boss.file(`jobs/${j.id}/${bensScan}.jpg`)).ok], [[bensScan], true, true])

  // unless the creator has said that everybody may see it
  const how = (await pull(boss, 'settings'))[0]
  const others = await jobFor([ben.id])
  const elsewhere = await one(boss, 'materials', { job_id: others.id, name: 'Trunking', pence: 900 })
  const tell = async (costs_seen) => {
    const then = sql(`select to_json(clock_timestamp()) #>> '{}'`)
    await boss.set(`cp_settings?id=eq.${how.id}`, { data: { ...how.data, costs_seen } })
    return [(await pull(amy, 'bills', then)).some((x) => x.id === bens.id), (await pull(amy, 'materials', then)).some((x) => x.id === priced.id), (await pull(boss, 'materials', then)).some((x) => x.id === priced.id)]
  }
  is('told that they may see it, everybody is sent it, on a device that had the rest already as well', await tell(true), [true, true, false])
  is('on their own jobs and nowhere else', [await amys(), await line(amy, 'materials', elsewhere.id)], [[5000, 7000, null, 250, null, 399], undefined])
  is('with the scans', [(await amy.get(`cp_files?id=in.(${bensScan},${bossScan})&select=id`)).rows, (await amy.file(`jobs/${j.id}/${bossScan}.jpg`)).ok, (await line(amy, 'files', bensScan))?.kind], [2, true, 'invoice'])
  is('and nothing else that is the creator’s', [(await pull(amy, 'settings'))[0].costs_from, (await amy.get('cp_settings?select=costs_from')).status, (await pull(amy, 'money')).length, (await amy.get('cp_materials?select=pence')).status], [undefined, 403, 0, 403])
  await amy.set(`cp_materials?id=eq.${priced.id}`, { pence: null })
  is('one of somebody else’s is not theirs to take away', price(await line(amy, 'materials', priced.id)), 250)
  is('told that they may not, they are sent it again without', await tell(false), [true, true, false])
  is('and it is as it was', [await amys(), (await amy.file(`jobs/${j.id}/${bossScan}.jpg`)).ok, (await line(amy, 'files', bensScan)) ?? null], [['not said', 'not said', null, 'not said', null, 'not said'], false, null])
  const said = sql('select costs_from from cp_settings')
  await boss.set(`cp_settings?id=eq.${how.id}`, { data: { ...how.data, mile_pence: 46 } })
  is('anything else that is changed there sends nothing again', sql('select costs_from from cp_settings') === said, true)
  await boss.set(`cp_settings?id=eq.${how.id}`, { data: how.data })

  // an app from before this sends the whole line back, with nothing where it was not told a price
  await amy.set(`cp_materials?id=eq.${priced.id}`, { job_id: j.id, name: 'Cable, 2.5', code: '', qty: 12, unit: 'm', pence: null, state: 'got', bill_id: null })
  is('saved back without its price, a line keeps it', sql(`select name || ' ' || qty || ' ' || state || ' ' || pence from cp_materials where id = '${priced.id}'`), 'Cable, 2.5 12 got 250')
  await amy.set(`cp_materials?id=eq.${plain.id}`, { pence: 120 })
  is('one that had none can be given one', price(await line(boss, 'materials', plain.id)), 120)
  await ben.set(`cp_materials?id=eq.${bensOwn.id}`, { pence: null })
  await boss.set(`cp_materials?id=eq.${priced.id}`, { pence: null })
  is('and whoever put it in, and the creator, can take it away', [price(await line(boss, 'materials', bensOwn.id)), price(await line(boss, 'materials', priced.id))], [null, null])

  // a page of theirs that the creator has hidden since is not one that their app can send back
  const second = await scan(ben, j)
  await ben.set(`cp_bills?id=eq.${bens.id}`, { file_id: bensScan, pages: [second] })
  await boss.set(`cp_files?id=eq.${bensScan}`, { hidden: true })
  await ben.set(`cp_bills?id=eq.${bens.id}`, { supplier: 'City Supplies Ltd', number: '', dated: today(), net_pence: 5000, vat_pence: 1000, job_id: j.id, card: false, note: '', file_id: second, pages: [] })
  is('a page that they are not shown any more stays on their invoice', (await boss.get(`cp_bills?id=eq.${bens.id}&select=supplier,file_id,pages`)).data, [{ supplier: 'City Supplies Ltd', file_id: second, pages: [bensScan] }])
  await ben.set(`cp_bills?id=eq.${bens.id}`, { file_id: null, pages: [] })
  is('and one that they are shown can be taken off', (await boss.get(`cp_bills?id=eq.${bens.id}&select=file_id,pages`)).data, [{ file_id: bensScan, pages: [] }])

  // a device that had all of it before is put right by being sent it again
  const from = sql('select private.cp_kept_back_from()')
  const upTo = (to) => sql(`create or replace function private.cp_kept_back_from() returns timestamptz language sql immutable set search_path = '' as $$ select '${to}'::timestamptz $$`)
  const soon = new Date(Date.now() + 60000).toISOString()
  const again = async (who) => [(await pull(who, 'materials', soon)).length > 0, (await pull(who, 'bills', soon)).length > 0, (await pull(who, 'settings', soon)).length > 0, (await pull(who, 'jobs', soon)).length > 0]
  const details = async (who) => (await pull(who, 'people', soon)).map((x) => x.id)
  is('what has not changed is not sent twice', await again(amy), [false, false, false, false])
  is('nor is what people have put in about themselves', [await details(amy), await details(boss)], [[], []])
  upTo(new Date(Date.now() + 3600000).toISOString())
  is('but to a device from before, once, with all the rest', await again(amy), [true, true, true, true])
  is('and never to the creator’s', await again(boss), [false, false, false, false])
  is('what people had changed about themselves by then was not sent at all, so it goes once to whoever may see it', [await details(amy), (await details(boss)).includes(amy.id), (await details(boss)).includes(ben.id)], [[amy.id], true, true])
  upTo(from)

  // an invoice that is on another job from now on takes its scans there
  {
    const [from, to] = [await jobFor([ben.id, amy.id]), await jobFor([ben.id])]
    const [page, second, photo] = [await scan(ben, from), await scan(ben, from), id()]
    await ben.put(`jobs/${from.id}/${photo}.jpg`, 'image/jpeg')
    await ben.add('cp_files', { id: photo, job_id: from.id, kind: 'before', path: `jobs/${from.id}/${photo}.jpg`, type: 'image/jpeg' })
    const bill = await one(ben, 'bills', { supplier: 'City Supplies', job_id: from.id, net_pence: 5000, file_id: page, pages: [second, photo] })
    const where = () => JSON.parse(sql(`select json_agg(json_build_array(case f.job_id when '${from.id}' then 'from' when '${to.id}' then 'to' end, f.staff_id = '${ben.id}', f.hidden) order by array_position(array['${page}', '${second}', '${photo}']::uuid[], f.id)) from cp_files f where f.id in ('${page}', '${second}', '${photo}')`))
    const goes = async (who, job_id) => [(await who.set(`cp_bills?id=eq.${bill.id}`, { job_id })).rows, ...where()]
    is('an invoice takes its scans to another job, and nothing else that is on it', await goes(ben, to.id), [1, ['to', null, false], ['to', null, false], ['from', null, false]])
    is('where they are still theirs to open', [(await ben.file(`jobs/${from.id}/${page}.jpg`)).ok, (await amy.file(`jobs/${from.id}/${page}.jpg`)).ok], [true, false])
    is('on no job they are with whoever put it in', [await goes(ben, null), (await ben.file(`jobs/${from.id}/${page}.jpg`)).ok, (await amy.file(`jobs/${from.id}/${page}.jpg`)).ok], [[1, [null, true, false], [null, true, false], ['from', null, false]], true, false])
    is('and back they are as they were', await goes(boss, from.id), [1, ['from', null, false], ['from', null, false], ['from', null, false]])
    await boss.set(`cp_files?id=eq.${second}`, { hidden: true })
    is('one that the creator has hidden stays hidden on the other job', await goes(boss, to.id), [1, ['to', null, false], ['to', null, true], ['from', null, false]])
    const own = await scan(boss, from)
    const theirs = await one(boss, 'bills', { supplier: 'Wholesale Ltd', job_id: from.id, file_id: own })
    await boss.set(`cp_bills?id=eq.${theirs.id}`, { job_id: null })
    is('the creator’s own are the creator’s alone on no job', (await boss.get(`cp_files?id=eq.${own}&select=job_id,staff_id,hidden`)).data, [{ job_id: null, staff_id: null, hidden: true }])
  }

  // a line about a file is about one of their own
  const theirs = `jobs/${j.id}/${bossScan}.jpg`
  is('somebody else’s file cannot be listed as one of their own', [(await amy.add('cp_files', { staff_id: amy.id, kind: 'photo', path: theirs })).ok, (await amy.add('cp_files', { job_id: j.id, kind: 'photo', path: `jobs/${j1.id}/x.jpg` })).ok, (await amy.add('cp_files', { job_id: j.id, kind: 'photo', path: `jobs/${j.id}/${id()}.jpg`, thumb: 'boss/papers/x.jpg' })).ok, (await amy.file(theirs)).ok], [false, false, false, false])
  is('or put up as their picture, which everybody can open', [(await amy.set(`cp_staff?id=eq.${amy.id}`, { photo: theirs })).ok, (await amy.set(`cp_staff?id=eq.${amy.id}`, { photo: `staff/${amy.id}/x.jpg` })).rows, (await amy.set(`cp_staff?id=eq.${amy.id}`, { photo: null })).rows], [false, 1, 1])
  const [began, went, shot] = [await jobFor([amy.id]), await jobFor([amy.id]), id()]
  const moved = { id: shot, kind: 'photo', path: `jobs/${began.id}/${shot}.jpg`, type: 'image/jpeg' }
  await amy.put(moved.path, 'image/jpeg')
  await amy.add('cp_files', { ...moved, job_id: began.id })
  await boss.set(`cp_files?id=eq.${shot}`, { job_id: went.id })
  await amy.del(`cp_files?id=eq.${shot}`)
  is('one of theirs that has been moved to another job stays where it was sent to, and comes back with Undo', [(await amy.add('cp_files', { ...moved, job_id: went.id })).ok, (await amy.file(moved.path)).ok], [true, true])
  // everybody on the job is sent the marks of the scans with the invoice that they are on. What is on a line of somebody's own they can open, so a mark is not enough to have one there
  const opens = async (who, x) => [(await who.get(`cp_files?id=eq.${x}&select=id`)).rows, (await who.file(`jobs/${j.id}/${x}.jpg`)).ok]
  const spent = (who, more = {}) => one(who, 'costs', { staff_id: amy.id, kind: 'materials', job_id: j.id, on_day: today(), pence: 100, ...more })
  const has = (t, key) => sql(`select coalesce(file_id::text, 'none') || ' ' || cardinality(pages) from cp_${t} where id = '${key}'`)
  const amysScan = await scan(amy, j)
  const [once, later] = [await spent(amy, { file_id: bossScan, pages: [bensScan, amysScan] }), await spent(amy)]
  await amy.set(`cp_costs?id=eq.${later.id}`, { file_id: bossScan, pages: [bossScan] })
  const bought = await one(amy, 'bills', { supplier: 'x', job_id: j.id, file_id: bossScan, pages: [bensScan] })
  await amy.set(`cp_bills?id=eq.${bought.id}`, { file_id: amysScan, pages: [bossScan] })
  is('somebody else’s scan does not go on an expense or an invoice of their own', [has('costs', once.id), has('costs', later.id), has('bills', bought.id)], ['none 1', 'none 0', `${amysScan} 0`])
  is('and opens no more than it did', [await opens(amy, bossScan), await opens(amy, bensScan), await opens(amy, amysScan)], [[0, false], [0, false], [1, true]])
  const till = await scan(boss, j)
  const paidBack = await spent(boss, { file_id: till })
  const [there, asItWas] = [await opens(amy, till), (await amy.get(`cp_costs?id=eq.${paidBack.id}`)).data[0]]
  await amy.del(`cp_costs?id=eq.${paidBack.id}`)
  const gone = await opens(amy, till)
  await amy.add('cp_costs', asItWas)
  is('one that the creator put on theirs they can open, and it is still on it once they have deleted that and put it back', [there, gone, await opens(amy, till), has('costs', paidBack.id)], [[1, true], [0, false], [1, true], `${till} 0`])
  await amy.set(`cp_costs?id=eq.${paidBack.id}`, { file_id: null })
  await amy.set(`cp_costs?id=eq.${paidBack.id}`, { file_id: till, pages: [bossScan] })
  is('or taken it off and put it back, by itself', [has('costs', paidBack.id), await opens(amy, till), await opens(amy, bossScan)], [`${till} 0`, [1, true], [0, false]])
  // the scan itself is kept for some days after its line has gone
  await boss.del(`cp_files?id=eq.${till}`)
  const tillAt = `jobs/${j.id}/${till}.jpg`
  is('one that has been deleted is nobody’s to open but the creator’s', [(await amy.file(tillAt)).ok, (await ben.file(tillAt)).ok, (await boss.file(tillAt)).ok, (await amy.add('cp_files', { job_id: j.id, kind: 'photo', path: tillAt })).ok], [false, false, true, false])
  const fresh = `jobs/${j.id}/${id()}.jpg`
  is('and one that has only just been sent is open to whoever sent it, and can be sent again', [(await amy.put(fresh, 'image/jpeg')).ok, (await amy.file(fresh)).ok, (await call(`/storage/v1/object/certiphase/${fresh}`, { token: amy.token, method: 'POST', body: 'picture', headers: { 'content-type': 'image/jpeg', 'x-upsert': 'true' } })).ok, (await ben.file(fresh)).ok, (await amy.add('cp_files', { job_id: j.id, kind: 'photo', path: fresh })).ok, (await ben.file(fresh)).ok], [true, true, true, false, true, true])
  is('what somebody was paid back for, they can look at', await (async () => {
    const x = id()
    await amy.put(`staff/${amy.id}/${x}.jpg`, 'image/jpeg')
    await amy.add('cp_files', { id: x, staff_id: amy.id, kind: 'receipt', path: `staff/${amy.id}/${x}.jpg`, type: 'image/jpeg' })
    return [(await amy.file(`staff/${amy.id}/${x}.jpg`)).ok, (await ben.file(`staff/${amy.id}/${x}.jpg`)).ok, (await ben.get(`cp_files?id=eq.${x}&select=id`)).rows]
  })(), [true, false, 0])
}

// ── private notes about a client ──
{
  const c = await one(boss, 'clients', { name: 'Miss Lane', notes: 'Key safe by the back door' })
  await jobFor([ben.id], { client_id: c.id })
  const keep = (who, notes) => call('/rest/v1/cp_client_notes?on_conflict=id', { token: who.token, method: 'POST', body: { id: c.id, notes }, headers: { prefer: 'resolution=merge-duplicates' } })
  is('the creator writes one down, and changes it', [(await keep(boss, 'Slow payer')).ok, (await keep(boss, 'Slow payer, half up front')).ok, (await pull(boss, 'client_notes')).filter((x) => x.id === c.id).map((x) => x.notes)], [true, true, ['Slow payer, half up front']])
  is('whoever goes there reads what is for them, and not that', [(await line(ben, 'clients', c.id))?.notes, (await pull(ben, 'client_notes')).length, (await ben.rpc('cp_pull')).data.counts.client_notes, (await ben.get('cp_client_notes?select=notes')).rows], ['Key safe by the back door', 0, 0, 0])
  is('nor writes there', [(await keep(ben, 'x')).ok, (await ben.set(`cp_client_notes?id=eq.${c.id}`, { notes: 'x' })).rows, (await ben.del(`cp_client_notes?id=eq.${c.id}`)).rows], [false, 0, 0])
  const d = await one(boss, 'clients', { name: 'Gone' })
  await boss.add('cp_client_notes', { id: d.id, notes: 'x' })
  await boss.del(`cp_clients?id=eq.${d.id}`)
  is('it goes with the client', sql(`select count(*) from cp_client_notes where id = '${d.id}'`), '0')
}

// ── the VAT in an expense, and the day that it was paid ──
{
  const j = await jobFor([ben.id])
  await boss.add('cp_money', { id: j.id, basis: 'hourly', rate_pence: 0, vat_rate: 20 })
  const worth = () => Number(sql(`select private.cp_worth('${j.id}')`))
  const e = await one(ben, 'costs', { staff_id: ben.id, job_id: j.id, kind: 'materials', on_day: today(), pence: 2400, vat_pence: 0 })
  is('what somebody bought with no VAT in it costs all of it', [e.vat_pence, worth()], [0, 2400])
  await ben.set(`cp_costs?id=eq.${e.id}`, { vat_pence: 300 })
  is('and with some, the rest', worth(), 2100)
  await ben.set(`cp_costs?id=eq.${e.id}`, { vat_pence: null })
  is('where nobody has said, a fifth is taken to be on top', worth(), 2000)
  await boss.set(`cp_money?id=eq.${j.id}`, { vat_rate: null })
  await ben.set(`cp_costs?id=eq.${e.id}`, { vat_pence: 300 })
  is('and with none to claim back it is all of it', worth(), 2400)
  is('it cannot be more than was paid', [(await ben.set(`cp_costs?id=eq.${e.id}`, { vat_pence: 2401 })).data.message, (await ben.add('cp_costs', { staff_id: ben.id, kind: 'materials', on_day: today(), pence: 10, vat_pence: 11 })).ok, (await ben.set(`cp_costs?id=eq.${e.id}`, { vat_pence: -1 })).ok], ['The VAT cannot be more than the amount paid.', false, false])
  // what an app from before this sends
  const old = (pence) => ben.set(`cp_costs?id=eq.${e.id}`, { staff_id: ben.id, kind: 'materials', on_day: today(), pence, miles: null, job_id: j.id, note: '', file_id: null, state: 'asked', reply: '' })
  is('saved without it, it stays', [(await old(2300)).ok, sql(`select vat_pence from cp_costs where id = '${e.id}'`)], [true, '300'])
  is('unless there is no room for it any more', [(await old(200)).ok, sql(`select vat_pence is null from cp_costs where id = '${e.id}'`)], [true, 't'])

  const paid = async () => (await boss.get(`cp_costs?id=eq.${e.id}&select=paid_on`)).data[0].paid_on
  const here = sql(`select (now() at time zone 'Europe/London')::date`)
  is('an expense is paid on no day until it is', [await paid(), (await ben.set(`cp_costs?id=eq.${e.id}`, { paid_on: today(-1) })).data[0].paid_on], [null, null])
  await boss.set(`cp_costs?id=eq.${e.id}`, { state: 'agreed', paid_on: today(-1) })
  is('agreed is not paid', await paid(), null)
  await boss.set(`cp_costs?id=eq.${e.id}`, { state: 'paid' })
  is('paid, it is today', await paid(), here)
  await boss.set(`cp_costs?id=eq.${e.id}`, { paid_on: today(-4) })
  is('or the day that the creator says', await paid(), today(-4))
  await boss.set(`cp_costs?id=eq.${e.id}`, { note: 'Paid with the wages' })
  is('which something else about it does not change', await paid(), today(-4))
  await boss.set(`cp_costs?id=eq.${e.id}`, { state: 'agreed' })
  is('set back, there is none', await paid(), null)
  await boss.set(`cp_costs?id=eq.${e.id}`, { state: 'paid', paid_on: today(-9) })
  is('and it can be said as it is paid', await paid(), today(-9))
  is('they see when it was', (await line(ben, 'costs', e.id)).paid_on, today(-9))
  const whole = (await boss.get(`cp_costs?id=eq.${e.id}`)).data[0]
  await boss.del(`cp_costs?id=eq.${e.id}`)
  await boss.add('cp_costs', whole)
  is('taken out and put back, it is as it was', await paid(), today(-9))
  await boss.del(`cp_costs?id=eq.${e.id}`)
  await boss.add('cp_costs', { ...whole, paid_on: undefined, created_at: ago(24 * 40) })
  is('one from before this was kept has no day put to it by being put back', await paid(), null)
  await boss.set(`cp_costs?id=eq.${e.id}`, { note: 'x' })
  is('nor by being changed', await paid(), null)
}

// ── what an hour is worth, from a day ──
{
  const rates = () => sql(`select coalesce(string_agg(from_on || ' ' || hour_pence || '/' || cost_pence, ', ' order by from_on), 'none') from cp_rates where staff_id = '${ben.id}'`)
  const profile = async () => (await pull(boss, 'pay')).filter((x) => x.id === ben.id).map((x) => `${x.hour_pence}/${x.cost_pence}`)[0]
  const on = (day) => sql(`select hour_pence || '/' || cost_pence from private.cp_rate_on('${ben.id}', '${day}')`)
  const here = sql(`select (now() at time zone 'Europe/London')::date`)
  const back = (n) => sql(`select '${here}'::date - ${n}`)
  const type = async (k, what) => {
    for (let i = 1; i <= what.length; i++) await boss.set(`cp_pay?id=eq.${ben.id}`, { [k]: Number(what.slice(0, i)) })
  }
  is('somebody new has no rate', [rates(), on(here)], ['none', '0/0'])
  await type('hour_pence', '1800')
  is('put in on their profile, one digit after another, it is one rate', [rates(), await profile()], [`${here} 1800/0`, '1800/0'])
  is('which holds for all that they have worked before it was put in', on(back(200)), '1800/0')
  await type('cost_pence', '2400')
  is('what the hour costs goes with it', rates(), `${here} 1800/2400`)
  longAgo('rates', `staff_id = '${ben.id}'`, ['from_on'], '100 days')
  await type('hour_pence', '1950')
  is('changed later, it is a new one from today', [rates(), await profile()], [`${back(100)} 1800/2400, ${here} 1950/2400`, '1950/2400'])
  is('and what was worked before stays at what it was', [on(back(1)), on(here), on(back(101))], ['1800/2400', '1950/2400', '1800/2400'])
  await boss.set(`cp_pay?id=eq.${ben.id}`, { hour_pence: 1800 })
  is('put back the same day, there was no change', [rates(), await profile()], [`${back(100)} 1800/2400`, '1800/2400'])
  const r = await one(boss, 'rates', { staff_id: ben.id, from_on: back(10), hour_pence: 2000, cost_pence: 2600 })
  is('the creator can say from which day', [await profile(), on(back(11)), on(back(10)), on(here)], ['2000/2600', '1800/2400', '2000/2600', '2000/2600'])
  const twice = await boss.add('cp_rates', { staff_id: ben.id, from_on: back(10), hour_pence: 2050, cost_pence: 2600 })
  is('there is one for each day, and the last word is the one that counts', [twice.ok, rates(), await profile()], [true, `${back(100)} 1800/2400, ${back(10)} 2050/2600`, '2050/2600'])
  await boss.del(`cp_rates?id=eq.${twice.data[0].id}`)
  is('taken out, the one before it holds again', [await profile(), (await boss.get(`cp_rates?id=eq.${r.id}&select=id`)).rows], ['1800/2400', 0])
  const ahead = await one(boss, 'rates', { staff_id: ben.id, from_on: sql(`select '${here}'::date + 5`), hour_pence: 2200, cost_pence: 2900 })
  is('one for a day to come changes nothing yet', [await profile(), on(here)], ['1800/2400', '1800/2400'])
  // the day comes, and nobody has touched anything
  sql(`set session_replication_role = replica; update cp_rates set from_on = '${here}' where id = '${ahead.id}'`)
  is('when it comes, that is the rate', on(here), '2200/2900')
  await boss.set(`cp_pay?id=eq.${ben.id}`, { hour_pence: 2300 })
  is('changing the one does not bring back the other', [rates(), await profile()], [`${back(100)} 1800/2400, ${here} 2300/2900`, '2300/2900'])
  sql(`set session_replication_role = replica; update cp_pay set hour_pence = 1, cost_pence = 1 where id = '${ben.id}'`)
  await boss.rpc('cp_loose')
  is('and the creator’s own device sees to it that the profile says so, once a day', await profile(), '2300/2900')

  is('nobody sees their rates unless they are shown to them', [(await pull(ben, 'rates')).length, (await ben.get('cp_rates?select=id')).rows], [0, 0])
  await boss.set(`cp_pay?id=eq.${ben.id}`, { shown: true })
  is('and then only what they are paid, and not what it costs', [(await pull(ben, 'rates')).map((x) => [x.hour_pence, 'cost_pence' in x]).sort(), (await pull(ben, 'pay')).map((x) => [x.hour_pence, 'cost_pence' in x])], [[[1800, false], [2300, false]], [[2300, false]]])
  const raise = await one(boss, 'rates', { staff_id: ben.id, from_on: sql(`select '${here}'::date + 30`), hour_pence: 2500 })
  is('one from a day to come is the creator’s to tell them of', [(await pull(ben, 'rates')).length, (await ben.get(`cp_rates?id=eq.${raise.id}&select=id`)).rows, (await pull(boss, 'rates')).filter((x) => x.staff_id === ben.id).length], [2, 0, 3])
  is('nor anybody else’s', [(await pull(amy, 'rates')).length, (await amy.get('cp_rates?select=id')).rows], [0, 0])
  is('they are not theirs to change', [(await ben.set(`cp_rates?staff_id=eq.${ben.id}`, { hour_pence: 9999 })).rows, (await ben.add('cp_rates', { staff_id: ben.id, from_on: back(1), hour_pence: 9999 })).ok, (await ben.del(`cp_rates?staff_id=eq.${ben.id}`)).rows, (await ben.set(`cp_pay?id=eq.${ben.id}`, { hour_pence: 9999 })).rows], [0, false, 0, 0])
  await boss.del(`cp_rates?staff_id=eq.${ben.id}`)
  is('with none left there is none', [rates(), await profile()], ['none', '0/0'])
  // somebody who has not started yet
  await boss.add('cp_rates', { staff_id: amy.id, from_on: sql(`select '${here}'::date + 20`), hour_pence: 1500 })
  await boss.set(`cp_pay?id=eq.${amy.id}`, { hour_pence: 1600 })
  is('for somebody who has not started, it is the rate that they are to start on', sql(`select string_agg(from_on - '${here}'::date || ' ' || hour_pence, ', ') from cp_rates where staff_id = '${amy.id}'`), '20 1600')
}

// ── leave that was agreed, and is then on other days ──
{
  const l = await one(ben, 'leave', { staff_id: ben.id, kind: 'holiday', from_on: '2030-07-01', to_on: '2030-07-05' })
  await boss.set(`cp_leave?id=eq.${l.id}`, { state: 'agreed', days: 5 })
  sql(`delete from cp_alerts where ref = '${l.id}'`)
  await boss.set(`cp_leave?id=eq.${l.id}`, { days: 4, reply: 'See you then' })
  is('changed in some other way, they are not told of it', await news(ben, l.id), [])
  await boss.set(`cp_leave?id=eq.${l.id}`, { from_on: '2030-07-02', to_on: '2030-07-08' })
  is('put on other days, they are', (await ben.get(`cp_alerts?ref=eq.${l.id}&select=title,text,page`)).data, [{ title: 'The dates of your leave have changed', text: `Now ${sql(`select private.cp_days('2030-07-02', '2030-07-08')`)} · See you then`, page: 'leave' }])
  await boss.set(`cp_leave?id=eq.${l.id}`, { to_half: true })
  is('and when a day of it becomes half a day', (await ben.get(`cp_alerts?ref=eq.${l.id}&select=text`)).data.map((x) => /, including a half day · See you then$/.test(x.text)), [true])
  const s = await one(ben, 'leave', { staff_id: ben.id, kind: 'sick', from_on: today(), to_on: today() })
  await boss.set(`cp_leave?id=eq.${s.id}`, { to_on: today(1) })
  is('being ill is called what it is', await news(ben, s.id), ['Your sickness record has been changed'])
  const a = await one(ben, 'leave', { staff_id: ben.id, kind: 'holiday', from_on: '2030-08-01', to_on: '2030-08-05' })
  await boss.set(`cp_leave?id=eq.${a.id}`, { from_on: '2030-08-02' })
  is('what has not been agreed yet they are told of with the answer', await news(ben, a.id), [])
}

// ── a visit that goes past midnight ──
{
  const night = async (ends, left) => {
    const j = await jobFor([])
    await boss.add('cp_visits', { job_id: j.id, starts: at(today(-3), '22:00'), ends, staff: [ben.id] })
    await ben.add('cp_times', { staff_id: ben.id, job_id: j.id, starts: at(today(-3), '22:05'), ends: left, outcome: 'unfinished' })
    return stands(j)
  }
  is('left before midnight, what is left of the night is not another visit', await night(at(today(-2), '05:00'), at(today(-3), '22:30')), ['unfinished', 1])
  is('left in the small hours, neither', await night(at(today(-2), '05:00'), at(today(-2), '03:00')), ['unfinished', 1])
  is('one that goes on the next day is', await night(at(today(-2), '17:00'), at(today(-3), '22:30')), ['going', 0])
}

// ── somebody who leaves ──
{
  const left = async () => (await boss.get(`cp_people?id=eq.${amy.id}&select=left_on`)).data[0].left_on
  const go = (active) => boss.set(`cp_staff?id=eq.${amy.id}`, { active })
  await boss.set(`cp_people?id=eq.${amy.id}`, { left_on: today(9) })
  await go(false)
  is('the day that was put in beforehand is the day that they left', await left(), today(9))
  await go(true)
  is('back again, there is none', await left(), null)
  await go(false)
  is('with none put in, it is today', await left(), sql('select current_date'))
  await go(true)
}

// ── what somebody puts in about themselves ──
{
  const from = sql('select now()')
  sql('select pg_sleep(0.05)')
  await amy.set(`cp_people?id=eq.${amy.id}`, { postcode: 'CT9 9ZZ' })
  is('it reaches the devices that had the rest already, their own and the creator’s', [(await pull(amy, 'people', from)).map((x) => x.postcode), (await pull(boss, 'people', from)).map((x) => x.postcode)], [['CT9 9ZZ'], ['CT9 9ZZ']])
}

// ── taking back what was pressed by mistake ──
{
  const j = await jobFor([])
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'finished' })
  const when = async () => Date.parse((await boss.get(`cp_jobs?id=eq.${j.id}&select=closed_at`)).data[0].closed_at)
  const near = (a, b) => Math.abs(a - Date.parse(b)) < 60000
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'closed', closed_at: ago(72) })
  is('put away on the day that the creator says', near(await when(), ago(72)))
  await boss.set(`cp_jobs?id=eq.${j.id}`, { closed_at: new Date(Date.now() + 9e8).toISOString() })
  is('and never on one that is still to come', near(await when(), ago(0)))
  await boss.set(`cp_jobs?id=eq.${j.id}`, { closed_at: ago(48) })
  await boss.set(`cp_jobs?id=eq.${j.id}`, { title: 'Try this' })
  is('something else about it leaves that alone', near(await when(), ago(48)))
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'finished' })
  is('brought back, it has not been put away', await when(), NaN)
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'closed' })
  is('with no day said, it is now', near(await when(), ago(0)))
}
{
  // clocked on to the wrong job
  const on = async (who, j, more = {}) => one(who, 'times', { staff_id: who.id, job_id: j.id, starts: ago(0.01), ...more })
  const booked = async (staff = [ben.id]) => {
    const j = await jobFor([])
    await boss.add('cp_visits', { job_id: j.id, starts: at(today(2), '08:00'), ends: at(today(2), '12:00'), staff })
    return j
  }
  const history = (j) => sql(`select coalesce(string_agg(detail, ' ' order by created_at), '') from cp_log where job_id = '${j.id}' and what = 'status'`)
  const j = await booked()
  sql('delete from cp_alerts')
  const t = await on(ben, j)
  is('clocked on, it is under way', [await stands(j), history(j)], [['going', 0], 'booked going'])
  await ben.del(`cp_times?id=eq.${t.id}`)
  is('and taken back, it is booked in as before, as if it had not been', [await stands(j), history(j), await news(boss, j.id)], [['booked', 0], 'booked', []])
  const plain = await jobFor([ben.id])
  await ben.del(`cp_times?id=eq.${(await on(ben, plain)).id}`)
  is('one that nobody had been booked in for is new again', await stands(plain), ['new', 0])
  await boss.set(`cp_jobs?id=eq.${plain.id}`, { status: 'unfinished' })
  await ben.del(`cp_times?id=eq.${(await on(ben, plain)).id}`)
  is('and one that needed another visit still does, counted once', [await stands(plain), await news(boss, plain.id)], [['unfinished', 1], []])
  const byHand = await jobFor([ben.id])
  await boss.set(`cp_jobs?id=eq.${byHand.id}`, { status: 'booked' })
  await ben.del(`cp_times?id=eq.${(await on(ben, byHand)).id}`)
  is('however it came to stand like that', await stands(byHand), ['booked', 0])
  const other = await booked()
  const m = await on(ben, j)
  await ben.set(`cp_times?id=eq.${m.id}`, { job_id: other.id })
  is('the time was for another job: the one is put back and the other is under way', [await stands(j), await stands(other)], [['booked', 0], ['going', 0]])
  await ben.del(`cp_times?id=eq.${m.id}`)
  is('and that too', await stands(other), ['booked', 0])
  // anything else on it, and it is under way
  const withSome = async (what) => {
    const k = await booked([ben.id, amy.id])
    const x = await on(ben, k)
    await what(k)
    await ben.del(`cp_times?id=eq.${x.id}`)
    return (await stands(k))[0]
  }
  is('with a note, a photo, a material or somebody else on it, it is under way', [
    await withSome((k) => ben.add('cp_notes', { job_id: k.id, text: 'Started' })),
    await withSome((k) => ben.add('cp_files', { job_id: k.id, kind: 'before', path: `jobs/${k.id}/${id()}.jpg` })),
    await withSome((k) => ben.add('cp_materials', { job_id: k.id, name: 'Clips' })),
    await withSome((k) => amy.add('cp_times', { staff_id: amy.id, job_id: k.id, starts: ago(0.01), ends: ago(0.005) })),
  ], ['going', 'going', 'going', 'going'])
  is('booked in while they were on it, or taken out of the calendar, it goes by that', [
    await (async () => {
      const k = await jobFor([ben.id])
      const x = await on(ben, k)
      await boss.add('cp_visits', { job_id: k.id, starts: at(today(2), '08:00'), ends: at(today(2), '12:00'), staff: [ben.id] })
      await ben.del(`cp_times?id=eq.${x.id}`)
      return stands(k)
    })(),
    await (async () => {
      const k = await booked()
      const x = await on(ben, k)
      await boss.del(`cp_visits?job_id=eq.${k.id}`)
      await ben.del(`cp_times?id=eq.${x.id}`)
      return stands(k)
    })(),
  ], [['booked', 0], ['new', 0]])
  // the creator, whose app puts the job back by itself as well
  const mine = await one(boss, 'times', { staff_id: boss.id, job_id: plain.id, starts: ago(0.01) })
  await boss.del(`cp_times?id=eq.${mine.id}`)
  await boss.set(`cp_jobs?id=eq.${plain.id}`, { status: 'unfinished', returns: 0 })
  is('put back twice, it is counted once', await stands(plain), ['unfinished', 1])
  is('how often is not something that is typed in', (await boss.set(`cp_jobs?id=eq.${plain.id}`, { returns: 9 })).data[0].returns, 1)
}
{
  // said to be finished, and it was not
  const to = (who, j, status) => who.set(`cp_jobs?id=eq.${j.id}`, { status })
  const j = await jobFor([ben.id, amy.id])
  await boss.set(`cp_jobs?id=eq.${j.id}`, { status: 'booked' })
  sql('delete from cp_alerts')
  await to(ben, j, 'finished')
  is('the creator is told that it is', await news(boss, j.id), [`${j.number} completed by Ben`])
  is('nobody else can set it back to how it stood', (await to(amy, j, 'booked')).data.message, 'Only the creator can change that.')
  is('whoever said so can, and then nothing has been said', [(await to(ben, j, 'booked')).ok, await stands(j), await news(boss, j.id), (await boss.get(`cp_jobs?id=eq.${j.id}&select=finished_at,finished_by`)).data], [true, ['booked', 0], [], [{ finished_at: null, finished_by: null }]])
  await to(ben, j, 'finished')
  await to(ben, j, 'unfinished')
  is('not finished after all is not somebody having to go back', [await stands(j), await news(boss, j.id)], [['unfinished', 0], [`${j.number} needs a return visit`]])
  const v = await one(boss, 'visits', { job_id: j.id, starts: at(today(2), '08:00'), ends: at(today(2), '12:00'), staff: [ben.id] })
  await boss.del(`cp_visits?id=eq.${v.id}`)
  is('and it still needs somebody when a visit for it is taken out', await stands(j), ['unfinished', 0])
  await to(ben, j, 'finished')
  is('finished in the end, nobody had to go back', await stands(j), ['finished', 0])
  await to(amy, j, 'unfinished')
  is('said by somebody else, it is', await stands(j), ['unfinished', 1])
  await to(amy, j, 'finished')
  is('and put right by them, it is not', await stands(j), ['finished', 0])
  sql('delete from cp_alerts')
  await to(amy, j, 'unfinished')
  await boss.set(`cp_alerts?ref=eq.${j.id}`, { read_at: new Date().toISOString() })
  await to(amy, j, 'finished')
  await one(amy, 'notes', { job_id: j.id, text: 'Waiting for a part', outcome: 'unfinished' })
  await to(amy, j, 'unfinished')
  is('what they say as they set it back reaches the creator, though how it stood before was told already', (await boss.get(`cp_alerts?ref=eq.${j.id}&select=title,text,read_at`)).data.filter((x) => !x.read_at).map((x) => [x.title, x.text]), [[`Amy added a note to ${j.number} Try`, 'Waiting for a part']])
  await to(amy, j, 'finished')
  longAgo('log', `job_id = '${j.id}'`, ['created_at'], '11 minutes')
  await to(amy, j, 'unfinished')
  is('ten minutes later it is as well', await stands(j), ['unfinished', 1])
  longAgo('log', `job_id = '${j.id}'`, ['created_at'], '11 minutes')
  is('and how it stood before is the creator’s to say by then', [(await to(amy, j, 'finished')).ok, longAgo('log', `job_id = '${j.id}'`, ['created_at'], '11 minutes'), (await to(amy, j, 'booked')).ok], [true, '', false])
  // from the timesheet
  const k = await jobFor([ben.id])
  await ben.add('cp_times', { staff_id: ben.id, job_id: k.id, starts: ago(3), ends: ago(2), outcome: 'finished' })
  await to(ben, k, 'unfinished')
  is('it is the same from a timesheet', await stands(k), ['unfinished', 0])
  // another day for it straight after that is one that somebody does go on
  const book = (who, x) => who.add('cp_visits', { job_id: x.id, starts: at(today(2), '08:00'), ends: at(today(2), '12:00'), staff: [ben.id] })
  const [m, n] = [await jobFor([ben.id]), await jobFor([ben.id])]
  for (const [who, x] of [[ben, m], [boss, n]]) {
    await book(boss, x)
    await to(who, x, 'unfinished')
    await book(who, x)
  }
  is('booked in again as soon as it needs another visit, that is counted, and the creator is still told', [await stands(m), await stands(n), (await news(boss, m.id)).length], [['booked', 1], ['booked', 1], 1])
  // for today, when the day has begun, their app says so by itself
  const o = await jobFor([ben.id])
  await book(boss, o)
  await to(boss, o, 'unfinished')
  await boss.add('cp_visits', { job_id: o.id, starts: ago(1), ends: ago(-1), staff: [ben.id] })
  is('and so it is for a day that has begun', [await stands(o), await (async () => (await to(boss, o, 'booked'), stands(o)))()], [['unfinished', 1], ['booked', 1]])
  // the creator’s own, with an app that works the number out for itself and one that does not
  const c = await jobFor([])
  await to(boss, c, 'unfinished')
  await to(boss, c, 'finished')
  await boss.set(`cp_jobs?id=eq.${c.id}`, { status: 'unfinished', returns: 0 })
  is('the creator puts back what they have just done, and the number is as it was', await stands(c), ['unfinished', 1])
  await to(boss, c, 'closed')
  await to(boss, c, 'unfinished')
  is('either way', await stands(c), ['unfinished', 1])
}
{
  // what somebody has said
  const check = id()
  const b = await one(boss, 'bonuses', { name: 'Standards', metric: 'photos', period: 'month', staff: [ben.id], checks: [{ id: check, name: 'Van tidy', about: '', photo: false }] })
  const todo = await one(boss, 'todos', { title: 'Hand in the keys', every: 'once', starts_on: today(), staff: [ben.id], photo: false })
  sql('delete from cp_alerts')
  const answer = () => one(ben, 'answers', { bonus_id: b.id, check_id: check, staff_id: ben.id, from_on: today().slice(0, 8) + '01', said: 'done' })
  const mark = () => one(ben, 'dones', { todo_id: todo.id, staff_id: ben.id, due_on: today(), said: 'done' })
  let [a, d] = [await answer(), await mark()]
  is('the creator is told of both', [(await news(boss, a.id)).length, (await news(boss, d.id)).length], [1, 1])
  is('nobody else can take them back', [(await amy.del(`cp_answers?id=eq.${a.id}`)).rows, (await amy.del(`cp_dones?id=eq.${d.id}`)).rows], [0, 0])
  is('whoever said it can, and what the creator was told goes too', [(await ben.del(`cp_answers?id=eq.${a.id}`)).rows, (await ben.del(`cp_dones?id=eq.${d.id}`)).rows, await news(boss, a.id), await news(boss, d.id)], [1, 1, [], []])
  a = await answer()
  d = await mark()
  const tick = await one(boss, 'ticks', { bonus_id: b.id, check_id: check, staff_id: ben.id, from_on: today().slice(0, 8) + '01', passed: false, reply: 'Not yet' })
  const pass = await one(boss, 'passes', { todo_id: todo.id, staff_id: ben.id, due_on: today(), passed: false, reply: 'The spare as well' })
  is('answered, it can be changed and not taken back', [(await ben.del(`cp_answers?id=eq.${a.id}`)).data.message, (await ben.del(`cp_dones?id=eq.${d.id}`)).ok, (await ben.set(`cp_answers?id=eq.${a.id}`, { note: 'Now it is' })).rows], ['Your manager has replied to this, so you can change it but not withdraw it.', false, 1])
  await boss.set(`cp_ticks?id=eq.${tick.id}`, { passed: true })
  await boss.set(`cp_passes?id=eq.${pass.id}`, { passed: true })
  is('and signed off, neither', [(await ben.del(`cp_answers?id=eq.${a.id}`)).data.message, (await ben.del(`cp_dones?id=eq.${d.id}`)).data.message], ['This measure has been signed off, so it can no longer be changed.', 'This task has been signed off, so it can no longer be changed.'])
  is('the creator can take their own away, with what they were told', [(await news(ben, tick.id)).length, (await boss.del(`cp_ticks?id=eq.${tick.id}`)).rows, (await boss.del(`cp_passes?id=eq.${pass.id}`)).rows, await news(ben, tick.id), await news(ben, pass.id)], [1, 1, 1, [], []])

  const [must, may] = [await one(boss, 'posts', { title: 'New policy', text: 'x', must_read: true }), await one(boss, 'posts', { title: 'Van day', text: 'x' })]
  const read = async (p) => one(ben, 'seen', { what: p.id, staff_id: ben.id })
  const unread = async (s) => (await ben.del(`cp_seen?id=eq.${s.id}`)).rows
  is('what was marked as read by mistake can be unread', [await unread(await read(may)), await unread(await read(must))], [1, 1])
  const [s1, s2] = [await read(may), await read(must)]
  longAgo('seen', `staff_id = '${ben.id}'`, ['updated_at', 'created_at'], '25 hours')
  is('for something that had to be read, only on the day', [await unread(s1), (await ben.del(`cp_seen?id=eq.${s2.id}`)).data.message], [1, 'You confirmed that you had read this, so that stays on record.'])
  is('and not for somebody else', (await amy.del(`cp_seen?id=eq.${s2.id}`)).rows, 0)
}

// ── messages go with what they were about ──
{
  const f = await (async () => {
    const x = id()
    await boss.put(`staff/${ben.id}/${x}.pdf`, 'application/pdf')
    return one(boss, 'files', { id: x, staff_id: ben.id, kind: 'payslip', path: `staff/${ben.id}/${x}.pdf`, name: 'June', type: 'application/pdf' })
  })()
  const j = await jobFor([ben.id])
  sql('delete from cp_alerts')
  const j2 = await jobFor([ben.id])
  const note = await one(ben, 'notes', { job_id: j.id, text: 'Left the key next door' })
  const cost = await one(ben, 'costs', { staff_id: ben.id, kind: 'parking', on_day: today(), pence: 300 })
  const bill = await one(ben, 'bills', { supplier: 'City Supplies', job_id: j.id, net_pence: 100 })
  const leave = await one(ben, 'leave', { staff_id: ben.id, kind: 'holiday', from_on: '2030-03-01', to_on: '2030-03-02' })
  const award = await one(boss, 'awards', { staff_id: ben.id, title: 'Thank you', pence: 5000 })
  const post = await one(boss, 'posts', { title: 'Van day', text: 'x', staff: [ben.id] })
  const review = await one(boss, 'reviews', { job_id: j.id, staff: [ben.id], stars: 5, text: 'Tidy' })
  const visit = await one(boss, 'visits', { job_id: j.id, starts: at(today(2), '08:00'), ends: at(today(2), '12:00'), staff: [ben.id] })
  const has = async (who, ref) => (await news(who, ref)).length
  is('there is one about each', [await has(ben, j2.id), await has(boss, j.id), await has(boss, cost.id), await has(boss, bill.id), await has(boss, leave.id), await has(ben, award.id), await has(ben, post.id), await has(ben, review.id), await has(ben, visit.id)], Array(9).fill(1))
  await ben.del(`cp_notes?id=eq.${note.id}`)
  await ben.del(`cp_costs?id=eq.${cost.id}`)
  await ben.del(`cp_bills?id=eq.${bill.id}`)
  for (const [t, x] of [['leave', leave], ['jobs', j2], ['awards', award], ['posts', post], ['reviews', review]]) await boss.del(`cp_${t}?id=eq.${x.id}`)
  is('and none once it has gone', [await has(ben, j2.id), await has(boss, j.id), await has(boss, cost.id), await has(boss, bill.id), await has(boss, leave.id), await has(ben, award.id), await has(ben, post.id), await has(ben, review.id)], Array(8).fill(0))
  await boss.add('cp_awards', { id: award.id, staff_id: ben.id, title: 'Thank you', pence: 5000 })
  is('put back, they are told of it once', await has(ben, award.id), 1)
  await boss.del(`cp_visits?id=eq.${visit.id}`)
  is('a visit that is taken out is said to be, and that is all that is left of it', (await news(ben, visit.id)).map((x) => / removed from your calendar$/.test(x)), [true])
  sql(`insert into cp_alerts (to_id, kind, title, ref) values ('${ben.id}', 'paper', 'A new document', '${f.id}'), ('${ben.id}', 'award', 'Something else', '${f.id}')`)
  await boss.del(`cp_files?id=eq.${f.id}`)
  is('only what is about that', await news(ben, f.id), ['Something else'])
}

// ── bonuses that are not to be given, and schemes that are switched off ──
{
  const here = sql(`select (now() at time zone 'Europe/London')::date`)
  const b = await one(boss, 'bonuses', { name: 'Jobs finished', metric: 'jobs', period: 'month', staff: [ben.id], steps: [{ at: 1, pence: 100 }] })
  const w = await one(boss, 'withheld', { bonus_id: b.id, staff_id: ben.id, from_on: '2026-03-01' })
  is('the creator says that one is not to be given', (await pull(boss, 'withheld')).filter((x) => x.bonus_id === b.id).map((x) => x.from_on), ['2026-03-01'])
  is('nobody else is told, or can say so', [(await pull(ben, 'withheld')).length, (await ben.get('cp_withheld?select=id')).rows, (await ben.add('cp_withheld', { bonus_id: b.id, staff_id: ben.id, from_on: '2026-04-01' })).ok, (await ben.del(`cp_withheld?id=eq.${w.id}`)).rows], [0, 0, false, 0])
  is('said twice, it is once', [(await boss.add('cp_withheld', { bonus_id: b.id, staff_id: ben.id, from_on: '2026-03-01' })).ok, (await pull(boss, 'withheld')).filter((x) => x.bonus_id === b.id).length], [true, 1])
  // where it was kept before
  const data = JSON.parse(sql('select data from cp_settings'))
  const put = (left) => boss.set('cp_settings?only_row=eq.true', { data: { ...data, company: { name: 'Carter Electrical' }, left } })
  is('one that an earlier app puts with everybody’s settings gets there too', [(await put({ [`${b.id} ${ben.id}`]: ['2026-05-01'], [`${id()} ${ben.id}`]: ['2026-05-01'], nonsense: ['x', null] })).ok, sql(`select string_agg(from_on::text, ' ' order by from_on) from cp_withheld where bonus_id = '${b.id}'`)], [true, '2026-03-01 2026-05-01'])
  is('and is not sent to everybody with them', [(await pull(ben, 'settings'))[0].data.company.name, 'left' in (await pull(ben, 'settings'))[0].data, 'left' in (await pull(boss, 'settings'))[0].data], ['Carter Electrical', false, true])
  const held = () => sql(`select string_agg(from_on::text, ' ' order by from_on) from cp_withheld where bonus_id = '${b.id}'`)
  await put({ [`${b.id} ${ben.id}`]: ['2026-06-01'] })
  is('put back on the list by that app, it is not kept from them here either, and only that one', held(), '2026-03-01 2026-06-01')
  await boss.set('cp_settings?only_row=eq.true', { data: { ...data, left: undefined } })
  is('an app that knows nothing of them takes none of them out', held(), '2026-03-01 2026-06-01')
  await put({ [`${b.id} ${ben.id}`]: ['2026-05-01'] })
  await boss.del(`cp_withheld?bonus_id=eq.${b.id}`)
  await boss.set('cp_settings?only_row=eq.true', { data: { ...data, left: { [`${b.id} ${ben.id}`]: ['2026-05-01'] }, mile_pence: 45 } })
  is('one that has been taken out does not come back with the next change to something else', sql(`select count(*) from cp_withheld where bonus_id = '${b.id}'`), '0')
  sql(`update cp_settings set data = '${JSON.stringify(data)}'`)

  const off = async () => (await boss.get(`cp_bonuses?id=eq.${b.id}&select=off_on`)).data[0].off_on
  is('a scheme that is on has no day', await off(), null)
  await boss.set(`cp_bonuses?id=eq.${b.id}`, { active: false })
  is('switched off, it has', await off(), here)
  longAgo('bonuses', `id = '${b.id}'`, ['off_on', 'updated_at'], '30 days')
  const then = await off()
  await boss.set(`cp_bonuses?id=eq.${b.id}`, { note: 'x' })
  is('which a later change to it does not move', [await off(), then < here], [then, true])
  await boss.set(`cp_bonuses?id=eq.${b.id}`, { active: true })
  is('on again, it has none', await off(), null)
  sql(`set session_replication_role = replica; update cp_bonuses set active = false, updated_at = now() - interval '50 days' where id = '${b.id}'`)
  await boss.set(`cp_bonuses?id=eq.${b.id}`, { note: 'y' })
  is('one that was off before this was kept is given the day that it was last changed, before that is written over', await off(), sql(`select ((now() - interval '50 days') at time zone 'Europe/London')::date`))
}

// ── somebody is taken off a job, with something of theirs still on it ──
{
  const [j, other] = [await jobFor([]), await jobFor([])]
  const v = await one(boss, 'visits', { job_id: j.id, starts: at(today(0), '00:00'), ends: at(today(1), '00:00'), staff: [ben.id] })
  const been = await one(ben, 'times', { staff_id: ben.id, job_id: j.id, starts: ago(30), ends: ago(28) })
  const spent = await one(ben, 'costs', { staff_id: ben.id, job_id: j.id, kind: 'materials', on_day: today(), pence: 1200 })
  const bill = await one(ben, 'bills', { supplier: 'City Supplies', job_id: j.id, net_pence: 1000 })
  const on = await one(ben, 'times', { staff_id: ben.id, job_id: j.id, starts: ago(2) })
  await boss.set(`cp_costs?id=eq.${spent.id}`, { state: 'declined', reply: 'Which shop was it?' })
  // the booking is taken out of the calendar, and they come off the job along with it
  await boss.del(`cp_visits?id=eq.${v.id}`)
  await boss.set(`cp_jobs?id=eq.${j.id}`, { staff: [] })
  is('the job is not theirs to see any more', (await ben.get(`cp_jobs?id=eq.${j.id}`)).rows, 0)
  is('they can still clock out of it', [(await ben.set(`cp_times?id=eq.${on.id}`, { ends: ago(0.1), outcome: 'finished', note: 'All done', break_mins: 0 })).rows, (await ben.get(`cp_times?id=eq.${on.id}&select=job_id,note`)).data], [1, [{ job_id: j.id, note: 'All done' }]])
  is('though how it stands is not theirs to say any more', await stands(j), ['going', 0])
  is('and clock in to something else', (await ben.add('cp_times', { staff_id: ben.id, kind: 'yard', starts: ago(0.05), ends: ago(0.01) })).ok)
  is('send the hours in', [(await ben.set(`cp_times?id=eq.${been.id}`, { state: 'sent' })).rows, (await boss.get(`cp_times?id=eq.${been.id}&select=state,job_id`)).data], [1, [{ state: 'sent', job_id: j.id }]])
  is('put an expense for it right, which has been declined', [(await ben.set(`cp_costs?id=eq.${spent.id}`, { note: 'City Supplies', state: 'asked', reply: '' })).rows, (await boss.get(`cp_costs?id=eq.${spent.id}&select=state,job_id`)).data], [1, [{ state: 'asked', job_id: j.id }]])
  is('and an invoice', (await ben.set(`cp_bills?id=eq.${bill.id}`, { net_pence: 1100 })).rows, 1)
  is('but not put any of them on another job that is not theirs', [(await ben.set(`cp_times?id=eq.${been.id}`, { job_id: other.id })).ok, (await ben.set(`cp_costs?id=eq.${spent.id}`, { job_id: other.id })).ok, (await ben.set(`cp_bills?id=eq.${bill.id}`, { job_id: other.id })).ok], [false, false, false])
  is('or anything of somebody else’s', [(await amy.set(`cp_times?id=eq.${been.id}`, { note: 'x' })).rows, (await amy.set(`cp_costs?id=eq.${spent.id}`, { note: 'x' })).rows, (await amy.set(`cp_bills?id=eq.${bill.id}`, { supplier: 'x' })).rows], [0, 0, 0])
  // put in with no signal before that, and sent once they were off it
  const late = [await one(ben, 'times', { staff_id: ben.id, job_id: j.id, starts: ago(8), ends: ago(6), outcome: 'finished' }), await one(ben, 'costs', { staff_id: ben.id, job_id: j.id, kind: 'parking', on_day: today(), pence: 350 }), await one(ben, 'bills', { supplier: 'Trade Counter', job_id: j.id, net_pence: 900 })]
  is('what they had done and paid for with no signal is kept, without the job', late.map((x) => [!!x?.id, x?.job_id]), [[true, null], [true, null], [true, null]])
  is('which it does nothing to', await stands(j), ['going', 0])
}

// ── somebody is moved from one job to another while their phone is shut ──
{
  const [first, second, third] = [await one(boss, 'clients', { name: 'Miss Lane' }), await one(boss, 'clients', { name: 'Mr Obi', phone: '01632 960222' }), await one(boss, 'clients', { name: 'Mrs Obi', phone: '01632 960333' })]
  const [was, is_] = [await jobFor([ben.id], { client_id: first.id }), await jobFor([ben.id], { client_id: second.id })]
  // as much on the one as on the other, so that how many there are of each does not say that anything has come or gone
  for (const x of [was, is_]) {
    await one(boss, 'notes', { job_id: x.id, text: 'The code of the gate is 4711' })
    await one(boss, 'tasks', { job_id: x.id, text: 'Test the RCDs' })
    await one(boss, 'materials', { job_id: x.id, name: 'Cable', qty: 1, pence: 250 })
    await one(boss, 'certs', { job_id: x.id, kind: 'eicr' })
    await one(boss, 'files', { job_id: x.id, kind: 'photo', path: `jobs/${x.id}/${id()}.jpg` })
    await one(ben, 'bills', { supplier: 'City Supplies', job_id: x.id, net_pence: 700, vat_pence: 140 })
    await one(boss, 'bills', { supplier: 'Wholesale', job_id: x.id, net_pence: 900, vat_pence: 180 })
  }
  const clean = id()
  const team = await one(boss, 'bonuses', { name: 'A clean van', metric: 'count', who: 'team', steps: [{ at: 1, pence: 100 }], checks: [{ id: clean, name: 'Van left clean', how: 'tick', at: 1, every: 'day' }], staff: [amy.id] })
  const said = await amy.add('cp_answers', { bonus_id: team.id, check_id: clean, staff_id: amy.id, from_on: today(), said: 'done' })
  await boss.set(`cp_jobs?id=eq.${is_.id}`, { staff: [] })
  // all of that is on their phone, or was before they came off it
  const then = sql('select clock_timestamp()')
  const asks = async (who) => (await who.rpc('cp_pull', { since: then })).data
  is('with nothing changed there is nothing to send', Object.keys((await asks(ben)).rows), [])
  await boss.set(`cp_jobs?id=eq.${was.id}`, { staff: [] })
  await boss.set(`cp_jobs?id=eq.${is_.id}`, { staff: [ben.id] })
  await boss.set(`cp_bonuses?id=eq.${team.id}`, { staff: [amy.id, ben.id] })
  const { rows } = await asks(ben)
  const onIt = ['notes', 'tasks', 'materials', 'certs', 'files', 'bills', 'log']
  is('what has been on the new one for a while comes with it', onIt.map((t) => (rows[t] ?? []).filter((x) => x.job_id === is_.id).length > 0), onIt.map(() => true))
  is('and who it is for', (rows.clients ?? []).map((x) => [x.name, x.phone]), [['Mr Obi', '01632 960222']])
  is('and nothing of the other', onIt.flatMap((t) => rows[t] ?? []).filter((x) => x.job_id !== is_.id).length, 0)
  is('with the prices of what they put in themselves, and none of the rest', [(rows.bills ?? []).map((b) => [b.supplier, price(b, 'net_pence')]).sort(), (rows.materials ?? []).map((m) => price(m))], [[['City Supplies', 700], ['Wholesale', 'not said']], ['not said']])
  is('and what the others have said of a bonus that they now share', [said.ok, (rows.answers ?? []).map((x) => x.staff_id)], [true, [amy.id]])
  is('the creator is sent only what has changed', Object.keys((await asks(boss)).rows).filter((t) => ['notes', 'tasks', 'materials', 'certs', 'files', 'bills', 'clients', 'answers'].includes(t)), [])
  await boss.set(`cp_jobs?id=eq.${is_.id}`, { client_id: third.id })
  is('another client put to it comes as well', ((await asks(ben)).rows.clients ?? []).map((x) => x.name), ['Mrs Obi'])
}

// ── a job is taken away ──
is('a job goes, with what was on it, and the hours are kept', [(await boss.del(`cp_jobs?id=eq.${j1.id}`)).rows, (await boss.get(`cp_notes?job_id=eq.${j1.id}`)).rows, (await boss.get(`cp_times?staff_id=eq.${sam.id}&select=job_id`)).data], [1, 0, [{ job_id: null }, { job_id: null }]])
{
  const j = await jobFor([ben.id, amy.id])
  const put = async (kind) => {
    const x = id()
    const path = `jobs/${j.id}/${x}.jpg`
    await ben.put(path, 'image/jpeg')
    await ben.add('cp_files', { id: x, job_id: j.id, kind, path, type: 'image/jpeg' })
    return { id: x, path }
  }
  const [first, second, photo] = [await put('invoice'), await put('invoice'), await put('photo')]
  const bill = await one(ben, 'bills', { supplier: 'City Supplies', job_id: j.id, net_pence: 5000, file_id: first.id, pages: [second.id] })
  const kept = async () => (await boss.get(`cp_bills?id=eq.${bill.id}&select=supplier,job_id,file_id,pages`)).data[0]
  await boss.del(`cp_jobs?id=eq.${j.id}`)
  is('an invoice is kept when the job goes', await kept(), { supplier: 'City Supplies', job_id: null, file_id: first.id, pages: [second.id] })
  is('with every page of it, and nothing else that was on the job', (await boss.get(`cp_files?id=in.(${first.id},${second.id},${photo.id})&select=id,job_id,staff_id,hidden`)).data.sort((a, b) => (a.id < b.id ? -1 : 1)), [first.id, second.id].sort().map((x) => ({ id: x, job_id: null, staff_id: null, hidden: true })))
  is('which the creator can open and nobody else can', [(await boss.file(first.path)).ok, (await boss.file(second.path)).ok, (await ben.file(first.path)).ok, (await amy.file(first.path)).ok, (await ben.get(`cp_files?id=in.(${first.id},${second.id})&select=id`)).rows, (await amy.get(`cp_files?id=in.(${first.id},${second.id})&select=id`)).rows], [true, true, false, false, 0, 0])
  is('whoever put it in can still put it right, and the pages stay', [(await ben.set(`cp_bills?id=eq.${bill.id}`, { supplier: 'City Supplies Ltd', file_id: null, pages: [] })).rows, await kept()], [1, { supplier: 'City Supplies Ltd', job_id: null, file_id: first.id, pages: [second.id] }])
  sql(`set session_replication_role = replica; update cp_files set created_at = now() - interval '15 days' where id = '${first.id}'; update storage.objects set created_at = now() - interval '15 days' where name = '${first.path}'`)
  is('and are not cleared away', [(await boss.rpc('cp_loose')).data.includes(first.path), (await boss.get(`cp_files?id=eq.${first.id}&select=id`)).rows], [false, 1])
}
is('a client with jobs cannot go before them', [(await boss.add('cp_jobs', { title: 'z', client_id: client.id })).ok, (await boss.del(`cp_clients?id=eq.${client.id}`)).ok], [true, false])

// ── what is stored that nothing points at any more ──
{
  const j = (await boss.add('cp_jobs', { title: 'Tidy' })).data[0]
  const [kept, gone, left] = [id(), id(), id()].map((x) => `jobs/${j.id}/${x}.jpg`)
  for (const path of [kept, gone, left]) await boss.put(path, 'image/jpeg')
  await boss.add('cp_files', { job_id: j.id, kind: 'photo', path: kept, type: 'image/jpeg' })
  // chosen for an invoice that was then never put in
  await boss.add('cp_files', { job_id: j.id, kind: 'invoice', path: left, type: 'image/jpeg' })
  const found = async () => {
    const { data } = await boss.rpc('cp_loose')
    return [kept, gone, left].map((x) => data.includes(x))
  }
  is('nothing is cleared away for two weeks', await found(), [false, false, false])
  sql(`alter table cp_files disable trigger user; update cp_files set created_at = now() - interval '15 days' where job_id = '${j.id}'; alter table cp_files enable trigger user; update storage.objects set created_at = now() - interval '15 days' where name like 'jobs/${j.id}/%'`)
  is('then it is what nothing points at', await found(), [false, true, true])
  is('which the creator can take away', [(await boss.drop(gone)).ok, (await boss.file(gone)).ok, (await boss.file(kept)).ok], [true, false, true])
  is('and nobody else is told of', (await (await as(sam.email, sam.id)).rpc('cp_loose')).data, [])
}

// ── who is above whom, private tasks, and signing off what you asked for ──
{
  const [amy2, ben2, cat, dan] = [await as(amy.email, amy.id), await as(ben.email, ben.id), await join('cat'), await join('dan')]
  sql(`update cp_staff set active = true where id in ('${amy.id}', '${ben.id}')`)
  for (const [who, name] of [[cat, 'Cat'], [dan, 'Dan']]) sql(`update profiles set role = 'employee', status = 'active' where id = '${who.id}'; insert into cp_staff (id, name) values ('${who.id}', '${name} Jones') on conflict (id) do update set name = excluded.name, active = true`)
  const above = async (who, to) => boss.set(`cp_staff?id=eq.${who.id}`, { above: to?.id ?? null })
  const has = async (who) => (await who.get('cp_staff?select=id,above')).data.filter((s) => s.above).length
  await above(ben, amy)
  await above(cat, ben)
  is('everybody can see who is above whom', [await has(boss), await has(cat)], [2, 2])
  is('nobody can be put below somebody who is below them', (await above(amy, cat)).data.message, 'Somebody cannot report to a person who is below them.')
  is('or below themselves', (await above(amy, amy)).ok, false)
  is('whoever reports to the creator has nobody else above them', (await above(dan, boss)).data[0].above, null)
  is('and the creator has nobody', (await above(boss, amy)).data[0].above, null)
  is('nobody but the creator says so', [(await cat.set(`cp_staff?id=eq.${cat.id}`, { above: null })).data[0]?.above, (await amy2.set(`cp_staff?id=eq.${cat.id}`, { above: amy.id })).rows], [ben.id, 0])

  // sent down
  sql('delete from cp_alerts')
  const sent = (who, staff, more = {}) => who.add('cp_todos', { title: 'Sort the van', staff: staff.map((s) => s.id), starts_on: today(), photo: false, told: true, ...more })
  const t = (await sent(amy2, [cat])).data[0]
  is('somebody above can send a task to anybody below, however far down', [t.by_id, (await cat.get(`cp_todos?id=eq.${t.id}`)).rows, (await boss.get(`cp_todos?id=eq.${t.id}`)).rows, (await ben2.get(`cp_todos?id=eq.${t.id}`)).rows], [amy.id, 1, 1, 0])
  is('who is told whose it is', await news(cat, t.id), ['New task from Amy: Sort the van'])
  const no = 'You can only send tasks to people who are below you.'
  is('and not to anybody else', [(await sent(cat, [ben])).data.message, (await sent(amy2, [cat, dan])).data.message, (await sent(ben2, [amy])).data.message, (await sent(amy2, [boss])).data.message], [no, no, no, no])
  is('or to everybody at once', (await sent(amy2, [])).data.message, 'Choose who this task is for.')
  is('what it pays is for the creator to say', [(await sent(amy2, [ben], { pence: 5000 })).data[0].pence, (await boss.set(`cp_todos?id=eq.${t.id}`, { pence: 5000 })).data[0].pence], [0, 0])
  const one_ = { todo_id: t.id, staff_id: cat.id, due_on: today() }
  is('it is not done without a word of what was done', (await cat.add('cp_dones', { ...one_, said: 'done' })).data.message, 'Say what was done, or add a photo, before this is sent as completed.')
  const mark = id()
  const photo = `staff/${cat.id}/${id()}.jpg`
  await cat.put(photo, 'image/jpeg')
  const f = await cat.add('cp_files', { staff_id: cat.id, kind: 'photo', path: photo, type: 'image/jpeg', for_id: mark, todo_id: t.id })
  is('a photo of it is as good', [f.ok, (await cat.add('cp_dones', { ...one_, id: mark, said: 'done' })).ok], [true, true])
  is('whoever asked is told, and not the creator', [await news(amy, mark), await news(boss, mark)], [['Cat completed: Sort the van'], []])
  is('and sees what was said and shown', [(await amy2.get(`cp_dones?id=eq.${mark}`)).rows, (await amy2.get(`cp_files?for_id=eq.${mark}`)).rows, (await amy2.file(photo)).ok], [1, 1, true])
  is('which somebody in between does not', [(await ben2.get(`cp_dones?id=eq.${mark}`)).rows, (await ben2.get(`cp_files?for_id=eq.${mark}`)).rows, (await ben2.file(photo)).ok], [0, 0, false])
  is('it is not for whoever did it to sign off', [(await cat.add('cp_passes', { ...one_, passed: true })).ok, (await ben2.add('cp_passes', { ...one_, passed: true })).ok], [false, false])
  const p = (await amy2.add('cp_passes', { ...one_, passed: false, reply: 'The back is still full' })).data[0]
  is('whoever asked can send it back', [p.by_id, await news(cat, p.id)], [amy.id, ['Returned to you: Sort the van']])
  await cat.set(`cp_dones?id=eq.${mark}`, { said: 'done', note: 'Emptied the back' })
  is('the creator can sign it off as well, and whoever asked is told', [(await boss.set(`cp_passes?id=eq.${p.id}`, { passed: true, reply: '' })).rows, await news(cat, p.id), (await news(amy, p.id))[0]], [1, ['Signed off: Sort the van'], 'Signed off by boss: Sort the van'])
  is('then it stays as it is', (await cat.set(`cp_dones?id=eq.${mark}`, { note: 'x' })).data.message, 'This task has been signed off, so it can no longer be changed.')
  await above(cat, undefined)
  is('somebody who has been moved keeps what they were sent, and is sent no more', [(await amy2.set(`cp_todos?id=eq.${t.id}`, { title: 'Sort the van out' })).rows, (await sent(amy2, [cat])).ok], [1, false])
  is('and nobody changes what somebody else has asked for', [(await cat.set(`cp_todos?id=eq.${t.id}`, { title: 'x' })).rows, (await cat.del(`cp_todos?id=eq.${t.id}`)).rows, (await ben2.set(`cp_todos?id=eq.${t.id}`, { title: 'x' })).rows], [0, 0, 0])
  await amy2.del(`cp_todos?id=eq.${t.id}`)
  is('whoever asked can take it away', [(await boss.get(`cp_todos?id=eq.${t.id}`)).rows, (await cat.get(`cp_dones?id=eq.${mark}`)).rows, (await cat.get(`cp_files?for_id=eq.${mark}`)).rows], [0, 0, 0])

  // private
  sql('delete from cp_alerts')
  const mine = (await cat.add('cp_todos', { title: 'Ask about the course', private: true, told: true, starts_on: today(), photo: false })).data[0]
  const sees = async (path) => [(await cat.get(path)).rows, (await boss.get(path)).rows, (await amy2.get(path)).rows, (await ben2.get(path)).rows]
  is('anybody can make a task that nobody else can see, the creator included', await sees(`cp_todos?id=eq.${mine.id}`), [1, 0, 0, 0])
  is('nor is the creator sent it', ((await boss.rpc('cp_pull', { only_these: ['todos'] })).data.rows.todos ?? []).some((x) => x.id === mine.id), false)
  is('or able to change it, or to take it away', [(await boss.set(`cp_todos?id=eq.${mine.id}`, { title: 'x' })).rows, (await boss.del(`cp_todos?id=eq.${mine.id}`)).rows, (await boss.add('cp_dones', { todo_id: mine.id, staff_id: boss.id, due_on: today(), said: 'not' })).ok], [0, 0, false])
  const m1 = id()
  const kept = `tasks/${mine.id}/${id()}.jpg`
  is('a photo of theirs has a place of its own', [(await cat.put(kept, 'image/jpeg')).ok, (await boss.file(kept)).ok, (await ben2.file(kept)).ok, (await cat.file(kept)).ok, (await boss.put(`tasks/${mine.id}/${id()}.jpg`, 'image/jpeg')).ok], [true, false, false, true, false])
  is('and is kept nowhere that the creator can look', (await cat.add('cp_files', { staff_id: cat.id, kind: 'photo', path: photo, type: 'image/jpeg', for_id: m1, todo_id: mine.id })).ok, false)
  await cat.add('cp_files', { staff_id: cat.id, kind: 'photo', path: kept, type: 'image/jpeg', for_id: m1, todo_id: mine.id })
  is('and nobody sees that there is one', await sees(`cp_files?for_id=eq.${m1}`), [1, 0, 0, 0])
  is('nor can anybody add one of theirs to it', (await ben2.add('cp_files', { staff_id: ben.id, kind: 'photo', path: `staff/${ben.id}/x.jpg`, todo_id: mine.id, for_id: m1 })).ok, false)
  const soon = { todo_id: mine.id, staff_id: cat.id, due_on: today() }
  await cat.del(`cp_files?for_id=eq.${m1}`)
  is('with nobody else in on it, it is ticked off without a word', (await cat.add('cp_dones', { ...soon, id: m1, said: 'done' })).ok)
  is('and nobody is told', [await news(boss, m1), await sees(`cp_dones?id=eq.${m1}`)], [[], [1, 0, 0, 0]])
  await cat.del(`cp_dones?id=eq.${m1}`)
  // shared
  const then = new Date().toISOString()
  is('it can be shared with anybody', (await cat.set(`cp_todos?id=eq.${mine.id}`, { staff: [cat.id, dan.id, ben.id] })).data[0].staff, [dan.id, ben.id])
  is('who are told, and see it, and nobody else does', [await news(dan, mine.id), (await dan.get(`cp_todos?id=eq.${mine.id}`)).rows, await sees(`cp_todos?id=eq.${mine.id}`)], [['Cat shared a task with you: Ask about the course'], 1, [1, 0, 0, 1]])
  is('whoever it is shared with cannot share it on, or take it away', [(await dan.set(`cp_todos?id=eq.${mine.id}`, { staff: [] })).rows, (await dan.del(`cp_todos?id=eq.${mine.id}`)).rows], [0, 0])
  const by = (who, more) => who.add('cp_dones', { todo_id: mine.id, staff_id: who.id, due_on: today(), id: m1, ...more })
  is('now it takes a word of what was done', (await by(dan, { said: 'done' })).ok, false)
  is('which any one of them can give', [(await by(dan, { said: 'done', note: 'Booked for May' })).ok, await news(cat, m1)], [true, ['Dan completed: Ask about the course']])
  is('it is then done, for all of them', (await ben2.set(`cp_dones?id=eq.${m1}`, { staff_id: ben.id, said: 'done', note: 'Me too' })).data.message, 'Dan has already completed this task.')
  is('and they all see who by', (await ben2.get(`cp_dones?id=eq.${m1}&select=staff_id,note`)).data, [{ staff_id: dan.id, note: 'Booked for May' }])
  is('only whoever made it signs it off', [(await ben2.add('cp_passes', { ...soon, passed: true })).ok, (await boss.add('cp_passes', { ...soon, passed: true })).ok], [false, false])
  const back = (await cat.add('cp_passes', { ...soon, passed: false, reply: 'Which day?' })).data[0]
  is('sent back, it goes to whoever did it', [back.staff_id, await news(dan, back.id)], [dan.id, ['Returned to you: Ask about the course']])
  is('and another of them can do it then', (await ben2.set(`cp_dones?id=eq.${m1}`, { staff_id: ben.id, said: 'done', note: 'The 4th of May' })).data[0].staff_id, ben.id)
  is('the sign-off is then for them', (await cat.set(`cp_passes?id=eq.${back.id}`, { passed: true, reply: '' })).data[0].staff_id, ben.id)
  const got = (await ben2.rpc('cp_pull', { since: then })).data
  is('it all goes to their devices', [got.rows.todos.length, got.rows.dones.length, got.rows.passes.length, got.has.includes('own_tasks')], [1, 1, 1, true])
  await cat.set(`cp_todos?id=eq.${mine.id}`, { staff: [ben.id] })
  is('not shared with somebody any more, they have nothing left of it', [(await dan.get(`cp_todos?id=eq.${mine.id}`)).rows, (await dan.get(`cp_dones?todo_id=eq.${mine.id}`)).rows, await news(dan, mine.id), await news(dan, back.id)], [0, 0, [], []])
  await cat.set(`cp_todos?id=eq.${mine.id}`, { staff: [ben.id, boss.id] })
  is('shared with the creator, the creator can sign it off too, and not rewrite it', [(await boss.set(`cp_passes?id=eq.${back.id}`, { reply: 'Good' })).rows, (await boss.set(`cp_todos?id=eq.${mine.id}`, { title: 'x' })).rows], [1, 0])
  const since = new Date().toISOString()
  await cat.set(`cp_todos?id=eq.${mine.id}`, { about: 'The new one' })
  is('with what was said of it before then', ((await boss.rpc('cp_pull', { since })).data.rows.dones ?? []).map((x) => x.id), [m1])
  // the creator's own
  const secret = (await boss.add('cp_todos', { title: 'Look at the wages', private: true, starts_on: today() })).data[0]
  is('the creator’s own are theirs alone as well', (await sees(`cp_todos?id=eq.${secret.id}`)), [0, 1, 0, 0])
  await boss.set(`cp_todos?id=eq.${secret.id}`, { staff: [amy.id] })
  is('until they are shared', (await sees(`cp_todos?id=eq.${secret.id}`)), [0, 1, 1, 0])
  const own = (await dan.add('cp_todos', { title: 'Nobody else’s', private: true, starts_on: today() })).data[0]
  await call(`/auth/v1/admin/users/${dan.id}`, { token: SERVICE, key: SERVICE, method: 'DELETE' })
  is('somebody’s private tasks go with them', sql(`select count(*) from cp_todos where id = '${own.id}'`), '0')
  sql('delete from cp_todos; delete from cp_alerts')
}

// ── quotes ──
{
  const c = (await boss.add('cp_clients', { name: 'Mrs Quote' })).data[0]
  const q = (await boss.add('cp_quotes', { client_id: c.id, title: 'Garden lights', lines: [{ id: 'a', words: 'Six spike lights', qty: 1, pence: 42000 }, { id: 'b', words: 'Discount', qty: 1, pence: -2000 }], vat_rate: 20 })).data[0]
  const q2 = (await boss.add('cp_quotes', { title: 'Another' })).data[0]
  const n = (x) => Number(x.number.slice(6))
  is('a quote has a number of its own', [/^CQ-\d\d-\d{4}$/.test(q.number), n(q2) - n(q)], [true, 1])
  await boss.del(`cp_quotes?id=eq.${q2.id}`)
  is('which is not given out again', n((await boss.add('cp_quotes', { title: 'One more' })).data[0]) - n(q), 2)
  is('two cannot have the same', (await boss.add('cp_quotes', { number: q.number.toLowerCase() })).ok, false)
  const amy2 = await as(amy.email, amy.id)
  is('nobody but the creator sees one, or can put one in', [(await amy2.get('cp_quotes')).rows, (await amy2.add('cp_quotes', { title: 'x' })).ok, (await amy2.rpc('cp_pull')).data.counts.quotes], [0, false, 0])
  is('a client with one stays', (await boss.del(`cp_clients?id=eq.${c.id}`)).data.message, 'This client has quotes on record, so they cannot be deleted. Archive the client instead.')
  const j = (await boss.add('cp_jobs', { title: 'Garden lights', client_id: c.id })).data[0]
  await boss.set(`cp_quotes?id=eq.${q.id}`, { state: 'accepted', job_id: j.id, decided_on: today() })
  await boss.del(`cp_jobs?id=eq.${j.id}`)
  is('with its job gone the quote is still there', (await boss.get(`cp_quotes?id=eq.${q.id}&select=state,job_id`)).data, [{ state: 'accepted', job_id: null }])
  is('and comes with everything else', (await boss.rpc('cp_pull')).data.rows.quotes.length, 2)
}

// ── a job that was done before it was put in ──
{
  const when = new Date(Date.now() - 9 * 86400000).toISOString()
  const j = (await boss.add('cp_jobs', { title: 'Done last week', status: 'finished', finished_at: when, staff: [amy.id] })).data[0]
  is('it has a number, and is completed on the day that it was', [j.number.length > 0, j.status, Date.parse(j.finished_at) === Date.parse(when)], [true, 'finished', true])
  await boss.add('cp_times', { staff_id: amy.id, job_id: j.id, starts: when, ends: new Date(Date.parse(when) + 7200000).toISOString(), state: 'agreed' })
  is('whoever did it is not told that they have been assigned to it', sql(`select count(*) from cp_alerts where ref = '${j.id}'`), '0')
  is('hours put on it leave it so', (await boss.get(`cp_jobs?id=eq.${j.id}&select=status`)).data, [{ status: 'finished' }])
}

// ── one number for a job, on both sides ──
/** Somebody who draws for the company, on the team as well or not. */
const draw = async (name, team) => {
  const called = `${name[0].toUpperCase()}${name.slice(1)} Field`
  await boss.fn('billing', { do: 'add-engineer', email: mail(name), name: called, link: true })
  const key = sql(`select id from profiles where email = '${mail(name)}'`)
  await call(`/auth/v1/admin/users/${key}`, { token: SERVICE, key: SERVICE, method: 'PUT', body: { password: PASS, email_confirm: true, user_metadata: { name: called, agreed: 'true' } } })
  sql(`update profiles set agreed_at = now() where id = '${key}'`)
  if (team) await boss.fn('people', { do: 'invite', role: 'employee', email: mail(name), name: called, link: true })
  return as(mail(name), key)
}
const [nia, oz] = [await draw('nia', true), await draw('oz', false)]
{
  const firm = sql('select private.creators_firm()')
  const b = (n) => `b${n}-${run}`
  const ask = async (who, ...builds) => (await who.rpc('job_numbers', { builds })).data
  const save = async (who, build, ref, more = {}) => {
    const row = { meta: { id: build }, data: { id: build, name: build, ref, ...more }, updated: new Date().toISOString(), deleted_at: null }
    const r = sql(`select count(*) from jobs where firm_id = '${firm}' and id = '${build}'`) === '0' ? await who.add('jobs?select=id', { firm_id: firm, id: build, ...row }) : await who.set(`jobs?firm_id=eq.${firm}&id=eq.${build}&select=id`, row)
    return r.ok && r.rows === 1
  }
  const jobOf = async (key) => (await boss.get(`cp_jobs?id=eq.${key}&select=number`)).data[0]?.number
  const n = (x) => Number(/(\d+)$/.exec(x)?.[1])

  const first = await ask(nia, b(1), b(2))
  is('builds are given numbers out of the one series, in the order asked', [n(first[b(2)]) - n(first[b(1)])], [1])
  is('and the same again, whoever asks', [await ask(nia, b(1)), await ask(oz, b(1)), await ask(boss, b(2), b(1))], [{ [b(1)]: first[b(1)] }, { [b(1)]: first[b(1)] }, first])
  const at_once = await Promise.all([nia, oz, boss, nia, oz].map((who) => ask(who, b(3))))
  is('five at the same moment have the same', new Set(at_once.map((x) => x[b(3)])).size, 1)
  const j = (await boss.add('cp_jobs', { title: 'Next' })).data[0]
  is('a job in Certiphase is not given one that a build has', n(j.number) > n(at_once[0][b(3)]))
  is('a customer cannot ask, nor anybody signed out', [(await customer.rpc('job_numbers', { builds: [b(1)] })).ok, (await call('/rest/v1/rpc/job_numbers', { method: 'POST', body: { builds: [b(1)] } })).ok, (await sam.rpc('job_numbers', { builds: [b(1)] })).ok], [false, false, false])
  const [x1, x2] = [await ask(outsider, b(1)), await ask(outsider, b(9))]
  is('another company has a series of its own', [/^J-\d\d-0001$/.test(x1[b(1)]), /^J-\d\d-0002$/.test(x2[b(9)])], [true, true])

  is('a job that is for a build has its number', (await boss.add('cp_jobs', { title: 'From the build', eproject: b(1) })).data[0].number, first[b(1)])
  const second = (await boss.add('cp_jobs', { title: 'More at the same place', eproject: b(1) })).data[0]
  is('a second one there has one of its own', second.number !== first[b(1)] && second.number !== '')
  const was = (await boss.add('cp_jobs', { title: 'Drawn up later', eproject: b(4) })).data[0]
  is('and a build that is for a job has that of the job', await ask(nia, b(4)), { [b(4)]: was.number })
  is('one that says what it is keeps it', [await save(nia, b(5), '  OWN   7 '), await ask(oz, b(5))], [true, { [b(5)]: 'OWN 7' }])

  is('one typed on the build is the number of its job too', [await save(nia, b(4), was.number), await save(nia, b(4), `NEW-${run}`), await jobOf(was.id), await ask(boss, b(4))], [true, true, `NEW-${run}`, { [b(4)]: `NEW-${run}` }])
  is('but not where another job has it', [await save(nia, b(4), j.number), await jobOf(was.id)], [true, `NEW-${run}`])
  is('a build with none typed on it is left as it was', [await save(nia, b(2), ''), await ask(nia, b(2))], [true, { [b(2)]: first[b(2)] }])

  const q = (await boss.add('cp_quotes', { title: 'For a new job' })).data[0]
  is('a quote has the number of the job that it may be', [q.job_no !== '', q.job_no !== q.number, n(q.job_no) > n(second.number)], [true, true, true])
  is('which no job is given', n((await boss.add('cp_jobs', { title: 'After it' })).data[0].number) > n(q.job_no))
  const became = (await boss.add('cp_jobs', { title: 'For a new job', number: q.job_no })).data[0]
  await boss.set(`cp_quotes?id=eq.${q.id}`, { state: 'accepted', job_id: became.id })
  await boss.set(`cp_jobs?id=eq.${became.id}`, { number: `MOVED-${run}` })
  const no = async (x) => (await boss.get(`cp_quotes?id=eq.${x.id}&select=job_no`)).data[0].job_no
  is('another number for the job goes for the quote', await no(q), `MOVED-${run}`)
  await boss.del(`cp_jobs?id=eq.${became.id}`)
  is('and stays on it with the job gone', await no(q), `MOVED-${run}`)
  is('one that is for a job has the number of that', (await boss.add('cp_quotes', { title: 'More work', job_id: j.id })).data[0].job_no, j.number)
  is('and one that is said to be for a build has that of the build', (await boss.add('cp_quotes', { title: 'For a build', job_no: first[b(2)] })).data[0].job_no, first[b(2)])
}

// ── quotes, invoices and reports by the engineers who have both ──
{
  sql('delete from cp_alerts')
  const c = (await boss.add('cp_clients', { name: 'Mr Paper' })).data[0]
  const bosses = (await boss.add('cp_quotes', { title: 'The creator’s own', client_id: c.id })).data[0]
  is('only those who have both apps can', [(await nia.rpc('cp_pull')).data.papers, (await boss.rpc('cp_pull')).data.papers, (await sam.rpc('cp_pull')).data.papers, (await oz.get('cp_quotes')).rows, (await oz.get('cp_clients')).rows], [true, true, false, 0, 0])
  const mine = await nia.add('cp_quotes', { title: 'By Nia', client_id: c.id, lines: [{ id: 'a', words: 'Lights', qty: 1, pence: 10000 }] })
  const q = mine.data[0]
  is('a quote, with both of its numbers', [mine.ok, q?.by_id, /^CQ-/.test(q?.number), !!q?.job_no], [true, nia.id, true, true])
  is('the creator sees it, and is told', [(await boss.get(`cp_quotes?id=eq.${q.id}`)).rows, await news(boss, q.id)], [1, [`Quote ${q.number} made by Nia`]])
  is('they see their own, and not what others have made for other jobs', [(await nia.get(`cp_quotes?id=eq.${q.id}`)).rows, (await nia.get(`cp_quotes?id=eq.${bosses.id}`)).rows, (await nia.set(`cp_quotes?id=eq.${bosses.id}`, { title: 'x' })).rows, (await nia.del(`cp_quotes?id=eq.${bosses.id}`)).rows], [1, 0, 0, 0])
  is('they can choose from who there is, or add somebody, and change nobody', [(await nia.get(`cp_clients?id=eq.${c.id}`)).rows, (await nia.add('cp_clients', { name: 'Ms New' })).ok, (await nia.set(`cp_clients?id=eq.${c.id}`, { name: 'x' })).rows, (await nia.del(`cp_clients?id=eq.${c.id}`)).rows, (await nia.get('cp_client_notes')).rows], [1, true, 0, 0, 0])

  // it is accepted: a job of theirs, at that price, with an invoice
  const j = (await nia.add('cp_jobs', { title: 'By Nia', client_id: c.id, number: q.job_no, staff: [nia.id] })).data?.[0]
  is('it becomes a job of theirs, with its number', [j?.number, j?.by_id, (await nia.set(`cp_quotes?id=eq.${q.id}`, { state: 'accepted', job_id: j?.id })).rows], [q.job_no, nia.id, 1])
  is('not one for somebody else', [(await nia.add('cp_jobs', { title: 'x', staff: [sam.id, nia.id] })).ok, (await nia.add('cp_jobs', { title: 'x', staff: [] })).ok, (await sam.add('cp_jobs', { title: 'x', staff: [sam.id] })).ok], [false, false, false])
  const m = (await nia.add('cp_money', { id: j.id, quote_pence: 10000, basis: 'hourly', rate_pence: 9999, paid_on: today(), notes: 'x' })).data?.[0]
  is('at an agreed price, and nothing else said', [m?.quote_pence, m?.basis, m?.rate_pence, m?.paid_on, sql(`select notes from cp_money where id = '${j.id}'`)], [10000, 'price', null, null, ''])
  sql('delete from cp_alerts')
  const bill = (await nia.set(`cp_money?id=eq.${j.id}`, { invoiced_on: today(), invoice_pence: 10000, vat_pence: 2000, invoice_number: j.number, paid_on: today() })).data?.[0]
  is('an invoice, which is not paid because they say so', [bill?.invoiced_on, bill?.billed_by, bill?.paid_on], [today(), nia.id, null])
  is('the creator is told of it once', [await news(boss, j.id), (await nia.set(`cp_money?id=eq.${j.id}`, { invoice_words: 'Lights' })).rows, (await news(boss, j.id)).length], [[`Invoice ${j.number} made by Nia`], 1, 1])
  await boss.add('cp_payments', { job_id: j.id, on_day: today(), pence: 5000 })
  is('with some of it paid, they see that, and cannot delete it or put in another', [(await nia.get(`cp_payments?job_id=eq.${j.id}`)).rows, (await nia.set(`cp_money?id=eq.${j.id}`, { invoiced_on: null })).ok, (await nia.add('cp_payments', { job_id: j.id, on_day: today(), pence: 5000 })).ok], [1, false, false])

  // somebody else's
  const other = (await boss.add('cp_jobs', { title: 'With Nia on it', staff: [nia.id] })).data[0]
  await boss.add('cp_money', { id: other.id, quote_pence: 5000, notes: 'Add ten per cent the next time' })
  is('what a job of theirs is charged at, and not what the creator has noted of it', [(await nia.get(`cp_money?id=eq.${other.id}`)).data[0]?.quote_pence, (await call(`/rest/v1/cp_money?id=eq.${other.id}&select=notes`, { token: nia.token })).ok, 'notes' in (await line(nia, 'money', other.id)), (await line(boss, 'money', other.id)).notes], [5000, false, false, 'Add ten per cent the next time'])
  is('an employee with Certiphase alone sees none of it', [(await sam.get('cp_money')).rows, (await sam.rpc('cp_pull')).data.counts.money], [0, 0])
  await boss.set(`cp_money?id=eq.${other.id}`, { invoiced_on: today(), invoice_pence: 5000, invoice_number: other.number })
  is('an invoice that the creator made is not theirs to change', (await nia.set(`cp_money?id=eq.${other.id}`, { invoice_pence: 1 })).data.message, 'Only whoever made this invoice, or the creator, can change it.')
  const hourly = (await boss.add('cp_jobs', { title: 'By the hour', staff: [nia.id] })).data[0]
  await boss.add('cp_money', { id: hourly.id, basis: 'hourly', rate_pence: 4500 })
  is('and one by the hour is the creator’s to invoice', [(await nia.set(`cp_money?id=eq.${hourly.id}`, { invoiced_on: today() })).ok, (await nia.add('cp_charges', { job_id: hourly.id, on_day: today(), labour_pence: 1 })).ok], [false, false])

  // put on a job later, all that is charged for it comes with it
  const then = new Date(Date.now() + 1000).toISOString()
  const late = (await boss.add('cp_jobs', { title: 'Later' })).data[0]
  await boss.add('cp_money', { id: late.id, quote_pence: 700 })
  const lates = (await boss.add('cp_quotes', { title: 'Later', job_id: late.id })).data[0]
  await new Promise((r) => setTimeout(r, 1500))
  await boss.set(`cp_jobs?id=eq.${late.id}`, { staff: [nia.id] })
  const got = (await nia.rpc('cp_pull', { since: then })).data.rows
  is('put on a job, they have its price and its quotes at once', [got.money?.some((x) => x.id === late.id), got.quotes?.some((x) => x.id === lates.id)], [true, true])

  is('a report is one of the documents of a job', (await nia.add('cp_files', { job_id: j.id, kind: 'report', path: `jobs/${j.id}/${id()}.pdf`, name: 'Job report.pdf', type: 'application/pdf', size: 9 })).ok)
  is('what they have just put in by mistake can go', [(await nia.add('cp_jobs', { title: 'Oops', staff: [nia.id] }).then((r) => nia.del(`cp_jobs?id=eq.${r.data[0].id}`))).rows, (await nia.del(`cp_jobs?id=eq.${other.id}`)).rows], [1, 0])

  // the creator says not
  is('nobody can say for themselves that they may', [(await nia.set(`cp_staff?id=eq.${nia.id}`, { papers: false })).data[0].papers], [true])
  await boss.set(`cp_staff?id=eq.${nia.id}`, { papers: false })
  is('the creator can switch it off, and it is as it was before', [(await nia.rpc('cp_pull')).data.papers, (await nia.get('cp_quotes')).rows, (await nia.get('cp_money')).rows, (await nia.add('cp_quotes', { title: 'x' })).ok, (await nia.add('cp_clients', { name: 'x' })).ok, (await nia.get(`cp_jobs?id=eq.${j.id}`)).rows], [false, 0, 0, false, false, 1])
}

console.log(`${ok} right, ${bad.length} wrong`)
for (const x of bad) console.log(' ✗', x)
process.exit(bad.length ? 1 : 0)
