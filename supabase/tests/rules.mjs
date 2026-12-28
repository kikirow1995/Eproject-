// Everybody the app has, played against the real account system running on this computer: what each can
// see and do, and what happens when they try for more. See ACCOUNTS.md for how to start it.
//   node supabase/tests/rules.mjs
import { execFileSync } from 'node:child_process'

const API = process.env.API ?? 'http://127.0.0.1:54321'
const { ANON, SERVICE, DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', CARDS = 'http://127.0.0.1:5199' } = process.env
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

/** Someone who has signed up and confirmed their address, with ways to do things as them. */
async function join(name, meta = {}) {
  const email = mail(name)
  const made = await call('/auth/v1/admin/users', { token: SERVICE, key: SERVICE, method: 'POST', body: { email, password: PASS, email_confirm: true, user_metadata: { name, agreed: 'true', ...meta } } })
  if (!made.ok) throw new Error(`${name}: ${JSON.stringify(made.data)}`)
  return as(email, made.data.id)
}
async function as(email, id) {
  const { data } = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: PASS } })
  const token = data.access_token
  const rest = (path, method, body) => call(`/rest/v1/${path}`, { token, method, body, headers: { prefer: 'return=representation' } })
  return {
    email, id: id ?? data.user?.id, token, signedIn: !!token,
    get: (path) => rest(path),
    add: (path, body) => rest(path, 'POST', body),
    set: (path, body) => rest(path, 'PATCH', body),
    del: (path) => rest(path, 'DELETE'),
    rpc: (fn, body = {}) => rest(`rpc/${fn}`, 'POST', body),
    fn: (name, body) => call(`/functions/v1/${name}`, { token, method: 'POST', body, headers: { origin: 'http://localhost:5190' } }),
    put: (path, type = 'image/png') => call(`/storage/v1/object/files/${path}`, { token, method: 'POST', body: 'picture', headers: { 'content-type': type } }),
    file: (path) => call(`/storage/v1/object/authenticated/files/${path}`, { token }),
    async stand() {
      return (await rest('rpc/standing', 'POST', {})).data
    },
  }
}
const cards = async (path) => (await fetch(CARDS + path)).json()
/** Pay on the card company's page. */
const pay = async (r) => {
  if (!r.data.url) throw new Error(`no page to pay on: ${JSON.stringify(r.data)}`)
  return cards(`${new URL(r.data.url).pathname}?quiet`)
}
const job = (firm_id, id, more = {}) => ({ firm_id, id, meta: { name: id }, data: { id, name: id, quote: { total: 999 } }, updated: '2026-01-01', ...more })

// ── signing up ──
const boss = await join('boss', { role: 'engineer', company: 'Boss Electrical' })
const [anna, bob, carol, dave] = await Promise.all([join('anna', { role: 'engineer', company: 'Anna Ltd' }), join('bob', { role: 'engineer', company: 'Bob Ltd' }), join('carol', { role: 'customer' }), join('dave', { role: 'customer' })])
const sneak = await join('sneak', { role: 'creator' })
is('nobody can sign up as the creator', (await sneak.stand()).role, 'customer')
is('the creator is made from the database page', sql(`select private.make_creator('${boss.email.toUpperCase()}')`), `${boss.email} is now the creator.`)
is('and nobody else can do that', (await sneak.rpc('make_creator', { who: sneak.email })).ok, false)
is('the creator is in', [(await boss.stand()).role, (await boss.stand()).may, (await boss.stand()).free], ['creator', true, true])
is('a new engineer has a firm and has not paid', [(await anna.stand()).role, (await anna.stand()).firm.owner, (await anna.stand()).may], ['engineer', true, false])
is('a new customer has not paid', [(await carol.stand()).role, (await carol.stand()).may], ['customer', false])
const firmA = (await anna.stand()).firm.id
const firmB = (await bob.stand()).firm.id

// ── helping yourself ──
for (const [what, body] of Object.entries({ role: { role: 'creator' }, free: { free: true }, status: { status: 'active' }, firm: { firm_id: firmB }, email: { email: 'x@example.com' } })) is(`cannot change your own ${what}`, (await anna.set(`profiles?id=eq.${anna.id}`, body)).ok, false)
is('can change your own name', (await anna.set(`profiles?id=eq.${anna.id}`, { name: 'Anna A' })).data[0].name, 'Anna A')
is('cannot change somebody else’s', (await anna.set(`profiles?id=eq.${bob.id}`, { name: 'x' })).rows, 0)
is('cannot make your firm free', (await anna.set(`firms?id=eq.${firmA}`, { free: true })).ok, false)
is('cannot write a membership', (await anna.add('memberships', { firm_id: firmA, status: 'active' })).ok, false)
is('cannot write an invitation', (await anna.add('invites', { email: 'x@example.com', role: 'engineer', firm_id: firmB })).ok, false)
is('cannot change the prices', (await anna.set('prices?only_row=eq.true', { customer: 1 })).rows, 0)
is('sees only their own firm', (await anna.get('firms?select=id')).data, [{ id: firmA }])
is('sees only their own people', (await anna.get('profiles?select=id')).rows, 1)
is('somebody signed out sees the prices', (await call('/rest/v1/prices?select=customer')).data, [{ customer: 1000 }])
for (const t of ['profiles', 'firms', 'jobs', 'copies', 'requests', 'memberships', 'invites', 'packages', 'settings', 'handed', 'links', 'feedback', 'feedback_key']) is(`and nothing in ${t}`, (await call(`/rest/v1/${t}?select=*`)).ok, false)
is('nor can they ask where they stand', (await call('/rest/v1/rpc/standing', { method: 'POST', body: {} })).ok, false)

// ── an engineer pays ──
is('no jobs before paying', (await anna.add('jobs', job(firmA, 'j1'))).ok, false)
const r1 = await anna.fn('billing', { do: 'start' })
await pay(r1)
const m1 = (await anna.stand()).membership
is('£15 for the first engineer', [m1.status, m1.monthly, m1.seats, (await anna.stand()).may], ['active', 1500, 1, true])
is('paying twice is not possible', (await anna.fn('billing', { do: 'start' })).data, { done: true })
is('they can manage it', /portal/.test((await anna.fn('billing', { do: 'portal' })).data.url))
is('a made-up message is turned away', (await cards('/forge')).told, 400)
await pay(await bob.fn('billing', { do: 'start' }))

// ── jobs ──
is('a job is saved', (await anna.add('jobs', job(firmA, 'j1'))).data[0].rev, 1)
is('a save on top of the version it was made from', (await anna.set(`jobs?firm_id=eq.${firmA}&id=eq.j1&rev=eq.1`, { updated: '2026-01-02' })).data[0].rev, 2)
is('one made from an older version is not taken', (await anna.set(`jobs?firm_id=eq.${firmA}&id=eq.j1&rev=eq.1`, { updated: '2026-01-03' })).rows, 0)
is('another firm cannot see it', (await bob.get('jobs?select=id')).rows, 0)
is('or change it', (await bob.set(`jobs?firm_id=eq.${firmA}&id=eq.j1`, { data: {} })).rows, 0)
is('or add to that firm', (await bob.add('jobs', job(firmA, 'j2'))).ok, false)
is('or move theirs into it', ((await bob.add('jobs', job(firmB, 'b1'))).ok, (await bob.set(`jobs?id=eq.b1`, { firm_id: firmA })).ok), false)
is('nothing is wiped from the database', (await anna.del(`jobs?id=eq.j1`)).ok, false)
is('the creator sees every job, prices and all', (await boss.get(`jobs?firm_id=in.(${firmA},${firmB})&id=in.(j1,b1)&select=id,data->quote`)).data.map((x) => x.quote?.total), [999, 999])
is('and can change one', (await boss.set(`jobs?firm_id=eq.${firmA}&id=eq.j1&rev=eq.2`, { updated: '2026-01-04' })).data[0].rev, 3)
const pic = `jobs/${firmA}/pic1`
is('a photo is kept', (await anna.put(pic)).ok)
is('another firm cannot open it', (await bob.file(pic)).ok, false)
is('or put one there', (await bob.put(`jobs/${firmA}/pic2`)).ok, false)
is('the creator can', (await boss.file(pic)).ok)
is('nobody signed out can', (await call(`/storage/v1/object/public/files/${pic}`)).ok, false)
is('only pictures and PDFs are taken', (await anna.put(`jobs/${firmA}/page`, 'text/html')).ok, false)

