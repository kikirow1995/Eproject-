// A certificate that was made in another app, turned into one of this app's: the same words, readings, signatures and
// photos on the forms here, with the PDF it came from kept behind it. It counts as issued on the day it says, and it is
// still only a copy: what was read wrong can be put right, and it can go back to being the PDF.

import { whatWentWrong } from '../features/feedback'
import { buildOf } from '../model/backup'
import { today, uid } from '../model/ops'
import { useStore } from '../model/store'
import type { CertFrom, Certificate, ID, Project, Settings } from '../model/types'
import { openPdf, type Bit, type Pdf } from '../platform/pdf'
import { getPdf, putPdf, putPictures } from '../platform/pictures'
import type { Details } from './bring'
import { nextDue } from './due'
import { copyEasyCert, isAnother, isEasyCert, StaysPdf, type Copied, type Stays } from './easycert'
import { resultOf } from './front'
import { LAID } from './names'
import { readCertificate } from './reader'
import { placeOn, str } from './schema'

export type { Copied } from './easycert'

/** The words on its pages, for what is known of it by those alone. */
export async function wordsOf(pdf: Pdf): Promise<Bit[][]> {
  const words: Bit[][] = []
  for (let n = 1; n <= Math.min(pdf.pages, 40); n++) words.push(await pdf.words(n).catch(() => []))
  return words
}

/** Everything on a PDF, where it is one that a certificate here can be made of. `not`: told why one from the app that those come from has to stay a PDF all the same. */
export async function readCopy(pdf: Pdf, words: readonly (readonly Bit[])[], not?: (why: Stays) => void): Promise<Copied | undefined> {
  if (!isEasyCert(words)) return undefined
  try {
    const sheets = []
    for (let n = 1; n <= pdf.pages; n++) sheets.push(await pdf.drawn(n))
    return await copyEasyCert(sheets)
  } catch (e) {
    // it is still a PDF, and comes in as one
    not?.(e instanceof StaysPdf ? e.why : 'laid')
    console.warn('That one stays a PDF:', e)
    return undefined
  }
}

/** What the lists go by, out of all that. */
export function detailsIn(x: Copied): Details {
  const c = { formId: x.formId, data: x.data, issued: x.issued, from: x.from } as unknown as Certificate
  return { formId: x.formId, kind: '', number: x.number, issued: x.issued ?? '', due: nextDue(c) ?? '', result: resultAsPdf(c) ?? '', client: str(x.data.clientName).trim(), address: placeOn(x.data), by: x.company.name }
}
/** How it came out, as that is said of one that is only a PDF: satisfactory or not. A notice of a danger is no report, and comes out as neither. */
const resultAsPdf = (c: Certificate): 'ok' | 'bad' | undefined => {
  const result = c.formId === 'danger' ? undefined : resultOf(c)
  return result && (result === 'bad' ? 'bad' : 'ok')
}

/** Make a certificate all that was read. `said` is what whoever is bringing it in left in the boxes: what they changed there is what it says. */
export function fillWith(c: Certificate, x: Copied, said: Details, pdf: CertFrom['pdf'], photos: Certificate['photos'], s: Settings): void {
  const read = detailsIn(x)
  const data = structuredClone(x.data)
  if (said.client.trim() !== read.client) data.clientName = said.client.trim()
  if (said.address.trim() !== read.address) data.siteAddress = said.address.trim()
  c.formId = x.formId
  c.number = said.number.trim()
  c.status = 'issued'
  c.laid = LAID
  if (said.issued) c.issued = said.issued
  else delete c.issued
  c.data = data
  // what there is to look at goes with it, as it may be one of many, or be opened by somebody else
  c.from = { ...x.from, ...(x.see.length ? { see: [...x.see] } : {}), pdf, at: today() }
  c.snapshot = {
    // as it was on the day, with the logo of today, as the old one has none that could be used
    company: { email: '', website: '', scheme: '', ...x.company, logo: s.company.logo },
    engineer: { ...x.by },
    at: said.issued || today(),
  }
  if (photos?.length) c.photos = photos
  else delete c.photos
  delete c.file
}

/** Its photos, put with the others. Undefined where there is no room for them. */
export async function keepCopied(x: Copied): Promise<NonNullable<Certificate['photos']> | undefined> {
  const mine = x.photos.map((p) => ({ id: uid(), data: p.data, caption: p.caption }))
  if (mine.length && (await putPictures(Object.fromEntries(mine.map((m) => [m.id, m.data]))))) return undefined
  return mine.map(({ id, caption }) => ({ id, item: 0, caption }))
}

/** The PDF it is of, just as it came in. */
export const cameAs = (f: NonNullable<Certificate['file']>): CertFrom['pdf'] => ({ id: f.was ?? f.id, name: f.name, pages: f.pages, size: f.size, ...(f.mark ? { mark: f.mark } : {}) })

