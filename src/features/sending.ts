// A quote or an invoice gone to, or being sent, from wherever it is on a list. What else is done with one (papers.ts) has all of a job
// to go by, and is fetched with the pages that do it.

import { create } from 'zustand'
import type { PaperKind } from '../model/paperrows'
import type { ID } from '../model/types'
import { openAt } from './jobs'

export interface PaperAt {
  job: ID
  paper: ID
  kind: PaperKind
  /** They have had it: this is to ask for an answer, or for the money. */
  again?: boolean
}

/** Go to where it is written, with a way straight back to here. */
export const openPaper = (at: PaperAt): Promise<boolean> => openAt(at.job, { tab: 'more', moreView: 'prices', pricePage: at.kind, paperId: at.paper })

/** The one being sent: its sheet opens over whatever is on the screen. */
export const useSending = create<{ at?: PaperAt }>(() => ({}))
export const sendPaper = (at: PaperAt): void => useSending.setState({ at })
export const doneSending = (): void => useSending.setState({ at: undefined })