// ── sharing with a customer ──
const copy = (to, more = {}) => ({ firm_id: firmA, job_id: 'j1', customer_email: to, name: 'Job one', by_name: 'Anna Ltd', data: { id: 'j1' }, ...more })
is('a copy with prices in it is turned away', (await anna.add('copies', copy(carol.email, { data: { quote: {} } }))).ok, false)
const c1 = (await anna.add('copies', copy(carol.email))).data[0]
is('a copy is shared', !!c1?.id)
is('not a job that is not there', (await anna.add('copies', copy(carol.email, { job_id: 'nope' }))).ok, false)
is('nor somebody else’s job', (await bob.add('copies', copy(carol.email, { job_id: 'j1' }))).ok, false)
await anna.put(`copies/${c1.id}/pic1`)
is('before paying a customer sees nothing in it', [(await carol.get('copies?select=*')).rows, (await carol.file(`copies/${c1.id}/pic1`)).ok], [0, false])
is('only that it is waiting', (await carol.rpc('waiting')).data.map((x) => [x.name, x.by_name]), [['Job one', 'Anna Ltd']])
is('the engineer can see they have joined and not paid', (await anna.rpc('my_customers')).data.map((x) => [x.joined, x.can_see]), [[true, false]])
is('and cannot look up anybody else', (await bob.rpc('my_customers')).rows, 0)
await pay(await carol.fn('billing', { do: 'start' }))
is('£10 for a customer', [(await carol.stand()).membership.monthly, (await carol.stand()).may], [1000, true])
is('now they see it', (await carol.get('copies?select=id')).data, [{ id: c1.id }])
is('and its photos', (await carol.file(`copies/${c1.id}/pic1`)).ok)
is('but never the job itself', [(await carol.get('jobs?select=id')).rows, (await carol.file(pic)).ok], [0, false])
is('and cannot change the copy', (await carol.set(`copies?id=eq.${c1.id}`, { data: {} })).rows, 0)
is('or add a photo to it', (await carol.put(`copies/${c1.id}/mine`)).ok, false)
await pay(await dave.fn('billing', { do: 'start' }))
is('another customer who pays sees none of it', [(await dave.get('copies?select=id')).rows, (await dave.file(`copies/${c1.id}/pic1`)).ok], [0, false])

// ── add-on requests ──
const ask = { copy_id: c1.id, title: 'EV charger', done_by: 'Somebody Else' }
is('not about a build that is not theirs', (await dave.add('requests', ask)).ok, false)
is('and not already paid for', (await carol.add('requests', { ...ask, status: 'sent' })).ok, false)
const q1 = (await carol.add('requests', ask)).data[0]
is('a request costs £5', [q1.status, q1.fee_pence, q1.firm_id], ['draft', 500, firmA])
is('they cannot mark it paid', [(await carol.set(`requests?id=eq.${q1.id}`, { status: 'sent' })).ok, (await carol.set(`requests?id=eq.${q1.id}`, { fee_pence: 0 })).ok], [false, false])
is('it does not reach the engineer until it is paid for', (await anna.get('requests?select=id')).rows, 0)
await pay(await carol.fn('billing', { do: 'request', id: q1.id }))
is('then it does', (await anna.get('requests?select=status')).data, [{ status: 'sent' }])
is('and no other engineer', (await bob.get('requests?select=id')).rows, 0)
is('who asked is told to the engineer it went to, and nobody else', [(await anna.rpc('asking')).data.map((x) => x.email), (await bob.rpc('asking')).rows, (await dave.rpc('asking')).rows], [[carol.email], 0, 0])
is('it can be put right until it is answered', (await carol.set(`requests?id=eq.${q1.id}`, { title: 'EV charger, drive' })).rows, 1)
is('it is not accepted without a certificate', (await anna.rpc('answer_request', { request: q1.id, outcome: 'accepted' })).ok, false)
is('another engineer cannot answer it', (await bob.rpc('answer_request', { request: q1.id, outcome: 'declined' })).ok, false)
is('nor can the customer', (await carol.rpc('answer_request', { request: q1.id, outcome: 'accepted', visited: '2026-01-01' })).ok, false)
is('a visit is asked for, at a price', (await anna.rpc('answer_request', { request: q1.id, outcome: 'visit', words: 'I need to look', visit: 6000 })).ok)
is('and once checked it can be accepted', (await anna.rpc('answer_request', { request: q1.id, outcome: 'accepted', visited: '2026-02-01' })).ok)
is('the customer sees the answer', (await carol.get(`requests?id=eq.${q1.id}&select=status,visit_pence`)).data, [{ status: 'accepted', visit_pence: 6000 }])
const q2 = (await carol.add('requests', { ...ask, title: 'Garden lights' })).data[0]
const cert = `requests/${q2.id}/cert.pdf`
is('a certificate goes with one', (await carol.put(cert, 'application/pdf')).ok)
await carol.set(`requests?id=eq.${q2.id}`, { files: [{ path: cert, name: 'cert.pdf' }] })
is('not seen before it is sent', (await anna.file(cert)).ok, false)
is('or put on somebody else’s', (await dave.put(`requests/${q2.id}/x.pdf`, 'application/pdf')).ok, false)
await boss.fn('people', { do: 'waive', request: q2.id })
is('the creator can let one off the fee', (await anna.get(`requests?id=eq.${q2.id}&select=status,fee_pence`)).data, [{ status: 'sent', fee_pence: 0 }])
is('the engineer opens the certificate', (await anna.file(cert)).ok)
is('and can accept it straight away', (await anna.rpc('answer_request', { request: q2.id, outcome: 'accepted' })).ok)
is('another £5 every time', (await carol.add('requests', ask)).data[0].fee_pence, 500)

// ── more engineers ──
is('another engineer is asked to join', (await anna.fn('billing', { do: 'add-engineer', email: mail('erin'), name: 'Erin' })).ok)
await new Promise((r) => setTimeout(r, 400))
is('£5 for them', [(await anna.stand()).membership.monthly, (await anna.stand()).membership.seats], [2000, 2])
const erinId = sql(`select id from profiles where email='${mail('erin')}'`)
await call(`/auth/v1/admin/users/${erinId}`, { token: SERVICE, key: SERVICE, method: 'PUT', body: { password: PASS, email_confirm: true } })
const erin = await as(mail('erin'), erinId)
is('they are in the same firm, and are not its owner', [(await erin.stand()).firm.id, (await erin.stand()).firm.owner, (await erin.stand()).may], [firmA, false, true])
is('they see its jobs', (await erin.get('jobs?select=id')).rows, 1)
is('they cannot add engineers', (await erin.fn('billing', { do: 'add-engineer', email: mail('x1') })).ok, false)
is('or see what is paid', (await erin.get('memberships?select=id')).rows, 0)
is('or change the badge', (await erin.set(`firms?id=eq.${firmA}`, { name: 'x' })).rows, 0)
is('an address already in use is refused', (await anna.fn('billing', { do: 'add-engineer', email: bob.email })).status, 400)
is('nor can they be taken from another firm', (await bob.fn('billing', { do: 'engineer', id: erin.id, on: false })).ok, false)
await anna.fn('billing', { do: 'engineer', id: erin.id, on: false })
is('taken off, they see nothing at once', [(await erin.get('jobs?select=id')).rows, (await erin.add('jobs', job(firmA, 'e1'))).ok, (await erin.file(pic)).ok], [0, false, false])
is('and cannot sign in', (await as(erin.email)).signedIn, false)
is('and are not paid for', (await anna.stand()).membership.monthly, 1500)

// ── when a payment stops ──
const cus = sql(`select stripe_customer from memberships where firm_id='${firmB}'`)
await cards(`/fail/${cus}?as=past_due`)
is('a card that has failed is given time', (await bob.stand()).may, true)
await cards(`/fail/${cus}?as=canceled`)
is('then they can read their jobs but not change them', [(await bob.get('jobs?select=id')).rows, (await bob.set('jobs?id=eq.b1', { updated: 'x' })).rows, (await bob.add('jobs', job(firmB, 'b2'))).ok, (await bob.stand()).may], [1, 0, false, false])
is('they can start again', !!(await bob.fn('billing', { do: 'start' })).data.url)

// ── the creator ──
is('nobody else has the creator’s controls', [(await anna.fn('people', { do: 'free', firm: firmA, free: true })).status, (await carol.fn('people', { do: 'invite', email: mail('y'), role: 'engineer', free: true })).status], [403, 403])
is('a customer let in free', (await boss.fn('people', { do: 'invite', email: mail('fay'), role: 'customer', free: true, name: 'Fay' })).ok)
is('has nothing to pay', sql(`select role||free from profiles where email='${mail('fay')}'`), 'customertrue')
// the creator's choice, for engineers and customers alike: free or paying when they are added, and changed either way later
for (const role of ['engineer', 'customer'])
  for (const free of [true, false]) {
    const email = mail(`${role}-${free ? 'free' : 'pays'}`)
    const what = `${role} added ${free ? 'free' : 'to pay'}`
    is(`${what}: asked to join`, (await boss.fn('people', { do: 'invite', email, role, free, name: 'New', company: 'New Ltd' })).ok)
    const id = sql(`select id from profiles where email='${email}'`)
    await call(`/auth/v1/admin/users/${id}`, { token: SERVICE, key: SERVICE, method: 'PUT', body: { password: PASS, email_confirm: true } })
    const who = await as(email, id)
    const at = await who.stand()
    is(`${what}: ${free ? 'gets straight in' : 'has to pay first'}`, [at.role, at.free, at.may], [role, free, free])
    const target = role === 'engineer' ? { firm: at.firm.id } : { id }
    if (!free) {
      await pay(await who.fn('billing', { do: 'start' }))
      is(`${what}: and then gets in`, (await who.stand()).may)
    }
    await boss.fn('people', { do: 'free', ...target, free: !free })
    const now = await who.stand()
    is(`${what}: changed to ${free ? 'paying' : 'free'}`, [now.free, now.may, now.membership?.status ?? 'none'], free ? [false, false, 'none'] : [true, true, 'canceled'])
    if (free) {
      await pay(await who.fn('billing', { do: 'start' }))
      is(`${what}: then pays, and is back in`, [(await who.stand()).may, (await who.stand()).membership.monthly], [true, role === 'engineer' ? 1500 : 1000])
    }
  }
