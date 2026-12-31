// The lessons as the pages of the creator's own company list them (Training there), for the people who work for it. Those on how to use the
// app are left out: most of them have nothing of it but that part, and whoever does have it has those on its own Learning page.

import type { Done } from '../account/lessons'
import type { Lesson } from '../certiphase/model/training'
import { minutesOf, SORT_NAME } from '../model/lessons'
import type { ID } from '../model/types'
import type { One } from './shelf'

export { lessonOf, shelves } from './shelf'

export const courseOf = (used: readonly One[], done: Readonly<Record<ID, Done>>): Lesson[] =>
  used
    .filter(({ lesson }) => lesson.sort !== 'app')
    .map(({ id, lesson: x }) => {
      const did = done[id]
      return { id, title: x.title, about: x.about, topic: SORT_NAME[x.sort], slides: x.slides.length, minutes: minutesOf(x), ...(did ? { done: did.at, changed: did.v < x.v } : {}) }
    })
