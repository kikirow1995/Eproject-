// The card that somebody pays by. It is given on the card company's own page and is only ever kept there: all that is known of it here is what kind it is, its last four
// numbers and when it runs out. One card pays for everything, the membership and the AI alike. The newest that they have given is the one, and any before it is let go of.
import { type Card, CARD_VERSION, Fail, type Firm, fingerprint, firmBy, type Kit, type Membership, paid, type Person } from './kit.ts'

export const membershipOf = async (k: Kit, who: { firm?: string; customer?: string }) =>
  (await k.db<Membership[]>(`memberships?${who.firm ? `firm_id=eq.${who.firm}` : `customer_id=eq.${who.customer}`}&select=*`))[0] as Membership | undefined

// ───────────────────────── the card company itself ─────────────────────────

const keyOf = (k: Kit) => k.env('STRIPE_SECRET_KEY')?.trim() ?? ''
export const hasKey = (k: Kit): boolean => !!keyOf(k)
/** Whether it is real cards that are taken, going by the key. With the other kind nothing is ever paid: it is for trying it all out. */
export const isReal = (k: Kit): boolean => /^[a-z]+_live_/.test(keyOf(k))

/** What it is asked to send word of. */
const EVENTS = ['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'payment_intent.succeeded', 'payment_intent.payment_failed', 'payment_method.attached', 'payment_method.automatically_updated', 'payment_method.detached']
interface Hook {
  id: string
  secret: string
  url: string
  events: string
}
interface Company {
  live: boolean | null
  hook: Hook | null
  test_hook: Hook | null
}
const companyNow = async (k: Kit) => (await k.db<Company[]>('card_company?select=live,hook,test_hook'))[0] as Company | undefined
/** What its messages may be signed with: the secret that it gave when it was asked to send them, for real cards and for pretend ones, and one that was put in by hand. */
export async function hookSecrets(k: Kit): Promise<string[]> {
  const c = await companyNow(k)
  return [k.env('STRIPE_WEBHOOK_SECRET')?.trim(), c?.hook?.secret, c?.test_hook?.secret].filter((x): x is string => !!x)
}

/** See that it sends word here of what is paid. The secret that its messages are signed with is told only once, as it is asked to. */
async function askForWord(k: Kit): Promise<void> {
  const url = `${k.env('SUPABASE_URL')}/functions/v1/stripe`
  const events = EVENTS.join()
  const name = isReal(k) ? 'hook' : 'test_hook'
  const had = (await companyNow(k))?.[name]
  const put = (hook: Hook) => k.db('card_company?one=is.true', { method: 'PATCH', body: { [name]: hook } })
  const all = await k.stripe<{ data: { id: string; url: string; status?: string; metadata?: { app?: string } }[] }>('GET', 'webhook_endpoints', { limit: 100 })
  const is = had && all.data.find((x) => x.id === had.id)
  if (is) {
    // they stop it themselves after some days of nothing answering here
    if (had.url === url && had.events === events && is.status !== 'disabled') return
    await k.stripe('POST', `webhook_endpoints/${had.id}`, { url, enabled_events: EVENTS, disabled: false })
    return void (await put({ ...had, url, events }))
  }
  // one that was asked for here before, and whose secret has been lost since, is of no use
  for (const x of all.data) if (x.url === url && x.metadata?.app === 'eproject') await k.stripe('DELETE', `webhook_endpoints/${x.id}`)
  const made = await k.stripe<{ id: string; secret: string }>(
    'POST',
    'webhook_endpoints',
    { url, enabled_events: EVENTS, api_version: CARD_VERSION, description: 'EProject', metadata: { app: 'eproject' } },
    // two people paying in the same moment ask for it twice, and are given the same one
    `hook_${(await fingerprint([url, events, ...all.data.map((x) => x.id)].join())).slice(0, 40)}`,
  )
  await put({ id: made.id, secret: made.secret, url, events })
}

let ready = ''
/** Before anything is asked of it: whether it is real money now is put down, and it is asked to send word of what is paid. Once for each time that this starts up. */
export async function cardsReady(k: Kit): Promise<void> {
  const key = keyOf(k)
  if (!key) throw new Fail('Card payments have not been set up yet.', 503)
  if (ready === key) return
  await k.db('rpc/card_mode', { method: 'POST', body: { is_real: isReal(k) } })
  try {
    await askForWord(k)
    ready = key
  } catch (e) {
    // it can be done without: what has been paid for is looked up as they come back to the app. It is tried again the next time, unless the key is not allowed to
    console.error(e)
    if ([401, 403].includes((e as { http?: number }).http ?? 0)) ready = key
  }
}

interface Account {
  charges_enabled?: boolean
  payouts_enabled?: boolean
}
/** How it stands, for the creator: whether there is a key, whether it is good, whether the money is real, and whether the account can take any. */
export async function cardsState(k: Kit, who: Person) {
  if (who.role !== 'creator') throw new Fail('Only the creator can see that.', 403)
  if (!keyOf(k)) return { state: 'none' as const }
  let it: Account | undefined
  try {
    it = await k.stripe<Account>('GET', 'account')
  } catch (e) {
    const { http } = e as { http?: number }
    if (http === 401) return { state: 'wrong' as const }
    // a key that is not allowed to look at the account itself can be good for everything else
    if (http !== 403) throw e
  }
  await cardsReady(k)
  return { state: isReal(k) ? ('real' as const) : ('pretend' as const), takes: it?.charges_enabled ?? true, pays: it?.payouts_enabled ?? true, told: !!(await companyNow(k))?.[isReal(k) ? 'hook' : 'test_hook'] }
}

// ───────────────────────── whoever pays ─────────────────────────

export interface Payer {
  kind: 'firm' | 'customer'
  id: string
  firm?: Firm
  m?: Membership
  /** Who it is that says so: whoever set the company up, or the customer. */
  who: Person
}
/** What somebody pays as: their company, where they are the one who set it up, or themselves. */
export async function payerOf(k: Kit, who: Person, no = 'Only whoever set up your company’s account can do that.'): Promise<Payer> {
  if (who.role === 'creator' || who.role === 'employee') throw new Fail('There is nothing for you to pay.')
  const firm = who.role === 'customer' ? undefined : await firmBy(k, who.firm_id)
  if (firm && firm.owner_id !== who.id) throw new Fail(no)
  const kind = firm ? ('firm' as const) : ('customer' as const)
  const id = firm ? firm.id : who.id
  return { kind, id, firm, who, m: await membershipOf(k, firm ? { firm: id } : { customer: id }) }
}
/** What they go by at the card company, made the first time. */
export async function customerOf(k: Kit, p: Payer): Promise<string> {
  await cardsReady(k)
  // what it goes by is not the same with pretend cards as with real ones, so it is looked at again once that is known
  p.m = await membershipOf(k, p.firm ? { firm: p.id } : { customer: p.id })
  if (p.m?.stripe_customer) return p.m.stripe_customer
  // pressed twice, it is made once
  const c = await k.stripe<{ id: string }>('POST', 'customers', { email: p.who.email, name: p.who.name || undefined, metadata: { kind: p.kind, id: p.id } }, `payer_${p.id}_${isReal(k)}_${Math.floor(Date.now() / 600000)}`)
  if (p.m) await k.db(`memberships?id=eq.${p.m.id}&stripe_customer=is.null`, { method: 'PATCH', body: { stripe_customer: c.id } })
  else
    await k.db('memberships', { method: 'POST', body: { [p.firm ? 'firm_id' : 'customer_id']: p.id, stripe_customer: c.id } }).catch((e: unknown) => {
      // another device of theirs got there first
      if (!/23505/.test(String(e))) throw e
    })
  p.m = await membershipOf(k, p.firm ? { firm: p.id } : { customer: p.id })
  return p.m!.stripe_customer!
}

/** A page to pay on that was opened and left is shut before another is made, so that nothing can be paid for twice. */
export async function shutOpen(k: Kit, customer: string): Promise<void> {
  const left = await k.stripe<{ data: { id: string }[] }>('GET', 'checkout/sessions', { customer, status: 'open', limit: 100 })
  // one that has been paid on in the last second cannot be shut, and is found by whoever called this
  await Promise.all(left.data.map((s) => k.stripe('POST', `checkout/sessions/${s.id}/expire`).catch(() => undefined)))
}

// ───────────────────────── their card ─────────────────────────

interface Method {
  id: string
  created: number
  card?: { brand: string; last4: string; exp_month: number; exp_year: number }
}
const same = (a: Card | null | undefined, b: Card | null) => JSON.stringify([a?.brand, a?.last4, a?.month, a?.year]) === JSON.stringify([b?.brand, b?.last4, b?.month, b?.year])

/** See which card they pay by now, and put down what can be known of it. Whatever was being paid by another is paid by this one from now on. Gives back what it goes by. */
export async function seeCard(k: Kit, m: Membership): Promise<{ id?: string }> {
  const put = (card: Card | null, more = {}) => k.db(`memberships?id=eq.${m.id}`, { method: 'PATCH', body: { card, ...more } })
  if (!m.stripe_customer) return {}
  const c = await k.stripe<{ deleted?: boolean; invoice_settings?: { default_payment_method?: string | null } }>('GET', `customers/${m.stripe_customer}`)
  if (c.deleted) {
    // taken away by hand at the card company: they start again there
    await put(null, { stripe_customer: null })
    return {}
  }
  const all = await k.stripe<{ data: Method[] }>('GET', 'payment_methods', { customer: m.stripe_customer, type: 'card', limit: 100 })
  const [now, ...before] = [...all.data].sort((a, b) => b.created - a.created)
  if (now) {
    if (c.invoice_settings?.default_payment_method !== now.id) await k.stripe('POST', `customers/${m.stripe_customer}`, { invoice_settings: { default_payment_method: now.id } })
    if (m.stripe_subscription && paid(m.status)) {
      const s = await k.stripe<{ status: string; default_payment_method?: string | null }>('GET', `subscriptions/${m.stripe_subscription}`)
      if (paid(s.status) && s.default_payment_method && s.default_payment_method !== now.id) await k.stripe('POST', `subscriptions/${m.stripe_subscription}`, { default_payment_method: now.id })
    }
    for (const x of before) await k.stripe('POST', `payment_methods/${x.id}/detach`).catch((e) => console.error(e))
  }
  const card = now?.card ? { brand: now.card.brand, last4: now.card.last4, month: now.card.exp_month, year: now.card.exp_year } : null
  if (!same(m.card, card)) await put(card)
  m.card = card
  return { id: now?.id }
}
/** A page of the card company's to give a card on: the first, or one in place of the one there is. Nothing is taken by giving it. */
export async function giveCard(k: Kit, p: Payer, say?: string): Promise<{ url: string }> {
  const customer = await customerOf(k, p)
  await shutOpen(k, customer)
  return k.stripe<{ url: string }>('POST', 'checkout/sessions', {
    mode: 'setup',
    customer,
    payment_method_types: ['card'],
    ...(say ? { custom_text: { submit: { message: say } } } : {}),
    success_url: `${k.home}/?card=1`,
    cancel_url: `${k.home}/?card=0`,
  })
}

/** Let go of their card. Whoever asks for this has seen to it that nothing is being paid for by it any more. */
export async function dropCard(k: Kit, m: Membership): Promise<void> {
  if (!m.stripe_customer) return
  const all = await k.stripe<{ data: Method[] }>('GET', 'payment_methods', { customer: m.stripe_customer, type: 'card', limit: 100 })
  for (const x of all.data) await k.stripe('POST', `payment_methods/${x.id}/detach`)
  await k.db(`memberships?id=eq.${m.id}`, { method: 'PATCH', body: { card: null } })
}