// a page to pay on, opened twice: only the last can be paid on, so nobody pays twice
const eve = await join('eve', { role: 'customer' })
const [first, second] = [await eve.fn('billing', { do: 'start' }), await eve.fn('billing', { do: 'start' })]
is('the first page is shut when a second is opened', (await pay(first)).to, 'expired')
await pay(second)
is('the second is paid on, once', [(await eve.stand()).membership.monthly, (await (await fetch(`${CARDS}/all`)).json()).subscription.filter((s) => s.metadata.id === eve.id).length], [1000, 1])
await anna.add('copies', { firm_id: firmA, job_id: 'j1', customer_email: eve.email, name: 'Job', by_name: 'Anna', data: {} })
const theirs = (await eve.get('copies?select=id')).data[0]
const paidFor = (await eve.add('requests', { copy_id: theirs.id, title: 'Paid for once' })).data[0]
await cards(`${new URL((await eve.fn('billing', { do: 'request', id: paidFor.id })).data.url).pathname}?quiet&silent`)
is('a request paid for, before the message about it has come, is not charged for again', [(await eve.fn('billing', { do: 'request', id: paidFor.id })).data, (await eve.get(`requests?id=eq.${paidFor.id}&select=status`)).data[0].status], [{ done: true }, 'sent'])
// somebody signs up with an address that is not theirs, before whoever it belongs to is asked to join
const vic = mail('vic')
const signUp = (email, role) => call('/auth/v1/signup', { method: 'POST', body: { email, password: 'the wrong hands 1', data: { role, name: 'Not them', agreed: 'true' } } })
await signUp(vic, 'customer')
is('it does not count as having joined', sql(`select agreed_at is null from profiles where email='${vic}'`), 't')
await anna.fn('billing', { do: 'invite-customer', email: vic, name: 'Vic' })
sql(`update auth.users set email_confirmed_at = now() where email='${vic}'`)
is('whoever it belongs to still has to choose a password', sql(`select agreed_at is null from profiles where email='${vic}'`), 't')
const una = mail('una')
await signUp(una, 'customer')
sql(`update auth.users set email_confirmed_at = now() where email='${una}'`)
is('signing up with an address that is yours is enough', sql(`select agreed_at is not null from profiles where email='${una}'`), 't')
const wes = mail('wes')
await signUp(wes, 'engineer')
is('a sign-up nobody finished does not stand in the creator’s way', [(await boss.fn('people', { do: 'invite', email: wes, role: 'customer', free: true })).ok, sql(`select role||free from profiles where email='${wes}'`)], [true, 'customertrue'])
// asked, and asked again before they have joined: free or paying can still be changed
const ivy = mail('ivy')
await boss.fn('people', { do: 'invite', email: ivy, role: 'customer', free: false, name: 'Ivy' })
const invited = async () => (await boss.rpc('my_customers')).data.find((x) => x.email === ivy)
is('somebody asked has not joined', sql(`select free||(agreed_at is null)::text from profiles where email='${ivy}'`), 'falsetrue')
is('asked again, free this time', [(await boss.fn('people', { do: 'invite', email: ivy, role: 'customer', free: true, name: 'Ivy' })).ok, sql(`select free from profiles where email='${ivy}'`)], [true, 't'])
is('and is still one person', sql(`select count(*) from profiles where email='${ivy}'`), '1')
is('and has still not joined', (await invited())?.joined ?? false, false)
// ── links the creator hands over ──
const open = (link, go) => call('/functions/v1/join', { method: 'POST', body: { code: link.split('#join=')[1], ...(go ? { go: true } : {}) }, headers: { origin: 'http://localhost:5190' } })
const enter = async (link) => {
  const { data } = await open(link, true)
  return (await call('/auth/v1/verify', { method: 'POST', body: { type: data.type, token_hash: data.token_hash } })).data
}
const choose = async (pass, password) => {
  await call('/auth/v1/user', { token: pass.access_token, method: 'PUT', body: { password } })
  await call('/rest/v1/rpc/agree', { token: pass.access_token, method: 'POST', body: {} })
}
const lee = mail('lee')
const l1 = await boss.fn('people', { do: 'invite', email: lee, role: 'customer', free: false, name: 'Lee', link: true })
is('the creator gets a link to send', [l1.data.kind, l1.data.link.startsWith('http://localhost:5190/#join=')], ['join', true])
is('and nothing is emailed', (await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:"${lee}"`)}`)).json()).messages.length, 0)
is('what is kept is not the code itself', sql(`select count(*) from links where code_hash='${l1.data.link.split('=')[1]}'`), '0')
is('nobody can read the links', [(await boss.get('links?select=*')).ok, (await anna.get('links?select=*')).ok, (await call('/rest/v1/links?select=*')).ok], [false, false, false])
is('it says whose it is', (await open(l1.data.link)).data, { name: 'Lee', email: lee, kind: 'join' })
is('looking at it many times does not use it up', [(await open(l1.data.link)).ok, (await open(l1.data.link)).ok], [true, true])
const l2 = await boss.fn('people', { do: 'invite', email: lee, role: 'customer', free: true, name: 'Lee', link: true })
is('a new one stops the one before', [(await open(l1.data.link)).status, (await open(l2.data.link)).ok, sql(`select free from profiles where email='${lee}'`)], [410, true, 't'])
is('opened, and left before choosing a password', !!(await enter(l2.data.link)).access_token)
const leePass = await enter(l2.data.link)
is('it can be opened again', leePass.user?.email, lee)
await choose(leePass, PASS)
const leeIn = await as(lee)
is('they are in, free', [(await leeIn.stand()).agreed, (await leeIn.stand()).may, (await leeIn.stand()).role], [true, true, 'customer'])
is('and the link is finished with', [(await open(l2.data.link)).status, (await open(l2.data.link, true)).status], [410, 410])
const reset = await boss.fn('people', { do: 'link', id: leeIn.id })
is('somebody who has joined gets one for a new password', reset.data.kind, 'password')
await choose(await enter(reset.data.link), 'another password 2')
is('which works', [(await as(lee)).signedIn, (await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: lee, password: 'another password 2' } })).ok], [false, true])
is('once', [(await open(reset.data.link)).status, (await open(reset.data.link, true)).status], [410, 410])
const old = await boss.fn('people', { do: 'link', id: leeIn.id })
sql(`update links set until = now() - interval '1 minute' where user_id='${leeIn.id}'`)
is('and not once it is too old', (await open(old.data.link, true)).status, 410)
const closing = await boss.fn('people', { do: 'link', id: leeIn.id })
await boss.fn('people', { do: 'remove', id: leeIn.id })
is('nor for somebody who has been removed', [(await open(closing.data.link, true)).status, (await boss.fn('people', { do: 'link', id: leeIn.id })).ok], [410, false])
is('a made-up code gets nowhere', [(await open('#join=' + 'a'.repeat(32), true)).status, (await open('#join=x', true)).status, (await open('#join=' + "a'or 1=1--".padEnd(32, 'a'), true)).status], [410, 410, 410])
is('nobody else can make one', [(await anna.fn('people', { do: 'link', id: carol.id })).ok, (await carol.fn('people', { do: 'link', id: carol.id })).ok, (await anna.fn('people', { do: 'link', id: boss.id })).ok], [false, false, false])
is('nor for the creator', (await boss.fn('people', { do: 'link', id: boss.id })).ok, false)
const maya = mail('maya')
const eng = await boss.fn('people', { do: 'invite', email: maya, role: 'engineer', free: false, name: 'Maya', company: 'Maya Ltd', link: true })
await choose(await enter(eng.data.link), PASS)
const mayaIn = await as(maya)
is('an engineer who pays joins with one', [(await mayaIn.stand()).role, (await mayaIn.stand()).firm.name, (await mayaIn.stand()).may], ['engineer', 'Maya Ltd', false])
await pay(await mayaIn.fn('billing', { do: 'start' }))
is('and pays', [(await mayaIn.stand()).may, (await mayaIn.stand()).membership.monthly], [true, 1500])
const asked = await anna.fn('billing', { do: 'invite-customer', email: mail('ned'), name: 'Ned', link: true })
is('an engineer asking for one is not given it', [asked.ok, JSON.stringify(asked.data).includes('join=')], [true, false])
const team = await boss.fn('billing', { do: 'add-engineer', email: mail('oz'), name: 'Oz', link: true })
is('the creator’s own engineers can have one', [team.ok, team.data.kind], [true, 'join'])
const vera = mail('vera')
await signUp(vera, 'customer')
const vl = await boss.fn('people', { do: 'link', id: sql(`select id from profiles where email='${vera}'`) })
await choose(await enter(vl.data.link), PASS)
is('one gets in somebody whose confirming email never came', (await as(vera)).signedIn)
// ── who there is to send to, and sending a job to another engineer ──
const list = async (who) => (await who.rpc('contacts')).data
const entry = (l, email) => l.find((x) => x.email === email)
await anna.set(`jobs?firm_id=eq.${firmA}&id=eq.j1`, { data: { id: 'j1', name: 'j1', client: { name: ' Clive Client ', email: ' Clive@Example.com ' } } })
const [hers, his, everyone] = [await list(anna), await list(bob), await list(boss)]
is('the creator has everybody to choose from', [anna, bob, carol, dave, eve].every((x) => entry(everyone, x.email)))
is('with who is an engineer, and for which company', [entry(everyone, anna.email).kind, entry(everyone, anna.email).company, entry(everyone, carol.email).kind], ['engineer', 'Anna Ltd', 'customer'])
is('but not themselves', !entry(everyone, boss.email))
is('nor anybody who has been removed', !entry(everyone, leeIn.email))
is('an engineer has the customers they have shared with', [entry(hers, carol.email)?.kind, entry(hers, carol.email)?.joined, entry(hers, eve.email)?.can_see], ['customer', true, true])
is('the ones they have asked to join', !!entry(hers, mail('ned')))
is('and the clients on their jobs, with nothing said of whether they have an account', [entry(hers, 'clive@example.com')?.name, entry(hers, 'clive@example.com')?.joined], ['Clive Client', null])
await anna.add('copies', { firm_id: firmA, job_id: 'j1', customer_email: 'newly@example.com', to_name: 'Nora New', name: 'Job', by_name: 'Anna', data: {} })
is('somebody new is called what they were called when it was shared', [entry(await list(anna), 'newly@example.com')?.name, entry(await list(boss), 'newly@example.com')?.name, entry(await list(bob), 'newly@example.com')], ['Nora New', 'Nora New', undefined])
is('but nobody else’s customers or engineers', [entry(hers, dave.email), entry(hers, bob.email), entry(his, carol.email), entry(his, 'clive@example.com'), entry(his, anna.email)].filter(Boolean), [])
is('and no numbers for the people in it', hers.every((x) => x.id === null))
is('a customer has no list', (await list(carol)).length, 0)
is('nor somebody signed out', (await call('/rest/v1/rpc/contacts', { method: 'POST', body: {} })).ok, false)
const give = (to, more = {}) => ({ from_firm: firmA, job_id: 'j1', to_email: to, to_name: 'Bob', name: 'Job one', data: { id: 'j1', name: 'j1' }, ...more })
is('prices cannot be sent', (await anna.add('handed', give(bob.email, { data: { quote: {} } }))).ok, false)
is('nor a job that is somebody else’s', (await bob.add('handed', give(anna.email))).ok, false)
is('nor one made out to be from another company', (await bob.add('handed', give(anna.email, { from_firm: firmB, by_name: 'Boss' }))).ok, false)
is('nor by a customer', (await carol.add('handed', give(bob.email))).ok, false)
const sentJob = (await anna.add('handed', give(bob.email))).data[0]
is('a job is sent, and says who it is from', [sentJob.by_name, sentJob.by_firm, sentJob.by_email, sentJob.status], ['Anna A', 'Anna Ltd', anna.email, 'waiting'])
is('its photos go with it', (await anna.put(`handed/${sentJob.id}/pic1`)).ok)
is('it is not seen until it is all there', [(await bob.get('handed?select=id')).rows, (await bob.file(`handed/${sentJob.id}/pic1`)).ok], [0, false])
await anna.set(`handed?id=eq.${sentJob.id}`, { ready: true })
is('then it is', [(await bob.get('handed?select=id,name')).data, (await bob.file(`handed/${sentJob.id}/pic1`)).ok], [[{ id: sentJob.id, name: 'Job one' }], true])
is('by them and nobody else', [(await carol.get('handed?select=id')).rows, (await mayaIn.get('handed?select=id')).rows, (await mayaIn.file(`handed/${sentJob.id}/pic1`)).ok, (await dave.file(`handed/${sentJob.id}/pic1`)).ok], [0, 0, false, false])
is('they cannot change it or add to it', [(await bob.set(`handed?id=eq.${sentJob.id}`, { ready: false })).rows, (await bob.put(`handed/${sentJob.id}/mine`)).ok, (await bob.del(`handed?id=eq.${sentJob.id}`)).rows], [0, false, 0])
is('nobody else can answer for them', [(await anna.rpc('answer_handed', { sent: sentJob.id, take: true })).ok, (await mayaIn.rpc('answer_handed', { sent: sentJob.id, take: true })).ok], [false, false])
is('it is not sent twice while it waits', (await anna.add('handed', give(bob.email))).ok, false)
is('the status is not for the sender to say', (await anna.set(`handed?id=eq.${sentJob.id}`, { status: 'taken' })).ok, false)
is('they cannot take it until they have paid', (await bob.rpc('answer_handed', { sent: sentJob.id, take: true })).ok, false)
await boss.fn('people', { do: 'free', firm: firmB, free: true })
is('they take it', (await bob.rpc('answer_handed', { sent: sentJob.id, take: true })).ok)
is('once', (await bob.rpc('answer_handed', { sent: sentJob.id, take: true })).ok, false)
is('the sender can see that they have, and the copy is not kept', (await anna.get(`handed?id=eq.${sentJob.id}&select=status,data`)).data, [{ status: 'taken', data: null }])
is('and they clear away its photos', [(await call('/storage/v1/object/files', { token: bob.token, method: 'DELETE', body: { prefixes: [`handed/${sentJob.id}/pic1`] } })).rows, (await anna.file(`handed/${sentJob.id}/pic1`)).ok], [1, false])
is('each is in the other’s list from then on', [entry(await list(anna), bob.email)?.kind, entry(await list(anna), bob.email)?.joined, entry(await list(bob), anna.email)?.company], ['engineer', null, 'Anna Ltd'])
const again2 = (await anna.add('handed', give(bob.email))).data[0]
is('it can be sent again once they have answered', !!again2?.id)
is('and taken back', (await anna.del(`handed?id=eq.${again2.id}`)).rows, 1)
const fromBoss = (await boss.add('handed', { from_firm: firmA, job_id: 'j1', to_email: bob.email, name: 'From the boss', data: { id: 'j1' } })).data[0]
await boss.set(`handed?id=eq.${fromBoss.id}`, { ready: true })
is('the creator can send anybody’s', [fromBoss.by_email, (await bob.rpc('answer_handed', { sent: fromBoss.id, take: false })).ok], [boss.email, true])
is('and is told when it is turned down', (await boss.get(`handed?id=eq.${fromBoss.id}&select=status`)).data[0].status, 'declined')
// ── quotes and invoices put in a customer's account ──
const newPaper = (firm_id, to, more = {}) => ({ firm_id, job_id: 'j1', paper_id: 'main', kind: 'quote', number: 'Q0001', title: 'New board', total_pence: 45000, customer_email: to, by_name: 'Anna Ltd', ...more })
const pq = (await anna.add('papers', newPaper(firmA, dave.email))).data[0]
is('an engineer sends a quote', [!!pq?.id, pq?.ready], [true, false])
is('the customer does not see it until the PDF is there', (await dave.get('papers?select=id')).rows, 0)
is('nor can they put a PDF there themselves', (await dave.put(`papers/${pq.id}/quote.pdf`, 'application/pdf')).ok, false)
is('the engineer puts the PDF there', (await anna.put(`papers/${pq.id}/quote.pdf`, 'application/pdf')).ok)
is('and it is out', (await anna.set(`papers?id=eq.${pq.id}`, { ready: true })).rows, 1)
is('the customer has it, with the PDF', [(await dave.get('papers?select=number,total_pence')).data, (await dave.file(`papers/${pq.id}/quote.pdf`)).ok], [[{ number: 'Q0001', total_pence: 45000 }], true])
const fay = await join('unpaid', { role: 'customer' })
const pf = (await anna.add('papers', newPaper(firmA, fay.email))).data[0]
await anna.put(`papers/${pf.id}/quote.pdf`, 'application/pdf')
await anna.set(`papers?id=eq.${pf.id}`, { ready: true })
is('a customer who does not pay for the app can see and answer theirs all the same', [(await fay.stand()).may, (await fay.get('papers?select=number')).rows, (await fay.file(`papers/${pf.id}/quote.pdf`)).ok, (await fay.rpc('answer_paper', { paper: pf.id, said: 'yes' })).ok], [false, 1, true, true])
is('nobody else does', [(await carol.get('papers?select=id')).rows, (await bob.get('papers?select=id')).rows, (await carol.file(`papers/${pq.id}/quote.pdf`)).ok, (await bob.file(`papers/${pq.id}/quote.pdf`)).ok], [0, 0, false, false])
is('nor can they answer it', [(await carol.rpc('answer_paper', { paper: pq.id, said: 'yes' })).ok, (await anna.rpc('answer_paper', { paper: pq.id, said: 'yes' })).ok], [false, false])
await dave.rpc('see_paper', { paper: pq.id })
is('it is known to have been opened', !!(await anna.get(`papers?id=eq.${pq.id}&select=seen_at`)).data[0].seen_at)
is('they say yes', [(await dave.rpc('answer_paper', { paper: pq.id, said: 'yes' })).ok, (await anna.get(`papers?id=eq.${pq.id}&select=answer`)).data[0].answer], [true, 'yes'])
is('they can change their mind', [(await dave.rpc('answer_paper', { paper: pq.id, said: 'no' })).ok, (await dave.rpc('answer_paper', { paper: pq.id, said: null })).ok, (await anna.get(`papers?id=eq.${pq.id}&select=answer,answered_at`)).data[0]], [true, true, { answer: null, answered_at: null }])
is('only yes or no', (await dave.rpc('answer_paper', { paper: pq.id, said: 'maybe' })).ok, false)
await dave.rpc('answer_paper', { paper: pq.id, said: 'yes' })
is('they cannot change what is on it', [(await dave.set(`papers?id=eq.${pq.id}`, { total_pence: 1 })).rows > 0, (await dave.del(`papers?id=eq.${pq.id}`)).rows > 0], [false, false])
is('an engineer cannot answer for them', (await anna.set(`papers?id=eq.${pq.id}`, { answer: 'yes' })).ok, false)
await anna.set(`papers?id=eq.${pq.id}`, { ready: false })
is('while it is being changed it is out of sight', [(await dave.get('papers?select=id')).rows, (await dave.file(`papers/${pq.id}/quote.pdf`)).ok, (await dave.rpc('answer_paper', { paper: pq.id, said: 'yes' })).ok], [0, false, false])
await anna.set(`papers?id=eq.${pq.id}`, { ready: true, total_pence: 50000 })
is('at another price it is new to them, and not answered', (await dave.get('papers?select=seen_at,answer,total_pence')).data, [{ seen_at: null, answer: null, total_pence: 50000 }])
const pi = (await anna.add('papers', newPaper(firmA, dave.email, { kind: 'invoice', number: 'INV0001' }))).data[0]
await anna.put(`papers/${pi.id}/invoice.pdf`, 'application/pdf')
await anna.set(`papers?id=eq.${pi.id}`, { ready: true, paid: true })
is('an invoice is there to see, not to answer', [(await dave.get('papers?kind=eq.invoice&select=paid')).data, (await dave.rpc('answer_paper', { paper: pi.id, said: 'yes' })).ok], [[{ paid: true }], false])
is('one cannot be sent for somebody else’s job', [(await bob.add('papers', newPaper(firmA, dave.email, { paper_id: 'x' }))).ok, (await anna.add('papers', newPaper(firmA, dave.email, { job_id: 'nothing', paper_id: 'x' }))).ok, (await dave.add('papers', newPaper(firmA, dave.email, { paper_id: 'x' }))).ok], [false, false, false])
is('prices are still never in a copy, under either name', (await anna.add('copies', { firm_id: firmA, job_id: 'j1', customer_email: mail('nobody'), name: 'x', by_name: 'x', data: { quotes: [] } })).ok, false)
is('it can be taken back', [(await anna.del(`papers?id=eq.${pq.id}`)).rows, (await dave.get('papers?kind=eq.quote&select=id')).rows], [1, 0])

