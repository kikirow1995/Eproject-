// What the app around the section says of the jobs in EProject, and of the certificates that are to be in both, looked at again
// whenever any of it changes there.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { theHost } from '../data/store'
import type { Drawn, Linked } from '../host'

const still = () => () => {}
const nothing = () => undefined
/** How the two are getting on with being kept the same. Nothing, for anybody but the creator. */
export function useLinked(): Linked | undefined {
  const of = theHost()?.eproject?.link
  return useSyncExternalStore(of?.watch ?? still, of?.now ?? nothing)
}
/** The jobs there. The app around it may make the list anew each time that it is asked for it, so all that is kept here is that it has changed. */
export function useDrawn(): Drawn[] {
  const there = theHost()?.eproject
  const [, again] = useState(0)
  useEffect(() => there?.watch?.(() => again((n) => n + 1)), [there])
  return there?.jobs() ?? []
}
