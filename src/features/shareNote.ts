// Sharing one note, or one job explained step by step: which of them it is, for the sheet that asks who it is to go to.

import { create } from 'zustand'
import type { What } from '../model/shown'

export const useShareNote = create<{ what?: What }>(() => ({}))
export const shareIt = (what: What): void => useShareNote.setState({ what })
export const doneSharing = (): void => useShareNote.setState({ what: undefined })