// ── what people say about the app itself ──
const say = (words, more = {}) => ({ id: crypto.randomUUID(), kind: 'problem', words, place: 'Test', device: 'iPhone', pictures: 1, ...more })
const one = say('The button is off the bottom')
const told = (await carol.add('feedback', one)).data[0]
is('a customer says something is wrong', [told?.status, told?.user_id, told?.new_to_creator], ['new', carol.id, true])
is('sent twice, it is still only one', [(await carol.add('feedback', one)).data.code, (await carol.get('feedback?select=id')).rows], ['23505', 1])
const pic1 = `feedback/${one.id}/1.jpg`
is('with a picture of it', (await carol.put(pic1, 'image/jpeg')).ok)
is('somebody who has not paid can as well', (await fay.add('feedback', say('I cannot pay'))).ok)
is('the creator sees them all, and the picture', [(await boss.get(`feedback?user_id=in.(${carol.id},${fay.id})&select=words&order=words`)).data.map((x) => x.words), (await boss.file(pic1)).ok], [['I cannot pay', 'The button is off the bottom'], true])
is('nobody else sees any of it', [(await anna.get('feedback?select=id')).rows, (await dave.get('feedback?select=id')).rows, (await anna.file(pic1)).ok, (await dave.put(`feedback/${one.id}/2.jpg`, 'image/jpeg')).ok], [0, 0, false, false])
is('it cannot be put down to somebody else, or marked as dealt with by whoever sends it', [(await anna.add('feedback', say('x', { user_id: carol.id }))).ok, (await anna.add('feedback', say('x', { status: 'done' }))).ok], [false, false])
is('or be sent with nothing in it', (await anna.add('feedback', say('  '))).ok, false)
is('they can put it right while it is new', (await carol.set(`feedback?id=eq.${one.id}`, { words: 'The button is off the bottom of the page' })).rows, 1)
is('and say nothing about where it has got to', [(await carol.set(`feedback?id=eq.${one.id}`, { status: 'done' })).ok, (await carol.rpc('mark_feedback', { item: one.id, step: 'done' })).ok, (await carol.set(`feedback?id=eq.${one.id}`, { talk: [] })).ok], [false, false, false])
await boss.rpc('seen_feedback', { item: one.id })
is('the creator has seen it', (await boss.get(`feedback?id=eq.${one.id}&select=new_to_creator,new_to_them`)).data, [{ new_to_creator: false, new_to_them: false }])
is('and answers', (await boss.rpc('say_feedback', { item: one.id, said: ' Which phone is it on? ' })).ok)
is('which is new to whoever sent it', (await carol.get(`feedback?id=eq.${one.id}&select=new_to_them,talk`)).data.map((x) => [x.new_to_them, x.talk.length, x.talk[0].by, x.talk[0].words]), [[true, 1, 'creator', 'Which phone is it on?']])
await carol.rpc('seen_feedback', { item: one.id })
is('they say more', (await carol.rpc('say_feedback', { item: one.id, said: 'The one that folds' })).ok)
is('which is new to the creator', (await boss.get(`feedback?id=eq.${one.id}&select=new_to_creator,new_to_them,talk`)).data.map((x) => [x.new_to_creator, x.new_to_them, x.talk.map((t) => t.by)]), [[true, false, ['creator', 'them']]])
is('nobody else can join in', [(await anna.rpc('say_feedback', { item: one.id, said: 'me too' })).ok, (await anna.rpc('seen_feedback', { item: one.id })).ok, (await boss.get(`feedback?id=eq.${one.id}&select=new_to_creator`)).data[0].new_to_creator], [false, true, true])
is('each takes back only what they said', [(await carol.rpc('unsay_feedback', { item: one.id, nth: 0 })).ok, (await boss.rpc('unsay_feedback', { item: one.id, nth: 1 })).ok, (await carol.rpc('unsay_feedback', { item: one.id, nth: 1 })).ok, (await carol.get(`feedback?id=eq.${one.id}&select=talk`)).data[0].talk.length], [false, false, true, 1])
is('the creator says it is done, and they are told', [(await boss.rpc('mark_feedback', { item: one.id, step: 'done' })).ok, (await carol.get(`feedback?id=eq.${one.id}&select=status,new_to_them`)).data], [true, [{ status: 'done', new_to_them: true }]])
is('it cannot be changed by them after that', (await carol.set(`feedback?id=eq.${one.id}`, { words: 'x' })).rows > 0, false)
is('there is no such step', (await boss.rpc('mark_feedback', { item: one.id, step: 'gone' })).ok, false)
const own = (await boss.add('feedback', say('Remember to fix the lights'))).data[0]
is('one of the creator’s own is not new to them', [own.new_to_creator, own.new_to_them], [false, false])
is('nobody but the creator sees that either', (await carol.get(`feedback?id=eq.${own.id}`)).rows, 0)
is('it can be taken away, picture and all', [(await call('/storage/v1/object/files', { token: carol.token, method: 'DELETE', body: { prefixes: [pic1] } })).rows, (await carol.del(`feedback?id=eq.${one.id}`)).rows, (await boss.get(`feedback?id=eq.${one.id}`)).rows], [1, 1, 0])
is('not by anybody else', (await anna.del(`feedback?id=eq.${own.id}`)).rows, 0)
// a key to read them with, for whoever helps to put the app right
const readWith = (code, body = {}) => call('/functions/v1/feedback', { token: '', key: '', method: 'POST', body, headers: code ? { 'x-feedback-key': code } : {} })
const typed = say(`Write to me at ${fay.email} please`, { trouble: `no answer for ${fay.email}` }), pic2 = `feedback/${typed.id}/1.jpg`
await fay.add('feedback', typed)
await fay.put(pic2, 'image/jpeg')
await fay.rpc('say_feedback', { item: typed.id, said: 'And another thing' })
await boss.rpc('stop_feedback_key')
is('it is off until the creator says so', (await boss.rpc('feedback_key_state')).data, { on: false })
is('nobody else can see whether it is on, switch it on, or off', [(await anna.rpc('feedback_key_state')).data, (await anna.rpc('make_feedback_key')).ok, (await fay.rpc('stop_feedback_key')).ok, (await call('/rest/v1/rpc/make_feedback_key', { method: 'POST', body: {} })).ok], [null, false, false, false])
const key1 = (await boss.rpc('make_feedback_key')).data
is('the creator can', [/^fb_[0-9a-f]{64}$/.test(key1), (await boss.rpc('feedback_key_state')).data.on, (await boss.rpc('feedback_key_state')).data.used_at], [true, true, null])
is('what is kept of it is not the key, and cannot be read', [sql(`select count(*) from feedback_key where code_hash like '%${key1.slice(3, 20)}%'`), (await boss.get('feedback_key?select=*')).ok], ['0', false])
const read = (await readWith(key1)).data
const [bossSaid, faySaid] = [own.id, typed.id].map((id) => read.feedback?.find((x) => x.id === id))
is('with it, what has been said can be read', [bossSaid?.by, faySaid?.by, faySaid?.talk.length, faySaid?.pictures], ['creator', 'customer', 1, 1])
is('with nobody’s name or address in it', [JSON.stringify(read).includes('@'), Object.keys(faySaid ?? {}).sort().join()], [false, 'by,device,id,kind,made_at,pictures,place,sent_at,status,talk,trouble,words'])
is('and its picture', [(await readWith(key1, { picture: typed.id })).data, (await readWith(key1, { picture: typed.id, n: 2 })).status, (await readWith(key1, { picture: `../jobs/${typed.id}` })).status, (await readWith(key1, { picture: typed.id, n: '1.jpg/../../x' })).status], ['picture', 404, 404, 404])
is('the creator sees that it was used', !!(await boss.rpc('feedback_key_state')).data.used_at)
const markWith = (code, id, step) => readWith(code, { mark: id, step }).then((r) => r.status)
await boss.rpc('seen_feedback', { item: own.id })
await fay.rpc('seen_feedback', { item: typed.id })
const stands = (id) => sql(`select status || ' ' || new_to_creator || ' ' || new_to_them || ' ' || words from feedback where id='${id}'`)
is('it can say how far one has got, and whoever sent it is told', [await markWith(key1, typed.id, 'done'), stands(typed.id)], [200, `done true true ${typed.words}`])
is('the creator is not told of what is their own', [await markWith(key1, own.id, 'done'), stands(own.id), await markWith(key1, own.id, 'new'), stands(own.id).split(' ')[0]], [200, 'done false false Remember to fix the lights', 200, 'new'])
is('there is no such step, or no such one', [await markWith(key1, typed.id, 'gone'), await markWith(key1, crypto.randomUUID(), 'done'), await markWith(key1, '*', 'done'), await markWith('fb_' + '0'.repeat(64), typed.id, 'new'), stands(typed.id).split(' ')[0]], [400, 404, 404, 401, 'done'])
is('it cannot change what was said, answer or take away', [(await readWith(key1, { id: typed.id, words: 'x', said: 'x', delete: typed.id })).status, stands(typed.id), sql(`select jsonb_array_length(talk) from feedback where id='${typed.id}'`)], [200, `done true true ${typed.words}`, '1'])
is('what is done with is left out, unless it is all asked for', [(await readWith(key1)).data.feedback.some((x) => x.id === typed.id), (await readWith(key1, { all: true })).data.feedback.some((x) => x.id === typed.id)], [false, true])
is('it opens nothing else', [(await call('/rest/v1/profiles?select=email', { headers: { 'x-feedback-key': key1 } })).ok, (await call('/rest/v1/feedback?select=id', { token: key1, key: key1 })).ok, (await call('/functions/v1/people', { token: '', key: '', method: 'POST', body: { do: 'list' }, headers: { 'x-feedback-key': key1 } })).status], [false, false, 401])
is('without it, or with one made up, there is nothing', [(await readWith()).status, (await readWith('fb_' + '0'.repeat(64))).status, (await readWith(`${key1}x`)).status, (await readWith('*')).status, (await call('/functions/v1/feedback', { token: anna.token, method: 'POST', body: {} })).status], [401, 401, 401, 401, 401])
const key2 = (await boss.rpc('make_feedback_key')).data
is('another one stops the one before', [(await readWith(key1)).status, (await readWith(key2)).status], [401, 200])
is('switched off, it stops at once', [(await boss.rpc('stop_feedback_key')).ok, (await readWith(key2)).status, (await boss.rpc('feedback_key_state')).data], [true, 401, { on: false }])
for (let i = 0; i < 40; i++) await fay.add('feedback', say(`again ${i}`))
is('a flood of them is held back', (await fay.add('feedback', say('and again'))).ok, false)

