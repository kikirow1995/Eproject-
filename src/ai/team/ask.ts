// Whether whoever is signed in can have the AI on the Certiphase side, and what they can choose. Asked for as they come in there.

import { chosen } from '../../../supabase/functions/_shared/models'
import { ask, Refused, whichAccount } from '../../account/api'
import { useAccount } from '../../account/state'
import { useTry } from '../../try/state'
import { openOf } from '../ask'
import type { Can } from '../state'
import { setTeamCan, useTeamAi } from './state'

/** Undefined: it could not be asked. */
export async function lookForTeamAi(): Promise<Can | undefined> {
  if (useAccount.getState().me?.madeUp && !useTry.getState().on) return undefined
  const of = whichAccount()
  const none: Can = { on: false, may: false }
  try {
    const got = await ask<Can>('chat', { do: 'state', side: 'certiphase' })
    // whoever it was asked for may have gone since, and it is not so for the next one
    if (of !== whichAccount()) return undefined
    // the app is ahead of the server for a few minutes after each update: it has told of EProject's, as that is the only one it knows
    const can = got.side === 'certiphase' ? got : none
    setTeamCan(can)
    const { model, effort } = useTeamAi.getState()
    // what was chosen before may not be theirs to choose any more: then it is the nearest to it that is
    const now = can.may && chosen(openOf(can), model, effort)
    if (now && (now.model !== model || now.effort !== effort)) useTeamAi.setState(now)
    return can
  } catch (e) {
    if (e instanceof Refused && e.status === 404 && of === whichAccount()) {
      setTeamCan(none)
      return none
    }
    console.warn('The AI could not be asked after:', e)
    return undefined
  }
}
