// What is used of the AI goes on a tab, and £10 is taken from the card each time that £10 has been used. Nothing is taken without their having said yes to that, and
// nothing is ever taken twice: each time has a number of its own in the database before the card company is asked for it, and they know it by that number as well.
import { type Payer, cardsReady, customerOf, giveCard, hasKey, isReal, membershipOf, payerOf, seeCard, shutOpen } from './cards.ts'
import { CardRefused, Fail, firmBy, isId, type Kit, type Membership, type Params, type Person, personBy } from './kit.ts'

/** What came of taking what is due. `waiting`: it has been asked for, and what came of it is not known yet. */
export interface Took {
  how: 'nothing' | 'paid' | 'refused' | 'bank' | 'waiting'
  pence?: number
  /** What the card company said of it, where it would not go through. */
  why?: string
  /** What it goes by here. */
  id?: string
}
interface Due {
  id: string
  pence: number
  firm: string | null
  customer: string | null
  again?: boolean
}
interface Payment {
  id: string
  status: string
  amount?: number
  metadata?: { ai?: string } | null
  latest_charge?: { balance_transaction?: { fee?: number } | string | null } | string | null
  last_payment_error?: { message?: string; code?: string; decline_code?: string } | null
}
const SEEN: Params = { expand: ['latest_charge.balance_transaction'] }
/** What the card company kept of it, in pence, once they say. */
const keptOf = (x: Payment): number | null => {
  const b = typeof x.latest_charge === 'object' ? x.latest_charge?.balance_transaction : null
  return b && typeof b === 'object' && typeof b.fee === 'number' ? b.fee : null
}
const NO_CARD = 'There is no card to take it from.'

/** Put down what came of it, going by what they have of it. */
async function putDown(k: Kit, id: string, x: Payment, card?: string): Promise<Took['how']> {
  const how = x.status === 'succeeded' ? 'paid' : x.status === 'processing' ? 'waiting' : [x.last_payment_error?.code, x.last_payment_error?.decline_code].includes('authentication_required') ? 'bank' : 'refused'
  if (how !== 'waiting') await k.db('rpc/ai_taken', { method: 'POST', body: { payment: id, now_is: how, its: x.id, kept: keptOf(x), say: how === 'paid' ? '' : (x.last_payment_error?.message ?? ''), asked: card ?? null } })
  return how
}

/**
 * Take what is due for the AI from whoever pays for this person, if there is anything: £10 for each £10 that has been used. `rest`: all of what is owed, as their
 * membership stops, or because they have pressed for it. `press`: they have pressed for it themselves, so it is tried again after it was refused.
 */
export async function takeDue(k: Kit, person: string, o: { rest?: boolean; press?: boolean } = {}): Promise<Took> {
  if (!hasKey(k)) return { how: 'nothing' }
  const due = await k.db<Due | null>('rpc/ai_take', { method: 'POST', body: { person, is_real: isReal(k), rest: !!o.rest, press: !!o.press } })
  if (!due) return { how: 'nothing' }
  const { id, pence } = due
  const no = async (how: 'refused' | 'bank', why: string, its?: string, asked?: string): Promise<Took> => {
    await k.db('rpc/ai_taken', { method: 'POST', body: { payment: id, now_is: how, its: its ?? null, kept: null, say: why, asked: asked ?? null } })
    return { how, pence, why, id }
  }
  await cardsReady(k)
  const m = await membershipOf(k, due.firm ? { firm: due.firm } : { customer: due.customer! })
  if (!m?.stripe_customer) return no('refused', NO_CARD)
  if (due.again) {
    // it was asked for before, and nothing was heard of it: they may have it all the same
    const all = await k.stripe<{ data: Payment[] }>('GET', 'payment_intents', { customer: m.stripe_customer, limit: 50 })
    const was = all.data.find((x) => x.metadata?.ai === id)
    if (was) {
      const x = await k.stripe<Payment>('GET', `payment_intents/${was.id}`, SEEN)
      return { how: await putDown(k, id, x), pence, why: x.last_payment_error?.message, id }
    }
  }
  const card = await seeCard(k, m)
  if (!card.id) return no('refused', NO_CARD)
  const payer = due.firm ? await personBy(k, (await firmBy(k, due.firm))?.owner_id ?? '') : await personBy(k, due.customer!)
  try {
    const x = await k.stripe<Payment>(
      'POST',
      'payment_intents',
      {
        amount: pence,
        currency: 'gbp',
        customer: m.stripe_customer,
        payment_method: card.id,
        payment_method_types: ['card'],
        // they are not at the card company's page, and have said yes to this beforehand
        off_session: true,
        confirm: true,
        // so that what was kept of it is known straight away
        capture_method: 'automatic',
        description: 'EProject: the AI, for what has been used',
        metadata: { ai: id },
        receipt_email: payer?.email,
        ...SEEN,
      },
      `ai_${id}`,
    )
    return { how: await putDown(k, id, x, card.id), pence, why: x.last_payment_error?.message, id }
  } catch (e) {
    if (e instanceof CardRefused) {
      // nobody is to pay it later by another way: whatever is paid then is a new one
      if (e.payment) await k.stripe('POST', `payment_intents/${e.payment}/cancel`).catch((x) => console.error(x))
      return no(e.bank ? 'bank' : 'refused', e.message, e.payment, card.id)
    }
    const { http } = e as { http?: number }
    console.error(e)
    // they would not have it as it was asked for, and would not the next time either. Anything else may have got there: it is looked for again in a minute
    if (http && http >= 400 && http < 500 && http !== 409 && http !== 429) return no('refused', 'The card company would not take it just now.', undefined, card.id)
    return { how: 'waiting', pence, id }
  }
}

