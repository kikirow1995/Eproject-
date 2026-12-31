// The lessons of whoever is asking, as the tool that writes them (lessons.ts) has hold of them. They go through the same few doors of the account
// as the page called Learning, and it is the account that keeps everybody to their own: what one is asked for here that is not theirs is refused there.

import { sorry } from '../account/api'
import { dropLesson, keepLesson, lookForLessons, sendLesson, useLessons } from '../account/lessons'
import { learns, useAccount } from '../account/state'
import { buildOf } from '../learn/build'
import { readyLessons } from '../learn/ready'
import { lessonOf, shelves } from '../learn/shelf'
import { useStore } from '../model/store'
import type { Desk } from './lessons'

const me = () => useAccount.getState().me

export const desk: Desk = {
  learns: () => learns(me()),
  decides: () => me()?.role === 'creator',
  who: () => me()?.id,
  async all() {
    await lookForLessons(true)
    const { rows, wrong } = useLessons.getState()
    // what was on the device may be old, and one could be written twice for not knowing of it
    if (!rows || wrong) throw new Error('The lessons cannot be fetched just now')
    return shelves(rows, me()?.role === 'creator' ? await readyLessons() : undefined, me()?.id)
  },
  build: buildOf,
  keep: keepLesson,
  send: sendLesson,
  async drop(id) {
    const row = useLessons.getState().rows?.find((x) => x.id === id)
    const back = await dropLesson(id)
    const { toastWith, toast } = useStore.getState()
    toastWith(`“${(row && lessonOf(row)?.title) ?? 'The lesson'}” has been thrown away.`, { label: 'Undo', run: () => void back().catch((e: unknown) => toast(sorry(e))) })
  },
}
