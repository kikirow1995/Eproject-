// The chat with the AI on the Certiphase side, as the pages there need to know of it: whether it is there for whoever is signed in,
// whether it is up, and what is going on in it. It is the same sort of thing as EProject's (../state.ts), and there is one of each:
// both can be at work at once, and neither knows what was said in the other. What does the work is in chat.ts.

import { create } from 'zustand'
import { type Effort, USUAL } from '../../../supabase/functions/_shared/models'
import { type Standing, useAccount } from '../../account/state'
import { isAside, useStore } from '../../model/store'
import { keep, kept } from '../../platform/kept'
import { useTry } from '../../try/state'
import type { AiState, Can } from '../state'

const pick = kept<{ model: string; effort: Effort }>('cp-ai-pick') ?? USUAL
export const useTeamAi = create<AiState>(() => ({ title: '', said: [], draft: { words: '', pics: [] }, ...pick }))

const KEEP = (): string => `cp-ai:${useAccount.getState().me?.id ?? ''}`
export function setTeamCan(can: Can): void {
  useTeamAi.setState({ can })
  // what is so for somebody made up is not so once they are gone
  if (!isAside()) keep(KEEP(), { on: can.on, may: can.may, side: can.side })
}

/**
 * Whether there is a way to it on the pages there, as far as is known. The creator has one before it has been set up, to be told how to.
 * Whoever has turned it off for themselves in EProject has it off here too. `trying`: there is one that is made up, for those who are.
 */
const asked = (me: Standing | undefined, off: boolean, can: Can | undefined, trying: boolean): boolean => {
  if (!me || (me.madeUp && !trying) || off) return false
  // switched off for them since it was last asked what they can have
  if (me.role !== 'creator' && me.ai && !me.ai.certiphase) return false
  const last = can ?? kept<Can>(`cp-ai:${me.id}`)
  // a server from before there was one here has nobody to answer, whatever it says of the other
  if (last?.side !== 'certiphase') return false
  return me.role === 'creator' || (!!last.on && !!last.may)
}
export const canAskTeam = (): boolean => asked(useAccount.getState().me, !!useStore.getState().settings.noAi, useTeamAi.getState().can, !!useTry.getState().on)

/** Bring it up, or put it away again. */
export const openTeamAi = (): void => useTeamAi.setState({ up: 'open', news: false })
export const closeTeamAi = (): void => useTeamAi.setState({ up: undefined })
/** Down to a line of it, where there is not the room for it and for the page. */
export const stripTeamAi = (): void => useTeamAi.setState((s) => (s.up === 'open' ? { up: 'strip' } : {}))
/** Out of the way: a line of it while something is going on, or none of it. */
export const putTeamAway = (): void => useTeamAi.setState((s) => ({ up: s.busy ? 'strip' : undefined }))
/** The app was closed in the middle of something, and it can be gone on with. */
export const teamUnfinished = (): boolean => !!kept(`cp-ai-now:${useAccount.getState().me?.id ?? ''}`)
