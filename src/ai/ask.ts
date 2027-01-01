// Whether whoever is signed in can have the AI, and what they can choose. Asked for as they come in, so it is kept apart from
// everything that is only wanted once they use it.

import { chosen, type Open } from '../../supabase/functions/_shared/models'
import { ask, Refused, whichAccount } from '../account/api'
import { useAccount } from '../account/state'
import { useStore } from '../model/store'
import { useTry } from '../try/state'
import { type Can, openAi, setCan, useAi } from './state'

/** Which Claude they can choose, and how hard each can think. Before "Set up accounts" has been run the server has one list of each. */
export const openOf = (can: Can | undefined): Open | null | undefined => (can?.open !== undefined ? can.open : can?.models && Object.fromEntries(can.models.map((m) => [m, can.efforts ?? []])))

/** They have come to the most that they said could be used, or it could not be paid for. In the chat it is said there, and anywhere else it is said once, as it happens. */
function sayIfStopped(was: Can | undefined, can: Can): void {
  if (!was || was.why || !can.pays || (can.why !== 'week' && can.why !== 'card') || !can.said) return
  const { up } = useAi.getState()
  if (up !== 'open') useStore.getState().toastWith(can.said, { label: 'Open the AI', run: openAi })
}

/** Undefined: it could not be asked. */
export async function lookForAi(): Promise<Can | undefined> {
  // whoever is made up for a demo has none of it, and what is so for the person watching stays as it was. To be tried out there is one that is made up as well
  if (useAccount.getState().me?.madeUp && !useTry.getState().on) return undefined
  const of = whichAccount()
  try {
    const can = await ask<Can>('chat', { do: 'state' })
    // whoever it was asked for may have gone since, and it is not so for the next one
    if (of !== whichAccount()) return undefined
    const { can: was, model, effort } = useAi.getState()
    setCan(can)
    sayIfStopped(was, can)
    // what was chosen before may not be theirs to choose any more: then it is the nearest to it that is
    const now = can.may && chosen(openOf(can), model, effort)
    if (now && (now.model !== model || now.effort !== effort)) useAi.setState(now)
    return can
  } catch (e) {
    // the app is ahead of the server: "Set up accounts" has not been run since the AI came in
    if (e instanceof Refused && e.status === 404 && of === whichAccount()) {
      const can: Can = { on: false, may: false }
      setCan(can)
      return can
    }
    console.warn('The AI could not be asked after:', e)
    return undefined
  }
}