// ── changing things afterwards ──
const change = (body) => boss.fn('people', { do: 'change', ...body })
const oops = mail('typo'), right = mail('typed-right')
await boss.fn('people', { do: 'invite', role: 'customer', free: true, name: 'Zed', email: oops, link: true })
const zed = (await boss.get(`profiles?email=eq.${oops}&select=id`)).data[0].id
await anna.add('copies', { firm_id: firmA, job_id: 'j1', customer_email: oops, name: 'Shared by mistake', by_name: 'Anna Ltd', data: {} })
is('an address typed wrongly is put right, and what was shared goes with it', [(await change({ id: zed, name: 'Zed Right', phone: '1', email: right })).status, (await boss.get(`profiles?id=eq.${zed}&select=email,name,phone`)).data, sql(`select count(*) from copies where customer_email='${right}'`), sql(`select email from auth.users where id='${zed}'`)], [200, [{ email: right, name: 'Zed Right', phone: '1' }], '1', right])
const late = mail('late'), later = mail('later')
await boss.fn('people', { do: 'invite', role: 'engineer', free: true, name: 'Lee', email: late, link: true })
const lateId = (await boss.get(`profiles?email=eq.${late}&select=id`)).data[0].id
await anna.add('handed', { from_firm: firmA, job_id: 'j1', to_email: late, name: 'Sent by mistake', data: {} })
is('and a job that was sent to them', [(await change({ id: lateId, name: 'Lee', email: later })).status, sql(`select count(*) from handed where to_email='${later}' and status='waiting'`), sql(`select count(*) from handed where to_email='${late}'`)], [200, '1', '0'])
is('not to one that is taken', (await change({ id: zed, name: 'Zed', email: carol.email })).ok, false)
is('only the creator can', (await anna.fn('people', { do: 'change', id: zed, name: 'x', email: right })).ok, false)
is('a customer is made an engineer', [(await change({ id: zed, name: 'Zed', email: right, role: 'engineer', company: 'Zed Ltd' })).status, sql(`select role || ' ' || (select name || ' ' || free from firms f where f.id = p.firm_id) from profiles p where id='${zed}'`)], [200, 'engineer Zed Ltd true'])
is('and back', [(await change({ id: zed, name: 'Zed', email: right, role: 'customer' })).status, sql(`select role || ' ' || free || ' ' || coalesce(firm_id::text, 'no company') from profiles where id='${zed}'`)], [200, 'customer true no company'])
// what their company has sent outlasts the job it was about
await change({ id: zed, name: 'Zed', email: right, role: 'engineer', company: 'Zed Ltd' })
const firmZ = sql(`select firm_id from profiles where id='${zed}'`)
const stays = async (what, row) => {
  // straight in, past the checks on who may: it is only what is left there that matters
  sql(`set session_replication_role = replica; insert into ${what} (${Object.keys(row).join(', ')}) values (${Object.values(row).map((x) => `'${x}'`).join(', ')})`)
  const got = await change({ id: zed, name: 'Zed', email: right, role: 'customer' })
  const left = sql(`select count(*) from ${what} where ${what === 'handed' ? 'from_firm' : 'firm_id'} = '${firmZ}'`)
  sql(`delete from ${what} where ${what === 'handed' ? 'from_firm' : 'firm_id'} = '${firmZ}'`)
  return [got.ok, left]
}
is('one who has shared a build cannot be made a customer', await stays('copies', { firm_id: firmZ, job_id: 'gone', customer_email: carol.email, name: 'A build', by_name: 'Zed Ltd', data: '{}' }), [false, '1'])
is('nor one who has sent an invoice', await stays('papers', { firm_id: firmZ, job_id: 'gone', paper_id: 'x', kind: 'invoice', customer_email: carol.email }), [false, '1'])
is('nor one who has been asked for work', await stays('requests', { firm_id: firmZ, job_id: 'gone', customer_id: carol.id, title: 'A light', status: 'draft' }), [false, '1'])
is('nor one whose job is waiting for another engineer', await stays('handed', { from_firm: firmZ, job_id: 'j', to_email: bob.email, data: '{}' }), [false, '1'])
is('with none of those, they can', [(await change({ id: zed, name: 'Zed', email: right, role: 'customer' })).status, sql(`select count(*) from firms where id='${firmZ}'`)], [200, '0'])
is('one with jobs cannot be made a customer', (await change({ id: anna.id, name: 'Anna', email: anna.email, role: 'customer' })).ok, false)
const heIs = () => sql(`select role||' '||email||' '||name from profiles where id='${boss.id}'`)
is('the creator is still the creator, whatever is asked for them', [(await change({ id: boss.id, name: 'Boss', email: boss.email, role: 'customer' })).status, heIs()], [200, `creator ${boss.email} Boss`])
is('they can change their own name and address', [(await change({ id: boss.id, name: 'Boss B', email: mail('boss-now') })).status, heIs()], [200, `creator ${mail('boss-now')} Boss B`])
is('and sign in with the new one', (await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: mail('boss-now'), password: PASS } })).ok)
await change({ id: boss.id, name: 'Boss', email: boss.email })
sql(`set session_replication_role = replica; update profiles set role='creator' where id='${anna.id}'`)
is('another creator’s account is their own to change', (await change({ id: anna.id, name: 'Not Anna', email: anna.email })).status, 403)
sql(`set session_replication_role = replica; update profiles set role='engineer' where id='${anna.id}'`)
is('nobody can do it except through the server', [(await zedless()).ok, (await anna.rpc('address_moved', { was: carol.email, now_is: anna.email })).ok], [false, false])
async function zedless() {
  return carol.rpc('change_kind', { who: carol.id, kind: 'engineer' })
}
is('an answer can be changed', [(await anna.rpc('answer_request', { request: q2.id, outcome: 'declined', words: 'Wrong one' })).ok, (await carol.get(`requests?id=eq.${q2.id}&select=status,answer`)).data], [true, [{ status: 'declined', answer: 'Wrong one' }]])
is('but not by anybody else', (await bob.rpc('answer_request', { request: q2.id, outcome: 'accepted' })).ok, false)
is('nor can the customer change it then', (await carol.set(`requests?id=eq.${q2.id}`, { title: 'Other' })).rows > 0, false)
is('and taken back', [(await anna.rpc('answer_request', { request: q2.id, outcome: 'sent' })).ok, (await carol.get(`requests?id=eq.${q2.id}&select=status,answer,answered_at`)).data], [true, [{ status: 'sent', answer: '', answered_at: null }]])
is('while it waits, they can put it right', [(await carol.set(`requests?id=eq.${q2.id}`, { title: 'Car charger, front' })).rows, (await carol.put(`requests/${q2.id}/more.png`)).ok, !!(await anna.get(`requests?id=eq.${q2.id}&select=changed_at`)).data[0].changed_at], [1, true, true])
is('but not what it cost, or how it stands', [(await carol.set(`requests?id=eq.${q2.id}`, { fee_pence: 0 })).ok, (await carol.set(`requests?id=eq.${q2.id}`, { status: 'accepted' })).ok], [false, false])