/** They pay by another card than the one that would not: what that one would not pay is asked of this one. */
export async function tryAgain(k: Kit, person: string, whose: { firm?: string | null; customer?: string | null }, card: string | undefined): Promise<Took | undefined> {
  const [last] = await k.db<{ status: string; card: string | null }[]>(`ai_payments?${whose.firm ? `firm_id=eq.${whose.firm}` : `customer_id=eq.${whose.customer}`}&select=status,card&order=asked_at.desc&limit=1`)
  return card && (last?.status === 'refused' || last?.status === 'bank') && last.card !== card ? takeDue(k, person, { press: true }) : undefined
}

/** The card company sends word of a payment that was asked for here. */
export async function heardOfPayment(k: Kit, its: string): Promise<void> {
  const x = await k.stripe<Payment>('GET', `payment_intents/${its}`, SEEN)
  const id = x.metadata?.ai
  if (!isId(id) || !['succeeded', 'requires_payment_method'].includes(x.status)) return
  await putDown(k, id, x)
}

// ───────────────────────── on the card company's page ─────────────────────────

export interface PaidPage {
  id: string
  payment_status: string
  payment_intent?: string | null
  metadata?: { ai_credit?: string; whose?: string; by?: string; pence?: string } | null
}
/** What was paid for the AI on the card company's own page goes in, once however often it is heard of. */
export async function pagePaid(k: Kit, s: PaidPage): Promise<void> {
  const { ai_credit: id, whose, by, pence } = s.metadata ?? {}
  const n = Number(pence)
  if (s.payment_status !== 'paid' || !isId(id) || (whose !== 'firm' && whose !== 'customer') || !Number.isInteger(n) || n <= 0) return
  const x = s.payment_intent ? await k.stripe<Payment>('GET', `payment_intents/${s.payment_intent}`, SEEN) : undefined
  await k.db('rpc/ai_bought', { method: 'POST', body: { firm: whose === 'firm' ? id : null, customer: whose === 'customer' ? id : null, pence: n, its: x?.id ?? s.id, who: isId(by) ? by : null, kept: x ? keptOf(x) : null, is_real: isReal(k) } })
}
/** A page to pay so much on for the AI. The card that they pay with there is the one that is used from then on. */
async function payPage(k: Kit, p: Payer, pence: number): Promise<{ url: string }> {
  const customer = await customerOf(k, p)
  await shutOpen(k, customer)
  return k.stripe<{ url: string }>('POST', 'checkout/sessions', {
    mode: 'payment',
    customer,
    payment_method_types: ['card'],
    line_items: [{ quantity: 1, price_data: { currency: 'gbp', unit_amount: pence, product_data: { name: 'EProject: the AI' } } }],
    payment_intent_data: { setup_future_usage: 'off_session', capture_method: 'automatic', description: 'EProject: the AI', receipt_email: p.who.email },
    metadata: { ai_credit: p.id, whose: p.kind, by: p.who.id, pence: String(pence) },
    success_url: `${k.home}/?ai=1`,
    cancel_url: `${k.home}/?ai=0`,
  })
}

