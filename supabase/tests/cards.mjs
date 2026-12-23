// A stand-in for the card company, for testing: it keeps prices, customers and subscriptions in memory,
// and tells the app's server when something is paid, just as the real one does.
//   node supabase/tests/cards.mjs            listens on 5199
import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'

const SECRET = 'whsec_local'
const TELL = process.env.TELL ?? 'http://127.0.0.1:54321/functions/v1/stripe'
const db = { price: new Map(), customer: new Map(), subscription: new Map(), session: new Map(), config: new Map() }
const once = new Map()
let n = 0
const id = (p) => `${p}_${(++n).toString(36)}${Date.now().toString(36)}`

/** a[b][0][c]=d, back into what it stood for. */
function decode(text) {
  const out = {}
  for (const [k, v] of new URLSearchParams(text)) {
    const path = k.replace(/\]/g, '').split('[')
    let at = out
    path.forEach((p, i) => (i === path.length - 1 ? (at[p] = v) : (at = at[p] ??= {})))
  }
  return out
}
const list = (x) => Object.values(x ?? {})

async function tell(type, object, secret = SECRET) {
  const body = JSON.stringify({ id: id('evt'), type, data: { object } })
  const t = Math.floor(Date.now() / 1000)
  const sig = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')
  const r = await fetch(TELL, { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${sig}` }, body })
  return r.status
}

const item = (x) => ({ id: id('si'), quantity: Number(x.quantity ?? 1), current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400, price: db.price.get(x.price) })

/** Somebody pays on the card company's page. */
async function pay(s, silent) {
  if (s.done) return s.success_url
  if (s.status !== 'open') return 'expired'
  s.done = true
  s.status = 'complete'
  s.payment_status = 'paid'
  if (s.mode === 'subscription') {
    const sub = { id: id('sub'), status: s.subscription_data?.trial_period_days ? 'trialing' : 'active', customer: s.customer, metadata: s.subscription_data?.metadata ?? {}, cancel_at_period_end: false, items: { data: list(s.line_items).map(item) } }
    db.subscription.set(sub.id, sub)
    s.subscription = sub.id
    await tell('customer.subscription.created', sub)
  }
  if (!silent) await tell('checkout.session.completed', s)
  return s.success_url
}

const routes = {
  'GET /v1/prices': (q) => ({ data: [...db.price.values()].filter((x) => list(q.lookup_keys).includes(x.lookup_key)) }),
  'POST /v1/prices': (q) => {
    const p = { id: id('price'), currency: q.currency, unit_amount: Number(q.unit_amount), lookup_key: q.lookup_key, metadata: q.metadata ?? {}, name: q.product_data.name, recurring: q.recurring }
    db.price.set(p.id, p)
    return p
  },
  'POST /v1/customers': (q) => {
    const c = { id: id('cus'), ...q }
    db.customer.set(c.id, c)
    return c
  },
  'GET /v1/subscriptions': (q) => ({ data: [...db.subscription.values()].filter((x) => x.customer === q.customer) }),
  'GET /v1/checkout/sessions': (q) => ({ data: [...db.session.values()].filter((x) => x.customer === q.customer && (!q.status || x.status === q.status)) }),
  'POST /v1/checkout/sessions': (q) => {
    const s = { id: id('cs'), status: 'open', payment_status: 'unpaid', ...q }
    s.url = `http://localhost:5199/pay/${s.id}`
    db.session.set(s.id, s)
    return s
  },
  'GET /v1/billing_portal/configurations': () => ({ data: [...db.config.values()] }),
  'POST /v1/billing_portal/configurations': (q) => {
    const c = { id: id('bpc'), ...q }
    db.config.set(c.id, c)
    return c
  },
  'POST /v1/billing_portal/sessions': (q) => ({ url: `http://localhost:5199/portal/${q.customer}` }),
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  let body = ''
  for await (const c of req) body += c
  const q = decode(req.method === 'GET' ? url.search.slice(1) : body)
  const send = (code, x) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(x))
  const one = /^\/v1\/(prices|subscriptions|checkout\/sessions)\/(\w+)$/.exec(url.pathname)
  try {
    // for the tests: what is held, a payment made, somebody leaving, and a message with the wrong signature
    if (url.pathname === '/all') return send(200, Object.fromEntries(Object.entries(db).map(([k, v]) => [k, [...v.values()]])))
    if (url.pathname.startsWith('/pay/')) {
      const to = await pay(db.session.get(url.pathname.slice(5)), url.searchParams.has('silent'))
      return url.searchParams.has('quiet') ? send(200, { to }) : res.writeHead(302, { location: to }).end()
    }
    if (url.pathname.startsWith('/fail/')) {
      const s = [...db.subscription.values()].findLast((x) => x.customer === url.pathname.slice(6))
      s.status = url.searchParams.get('as') ?? 'canceled'
      return send(200, { told: await tell('customer.subscription.updated', s) })
    }
    if (url.pathname === '/forge') return send(200, { told: await tell('customer.subscription.updated', { id: 'sub_made_up' }, 'whsec_wrong') })
    if (req.headers.authorization !== 'Bearer sk_test_local') return send(401, { error: { message: 'bad key' } })
    const shut = /^\/v1\/checkout\/sessions\/(\w+)\/expire$/.exec(url.pathname)
    if (shut) {
      const s = db.session.get(shut[1])
      if (s?.status !== 'open') return send(400, { error: { message: 'only an open one can be shut' } })
      s.status = 'expired'
      return send(200, s)
    }
    const key = req.headers['idempotency-key']
    if (key && once.has(key)) return send(200, once.get(key))
    if (one) {
      const kind = { prices: 'price', subscriptions: 'subscription', 'checkout/sessions': 'session' }[one[1]]
      const x = db[kind].get(one[2])
      if (!x) return send(404, { error: { message: 'no such thing' } })
      if (req.method === 'DELETE') {
        x.status = 'canceled'
        void tell('customer.subscription.deleted', x)
      }
      if (req.method === 'POST') {
        for (const i of list(q.items)) {
          if (i.deleted) x.items.data = x.items.data.filter((y) => y.id !== i.id)
          else if (i.id) x.items.data.find((y) => y.id === i.id).quantity = Number(i.quantity)
          else x.items.data.push(item(i))
        }
        void tell('customer.subscription.updated', x)
      }
      return send(200, x)
    }
    const go = routes[`${req.method} ${url.pathname}`]
    if (!go) return send(404, { error: { message: `nothing at ${req.method} ${url.pathname}` } })
    const out = go(q)
    if (key) once.set(key, out)
    send(200, out)
  } catch (e) {
    send(500, { error: { message: String(e) } })
  }
}).listen(Number(process.env.PORT ?? 5199), () => console.log('cards on 5199'))
