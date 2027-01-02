// What a document or a build that is saved or sent from here is called as a file (certiphase/data/named.ts), with all that there are in both halves of
// the app known. Nothing is written down of the app's own examples, in a demo or while the app is being tried out, nor of a build that is not one of
// theirs: what was being made when they came out of trying it is done after they are back.

import { useTheirs } from '../account/theirs'
import { buildThing, nameFor, type Thing, thingOf, thingsOf } from '../certiphase/data/named'
import { type Doc, together } from '../certiphase/model/doc'
import { isExample } from '../model/demoid'
import { buildsHere, docsHere } from '../model/docs'
import { isAside, useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { useTry } from '../try/state'

/** `now`: a build that may have been given another job number since the list was made. */
const listed = (now?: Pick<Project, 'id' | 'ref'>) => {
  const { index: all } = useStore.getState()
  const index = now && all.some((m) => m.id === now.id && m.ref !== now.ref) ? all.map((m) => (m.id === now.id ? { ...m, ref: now.ref } : m)) : all
  return thingsOf(together(docsHere(index), isAside() ? [] : useTheirs.getState().docs))
}
const real = (build: ID | undefined): boolean => {
  if (isAside() || useTry.getState().on) return false
  const m = useStore.getState().index.find((x) => x.id === build)
  return !build || (!!m && !isExample(m))
}
export const docCalled = (d: Doc): string => nameFor(thingOf(d), listed(), real(d.build))
/** One that is made from the build itself, which may be newer than the list. */
export const madeCalled = (p: Pick<Project, 'id' | 'ref'>, sort: 'quote' | 'invoice' | 'certificate' | 'report' | 'drawing', id: ID = p.id): string => {
  const key = sort === 'certificate' ? `e:${p.id}:${id}` : sort === 'report' ? `r:${p.id}` : sort === 'drawing' ? `d:${p.id}` : `p:${p.id}:${id}:${sort}`
  const one: Thing = { ids: [key], sort, job_no: p.ref.trim(), on: '' }
  return nameFor(one, listed(p), real(p.id))
}
export const buildCalled = (b: { id: ID; ref: string }): string => nameFor(buildThing(b), buildsHere(useStore.getState().index).map(buildThing), real(b.id))
