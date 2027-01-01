// What people pay, kept in step with the card company. What it says is taken as the truth every time:
// nothing here trusts a message to arrive once, or in order.

import { cardsReady, customerOf, dropCard, isReal, membershipOf, payerOf, seeCard, shutOpen } from './cards.ts'
import { CardRefused, Fail, type Firm, type Kit, type Membership, paid, type Params, type Person, firmBy, personBy, isId } from './kit.ts'
import { closeTab, heardOfPayment, type PaidPage, pagePaid, pagesPaid, takeDue, tryAgain } from './tab.ts'

export interface Prices {
  engineer_first: number
  engineer_extra: number
  customer: number
  request: number
  trial_days: number
}
export interface Package {
  id: string
  customer_email: string
  name: string
  monthly_pence: number
  includes_membership: boolean
  status: 'offered' | 'active' | 'ended'
}

type Part = 'engineer_first' | 'engineer_extra' | 'customer' | 'package'
interface Item {
  id: string
  quantity?: number
  current_period_end?: number
  price: { id: string; unit_amount?: number; metadata?: { part?: Part; package?: string } }
}
export interface Subscription {
  id: string
  status: string
  customer: string
  metadata?: { kind?: string; id?: string }
  cancel_at_period_end?: boolean
  current_period_end?: number
  items: { data: Item[] }
}
interface Line {
  price: string
  quantity: number
}

export const pricesNow = async (k: Kit) => (await k.db<Prices[]>('prices?select=*'))[0] as Prices

const NAMES: Record<Exclude<Part, 'package'>, string> = {
  engineer_first: 'EProject for engineers',
  engineer_extra: 'EProject: another engineer',
  customer: 'EProject for customers',
}

/** The card company's number for a price, made the first time it is wanted. A changed price is a new one, so nobody already paying is moved to it. */
async function priceId(k: Kit, part: Part, pence: number, pack?: Package): Promise<string> {
  const lookup = pack ? `eproject_package_${pack.id}` : `eproject_${part}_${pence}`
  const got = await k.stripe<{ data: { id: string }[] }>('GET', 'prices', { lookup_keys: [lookup], active: true, limit: 1 })
  if (got.data[0]) return got.data[0].id
  const made = await k.stripe<{ id: string }>(
    'POST',
    'prices',
    {
      currency: 'gbp',
      unit_amount: pence,
      recurring: { interval: 'month' },
      lookup_key: lookup,
      product_data: { name: pack ? pack.name : NAMES[part as keyof typeof NAMES] },
      metadata: { part, ...(pack ? { package: pack.id } : {}) },
    },
    lookup,
  )
  return made.id
}

/** Engineers in a firm who need paying for: everyone who has not been removed. */
export const headcount = async (k: Kit, firm: string) => (await k.db<{ id: string }[]>(`profiles?firm_id=eq.${firm}&status=eq.active&select=id`)).length

export const packageFor = async (k: Kit, email: string, status: 'offered' | 'active') =>
  (await k.db<Package[]>(`packages?customer_email=eq.${encodeURIComponent(email)}&status=eq.${status}&select=*`))[0] as Package | undefined

/** What a firm ought to be paying for. */
async function firmLines(k: Kit, firm: Firm): Promise<Line[]> {
  const p = await pricesNow(k)
  const extra = Math.max(0, (await headcount(k, firm.id)) - 1)
  return [
    { price: await priceId(k, 'engineer_first', p.engineer_first), quantity: 1 },
    ...(extra ? [{ price: await priceId(k, 'engineer_extra', p.engineer_extra), quantity: extra }] : []),
  ]
}

/** What a customer ought to be paying for, with a package if they have one, or are taking one. */
async function customerLines(k: Kit, who: Person, pack: Package | undefined): Promise<Line[]> {
  const p = await pricesNow(k)
  return [
    ...(who.free || pack?.includes_membership ? [] : [{ price: await priceId(k, 'customer', p.customer), quantity: 1 }]),
    ...(pack ? [{ price: await priceId(k, 'package', pack.monthly_pence, pack), quantity: 1 }] : []),
  ]
}

