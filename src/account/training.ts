// Training in the Certiphase part, for everybody who works for the creator: most of them have only that part of the app. What there is to
// learn from is what is on the Learning page, and is approved in that one place.

import type { Training } from '../certiphase/model/training'
import { trainingFrom } from '../learn/training'
import { useStore } from '../model/store'
import { doneLesson, lookForLessons, sayHowMany, useLessons, whoHasDone } from './lessons'
import { lookNow } from './skin'
import { type Standing, useAccount } from './state'

const forAll = trainingFrom({
  now() {
    const { rows, done, waits, wrong } = useLessons.getState()
    return { rows, done, wrong, waits: useAccount.getState().me?.role === 'creator' ? (waits?.n ?? 0) : 0 }
  },
  watch(told) {
    const stop = [useLessons.subscribe(told), useAccount.subscribe((s, was) => void (s.me !== was.me && told()))]
    return () => stop.forEach((f) => f())
  },
  look: () => lookForLessons(true),
  tick: doneLesson,
  theme: lookNow,
})
const forCreator: Training = {
  ...forAll,
  watch(told) {
    const stop = [forAll.watch(told), sayHowMany()]
    return () => stop.forEach((f) => f())
  },
  approve: () => useStore.getState().setUi({ screen: 'learning', lesson: undefined, slide: undefined, from: { label: 'Certiphase', ui: { screen: 'certiphase' } } }),
  completed: whoHasDone,
}
export const trainingFor = (me: Pick<Standing, 'role'>): Training => (me.role === 'creator' ? forCreator : forAll)

/**
 * They are fetched a little after the page is up, so that they are on the device by the time that there is no signal, and what was completed with none
 * is sent as soon as there is one. For whoever has the rest of the app as well, that is done with everything else that is kept in step.
 */
export function keepLearning(): () => void {
  const soon = setTimeout(() => void lookForLessons(), 5000)
  const back = () => void lookForLessons(useLessons.getState().ticks.length > 0)
  addEventListener('online', back)
  return () => {
    clearTimeout(soon)
    removeEventListener('online', back)
  }
}