// ── asking for work ──
const wanda = await join('wanda', { role: 'customer' })
const want = (more = {}) => ({ kind: 'fault', firm_id: firmA, title: 'No lights upstairs', details: 'Since last night', ...more })
// the first there was, where this has been run here before
const creators = sql('select private.creators_firm()')
const known = async (who) => (await who.rpc('my_electricians')).data.filter((x) => !x.creator)
is('somebody that nobody has sent anything has only the creator to ask', [(await wanda.rpc('my_electricians')).data.map((x) => [x.id, x.creator]), (await wanda.add('requests', want())).ok], [[[creators, true]], false])
await anna.set(`firms?id=eq.${firmA}`, { company: { name: 'Anna Electrical', phone: '01632 960001', email: 'hello@example.com', website: '', logo: 'data:image/png;base64,AAAA', registration: 'X1' } })
await anna.add('papers', { firm_id: firmA, job_id: 'j1', paper_id: 'wanda', kind: 'quote', number: 'Q9', title: 'Lights', total_pence: 5000, until: '2099-01-01', customer_email: wanda.email, by_name: 'Anna Ltd' })
const wandasQuote = sql(`select id from papers where customer_email='${wanda.email}'`)
is('nor while a quote is still on its way', (await known(wanda)).length, 0)
await anna.set(`papers?id=eq.${wandasQuote}`, { ready: true })
is('once there is one they know who it is from, and how to reach them', await known(wanda), [{ id: firmA, name: 'Anna Electrical', phone: '01632 960001', email: 'hello@example.com', website: '', creator: false }])
is('they have not paid for anything', (await wanda.stand()).may, false)
const f1 = (await wanda.add('requests', want())).data[0]
is('and can ask, with nothing to pay', [f1.status, f1.fee_pence, f1.firm_id, f1.job_id, f1.kind], ['draft', 0, firmA, null, 'fault'])
is('but not for work by others to be added, which is part of a membership', (await wanda.add('requests', want({ kind: 'add' }))).ok, false)
is('nor of a company that has never sent them anything', (await wanda.add('requests', want({ firm_id: firmB }))).ok, false)
is('nor say how it stands, or which day', [(await wanda.add('requests', want({ status: 'sent' }))).ok, (await wanda.add('requests', want({ day: '2030-01-01' }))).ok], [false, false])
is('an engineer cannot ask', (await anna.add('requests', want())).ok, false)
is('a photo of it goes along', [(await wanda.put(`requests/${f1.id}/one.png`)).ok, (await wanda.set(`requests?id=eq.${f1.id}`, { files: [{ path: `requests/${f1.id}/one.png`, name: 'one.png', size: 7 }] })).rows], [true, 1])
is('nobody sees it until it is sent', [(await anna.get(`requests?id=eq.${f1.id}&select=id`)).rows, (await dave.rpc('send_request', { request: f1.id })).ok], [0, false])
is('it is sent', [(await wanda.rpc('send_request', { request: f1.id })).ok, (await anna.get(`requests?id=eq.${f1.id}&select=status,changed_at`)).data, (await anna.file(`requests/${f1.id}/one.png`)).ok], [true, [{ status: 'sent', changed_at: null }], true])
is('once', (await wanda.rpc('send_request', { request: f1.id })).ok, false)
is('one with a fee is not sent without paying it', (await carol.rpc('send_request', { request: (await carol.add('requests', ask)).data[0].id })).ok, false)
is('no other company sees it', [(await bob.get(`requests?id=eq.${f1.id}&select=id`)).rows, (await bob.rpc('move_request', { request: f1.id, what: { day: '2030-01-01' } })).ok, (await wanda.rpc('move_request', { request: f1.id, what: { done: true } })).ok], [0, false, false])
is('who it is from can be rung', [(await anna.rpc('contacts')).data.find((x) => x.email === wanda.email)?.joined, 'phone' in (await anna.rpc('contacts')).data[0]], [true, true])
is('there is no visit to charge for', (await anna.rpc('answer_request', { request: f1.id, outcome: 'visit' })).ok, false)
is('a day is set, which is a yes', [(await anna.rpc('move_request', { request: f1.id, what: { day: '2030-05-01' } })).ok, (await wanda.get(`requests?id=eq.${f1.id}&select=status,day,done_at`)).data], [true, [{ status: 'accepted', day: '2030-05-01', done_at: null }]])
is('it is put on a job, if there is one', [(await anna.rpc('move_request', { request: f1.id, what: { job: 'nothing-here' } })).ok, (await anna.rpc('move_request', { request: f1.id, what: { job: 'j1', name: 'Upstairs lights' } })).ok, (await wanda.get(`requests?id=eq.${f1.id}&select=job_id,job_name,day`)).data], [false, true, [{ job_id: 'j1', job_name: 'Upstairs lights', day: '2030-05-01' }]])
is('done, and not done after all', [(await anna.rpc('move_request', { request: f1.id, what: { done: true } })).ok, !!(await wanda.get(`requests?id=eq.${f1.id}&select=done_at`)).data[0].done_at, (await anna.rpc('move_request', { request: f1.id, what: { done: false } })).ok, (await wanda.get(`requests?id=eq.${f1.id}&select=done_at`)).data[0].done_at], [true, true, true, null])
is('it can be turned down after all, and the day goes', [(await anna.rpc('answer_request', { request: f1.id, outcome: 'declined', words: 'Too far' })).ok, (await wanda.get(`requests?id=eq.${f1.id}&select=status,day,answer`)).data], [true, [{ status: 'declined', day: null, answer: 'Too far' }]])
is('and said yes to without a day, or a certificate', [(await anna.rpc('answer_request', { request: f1.id, outcome: 'accepted' })).ok, (await wanda.get(`requests?id=eq.${f1.id}&select=status`)).data[0].status], [true, 'accepted'])
is('once answered it is not theirs to take away', (await wanda.del(`requests?id=eq.${f1.id}`)).rows, 0)
const f2 = (await wanda.add('requests', want({ kind: 'test', title: 'A test' }))).data[0]
await wanda.rpc('send_request', { request: f2.id })
is('until then it is', (await wanda.del(`requests?id=eq.${f2.id}`)).rows, 1)
is('one about a build of theirs says which', (await carol.add('requests', want({ copy_id: c1.id, firm_id: undefined, title: 'A socket is loose' }))).data[0]?.job_id, 'j1')