/** Write down where a subscription stands, as the card company has it at this moment. */
export async function refresh(k: Kit, id: string): Promise<Subscription> {
  return record(k, await k.stripe<Subscription>('GET', `subscriptions/${id}`))
}

async function record(k: Kit, s: Subscription): Promise<Subscription> {
  const { kind, id } = s.metadata ?? {}
  if ((kind !== 'firm' && kind !== 'customer') || !isId(id)) return s
  const row = await membershipOf(k, kind === 'firm' ? { firm: id } : { customer: id })
  // an old one that has ended says nothing about the one that took its place
  if (row?.stripe_subscription && row.stripe_subscription !== s.id && paid(row.status) && !paid(s.status)) return s
  const items = s.items.data
  const has = (part: Part) => items.filter((x) => x.price.metadata?.part === part)
  const seats = has('engineer_first').length + has('engineer_extra').reduce((n, x) => n + (x.quantity ?? 0), 0)
  // where the end of the month is kept depends on how new the card company's own version is
  const end = s.current_period_end ?? items[0]?.current_period_end
  const now = {
    stripe_customer: s.customer,
    stripe_subscription: s.id,
    status: s.status,
    seats: kind === 'firm' ? seats : 1,
    monthly_pence: items.reduce((n, x) => n + (x.price.unit_amount ?? 0) * (x.quantity ?? 1), 0),
    period_end: end ? new Date(end * 1000).toISOString() : null,
    ending: !!s.cancel_at_period_end,
    updated_at: new Date().toISOString(),
  }
  if (row) await k.db(`memberships?id=eq.${row.id}`, { method: 'PATCH', body: now })
  else await k.db('memberships', { method: 'POST', body: { ...now, [kind === 'firm' ? 'firm_id' : 'customer_id']: id } })
  if (kind === 'customer') {
    const who = await personBy(k, id)
    if (who) {
      const taken = paid(s.status) ? has('package').map((x) => x.price.metadata?.package).filter(isId) : []
      for (const p of taken) await k.db(`packages?id=eq.${p}&status=eq.offered`, { method: 'PATCH', body: { status: 'active' } })
      const active = await packageFor(k, who.email, 'active')
      if (active && !taken.includes(active.id)) await k.db(`packages?id=eq.${active.id}`, { method: 'PATCH', body: { status: 'ended' } })
    }
  }
  // what was used of the AI up to now is paid for before they go
  if (row && paid(row.status) && !paid(s.status)) await closeTab(k, kind === 'firm' ? { firm: id } : { customer: id }).catch((e) => console.error(e))
  return s
}

/** Change what a running subscription is for, or stop it if there is nothing left to pay for. */
async function setLines(k: Kit, sub: string, want: Line[]): Promise<Subscription> {
  const s = await k.stripe<Subscription>('GET', `subscriptions/${sub}`)
  if (!paid(s.status)) return record(k, s)
  if (!want.length) return stop(k, sub)
  const parts = (x: Item) => x.price.metadata?.part
  const priced = await Promise.all(want.map(async (w) => ({ ...w, part: (await k.stripe<{ metadata?: { part?: Part } }>('GET', `prices/${w.price}`)).metadata?.part })))
  const items: Params[] = []
  for (const w of priced) {
    // whoever signed up at an earlier price keeps it: only the number changes
    const have = s.items.data.find((x) => parts(x) === w.part && (w.part !== 'package' || x.price.id === w.price))
    if (!have) items.push({ price: w.price, quantity: w.quantity })
    else if ((have.quantity ?? 1) !== w.quantity) items.push({ id: have.id, quantity: w.quantity })
  }
  for (const x of s.items.data) if (!priced.some((w) => w.part === parts(x) && (w.part !== 'package' || w.price === x.price.id))) items.push({ id: x.id, deleted: true })
  if (!items.length) return record(k, s)
  return record(k, await k.stripe<Subscription>('POST', `subscriptions/${sub}`, { items, proration_behavior: 'create_prorations' }))
}

