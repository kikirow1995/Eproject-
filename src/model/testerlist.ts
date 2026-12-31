// The testers on the company's own list of equipment, for a certificate or a round of PAT to name. Only the list is here, as the
// account puts it there before any certificate has been opened: what is made of it is in src/certs/listed.ts.

import { create } from 'zustand'
import { isAside } from './store'

export interface Listed {
  name: string
  /** Its serial number. */
  ident: string
  /** The day its calibration is due, where that has been put in. */
  until?: string
}

/** That list, for whoever has the company's jobs here: what they carry themselves comes first. Nobody else has one. */
export const useListed = create<{ list: Listed[] }>(() => ({ list: [] }))
/** None of them in a demo: nothing real is in one. */
export const listed = (): Listed[] => (isAside() ? [] : useListed.getState().list)