/** What is in the way of one: its PDF is not to be had or cannot be opened, it was made somewhere else, it is of a kind that is not known or not laid out in a way that is, there are several in it, or there is no room for its photos. */
export type InTheWay = 'away' | 'broken' | 'other' | 'kind' | 'unread' | 'several' | 'room' | 'another'
/** What turns one into a certificate, and what there is to look at on it then. */
export interface Turn {
  (c: Certificate): void
  look: string[]
}
/**
 * What turns one that is here as a PDF into a certificate: undefined where nothing here can be made of it. `not`: told why.
 * `copy`: a PDF of it from somewhere else, for where the one that is kept here is not to be had. `chosen`: by hand, and so it may be the wrong one.
 */
export async function convertible(c: Certificate, not?: (why: InTheWay) => void, copy?: Blob, chosen?: boolean): Promise<Turn | undefined> {
  if (!c.file) return undefined
  let from = cameAs(c.file)
  const blob = copy ?? (await getPdf(from.id).catch(() => undefined))
  const pdf = blob && (await openPdf(blob).catch(() => undefined))
  if (!pdf) return void not?.(blob ? 'broken' : 'away')
  try {
    const words = await wordsOf(pdf)
    let stays: Stays | undefined
    const x = await readCopy(pdf, words, (why) => void (stays = why))
    if (!x) return void not?.(!stays ? 'other' : stays === 'laid' ? 'unread' : stays)
    if (chosen && isAnother(c.number, x.number)) return void not?.('another')
    if (copy) {
      // it is kept beside whatever was there before, and never in place of it
      const { mark: _, ...was } = from
      from = { ...was, id: uid(), pages: pdf.pages, size: copy.size }
      if (!(await putPdf(from.id, copy).then(() => true, () => false))) return void not?.('room')
    }
    // what was put right by hand since it came in stays. What was read of it then is what would be read of it on that day
    const [was, is] = [readCertificate(words, c.file.name, c.created.slice(0, 10)), detailsIn(x)]
    const mine = (now: string, then: string | undefined, next: string) => (now.trim() !== (then ?? '').trim() && now.trim() ? now : next)
    const said: Details = { ...is, number: mine(c.number, was.number, is.number), issued: mine(c.issued ?? '', was.issued, is.issued), client: mine(str(c.data.clientName), was.client, is.client), address: mine(str(c.data.siteAddress), was.address, is.address) }
    const photos = await keepCopied(x)
    if (!photos) return void not?.('room')
    const settings = useStore.getState().settings
    const turn = (at: Certificate) => {
      fillWith(at, x, said, from, photos, settings)
      at.updated = new Date().toISOString()
    }
    return Object.assign(turn, { look: [...x.right, ...x.see] })
  } finally {
    pdf.close()
  }
}

/** Back to being the PDF it was made from, and nothing else. */
export function onlyThePdf(c: Certificate): void {
  if (!c.from) return
  const [result, due, by] = [resultAsPdf(c), nextDue(c), c.snapshot?.company.name]
  c.file = { ...c.from.pdf, ...(by ? { by } : {}), ...(result ? { result } : {}), ...(due ? { due } : {}) }
  c.data = { clientName: str(c.data.clientName), siteAddress: str(c.data.siteAddress) }
  for (const k of ['from', 'laid', 'snapshot', 'photos'] as const) delete c[k]
  c.updated = new Date().toISOString()
}

export interface Converted {
  /** Each as it was before, and where. */
  done: { job: ID; was: Certificate }[]
  /** How many of them have something on them to be looked at. */
  look: number
  /** How many stay as they are. */
  left: number
}
/** The ones that were tried since the app was opened, and stay the PDFs they are: there is nothing to be gained by asking about them again. */
const tried = new Set<ID>()
export const wasTried = (id: ID): boolean => tried.has(id)
const inJob = async (job: ID, fn: (d: Project) => void): Promise<boolean> => {
  const now = useStore.getState()
  if ((now.own ?? now.project)?.id !== job) return now.changeOther(job, fn)
  now.mutate(fn)
  return true
}
/** Every one that came in as a PDF, on these jobs, turned into a certificate where it can be. */
export async function convertAll(jobs: readonly ID[], at: (n: number, of: number) => void): Promise<Converted> {
  const out: Converted = { done: [], look: 0, left: 0 }
  const all = (await Promise.all(jobs.map(async (job) => ((await buildOf(job))?.certificates ?? []).filter((c) => c.file && !tried.has(c.id)).map((c) => ({ job, c }))))).flat()
  for (const [i, { job, c }] of all.entries()) {
    at(i + 1, all.length)
    // what is only in the way for now is worth another try
    const turn = await convertible(c, (why) => void (why === 'away' || why === 'room' || tried.add(c.id))).catch((e: unknown) => void console.warn(whatWentWrong(e, 'That one stays a PDF.')))
    const ok = turn && (await inJob(job, (d) => void d.certificates.filter((y) => y.id === c.id && y.file).forEach(turn)))
    if (ok) {
      out.done.push({ job, was: structuredClone(c) })
      if (turn.look.length) out.look++
    } else out.left++
  }
  return out
}
export async function convertBack(got: Converted): Promise<void> {
  for (const job of new Set(got.done.map((x) => x.job)))
    await inJob(job, (d) => {
      for (const { was } of got.done.filter((x) => x.job === job)) {
        const i = d.certificates.findIndex((c) => c.id === was.id)
        if (i >= 0) d.certificates[i] = structuredClone(was)
      }
    })
}