/** Stop charging, now. */
async function stop(k: Kit, sub: string): Promise<Subscription> {
  return record(k, await k.stripe<Subscription>('DELETE', `subscriptions/${sub}`))
}

/** Bring what a firm pays into line with how many engineers it has. */
export async function syncFirm(k: Kit, id: string): Promise<void> {
  const [firm, m] = await Promise.all([firmBy(k, id), membershipOf(k, { firm: id })])
  if (!firm || !m?.stripe_subscription || !paid(m.status)) return
  if (firm.free || !(await headcount(k, id))) await stop(k, m.stripe_subscription)
  else await setLines(k, m.stripe_subscription, await firmLines(k, firm))
}

/** The same for a customer. `leaving`: a package that is coming to an end. */
export async function syncCustomer(k: Kit, id: string, leaving?: string): Promise<void> {
  const [who, m] = await Promise.all([personBy(k, id), membershipOf(k, { customer: id })])
  if (!who || !m?.stripe_subscription || !paid(m.status)) return
  // closed, or left with only the Certiphase section, which nobody pays for
  if (who.status !== 'active' || who.role !== 'customer') return void (await stop(k, m.stripe_subscription))
  const pack = await packageFor(k, who.email, 'active')
  // when a package that took the place of the membership ends, they are not put on another price without being asked
  if (pack && pack.id === leaving && pack.includes_membership) return void (await stop(k, m.stripe_subscription))
  await setLines(k, m.stripe_subscription, await customerLines(k, who, pack?.id === leaving ? undefined : pack))
}

/** Start paying: gives back the address of the card company's own page, so that no card number ever comes near the app. */
export async function begin(k: Kit, who: Person, pack?: Package): Promise<{ url?: string; done?: boolean }> {
  const firm = who.role === 'customer' ? undefined : await firmBy(k, who.firm_id)
  if (firm?.free || (who.free && !pack)) throw new Fail('There is nothing for you to pay.')
  const p = await payerOf(k, who, 'Your membership is paid by whoever set up your company’s account.')
  const { kind, id } = p
  const customer = await customerOf(k, p)
  await shutOpen(k, customer)
  // paid a moment ago, and the message has not reached us yet: it must not be paid twice
  const had = await k.stripe<{ data: Subscription[] }>('GET', 'subscriptions', { customer, status: 'all', limit: 20 })
  const running = had.data.find((s) => paid(s.status))
  if (running) {
    if (!pack) {
      await record(k, running)
      await theirCard(k, (await membershipOf(k, firm ? { firm: id } : { customer: id }))!)
      return { done: true }
    }
    await setLines(k, running.id, await customerLines(k, who, pack))
    return { done: true }
  }
  const { trial_days } = await pricesNow(k)
  const line_items = firm ? await firmLines(k, firm) : await customerLines(k, who, pack)
  const s = await k.stripe<{ url: string }>('POST', 'checkout/sessions', {
    mode: 'subscription',
    customer,
    payment_method_types: ['card'],
    line_items: line_items as unknown as Params[],
    success_url: `${k.home}/?paid=1`,
    cancel_url: `${k.home}/?paid=0`,
    subscription_data: { metadata: { kind, id }, ...(firm && trial_days && !had.data.length ? { trial_period_days: trial_days } : {}) },
  })
  return { url: s.url }
}

/** The card company's page for seeing receipts, and leaving. The card itself is changed from the app: see giveCard. */
export async function portal(k: Kit, who: Person): Promise<{ url: string }> {
  const { m } = await payerOf(k, who)
  if (!m?.stripe_customer) throw new Fail('There is no membership to manage yet.')
  // what can be done there is set here: leaving and receipts, but not changing the number of engineers behind the app's back
  const all = await k.stripe<{ data: { id: string; metadata?: { app?: string } }[] }>('GET', 'billing_portal/configurations', { active: true, limit: 100 })
  const mine =
    all.data.find((x) => x.metadata?.app === 'eproject-receipts') ??
    (await k.stripe<{ id: string }>('POST', 'billing_portal/configurations', {
      metadata: { app: 'eproject-receipts' },
      features: { payment_method_update: { enabled: false }, invoice_history: { enabled: true }, subscription_cancel: { enabled: true, mode: 'at_period_end' } },
    }))
  return k.stripe<{ url: string }>('POST', 'billing_portal/sessions', { customer: m.stripe_customer, configuration: mine.id, return_url: `${k.home}/?back=1` })
}

