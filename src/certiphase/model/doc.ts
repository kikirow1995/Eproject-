// A document as the lists of them have it, in either half of the app: a quote, an invoice, a certificate, a report, a drawing or whatever else has
// been put on a job. None of them is copied from one half to the other. Each half says what it has in this same way, and both show the two lists as
// one, so that what is made or put right on one side is there on the other at once.

import { matches } from './jobs'
import type { Day, ID } from './types'

export type DocKind = 'quote' | 'invoice' | 'certificate' | 'report' | 'drawing' | 'other'
/** The sections that they are kept in, in order, and the folder each of them goes to in Files. */
export const SECTIONS: { kind: DocKind; name: string; one: string; folder: string }[] = [
  { kind: 'quote', name: 'Quotes', one: 'Quote', folder: 'Quotes' },
  { kind: 'invoice', name: 'Invoices', one: 'Invoice', folder: 'Invoices' },
  { kind: 'certificate', name: 'Certificates', one: 'Certificate', folder: 'Certificates' },
  { kind: 'report', name: 'Reports', one: 'Report', folder: 'Reports' },
  { kind: 'drawing', name: 'Drawings', one: 'Drawing', folder: 'Drawings' },
  { kind: 'other', name: 'Other', one: 'Document', folder: 'Other documents' },
]
export const sectionOf = (kind: DocKind) => SECTIONS.find((s) => s.kind === kind)!

export interface Doc {
  /** No two have the same, on either side. */
  key: string
  kind: DocKind
  /** The half that it was made in. */
  from: 'certiphase' | 'eproject'
  /** Its own number, where it has one. */
  number: string
  /** The number of the job, which all that is made for it goes by. */
  job_no: string
  /** What sort it is, where that says more than the section it is in: an EICR, or a job report. */
  sort?: string
  /** Which form a certificate is on in EProject, which its picture there goes by. */
  form?: string
  /** What it is for. */
  title: string
  who: string
  on: Day | ''
  /** What it comes to, with VAT. */
  pence?: number
  /** What is still to be paid of an invoice. */
  left?: number
  /** What is being waited for, or is to be done: to be sent, an answer, or the money. Nothing, once it is settled. */
  step?: 'draft' | 'waiting' | 'owed' | 'late'
  is?: { name: string; look?: 'good' | 'warn' | 'bad' | 'info' | 'line' }
  /** What else it is found by. */
  says: string
  /** The build and the job that it is on, where there are any. */
  build?: string
  job?: ID
  /** What it is there: a quote, an invoice of a job or one of several, a certificate, or a file. */
  id: string
  /** Different once the document is. */
  mark: string
  /** What the file of it is called, without its ending, for one that is kept as a file. */
  file?: string
  /** Not finished, or not sent: it is listed, and not saved with the rest. */
  draft?: true
  /** The same for one that is in both halves. */
  link?: string
  /** One that was written down for several in the other half together: which ones they are. */
  links?: string[]
  /** It was written down here from the one in the other half, which is the one that the customer has. */
  copied?: true
}

/** An invoice that is in both, by its number and the build that it is for. */
export const invoiceLink = (build: string | null | undefined, number: string): string | undefined => (build && number.trim() ? `invoice ${build} ${number.trim().toUpperCase()}` : undefined)
export const certLink = (there: string | null | undefined): string | undefined => (there ? `certificate ${there}` : undefined)

export const newest = (a: Doc, b: Doc): number => (a.on === b.on ? b.number.localeCompare(a.number, 'en', { numeric: true }) || (a.key < b.key ? 1 : -1) : a.on < b.on ? 1 : -1)

/** One that is in both is there once. `also`: the same one on the other side, which is the one to be sent where this was only written down from it. */
export type Listed = Doc & { also?: Doc }
/**
 * The job number of one that is in both. What is on a job of its own in Certiphase goes by that job, and not by where it happens to be kept in EProject:
 * a certificate that was filed there is on a build that was only made to keep it, which may have others on it.
 */
function jobNoOf(a: Doc, b: Doc): string {
  const [here, there] = a.from === 'certiphase' ? [a, b] : [b, a]
  const [first, then] = here.job && here.build !== there.build ? [here, there] : here.copied ? [there, here] : [here, there]
  return first.job_no || then.job_no
}
/** What is here and what is on the other side, as one list. */
export function together(own: readonly Doc[], theirs: readonly Doc[]): Listed[] {
  const known = new Set([...own, ...theirs].flatMap((d) => (d.link ? [d.link] : [])))
  // one that stands for several there is not one more of them
  const sums = (d: Doc) => !!d.links?.length && d.links.every((l) => known.has(l))
  const by = new Map(theirs.flatMap((d): [string, Doc][] => (d.link ? [[d.link, d]] : [])))
  const both = new Set<string>()
  const mine = own.filter((d) => !sums(d)).map((d): Listed => {
    const also = d.link ? by.get(d.link) : undefined
    if (!also) return d
    both.add(also.key)
    // a payment may only have been put down on one of the sides so far
    const paid = (also.left ?? Infinity) < (d.left ?? -Infinity) ? { left: also.left, is: also.is, step: also.step } : {}
    return { ...d, ...paid, job_no: jobNoOf(d, also), also }
  })
  return [...mine, ...theirs.filter((d) => !both.has(d.key) && !sums(d))].sort(newest)
}
/** The one of the two that the customer has. */
export const theOne = (d: Listed): Doc => (d.also && d.copied ? d.also : d)

/** What it goes by: "Quote CQ-27-0003", "EICR 1042", "Job report". */
export const nameOf = (d: Pick<Doc, 'kind' | 'number' | 'sort'>): string => {
  const what = d.kind === 'quote' || d.kind === 'invoice' ? sectionOf(d.kind).one : d.sort || sectionOf(d.kind).one
  return !d.number ? what : d.number.toUpperCase().startsWith(what.toUpperCase()) ? d.number : `${what} ${d.number}`
}
/** What one is called as a file, typed in to find it again: what it is and its job number are what it is found by. */
const AS_FILE = /^\s*(quote|invoice|cert|report|drawing|doc)-(.+)-\d+(\.\w+)?\s*$/i
export const docMatches = (typed: string, d: Doc): boolean => matches(typed.replace(AS_FILE, (_, what: string, no: string) => `${/^doc$/i.test(what) ? '' : what} ${no}`), d.job_no, d.number, nameOf(d), sectionOf(d.kind).one, d.title, d.who, d.says)
/** How many there are in each section. */
export function countOf(list: readonly Doc[]): Record<DocKind, number> {
  const n: Record<DocKind, number> = { quote: 0, invoice: 0, certificate: 0, report: 0, drawing: 0, other: 0 }
  for (const d of list) n[d.kind]++
  return n
}
