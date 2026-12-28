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
  const rest = (path, method, body) => call(`/rest/v1/${path}`, { token, method, body, headers: { prefer: 'return=representation' } })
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
sql('delete from cp_links; delete from cp_todos; delete from cp_handovers; delete from cp_bonuses; delete from cp_posts; delete from cp_kit; delete from cp_reviews; delete from cp_awards; delete from cp_leave; delete from cp_times; delete from cp_certs; delete from cp_jobs; delete from cp_files; delete from cp_clients; delete from cp_visits')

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

// ── nobody else gets anywhere near it ──
const tables = ['settings', 'staff', 'people', 'pay', 'clients', 'jobs', 'money', 'payments', 'charges', 'tasks', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'links', 'leave', 'bonuses', 'targets', 'counts', 'answers', 'ticks', 'awards', 'reviews', 'todos', 'dones', 'passes', 'posts', 'seen', 'quals', 'kit', 'handovers', 'costs', 'alerts', 'log']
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

// ── a job is taken away ──
is('a job goes, with what was on it, and the hours are kept', [(await boss.del(`cp_jobs?id=eq.${j1.id}`)).rows, (await boss.get(`cp_notes?job_id=eq.${j1.id}`)).rows, (await boss.get(`cp_times?staff_id=eq.${sam.id}&select=job_id`)).data], [1, 0, [{ job_id: null }, { job_id: null }]])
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
  is('and nobody else is told of', (await (await as(sam.email, sam.id)).rpc('cp_loose')).status, 403)
}

console.log(`${ok} right, ${bad.length} wrong`)
for (const x of bad) console.log(' ✗', x)
process.exit(bad.length ? 1 : 0)
