// The cards that somebody made up can pay with. There are no numbers to them but the last four, which is all that the app ever has of a real one.

import type { PayCard } from '../account/state'

const year = new Date().getFullYear()
export const CARDS = {
  pays: { brand: 'visa', last4: '4242', month: 11, year: year + 3 },
  another: { brand: 'mastercard', last4: '4444', month: 6, year: year + 2 },
  /** It is taken, and refused whenever anything is asked of it: the card company has one that does just that, to try things out with. */
  refused: { brand: 'visa', last4: '0341', month: 2, year: year + 4 },
} as const satisfies Record<string, PayCard>