// ── showing what they would like on a build ──
// in the order that the database gives it back
const see = { h: 0.45, x: 1, y: 2, id: 'w1', kind: 'socket2', angle: 0, where: 'Kitchen', levelId: 'l', buildingId: 'b' }
const work = (more = {}) => ({ kind: 'work', copy_id: c1.id, firm_id: creators, title: 'A socket', wants: [see], ...more })
const w1 = (await carol.add('requests', work())).data[0]
is('about a build by an engineer it can go to the creator, and still says whose job it is', [w1?.firm_id, w1?.job_firm, w1?.job_id, w1?.wants], [creators, firmA, 'j1', [see]])
is('or to whoever made it', [(await carol.add('requests', work({ firm_id: firmA }))).data[0]].map((r) => [r?.firm_id, r?.job_firm]), [[firmA, null]])
is('but to nobody else: it goes to whoever made it', (await carol.add('requests', work({ firm_id: firmB }))).data[0]?.firm_id, firmA)
is('nor can they say whose job it is', (await carol.add('requests', work({ job_firm: firmB }))).ok, false)
is('work by others to be put on a build is for whoever made it', (await carol.add('requests', { ...ask, firm_id: creators })).data[0]?.firm_id, firmA)
is('somebody new can ask the creator', [(await dave.add('requests', want({ kind: 'work', firm_id: creators }))).data[0]].map((r) => [r?.firm_id, r?.job_id]), [[creators, null]])
is('nobody shows things on a build that is not theirs', (await dave.add('requests', work())).ok, false)
is('it is a list, and not without end', [(await carol.add('requests', work({ wants: { a: 1 } }))).ok, (await carol.add('requests', work({ wants: Array(101).fill(see) }))).ok, (await carol.add('requests', work({ wants: [{ ...see, words: 'x'.repeat(200001) }] }))).ok], [false, false, false])
is('it is sent, and seen by the creator and not by the engineer', [(await carol.rpc('send_request', { request: w1.id })).ok, (await boss.get(`requests?id=eq.${w1.id}&select=wants,job_firm`)).data, (await anna.get(`requests?id=eq.${w1.id}&select=id`)).rows], [true, [{ wants: [see], job_firm: firmA }], 0])
is('they can move something until it is answered', (await carol.set(`requests?id=eq.${w1.id}`, { wants: [{ ...see, x: 3 }] })).data[0]?.wants[0].x, 3)
is('put on another job, it is about that one', [(await boss.add('jobs', job(creators, `own-${run}`))).ok, (await boss.rpc('move_request', { request: w1.id, what: { job: `own-${run}`, name: 'Own' } })).ok, (await boss.get(`requests?id=eq.${w1.id}&select=job_firm`)).data[0].job_firm], [true, true, null])
is('once it is said yes to it stays as it was', [(await boss.rpc('answer_request', { request: w1.id, outcome: 'accepted' })).ok, (await carol.set(`requests?id=eq.${w1.id}`, { wants: [] })).rows], [true, 0])