/** They press to pay what they owe: from their card, or where that will not do, on the card company's page with any other. */
export async function payOwed(k: Kit, who: Person): Promise<{ url?: string; done?: boolean; pence?: number; why?: string }> {
  const p = await payerOf(k, who, 'Whoever set up your company’s account pays for the AI.')
  const took = await takeDue(k, who.id, { rest: true, press: true })
  if (took.how === 'paid') return { done: true, pence: took.pence }
  if (took.how === 'waiting') throw new Fail('The card company has not answered yet. Look again in a minute.', 503)
  const owed = await k.db<number | null>('rpc/ai_owed', { method: 'POST', body: { person: who.id } })
  // under £1 the card company would keep nearly all of it, so it stays on the tab
  if ((owed ?? 0) < 100) return { done: true }
  return { ...(await payPage(k, p, owed!)), why: took.why }
}

const TERMS = '£10 is taken from this card each time £10 of the AI has been used, and whatever is left when your membership stops. You can change the most that can be used in a week, or stop it, on your Account page.'
/** They say yes to £10 being taken each time that £10 has been used. Where there is no card yet, the page to give one on. */
export async function sayYes(k: Kit, who: Person): Promise<{ url?: string; done?: boolean }> {
  const p = await payerOf(k, who, 'Whoever set up your company’s account pays for the AI.')
  if (!(await k.db<boolean>('rpc/ai_agree', { method: 'POST', body: { person: who.id, yes: true } }))) throw new Fail('There is nothing for you to pay for the AI.')
  return p.m?.card ? { done: true } : giveCard(k, p, TERMS)
}
/** Nothing more is to be taken by itself. What has been used up to now is paid for first. */
export async function sayNo(k: Kit, who: Person): Promise<{ done: true }> {
  await payerOf(k, who, 'Whoever set up your company’s account pays for the AI.')
  const took = await takeDue(k, who.id, { rest: true, press: true })
  if (took.how !== 'nothing' && took.how !== 'paid') throw new Fail('What has been used up to now has to be paid for first.')
  await k.db('rpc/ai_agree', { method: 'POST', body: { person: who.id, yes: false } })
  return { done: true }
}

/** The least and the most that can be put in beforehand, in pounds. */
const [LEAST_IN, MOST_IN] = [5, 200]
/** Put credit in for the AI beforehand, as could be done before there was a tab. With no amount it only sees to what has been paid for already. */
export async function buyCredit(k: Kit, who: Person, pounds: unknown): Promise<{ url?: string; done?: boolean }> {
  const p = await payerOf(k, who, 'Whoever set up your company’s account puts in the credit for the AI.')
  if (pounds === undefined) {
    await pagesPaid(k, p.m)
    return { done: true }
  }
  const n = Number(pounds)
  if (!Number.isInteger(n) || n < LEAST_IN || n > MOST_IN) throw new Fail(`Put in between £${LEAST_IN} and £${MOST_IN}, in whole pounds.`)
  return payPage(k, p, n * 100)
}
/** Whatever they have paid for the AI on the card company's page in the last few days that has not been heard of yet. */
export async function pagesPaid(k: Kit, m: Membership | undefined): Promise<void> {
  if (!m?.stripe_customer) return
  const before = await k.stripe<{ data: PaidPage[] }>('GET', 'checkout/sessions', { customer: m.stripe_customer, status: 'complete', created: { gte: Math.floor(Date.now() / 1000) - 7 * 86400 }, limit: 100 })
  for (const s of before.data) if (s.metadata?.ai_credit) await pagePaid(k, s)
}

/** Their membership has stopped, and the AI with it: what is left on the tab is taken, and nothing more is from then on. */
export async function closeTab(k: Kit, who: { firm?: string; customer?: string }): Promise<void> {
  const person = who.customer ?? (await firmBy(k, who.firm ?? null))?.owner_id
  if (!person) return
  // let in free, they go on with the AI and go on paying for it
  const { may } = await k.db<{ may: boolean }>('rpc/ai_allowed', { method: 'POST', body: { person } })
  if (may) return
  await takeDue(k, person, { rest: true })
  await k.db(`ai_tabs?${who.firm ? `firm_id=eq.${who.firm}` : `customer_id=eq.${who.customer}`}`, { method: 'PATCH', body: { agreed_at: null, agreed_by: null } })
}
