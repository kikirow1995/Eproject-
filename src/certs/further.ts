// More of a certificate that came as a file of its own: another board, or more departures, comments or observations. Nothing on
// one says which certificate it goes with, so whoever brings it in is asked. Its pages are then put after those of that one, and
// all of it is read again, so that it comes out as if it had been the one PDF all along.

import { buildOf } from '../model/backup'
import { uid } from '../model/ops'
import type { Certificate, ID, Project } from '../model/types'
import { openPdf } from '../platform/pdf'
import { getPdf, putPdf } from '../platform/pictures'
import { MOST, type Add, type Incoming } from './bring'
import { keepCopied, readCopy, wordsOf, type Copied } from './convert'
import { inCut } from './forms'
import { isSheet } from './names'
import { str, type BoardSched, type SectionDef } from './schema'

/** Which part of a certificate each of them has more of. Whatever there is to say about one is kept with any of them. */
const MORE: Record<string, { what: string; on: (s: SectionDef) => boolean }> = {
  'sheet-board': { what: 'More circuits', on: (s) => s.kind === 'boards' },
  'sheet-observations': { what: 'More observations', on: (s) => s.kind === 'observations' },
  'sheet-deviations': { what: 'More deviations', on: (s) => s.kind === 'table' && s.id === 'deviations' },
  'sheet-comments': { what: 'More comments', on: () => true },
}
export const moreSaid = (sheet: string): string => MORE[sheet]?.what ?? 'More pages'
/** Whether a certificate has a place for what is on one. */
export const takes = (c: { formId: string; variant?: unknown }, sheet: string): boolean => !isSheet(c.formId) && !!inCut(c.formId, c.variant)?.sections.some(MORE[sheet]?.on ?? (() => false))

/** Whether one that is coming in is to go with another, and is not to be a certificate by itself. */
export const goesOn = (x: Incoming): boolean => !!x.onto && !!x.copy && !!x.pdf && !x.asPdf && isSheet(x.copy.formId)

const joined = async (first: Blob, sheets: readonly Incoming[]): Promise<Blob | undefined> => {
  const pdf = await openPdf(first)
  try {
    const all = await pdf.join(sheets.map((s) => s.pdf!.blob))
    return all.size > MOST ? undefined : all
  } finally {
    pdf.close()
  }
}
async function copyOf(blob: Blob): Promise<{ copy?: Copied; pages: number }> {
  const pdf = await openPdf(blob)
  try {
    return { copy: await readCopy(pdf, await wordsOf(pdf)), pages: pdf.pages }
  } finally {
    pdf.close()
  }
}
/** What tells whether a file has been brought in before goes on telling it of each of them. */
const marks = (...all: (string | undefined)[]): string => all.filter(Boolean).join('+')

/** One that is coming in as well, with these after its own pages. */
async function together(x: Incoming, sheets: readonly Incoming[]): Promise<Incoming | undefined> {
  const blob = await joined(x.pdf!.blob, sheets)
  const { copy, pages } = blob ? await copyOf(blob) : { copy: undefined, pages: 0 }
  return blob && copy && { ...x, copy, pdf: { ...x.pdf!, blob, pages, mark: marks(x.pdf!.mark, ...sheets.map((s) => s.pdf!.mark)) }, joined: true }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** What a certificate says, with what is on its new pages as well: `was` is what its PDF said without them, and `now` with them. Anything that has been put right on it by hand stays as it is. */
export function withMore(mine: Record<string, unknown>, was: Record<string, unknown>, now: Record<string, unknown>): Record<string, unknown> {
  const out = { ...mine }
  for (const k of Object.keys(now)) {
    const [a, b, c] = [was[k], now[k], mine[k]]
    if (same(a, b)) continue
    if (c === undefined || same(c, a)) out[k] = b
    else if (k === 'also') {
      const had = str(a).split('\n')
      out[k] = [str(c), ...str(b).split('\n').filter((l) => !had.includes(l))].filter(Boolean).join('\n')
    } else if (k === 'boards') {
      const [old, mended] = [(a ?? []) as BoardSched[], c as BoardSched[]]
      // the last of them may go on with the first of the new circuits
      out[k] = (b as BoardSched[]).flatMap((x, i) => (i >= old.length ? [x] : mended[i] ? [{ ...mended[i], circuits: [...mended[i].circuits, ...x.circuits.slice(old[i].circuits.length)] }] : []))
    } else if (Array.isArray(b) && Array.isArray(c)) out[k] = [...c, ...b.slice(Array.isArray(a) ? a.length : 0)]
  }
  return out
}
/** What puts these on one that is here, after the pages of its original. */
async function addTo(c: Certificate, sheets: readonly Incoming[]): Promise<((c: Certificate) => void) | undefined> {
  const first = c.from && (await getPdf(c.from.pdf.id).catch(() => undefined))
  const blob = first && (await joined(first, sheets))
  if (!blob) return undefined
  const [{ copy: was }, { copy: now, pages }] = [await copyOf(first), await copyOf(blob)]
  if (!was || !now) return undefined
  const photos = await keepCopied({ ...now, photos: now.photos.slice(was.photos.length) })
  // the one that is there is left as it is, for whoever takes this back
  const id = uid()
  if (!photos || !(await putPdf(id, blob).then(() => true, () => false))) return undefined
  return (at) => {
    if (!at.from) return
    const [had, more] = [at.from.fixed ?? [], (now.from.fixed ?? []).filter((x) => !was.from.fixed?.some((y) => y.at === x.at))]
    const see = now.see.filter((s) => !was.see.includes(s))
    // it goes on reading as it did, whatever would be made of its first pages today, and only has the parts that are on the new ones as well
    const own: Copied['from'] = at.from
    const without = own.without?.filter((id) => now.from.without?.includes(id))
    at.data = withMore(at.data, was.data, now.data)
    at.from = { ...at.from, ...(without ? { without } : {}), pdf: { ...at.from.pdf, id, pages, size: blob.size, mark: marks(at.from.pdf.mark, ...sheets.map((s) => s.pdf!.mark)) }, ...(had.length + more.length ? { fixed: [...had, ...more] } : {}), ...(see.length ? { see } : {}) }
    if (photos.length) at.photos = [...(at.photos ?? []), ...photos]
    at.updated = new Date().toISOString()
  }
}

/** Each of them put with the certificate it was said to go with: one that is coming in too, or one that is here. Where that cannot be done it comes in by itself, so that none is lost. */
export async function settled(all: readonly Incoming[]): Promise<{ list: Incoming[]; more: (Add & { job: ID })[] }> {
  const list = all.filter((x) => !goesOn(x))
  const more: (Add & { job: ID })[] = []
  const of = new Map<ID, Incoming[]>()
  for (const x of all.filter(goesOn)) of.set(x.onto!.cert, [...(of.get(x.onto!.cert) ?? []), x])
  for (const [cert, sheets] of of) {
    const alone = (e?: unknown) => {
      if (e) console.error(e)
      list.push(...sheets)
    }
    try {
      const i = list.findIndex((x) => x.key === cert && x.copy && !x.asPdf)
      const job = sheets[0].onto!.job
      if (!job) {
        const got = i >= 0 ? await together(list[i], sheets) : undefined
        if (got) list[i] = got
        else alone()
        continue
      }
      const was = (await buildOf(job))?.certificates.find((c) => c.id === cert)
      const add = was && (await addTo(was, sheets))
      if (add) more.push({ job, cert, was: structuredClone(was), add: (d: Project) => d.certificates.filter((c) => c.id === cert).forEach(add) })
      else alone()
    } catch (e) {
      alone(e)
    }
  }
  return { list, more }
}
