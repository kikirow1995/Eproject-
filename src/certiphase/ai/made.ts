// What something was done to, as one word: it goes along with what was done, and comes back as the page that shows it, for the button
// under the answer. Only letters, figures and dashes go with it, so the page, its tab, whose it is and the day are written one after another.

import type { Day, ID } from '../model/types'
import type { Page, Place } from '../ui/nav'

const IDS = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const MADE = new RegExp(`^cp-([a-z]+)(?:_([a-z]+))?(?:-(${IDS}))?(?:-(\\d{4})-?(\\d\\d)-?(\\d\\d))?$`, 'i')
export const shows = (page: Page, { id, tab, day }: { id?: ID | null; tab?: string; day?: Day } = {}): string => `cp-${page}${tab ? `_${tab}` : ''}${id ? `-${id}` : ''}${day ? `-${day.replace(/-/g, '')}` : ''}`
/** Where it was done. Nothing, for anything else. */
export function placeIn(made: string | undefined): Place | undefined {
  const m = MADE.exec(made ?? '')
  if (!m) return undefined
  const [, page, tab, id, y, mo, d] = m
  return { page: page.toLowerCase() as Page, ...(tab ? { tab } : {}), ...(id ? { id } : {}), ...(y ? { day: `${y}-${mo}-${d}` } : {}) }
}
