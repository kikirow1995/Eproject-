// What somebody has written about the app: kept on the device first, and sent as soon as there is a signal, so that nobody has
// to write it twice.

import { create } from 'zustand'
import type { ID } from '../model/types'
import type { Said } from '../model/feedback'
import { Refused } from './backend'
import { newId } from './rules'
import { theHost, theKept, useCp } from './store'

export interface Waiting extends Said {
  pictures: Blob[]
}
/** Still to go. */
export const useWaiting = create<{ list: Waiting[] }>(() => ({ list: [] }))
const kept = async () => (await theKept().get<Waiting[]>('feedback').catch(() => undefined)) ?? []
const keep = async (list: Waiting[]) => {
  await theKept().set('feedback', list)
  useWaiting.setState({ list })
}

let going: Promise<void> | undefined
/** Send what is here. Never twice at once. */
export function sendWaiting(): Promise<void> {
  going ??= (async () => {
    const list = await kept()
    useWaiting.setState({ list })
    for (const { pictures, ...x } of list) {
      try {
        await theHost().backend.feedback.send(x, pictures)
      } catch (e) {
        // it never will go as it is. Anything else is tried again next time round
        if (!(e instanceof Refused)) continue
        await keep((await kept()).filter((y) => y.id !== x.id))
        throw e
      }
      await keep((await kept()).filter((y) => y.id !== x.id))
    }
  })().finally(() => (going = undefined))
  return going
}

/** Whether it has gone. If not, it is here, and goes by itself. */
export async function sendFeedback(x: Omit<Said, 'id' | 'made_at'>, pictures: Blob[]): Promise<boolean> {
  const id = newId()
  await going?.catch(() => {})
  await keep([...(await kept()), { ...x, id, made_at: new Date().toISOString(), pictures }])
  await sendWaiting()
  return !useWaiting.getState().list.some((y) => y.id === id)
}
/** Think better of one that has not gone. */
export const dropWaiting = async (id: ID): Promise<void> => keep((await kept()).filter((y) => y.id !== id))

// each time the account system has been heard from, there is a signal
useCp.subscribe((s, was) => void (s.heard && s.heard !== was.heard && sendWaiting().catch(() => {})))
