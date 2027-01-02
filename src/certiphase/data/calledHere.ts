// What a document that is saved or sent from this half of the app is called as a file (named.ts), with all that there are in both halves known.

import { type Doc, docsOf, together } from '../model/documents'
import type { Filed, ID } from '../model/types'
import { today } from '../model/when'
import { keepName, nameFor, type Thing, thingOf, thingsOf } from './named'
import { theHost, useCp } from './store'

const everything = () => together(docsOf(useCp.getState().all, 30, today()), theHost()?.eproject?.docs?.() ?? [])
/** Nothing is written down of what is made up. */
const real = (): boolean => !theHost()?.backend.demo
/** `keep`: it is called that from now on. */
export const calledHere = (one: Thing, keep = true): string => nameFor(one, thingsOf(everything()), keep && real())
/** One that has gone out under that name, and may not be in the list: nothing else is called it. */
export const goneAs = (key: string, file: string): void => void (real() && keepName([key], file.replace(/\.\w{2,5}$/, '')))
export const docCalled = (d: Doc): string => calledHere(thingOf(d))
/** A file that is one of the documents: a certificate, or what was put on a job. Any other goes by its own name. */
export function fileCalled(f: Pick<Filed, 'id' | 'kind'>): string | undefined {
  const list = everything()
  const cert: ID | undefined = f.kind === 'certificate' ? Object.values(useCp.getState().all.certs).find((c) => c.file_id === f.id)?.id : undefined
  const d = list.find((x) => [x, x.also].some((y) => y?.key === (cert ? `c:${cert}` : `f:${f.id}`)))
  return d && nameFor(thingOf(d), thingsOf(list), real())
}
