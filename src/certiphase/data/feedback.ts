// What somebody has written about the app: kept on the device first, and sent as soon as there is a signal, so that nobody has
// to write it twice.

import { create } from 'zustand'
import type { ID } from '../model/types'
import type { Said } from '../model/feedback'
import { Refused } from './backend'
import { newId } from './rules'
import { clearOut, inTime, theHost, theKept, useCp } from './store'

export interface Waiting extends Said {
  pictures: Blob[]
}
/** Still to go. */
export const useWaiting = create<{ list: Waiting[] }>(() => ({ list: [] }))
const kept = async () => (await theKept().get<Waiting[]>('feedback').catch(() => undefined)) ?? []
const keep = async (list: Waiting[]) => {
  const put = () => theKept().set('feedback', list)
  // photos that can be fetched again make way for it
  await put().catch(() => clearOut(true).then(put))
  useWaiting.setState({ list })
}
/** Long enough for all of its photos where there is hardly any signal. */
const give = (x: Said, pictures: Blob[]): Promise<void> => inTime(60_000 + pictures.reduce((n, p) => n + p.size, 0) / 8, theHost().backend.feedback.send(x, pictures))

let going: Promise<void> | undefined
/** Send what is here. Never twice at once. */
export function sendWaiting(): Promise<void> {
  going ??= (async () => {
    const list = await kept()
    useWaiting.setState({ list })
    for (const { pictures, ...x } of list) {
      try {
        await give(x, pictures)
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
  const said: Said = { ...x, id: newId(), made_at: new Date().toISOString() }
  await going?.catch(() => {})
  try {
    await keep([...(await kept()), { ...said, pictures }])
  } catch {
    // there is no room for it on this device: it goes now, or it stays in front of them
    await give(said, pictures)
    return true
  }
  await sendWaiting()
  return !useWaiting.getState().list.some((y) => y.id === said.id)
}
/** Think better of one that has not gone. */
export const dropWaiting = async (id: ID): Promise<void> => keep((await kept()).filter((y) => y.id !== id))

// each time the account system has been heard from, there is a signal
useCp.subscribe((s, was) => void (s.heard && s.heard !== was.heard && sendWaiting().catch(() => {})))