// ── a quote that has run out, and one whose job has gone ──
sql(`update papers set until = '2020-01-01' where id='${wandasQuote}'`)
is('a price that no longer stands cannot be said yes to', [(await wanda.rpc('answer_paper', { paper: wandasQuote, said: 'yes' })).ok, (await wanda.rpc('answer_paper', { paper: wandasQuote, said: 'no' })).ok], [false, true])
sql(`update papers set until = '2099-01-01', answer = null where id='${wandasQuote}'`)
is('what has been paid so far is said', [(await anna.set(`papers?id=eq.${wandasQuote}`, { paid_pence: 2000 })).rows, (await wanda.get('papers?select=paid_pence')).data], [1, [{ paid_pence: 2000 }]])
sql(`update jobs set deleted_at = now() where firm_id='${firmA}' and id='j1'`)
is('when the job is deleted, what was sent of it is out of their sight', [(await wanda.get('papers?select=id')).rows, (await wanda.rpc('answer_paper', { paper: wandasQuote, said: 'yes' })).ok, (await carol.get(`copies?id=eq.${c1.id}&select=id`)).rows, (await carol.file(`copies/${c1.id}/pic1`)).ok, (await known(wanda)).length], [0, false, 0, false, 0])
is('and not out of the company’s', (await anna.get('papers?select=id')).rows > 0)
sql(`update jobs set deleted_at = null where firm_id='${firmA}' and id='j1'`)
is('put back, it is there again', [(await wanda.get('papers?select=id')).rows, (await carol.get(`copies?id=eq.${c1.id}&select=id`)).rows], [1, 1])

// ── who somebody is ──
is('the badge is not sent every time, only a mark that changes when it does', [(await anna.stand()).firm.company.logo, (await anna.stand()).firm.company.name, (await anna.stand()).firm.badge === (await bob.stand()).firm.badge, (await anna.stand()).firm.badge.length], [undefined, 'Anna Electrical', false, 32])
const elsewhere = mail('elsewhere')
is('a customer’s address is changed for them, and all they have been sent goes along', [(await change({ id: wanda.id, name: 'Wanda', email: elsewhere })).status, sql(`select count(*) from papers where customer_email='${elsewhere}'`), (await wanda.get('papers?select=id')).rows, (await as(wanda.email)).signedIn, (await as(elsewhere)).signedIn], [200, '1', 1, false, true])

await boss.fn('people', { do: 'free', firm: firmB, free: true })
is('an engineer let in free', [(await bob.stand()).may, (await bob.stand()).free], [true, true])
is('who then has nothing to pay', (await bob.fn('billing', { do: 'start' })).status, 400)
await boss.fn('people', { do: 'free', id: dave.id, free: true })
is('somebody paying who is let in free stops being charged', [(await dave.stand()).may, (await dave.stand()).membership.status], [true, 'canceled'])
is('a package is offered', (await boss.fn('people', { do: 'package', email: carol.email, name: 'Five-yearly testing', pence: 1500, months: 60, next: '2031-01-01' })).ok)
is('only they see it', [(await carol.get('packages?select=monthly_pence,status')).data, (await dave.get('packages?select=id')).rows, (await anna.get('packages?select=id')).rows], [[{ monthly_pence: 1500, status: 'offered' }], 0, 0])
is('and nothing is charged until they say yes', (await carol.stand()).membership.monthly, 1000)
await carol.fn('billing', { do: 'package' })
is('then it is on top of the £10', [(await carol.stand()).membership.monthly, (await carol.get('packages?select=status')).data[0].status], [2500, 'active'])
const packId = sql(`select id from packages where customer_email='${carol.email}' and status='active'`)
is('its words and dates can be changed, and not the price', [(await boss.fn('people', { do: 'edit-package', id: packId, name: 'Five-yearly', covers: 'All of it', months: 60, next: '2032-01-01', pence: 1 })).status, sql(`select name || '|' || covers || '|' || next_test || '|' || monthly_pence from packages where id='${packId}'`)], [200, 'Five-yearly|All of it|2032-01-01|1500'])
is('by nobody else', (await carol.fn('people', { do: 'edit-package', id: packId, name: 'Free' })).ok, false)
await boss.fn('people', { do: 'tested', id: packId, on: '2026-08-31' })
is('the next test moves on five years', sql(`select next_test from packages where id='${packId}'`), '2031-08-31')
await boss.fn('people', { do: 'end-package', id: packId })
is('ended, they are back to £10', [(await carol.stand()).membership.monthly, (await carol.stand()).may], [1000, true])
await boss.fn('people', { do: 'package', email: dave.email, name: 'All in', pence: 2000, includes: true })
await pay(await dave.fn('billing', { do: 'package' }))
is('a customer in free pays for the package alone', (await dave.stand()).membership.monthly, 2000)
await boss.fn('people', { do: 'remove', id: carol.id })
is('a customer who is removed sees nothing, and is not charged', [(await carol.get('copies?select=id')).rows, (await carol.file(`copies/${c1.id}/pic1`)).ok, sql(`select status from memberships where customer_id='${carol.id}'`)], [0, false, 'canceled'])
is('and cannot sign in', (await as(carol.email)).signedIn, false)
await boss.fn('people', { do: 'restore', id: carol.id })
is('until they are let back', (await as(carol.email)).signedIn, true)
await boss.fn('people', { do: 'remove', firm: firmA })
is('a whole firm is removed', [(await anna.get('jobs?select=id')).rows, (await anna.stand()).status, sql(`select status from memberships where firm_id='${firmA}'`)], [0, 'removed', 'canceled'])
is('the creator still has its jobs', (await boss.get(`jobs?firm_id=eq.${firmA}&select=id`)).rows, 1)
const others = () => sql(`select string_agg(status, ',' order by status) from profiles where firm_id='${firmA}'`)
const wereIn = sql(`select count(*) from profiles where firm_id='${firmA}' and shut_with_firm`)
const wereOut = sql(`select count(*) from profiles where firm_id='${firmA}' and not shut_with_firm`)
await boss.fn('people', { do: 'restore', firm: firmA })
is('let back in, everybody who was shut out with it comes back, and nobody else', [Number(wereIn) > 0, others()], [true, [...Array(Number(wereIn)).fill('active'), ...Array(Number(wereOut)).fill('removed')].join(',')])
is('the creator cannot lock themselves out', (await boss.fn('people', { do: 'remove', id: boss.id })).ok, false)
is('a new price is for the next people', [(await boss.set('prices?only_row=eq.true', { customer: 1200 })).rows, (await dave.stand()).membership.monthly], [1, 2000])
await boss.set('prices?only_row=eq.true', { customer: 1000 })
is('another website cannot call the server', (await call('/functions/v1/billing', { method: 'OPTIONS', headers: { origin: 'https://elsewhere.example' } })).status < 500)

console.log(`${ok} right, ${bad.length} wrong`)
for (const b of bad) console.log(' ✗', b)
process.exit(bad.length ? 1 : 0)
