// Whether whoever is signed in can have the AI, and what they can choose. Asked for as they come in, so it is kept apart from
// everything that is only wanted once they use it.

import { choices } from '../../supabase/functions/_shared/models'
import { ask, Refused, whichAccount } from '../account/api'
import { useAccount } from '../account/state'
import { useTry } from '../try/state'
import { type Can, setCan, useAi } from './state'

/** Undefined: it could not be asked. */
export async function lookForAi(): Promise<Can | undefined> {
  // whoever is made up for a demo has none of it, and what is so for the person watching stays as it was. To be tried out there is one that is made up as well
  if (useAccount.getState().me?.madeUp && !useTry.getState().on) return undefined
  const of = whichAccount()
  try {
    const can = await ask<Can>('chat', { do: 'state' })
    // whoever it was asked for may have gone since, and it is not so for the next one
    if (of !== whichAccount()) return undefined
    setCan(can)
    const { models, efforts } = choices(can.models, can.efforts?.at(-1))
    const { model, effort } = useAi.getState()
    // what was chosen before may not be theirs to choose any more
    if (can.may && !models.some((m) => m.id === model)) useAi.setState({ model: models[0].id })
    if (can.may && !efforts.includes(effort)) useAi.setState({ effort: efforts.at(-1)! })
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
