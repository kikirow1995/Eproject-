// The week, the month, the quarter or the year that a bonus is for.

import type { Day, Span } from './types'
import { addDays, addMonths, brief, dateOf, firstOf, full, lastOf, monday, month, today } from './when'

export interface Period {
  from: Day
  to: Day
  name: string
}
export function periodOf(span: Span, day: Day): Period {
  if (span === 'week') {
    const from = monday(day)
    // with the year where it is another one, as there may be two years of them to look back through
    return { from, to: addDays(from, 6), name: `Week commencing ${from.slice(0, 4) === today().slice(0, 4) ? brief(from) : full(from)}` }
  }
  if (span === 'month') return { from: firstOf(day), to: lastOf(day), name: month(day) }
  const y = day.slice(0, 4)
  if (span === 'year') return { from: `${y}-01-01`, to: `${y}-12-31`, name: y }
  const q = Math.floor(dateOf(day).getMonth() / 3)
  const from = `${y}-${String(q * 3 + 1).padStart(2, '0')}-01`
  return { from, to: lastOf(addMonths(from, 2)), name: `${['January to March', 'April to June', 'July to September', 'October to December'][q]} ${y}` }
}
/** The one before, or after. */
export const nextPeriod = (span: Span, p: Period, n: 1 | -1): Period => periodOf(span, n === 1 ? addDays(p.to, 1) : addDays(p.from, -1))
