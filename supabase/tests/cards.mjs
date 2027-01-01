// A stand-in for the card company, for testing: it keeps prices, customers, cards, subscriptions and payments in memory,
// and tells the app's server when something is paid, just as the real one does, once it has been asked to.
//   node supabase/tests/cards.mjs            listens on 5199
import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'

const TELL = process.env.TELL ?? 'http://127.0.0.1:54321/functions/v1/stripe'
const db = { price: new Map(), customer: new Map(), subscription: new Map(), session: new Map(), config: new Map(), card: new Map(), payment: new Map(), invoice: new Map(), hook: new Map() }
const once = new Map()
const account = { id: 'acct_local', charges_enabled: true, payouts_enabled: true }
let n = 0
const id = (p) => `${p}_${(++n).toString(36)}${Date.now().toString(36)}`
/** Each thing a second after the one before it, so that it is always known which came last. */
let clock = Math.floor(Date.now() / 1000)
const made = () => (clock = Math.max(clock + 1, Math.floor(Date.now() / 1000)))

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
class No extends Error {
  constructor(status, error) {
    super(error.message)
    this.status = status
    this.error = error
  }
}

/** Word of something, to wherever it has been asked for, in the secret that was given out for it. */
async function tell(type, object, { secret, ...more } = {}) {
  const hooks = secret ? [{ secret }] : [...db.hook.values()].filter((h) => h.status === 'enabled' && h.events.includes(type))
  let status
  for (const h of hooks) {
    const body = JSON.stringify({ id: id('evt'), type, livemode: false, data: { object, ...more } })
    const t = Math.floor(Date.now() / 1000)
    const sig = createHmac('sha256', h.secret).update(`${t}.${body}`).digest('hex')
    status = (await fetch(TELL, { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${sig}` }, body })).status
  }
  return status
}

const item = (x) => ({ id: id('si'), quantity: Number(x.quantity ?? 1), current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400, price: db.price.get(x.price) })
const CARDS = { visa: ['visa', '4242'], mastercard: ['mastercard', '4444'], amex: ['amex', '0005'] }
/** They type in a card. `does`: what becomes of it when it is asked to pay: refused, bank, or paid. */
function newCard(customer, kind = 'visa', does = 'paid') {
  const [brand, last4] = CARDS[kind]
  const c = { id: id('pm'), object: 'payment_method', type: 'card', created: made(), customer, card: { brand, last4, exp_month: 12, exp_year: 2030 }, does }
  db.card.set(c.id, c)
  return c
}
const cardsOf = (customer) => [...db.card.values()].filter((c) => c.customer === customer)
const REFUSED = {
  refused: { type: 'card_error', code: 'card_declined', decline_code: 'insufficient_funds', message: 'Your card has insufficient funds.' },
  bank: { type: 'card_error', code: 'authentication_required', decline_code: 'authentication_required', message: 'Your card was declined. This transaction requires authentication.' },
}
/** What is kept of each payment: 1.5 per cent and 20p. */
const fee = (pence) => Math.round(pence * 0.015 + 20)
const seen = (p, q) => ({ ...p, latest_charge: p.status === 'succeeded' ? (list(q.expand).includes('latest_charge.balance_transaction') ? { id: `ch_${p.id}`, balance_transaction: { id: `txn_${p.id}`, fee: fee(p.amount) } } : `ch_${p.id}`) : null })

/** Somebody pays, or gives a card, on the card company's page. */
async function pay(s, silent, kind, does) {
  if (s.done) return s.success_url
  if (s.status !== 'open') return 'expired'
  s.done = true
  s.status = 'complete'
  s.payment_status = s.mode === 'setup' ? 'no_payment_required' : 'paid'
  const word = (...x) => (silent ? undefined : tell(...x))
  const keeps = s.mode !== 'payment' || s.payment_intent_data?.setup_future_usage
  const card = keeps ? newCard(s.customer, kind, does) : undefined
  if (s.mode === 'subscription') {
    const sub = { id: id('sub'), status: s.subscription_data?.trial_period_days ? 'trialing' : 'active', customer: s.customer, metadata: s.subscription_data?.metadata ?? {}, cancel_at_period_end: false, default_payment_method: card.id, items: { data: list(s.line_items).map(item) } }
    db.subscription.set(sub.id, sub)
    s.subscription = sub.id
    await word('customer.subscription.created', sub)
  }
  if (s.mode === 'payment') {
    const [line] = list(s.line_items)
    const p = { id: id('pi'), object: 'payment_intent', created: made(), status: 'succeeded', amount: Number(line.price_data.unit_amount) * Number(line.quantity), customer: s.customer, payment_method: card?.id ?? null, metadata: s.payment_intent_data?.metadata ?? {}, description: s.payment_intent_data?.description, page: true }
    db.payment.set(p.id, p)
    s.payment_intent = p.id
    await word('payment_intent.succeeded', p)
  }
  if (s.mode === 'setup') s.setup_intent = id('seti')
  if (card) await word('payment_method.attached', card)
  await word('checkout.session.completed', s)
  return s.success_url
}

/** Take so much from a card that they gave before. */
function take(q) {
  const card = db.card.get(q.payment_method)
  if (!(Number(q.amount) >= 30)) throw new No(400, { type: 'invalid_request_error', code: 'amount_too_small', message: 'Amount must be at least £0.30 gbp' })
  if (!card || card.customer !== q.customer) throw new No(400, { type: 'invalid_request_error', code: 'resource_missing', message: `No such PaymentMethod: '${q.payment_method}'` })
  if (q.off_session && q.confirm !== 'true') throw new No(400, { type: 'invalid_request_error', message: 'off_session can only be used with confirm' })
  const p = { id: id('pi'), object: 'payment_intent', created: made(), status: 'succeeded', amount: Number(q.amount), customer: q.customer, payment_method: card.id, metadata: q.metadata ?? {}, description: q.description, receipt_email: q.receipt_email, last_payment_error: null }
  db.payment.set(p.id, p)
  const no = REFUSED[card.does]
  if (no) {
    Object.assign(p, { status: 'requires_payment_method', last_payment_error: no })
    void tell('payment_intent.payment_failed', p)
    throw new No(402, { ...no, payment_intent: p })
  }
  void tell('payment_intent.succeeded', p)
  // it goes through, and word of it never gets back
  if (card.does === 'lost') {
    card.does = 'paid'
    throw new No(500, { type: 'api_error', message: 'lost' })
  }
  return seen(p, q)
}

const routes = {
  'GET /v1/account': () => account,
  'GET /v1/prices': (q) => ({ data: [...db.price.values()].filter((x) => list(q.lookup_keys).includes(x.lookup_key)) }),
  'POST /v1/prices': (q) => {
    const p = { id: id('price'), currency: q.currency, unit_amount: Number(q.unit_amount), lookup_key: q.lookup_key, metadata: q.metadata ?? {}, name: q.product_data.name, recurring: q.recurring }
    db.price.set(p.id, p)
    return p
  },
  'POST /v1/customers': (q) => {
    const c = { id: id('cus'), invoice_settings: { default_payment_method: null }, ...q }
    db.customer.set(c.id, c)
    return c
  },
  'GET /v1/subscriptions': (q) => ({ data: [...db.subscription.values()].filter((x) => x.customer === q.customer) }),
  'GET /v1/payment_methods': (q) => ({ data: cardsOf(q.customer) }),
  'GET /v1/payment_intents': (q) => ({ data: [...db.payment.values()].filter((x) => x.customer === q.customer).reverse() }),
  'POST /v1/payment_intents': take,
  'GET /v1/invoices': (q) => ({ data: [...db.invoice.values()].filter((x) => x.customer === q.customer && (!q.status || x.status === q.status)) }),
  'GET /v1/checkout/sessions': (q) => ({ data: [...db.session.values()].filter((x) => x.customer === q.customer && (!q.status || x.status === q.status) && (!q.created || x.created >= Number(q.created.gte))) }),
  'POST /v1/checkout/sessions': (q) => {
    if (q.customer && !db.customer.has(q.customer)) throw new No(400, { type: 'invalid_request_error', message: 'No such customer' })
    const s = { id: id('cs'), created: made(), status: 'open', payment_status: 'unpaid', ...q }
    s.url = `http://localhost:5199/pay/${s.id}`
    db.session.set(s.id, s)
    return s
  },
  'GET /v1/webhook_endpoints': () => ({ data: [...db.hook.values()].map(({ secret: _, ...h }) => h) }),
  'POST /v1/webhook_endpoints': (q) => {
    const h = { id: id('we'), url: q.url, events: list(q.enabled_events), status: 'enabled', metadata: q.metadata ?? {}, secret: `whsec_${id('local')}` }
    db.hook.set(h.id, h)
    return h
  },
  'GET /v1/billing_portal/configurations': () => ({ data: [...db.config.values()] }),
  'POST /v1/billing_portal/configurations': (q) => {
    const c = { id: id('bpc'), ...q }
    db.config.set(c.id, c)
    return c
  },
  'POST /v1/billing_portal/sessions': (q) => ({ url: `http://localhost:5199/portal/${q.customer}?config=${q.configuration}` }),
}
/** What can be done to one of them. */
const doing = {
  'checkout/sessions/expire': (s) => {
    if (s.status !== 'open') throw new No(400, { message: 'only an open one can be shut' })
    s.status = 'expired'
    return s
  },
  'payment_methods/detach': (c) => {
    if (!c.customer) throw new No(400, { type: 'invalid_request_error', message: 'The payment method is not attached to a customer' })
    const was = c.customer
    c.customer = null
    for (const x of db.customer.values()) if (x.invoice_settings?.default_payment_method === c.id) x.invoice_settings.default_payment_method = null
    void tell('payment_method.detached', c, { previous_attributes: { customer: was } })
    return c
  },
  'payment_intents/cancel': (p) => {
    if (['succeeded', 'canceled'].includes(p.status)) throw new No(400, { type: 'invalid_request_error', message: 'it is over' })
    p.status = 'canceled'
    return p
  },
  'invoices/pay': (i) => {
    const s = db.subscription.get(i.subscription)
    const card = db.card.get(s.default_payment_method) ?? db.card.get(db.customer.get(i.customer)?.invoice_settings?.default_payment_method)
    if (!card?.customer || REFUSED[card.does]) throw new No(402, REFUSED[card?.does] ?? REFUSED.refused)
    i.status = 'paid'
    s.status = 'active'
    void tell('customer.subscription.updated', s)
    return i
  },
}
const KINDS = { prices: 'price', customers: 'customer', subscriptions: 'subscription', 'checkout/sessions': 'session', payment_methods: 'card', payment_intents: 'payment', invoices: 'invoice', webhook_endpoints: 'hook' }

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  let body = ''
  for await (const c of req) body += c
  const q = decode(req.method === 'GET' ? url.search.slice(1) : body)
  const send = (code, x) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(x))
  const one = /^\/v1\/(prices|customers|subscriptions|checkout\/sessions|payment_methods|payment_intents|invoices|webhook_endpoints)\/(\w+)(?:\/(\w+))?$/.exec(url.pathname)
  try {
    // for the tests: what is held, a payment made, somebody leaving, a card that stops paying, and a message with the wrong signature
    if (url.pathname === '/all') return send(200, Object.fromEntries(Object.entries(db).map(([k, v]) => [k, [...v.values()]])))
    if (url.pathname.startsWith('/pay/')) {
      const to = await pay(db.session.get(url.pathname.slice(5)), url.searchParams.has('silent'), url.searchParams.get('card') ?? undefined, url.searchParams.get('does') ?? undefined)
      return url.searchParams.has('quiet') ? send(200, { to }) : res.writeHead(302, { location: to }).end()
    }
    if (url.pathname.startsWith('/card/')) {
      const mine = cardsOf(url.pathname.slice(6))
      for (const c of mine) c.does = url.searchParams.get('does')
      return send(200, { cards: mine.length })
    }
    if (url.pathname.startsWith('/fail/')) {
      const s = [...db.subscription.values()].findLast((x) => x.customer === url.pathname.slice(6))
      s.status = url.searchParams.get('as') ?? 'canceled'
      if (s.status === 'past_due') {
        const i = { id: id('in'), customer: s.customer, subscription: s.id, status: 'open' }
        db.invoice.set(i.id, i)
      }
      return send(200, { told: await tell('customer.subscription.updated', s) })
    }
    if (url.pathname === '/account') return send(200, Object.assign(account, Object.fromEntries([...url.searchParams].map(([k, v]) => [k, v === 'yes']))))
    if (url.pathname === '/forge') return send(200, { told: await tell('customer.subscription.updated', { id: 'sub_made_up' }, { secret: 'whsec_wrong' }) })
    if (url.pathname === '/by-hand') return send(200, { told: await tell('payment_method.attached', { id: 'pm_made_up', customer: null }, { secret: 'whsec_local' }) })
    if (req.headers.authorization !== 'Bearer sk_test_local') return send(401, { error: { message: 'bad key' } })
    const key = req.headers['idempotency-key']
    if (key && once.has(key)) {
      const [code, was] = once.get(key)
      return send(code, was)
    }
    const answer = (code, x) => {
      if (key) once.set(key, [code, x])
      return send(code, x)
    }
    try {
      if (one) {
        const x = db[KINDS[one[1]]].get(one[2])
        if (!x) return send(404, { error: { message: 'no such thing' } })
        if (one[3]) return answer(200, doing[`${one[1]}/${one[3]}`](x))
        if (req.method === 'DELETE' && one[1] === 'webhook_endpoints') {
          db.hook.delete(x.id)
          return send(200, { id: x.id, deleted: true })
        }
        if (req.method === 'DELETE' && one[1] === 'customers') {
          for (const c of cardsOf(x.id)) c.customer = null
          db.customer.set(x.id, { id: x.id, deleted: true })
          return send(200, { id: x.id, deleted: true })
        }
        if (req.method === 'DELETE') {
          x.status = 'canceled'
          void tell('customer.subscription.deleted', x)
        }
        if (req.method === 'POST' && one[1] === 'customers') x.invoice_settings = { ...x.invoice_settings, ...q.invoice_settings }
        else if (req.method === 'POST' && one[1] === 'webhook_endpoints') Object.assign(x, q.url ? { url: q.url } : {}, q.enabled_events ? { events: list(q.enabled_events) } : {}, q.disabled ? { status: q.disabled === 'true' ? 'disabled' : 'enabled' } : {})
        else if (req.method === 'POST') {
          if (q.default_payment_method) x.default_payment_method = q.default_payment_method
          for (const i of list(q.items)) {
            if (i.deleted) x.items.data = x.items.data.filter((y) => y.id !== i.id)
            else if (i.id) x.items.data.find((y) => y.id === i.id).quantity = Number(i.quantity)
            else x.items.data.push(item(i))
          }
          void tell('customer.subscription.updated', x)
        }
        return send(200, one[1] === 'payment_intents' ? seen(x, q) : x)
      }
      const go = routes[`${req.method} ${url.pathname}`]
      if (!go) return send(404, { error: { message: `nothing at ${req.method} ${url.pathname}` } })
      answer(200, go(q))
    } catch (e) {
      if (!(e instanceof No)) throw e
      answer(e.status, { error: e.error })
    }
  } catch (e) {
    send(500, { error: { message: String(e) } })
  }
}).listen(Number(process.env.PORT ?? 5199), () => console.log('cards on 5199'))