interface AddOn {
  id: string
  customer_id: string
  title: string
  status: string
  fee_pence: number
}

/** Pay for one request, and send it. */
export async function payRequest(k: Kit, who: Person, id: string): Promise<{ url?: string; done?: boolean }> {
  const r = (await k.db<AddOn[]>(`requests?id=eq.${id}&customer_id=eq.${who.id}&select=*`))[0]
  if (!r) throw new Fail('That request could not be found.', 404)
  if (r.status !== 'draft') return { done: true }
  const m = await membershipOf(k, { customer: who.id })
  if (!who.free && !paid(m?.status)) throw new Fail('Your membership has stopped. Start it again to send a request.')
  if (!r.fee_pence) {
    await requestPaid(k, id)
    return { done: true }
  }
  const customer = await customerOf(k, { kind: 'customer', id: who.id, who, m })
  await shutOpen(k, customer)
  const before = await k.stripe<{ data: { payment_status: string; metadata?: { request?: string } }[] }>('GET', 'checkout/sessions', { customer, status: 'complete', limit: 100 })
  if (before.data.some((s) => s.metadata?.request === id && s.payment_status === 'paid')) {
    await requestPaid(k, id)
    return { done: true }
  }
  const s = await k.stripe<{ url: string }>('POST', 'checkout/sessions', {
    mode: 'payment',
    customer,
    payment_method_types: ['card'],
    line_items: [{ quantity: 1, price_data: { currency: 'gbp', unit_amount: r.fee_pence, product_data: { name: `Add-on request: ${r.title}`.slice(0, 240) } } }],
    metadata: { request: id },
    success_url: `${k.home}/?request=${id}`,
    cancel_url: `${k.home}/?request=${id}`,
  })
  return { url: s.url }
}

export async function requestPaid(k: Kit, id: string, body: object = {}): Promise<void> {
  await k.db(`requests?id=eq.${id}&status=eq.draft`, { method: 'PATCH', body: { status: 'sent', paid_at: new Date().toISOString(), ...body } })
}

// ───────────────────────── their card, and what it was refused for ─────────────────────────

/**
 * They have been on the card company's page, and what was paid there has been put down. See which card they pay by now: whatever the one before it would not pay is asked of
 * it. Gives back why, if it was refused as well.
 */
