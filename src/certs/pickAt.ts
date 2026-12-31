// Where somebody has got to in the choice of a form (PickForm.tsx). It is kept by the window that the choice is in, so that
// going back to it from the next step is going back to there: the page, the words that were typed, and how far down it was.

import { useState } from 'react'
import { useScreen } from '../ui/kit'
import type { PageId } from './picking'

export interface Looking {
  q: string
  page?: PageId | 'which'
}

/** Room for the kinds of work to stand down the side of what is in them. */
export const WIDE = '(min-width: 761px) and (min-height: 521px)'

/** What Escape and the Back of a phone do before they put the window away: what was typed goes, and then the page it is on. Undefined where there is nowhere to go back to. */
export function usePageBack(at: Looking, go: (to: Looking) => void): (() => void) | undefined {
  const wide = useScreen(WIDE)
  return at.q ? () => go({ ...at, q: '' }) : at.page && !wide ? () => go({ q: '' }) : undefined
}

/** How far down the page that was looked at last was. Any other one starts at its top. */
export interface Down {
  of: (page: string) => number
  keep: (page: string, y: number) => void
}
function newDown(): Down {
  let was = { page: '', y: 0 }
  return { of: (page) => (was.page === page ? was.y : 0), keep: (page, y) => void (was = { page, y }) }
}
export const useDown = (): Down => useState(newDown)[0]
