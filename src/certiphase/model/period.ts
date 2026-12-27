// The week, the month, the quarter or the year that a bonus is for.

import type { Day, Span } from './types'
import { addDays, addMonths, brief, dateOf, firstOf, lastOf, monday, month } from './when'

export interface Period {
  from: Day
  to: Day
  name: string
}
export function periodOf(span: Span, day: Day): Period {
  if (span === 'week') return { from: monday(day), to: addDays(monday(day), 6), name: `Week commencing ${brief(monday(day))}` }
  if (span === 'month') return { from: firstOf(day), to: lastOf(day), name: month(day) }
  const y = day.slice(0, 4)
  if (span === 'year') return { from: `${y}-01-01`, to: `${y}-12-31`, name: y }
  const q = Math.floor(dateOf(day).getMonth() / 3)
  const from = `${y}-${String(q * 3 + 1).padStart(2, '0')}-01`
  return { from, to: lastOf(addMonths(from, 2)), name: `${['January to March', 'April to June', 'July to September', 'October to December'][q]} ${y}` }
}
/** The one before, or after. */
export const nextPeriod = (span: Span, p: Period, n: 1 | -1): Period => periodOf(span, n === 1 ? addDays(p.to, 1) : addDays(p.from, -1))