export async function theirCard(k: Kit, m: Membership): Promise<string | undefined> {
  const card = await seeCard(k, m)
  if (!card.id) return undefined
  let why: string | undefined
  if (m.status === 'past_due' && m.stripe_customer) {
    const left = await k.stripe<{ data: { id: string }[] }>('GET', 'invoices', { customer: m.stripe_customer, status: 'open', limit: 10 })
    for (const x of left.data)
      try {
        await k.stripe('POST', `invoices/${x.id}/pay`)
      } catch (e) {
        if (e instanceof CardRefused) why = e.message
        else console.error(e)
      }
    if (m.stripe_subscription) await refresh(k, m.stripe_subscription)
  }
  const person = m.customer_id ?? (await firmBy(k, m.firm_id))?.owner_id
  const took = person ? await tryAgain(k, person, { firm: m.firm_id, customer: m.customer_id }, card.id) : undefined
  return why ?? took?.why
}
/** They are back from the card company's page. What was done there is looked up, as its own word of it can be a while coming. */
export async function look(k: Kit, who: Person): Promise<{ why?: string }> {
  const p = await payerOf(k, who)
  const mine = () => membershipOf(k, p.firm ? { firm: p.id } : { customer: p.id })
  if (!p.m?.stripe_customer) return {}
  await cardsReady(k)
  const m = await mine()
  if (!m?.stripe_customer) return {}
  const had = await k.stripe<{ data: Subscription[] }>('GET', 'subscriptions', { customer: m.stripe_customer, status: 'all', limit: 20 })
  const s = had.data.find((x) => paid(x.status)) ?? had.data.find((x) => x.id === m.stripe_subscription)
  if (s) await record(k, s)
  await pagesPaid(k, m)
  return { why: await theirCard(k, (await mine())!) }
}
/** They want no card kept. Not while there is something that it pays for. */
export async function removeCard(k: Kit, who: Person): Promise<{ done: true }> {
  const { m, firm, id } = await payerOf(k, who)
  if (!m?.card) return { done: true }
  if (paid(m.status) && !m.ending) throw new Fail('Your membership is paid by this card. Put another in its place, or stop the membership first.')
  const took = await takeDue(k, who.id, { rest: true, press: true })
  if (took.how !== 'nothing' && took.how !== 'paid') throw new Fail('What has been used of the AI has to be paid for first.')
  await dropCard(k, m)
  await k.db(`ai_tabs?${firm ? `firm_id=eq.${id}` : `customer_id=eq.${id}`}`, { method: 'PATCH', body: { agreed_at: null, agreed_by: null } })
  return { done: true }
}

interface Heard {
  type: string
  livemode?: boolean
  data: { object: { id: string; subscription?: string | null; customer?: string | null; metadata?: { request?: string; ai?: string } | null }; previous_attributes?: { customer?: string } }
}
/** A message from the card company. It is only a nudge: what it is about is looked up afresh. */
export async function heard(k: Kit, event: Heard): Promise<void> {
  // one about pretend cards says nothing of real ones, nor the other way about
  if (typeof event.livemode === 'boolean' && event.livemode !== isReal(k)) return
  const o = event.data.object
  const of = async (customer: string | null | undefined) => (customer ? (await k.db<Membership[]>(`memberships?stripe_customer=eq.${encodeURIComponent(customer)}&select=*`))[0] : undefined)
  if (event.type.startsWith('customer.subscription.')) await refresh(k, o.id)
  else if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = await k.stripe<PaidPage & { subscription?: string | null; customer?: string | null; metadata?: { request?: string; ai_credit?: string } | null }>('GET', `checkout/sessions/${o.id}`)
    if (s.subscription) await refresh(k, s.subscription)
    else if (s.metadata?.ai_credit) await pagePaid(k, s)
    else if (isId(s.metadata?.request) && s.payment_status === 'paid') await requestPaid(k, s.metadata.request)
    const m = await of(s.customer)
    if (m) await theirCard(k, m)
  } else if (event.type.startsWith('payment_intent.')) {
    if (o.metadata?.ai) await heardOfPayment(k, o.id)
  } else if (event.type.startsWith('payment_method.')) {
    // nothing is asked of a new card yet: they may be paying with it at this moment
    const m = await of(o.customer ?? event.data.previous_attributes?.customer)
    if (m) await seeCard(k, m)
  }
}

/** The message really is from the card company, and was sent in the last few minutes. */
export async function signed(body: string, header: string | null, secret: string, now = Date.now()): Promise<boolean> {
  const parts = (header ?? '').split(',').map((x) => x.split('=') as [string, string])
  const t = parts.find(([a]) => a === 't')?.[1]
  if (!t || !secret || !(Math.abs(now / 1000 - Number(t)) < 300)) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  for (const [a, sig] of parts) {
    if (a !== 'v1' || !/^[0-9a-f]{64}$/.test(sig)) continue
    const bytes = new Uint8Array(sig.match(/../g)!.map((x) => parseInt(x, 16)))
    if (await crypto.subtle.verify('HMAC', key, bytes, enc.encode(`${t}.${body}`))) return true
  }
  return false
}
