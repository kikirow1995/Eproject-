// The PDF of a certificate that was brought in. One that this app made before the page of circuits was laid out anew has
// that page laid out as it is now, out of what is on it, the first time it is wanted, and is kept so. The one that came in
// is kept as well, and can be gone back to.

import { idFor } from '../certiphase/model/ids'
import { barely, isAside, putIn, useStore } from '../model/store'
import type { Certificate, ID, Project } from '../model/types'
import { getPdf, putPdf } from '../platform/pictures'
import { LAID_ANEW } from './oldCopy'

type Held = { blob?: Blob; how: 'not here' | 'as it was' | 'again' | 'cannot' }

/** Looked into since the app was opened, and not to be laid out again. */
const plain = new Map<ID, 'as it was' | 'cannot'>()
const going = new Map<ID, Promise<Held>>()

/** A certificate here is of this PDF from now on. The day and what it says of it stay, and so does what tells it from another brought in later. */
export async function keepAgain(job: ID, cert: ID, was: ID, blob: Blob, pages: number): Promise<void> {
  const id = idFor('pdf', was, '2')
  await putPdf(id, blob)
  await putIn(job, (d) => void d.certificates.forEach((y) => y.id === cert && y.file?.id === was && Object.assign(y.file, { id, pages, size: blob.size, was })), barely)
}

/** Whether what is done to it here stays: not on a copy of somebody else's job, or in a demo. */
const lasts = (job: ID): boolean => !isAside() && useStore.getState().index.some((m) => m.id === job && !m.sharedBy && !m.from)

export function held(c: Certificate, p: Pick<Project, 'id'>): Promise<Held> {
  const { id, was } = c.file!
  const already = going.get(id)
  if (already) return already
  const got = (async (): Promise<Held> => {
    const blob = await getPdf(id).catch(() => undefined)
    if (!blob) return { how: 'not here' }
    if (was || !LAID_ANEW.has(c.formId)) return { blob, how: 'as it was' }
    const known = plain.get(id)
    if (known) return { blob, how: known }
    try {
      const { rebuilt } = await import('./rebuilt')
      const next = await rebuilt(blob)
      if (next) {
        if (lasts(p.id)) await keepAgain(p.id, c.id, id, next.blob, next.pages)
        return { blob: next.blob, how: 'again' }
      }
      plain.set(id, 'as it was')
      return { blob, how: 'as it was' }
    } catch (e) {
      console.warn('The circuits on that PDF are left as they are:', e)
      plain.set(id, 'cannot')
      return { blob, how: 'cannot' }
    }
  })().finally(() => going.delete(id))
  going.set(id, got)
  return got
}

/** The PDF itself. Undefined: it is not on this device, and could not be fetched. */
export const heldPdf = async (c: Certificate, p: Pick<Project, 'id'>): Promise<Blob | undefined> => (await held(c, p)).blob
