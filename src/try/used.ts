// What everybody made up has used of the AI before this: a little on most days, and more when something was built. So there is something to see of it, for whoever runs
// the app and for those who pay. Each that pays for their own is a penny or two short of £10, so that the next thing that is asked is what it is taken for.

import type { ID } from '../model/types'
import type { Row, Tables } from '../tour/server'

/** What a US cent of it is charged at, in pence: at what a dollar costs, with the creator's fifth on top and what the card company keep. */
const PRICE = (0.8 * 1.2) / (1 - 0.035)
const MIN = 1 / 1440
const at = (days: number): string => new Date(Date.now() - days * 864e5).toISOString()
const pence = (n: number): number => Math.round(n * 10000) / 10000

interface Use {
  /** So many days ago. */
  ago: number
  cents: number
  by: ID
}
/** One person's, in US cents, one after another from today back: every so many days, for so many days. Nobody works at the weekend but today. */
const usesOf = (by: ID, cents: number[], every: number, days: number): Use[] =>
  Array.from({ length: Math.floor(days / every) }, (_, i) => ({ ago: i * every + MIN * (i ? 97 : 2), cents: cents[i % cents.length], by })).filter((x, i) => !i || ![0, 6].includes(new Date(Date.now() - x.ago * 864e5).getDay()))

const line = (t: Tables, x: Row): void => void t.ai_credit.push({ id: t.ai_credit.length + 1, firm_id: null, customer_id: null, said: '', chat_id: null, board_id: null, cents: 0, by_id: null, ...x })
type Whose = { firm_id: ID } | { customer_id: ID }

/** What the creator pays for. */
function onTheHouse(t: Tables, whose: Whose, uses: Use[]): void {
  for (const x of uses.sort((a, b) => b.ago - a.ago)) line(t, { ...whose, at: at(x.ago), what: 'used', pence: 0, cents: x.cents, by_id: x.by })
}
/** What somebody pays for themselves: £10 was taken each time that they owed it. They used a little more as they began, as much as leaves them just short of the next. */
function onTheirTab(t: Tables, whose: Whose, uses: Use[], who: ID, week: number, card: string): void {
  const SHORT = 998
  const FIRST = 6
  const all = uses.sort((a, b) => b.ago - a.ago)
  const total = all.reduce((n, x) => n + pence(x.cents * PRICE), 0)
  const more = (((SHORT - total) % 1000) + 1000) % 1000
  for (const x of all.slice(0, FIRST)) x.cents += more / PRICE / FIRST
  let left = 0
  t.ai_tabs.push({ id: `made-tab-${t.ai_tabs.length + 1}`, firm_id: null, customer_id: null, ...whose, agreed_at: at(all[0].ago + 1), agreed_by: who, week_pence: week })
  for (const x of all) {
    const cost = pence(x.cents * PRICE)
    line(t, { ...whose, at: at(x.ago), what: 'used', pence: -cost, cents: x.cents, by_id: x.by })
    left -= cost
    if (left > -1000) continue
    const paid = at(x.ago - MIN)
    t.ai_payments.push({ id: `made-payment-${t.ai_payments.length + 1}`, firm_id: null, customer_id: null, ...whose, pence: 1000, status: 'paid', why: '', fee: 35, card, asked_at: paid, ended_at: paid })
    line(t, { ...whose, at: paid, what: 'bought', pence: 1000, by_id: x.by })
    left += 1000
  }
}

/** `boss` and `trade` are in the creator's own company, `owner` and `staff` in one that pays, and `customer` has had it switched on by name. */
export function usedBefore(t: Tables, who: Record<'boss' | 'trade' | 'owner' | 'staff' | 'customer', Row>): void {
  const { boss, trade, owner, staff, customer } = who
  onTheHouse(t, { firm_id: boss.firm_id }, [...usesOf(boss.id, [34, 120, 52, 21, 168, 76, 15], 2, 82), ...usesOf(trade.id, [12, 38, 95, 22], 3, 70)])
  onTheirTab(t, { firm_id: owner.firm_id }, [...usesOf(owner.id, [28, 64, 140, 18, 92, 45, 110], 2, 80), ...usesOf(staff.id, [9, 31, 58, 16], 3, 66)], owner.id, 2000, '4242')
  onTheirTab(t, { customer_id: customer.id }, usesOf(customer.id, [42, 130, 75, 160, 24], 3, 76), customer.id, 1000, '0341')
}
