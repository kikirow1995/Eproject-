// The documents of both halves of the app as one list, for the pages here: what is on the builds, and for whoever has Certiphase as well what has been
// made there. Neither is copied into the other.

import { useMemo } from 'react'
import { useTheirs } from '../account/theirs'
import { type Listed, together } from '../certiphase/model/doc'
import { docsHere } from '../model/docs'
import { isAside, useStore } from '../model/store'

/** All of them, the newest first. In a demo only what is in the demo: nobody real is in one. */
export function useDocuments(): readonly Listed[] {
  const index = useStore((s) => s.index)
  const theirs = useTheirs((s) => s.docs)
  return useMemo(() => together(docsHere(index, true), isAside() ? [] : theirs), [index, theirs])
}
/** Only what was made in Certiphase and is for this build. */
export function useDocsThere(build: string): readonly Listed[] {
  const all = useDocuments()
  return useMemo(() => all.filter((d) => d.from === 'certiphase' && d.build === build), [all, build])
}
