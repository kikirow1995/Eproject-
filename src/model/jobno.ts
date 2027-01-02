// The job number: the one thing that everything about a job goes by, on both sides of the app. A quote, an invoice and a certificate each have a
// number of their own; this is what they all have in common, what they are found by, and what the materials for the job are ordered under.
// It is the build's own `ref`. Where there are accounts it is given out by the account (src/account/jobNumbers.ts), so that no two are alike.

import type { ID, ProjectMeta, Settings } from './types'

/** One of the app's own, where there is no account to give one out: J-27-0001. */
const OWN = /^J-(\d\d)-(\d+)$/i
const thisYear = (now = new Date()): number => now.getFullYear() % 100

/** The next number on this device: after the last that was given out this year, and after any that is on a build here. */
export function nextHere(index: readonly Pick<ProjectMeta, 'ref'>[], counted: Settings['jobSeq'], year = thisYear()): number {
  const used = index.map((m) => OWN.exec((m.ref ?? '').trim())).filter((x) => x && Number(x[1]) === year).map((x) => Number(x![2]))
  return Math.max(counted?.year === year ? counted.next : 1, ...used.map((n) => n + 1))
}
export const hereAs = (n: number, year = thisYear()): string => `J-${String(year).padStart(2, '0')}-${String(n).padStart(4, '0')}`

/** As it is kept: no spaces round it or doubled in it, and no longer than there is room for. */
export const tidyNumber = (typed: string): string => typed.replace(/\s+/g, ' ').trim().slice(0, 40)
/** What is said for it where there is a place to say it: "Job number CP-27-0012". Nothing, where it has none yet. */
export const jobNo = (ref: string | undefined): string => (ref?.trim() ? `Job number ${ref.trim()}` : '')
/** The other builds that go by the same number. That is not wrong by itself, but is worth a word where somebody is typing one. */
export const alsoBy = (index: readonly Pick<ProjectMeta, 'id' | 'name' | 'ref'>[], ref: string, except: ID): string[] => {
  const said = tidyNumber(ref).toLowerCase()
  return said ? index.filter((m) => m.id !== except && tidyNumber(m.ref ?? '').toLowerCase() === said).map((m) => m.name) : []
}
/** The builds of one's own that have none yet, the first made first. Not one that somebody has shared, another company's, or an example. */
export const withoutOne = (index: readonly ProjectMeta[]): ProjectMeta[] =>
  index.filter((m) => !m.sharedBy && !m.from && !m.example && !(m.ref ?? '').trim()).sort((a, b) => (a.created ?? a.updated ?? '').localeCompare(b.created ?? b.updated ?? ''))
