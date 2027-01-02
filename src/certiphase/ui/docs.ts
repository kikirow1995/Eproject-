// The documents of both halves of the app as one list, looked at again whenever any of them changes in either.

import { useEffect, useMemo, useState } from 'react'
import { theHost, useCp } from '../data/store'
import { type Doc, docsOf, type Listed, together } from '../model/documents'
import type { ID } from '../model/types'
import { useDay } from './kit'
import { usePaying } from './owing'

const NONE: readonly Doc[] = []
/** What there is in EProject. */
export function useDocsThere(): readonly Doc[] {
  const there = theHost()?.eproject
  const [, again] = useState(0)
  useEffect(() => there?.watch?.(() => again((n) => n + 1)), [there])
  return there?.docs?.() ?? NONE
}
/** `client`, `job`: only theirs, or only what is for that job. What is in EProject is theirs where it is on a build that one of their jobs is, or is in their name. */
export function useDocs(only: { client?: ID; job?: ID } = {}): Listed[] {
  const all = useCp((s) => s.all)
  const { days } = usePaying()
  const day = useDay()
  const there = useDocsThere()
  const list = useMemo(() => together(docsOf(all, days, day), there), [all, days, day, there])
  const { client, job } = only
  return useMemo(() => {
    if (job) {
      const j = all.jobs[job]
      const no = j?.number.trim().toUpperCase()
      return list.filter((d) => d.job === job || (!d.job && !!j && ((!!j.eproject && d.build === j.eproject) || (!!no && d.job_no.trim().toUpperCase() === no))))
    }
    if (!client) return list
    const builds = new Set(Object.values(all.jobs).flatMap((j) => (j.client_id === client && j.eproject ? [j.eproject] : [])))
    const name = all.clients[client]?.name.trim().toLowerCase()
    return list.filter((d) => {
      const own = d.from === 'certiphase' ? (d.kind === 'quote' ? all.quotes[d.id]?.client_id : d.kind === 'certificate' ? (all.certs[d.id]?.client_id ?? all.jobs[d.job ?? '']?.client_id) : all.jobs[d.job ?? '']?.client_id) : undefined
      return d.from === 'certiphase' ? own === client : builds.has(d.build ?? '') || (!!name && d.who.trim().toLowerCase() === name)
    })
  }, [list, all, client, job])
}
