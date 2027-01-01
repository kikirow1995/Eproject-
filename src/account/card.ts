// What is said of a card that somebody pays by. The card itself is with the card company.

import type { PayCard } from './state'

const BRANDS: Record<string, string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', diners: 'Diners Club', discover: 'Discover', jcb: 'JCB', unionpay: 'UnionPay' }
/** What somebody calls their card: Visa ending 4242. */
export const cardName = (c: PayCard): string => `${BRANDS[c.brand] ?? 'Card'} ending ${c.last4}`
/** The last day it can be used on, as is printed on it. */
export const cardEnds = (c: PayCard): string => `${String(c.month).padStart(2, '0')}/${String(c.year % 100).padStart(2, '0')}`
/** How many months it has left, counting this one. Nought: it has run out. */
export const cardLeft = (c: PayCard, now = new Date()): number => Math.max(0, (c.year - now.getFullYear()) * 12 + c.month - now.getMonth())
