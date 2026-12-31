// The training there is, as the app around the section has it, looked at again whenever anything in it changes there.

import { useSyncExternalStore } from 'react'
import { theHost } from '../data/store'
import type { Course } from '../model/training'

const NONE: Course = { list: [], state: 'here', waits: 0 }
const none = () => NONE
const still = () => () => {}
export function useTraining(): Course {
  const { now, watch } = theHost()?.training ?? { now: none, watch: still }
  return useSyncExternalStore(watch, now, now)
}
