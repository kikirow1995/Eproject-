// Where whoever is walking has got to, and what is under the cross in front of them. It changes at every step, so it is
// kept here and not in the view: only what shows it is drawn again.

import { create } from 'zustand'
import type { Selection } from '../model/types'
import type { Pose } from './viewer'

export const useWalking = create<{ pose: Pose | null; look: Selection }>(() => ({ pose: null, look: null }))
