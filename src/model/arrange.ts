// Putting a long list in order and under headings, so that what is wanted can be found in it: jobs,
// certificates, quotes and invoices, all in the same way.

import { certKind, kindAt, kindOfForm, kindsOn, lineCut, lineShort, SIDE, sideOf, type Side } from '../certs/kinds'
import { byName, folderOf, isAway, isPinned, pathName } from './filing'
import { JOB_STATUSES, JOB_STATUS } from './progress'
import type { Filing, JobStatus, ProjectMeta } from './types'

/** One that is only a quote or an invoice is under Documents, until there is more to it: they have said yes, a day has been put to it, or work has been done. */
export const onlyPaper = (m: ProjectMeta) => m.only === 'paper' && !m.counts.certificates && !m.booked && !m.logged && m.status !== 'on' && m.status !== 'finished' && !m.papers?.some((x) => !x.direct && x.step === 'accepted')
/** The jobs that are shown, and counted, wherever they are listed: not another company's, nor what is in the archive, nor a bare quote unless it has been put in a folder. */
export const isListed = (m: ProjectMeta, f: Filing) => !m.from && !isAway(f, m.id) && (!onlyPaper(m) || !!folderOf(f, m.id))

/** What a line goes under. Those with a lower number come first; the rest go from A to Z. */
export interface Heading {
  label: string
  at?: number
  /** What tells it from another of the same name: two jobs called the same are not one. */
  key?: string
}
export interface Group<T> {
  key: string
  label: string
  rows: T[]
}

/** The same name typed with a different capital, or a space too many, is one heading and not two. */
const keyOf = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

/** A list under its headings. What is in each stays in the order it came in. */
export function underHeadings<T>(rows: readonly T[], of: (x: T) => Heading): Group<T>[] {
  const all = new Map<string, Group<T> & { at: number }>()
  for (const x of rows) {
    const h = of(x)
    const key = h.key ?? keyOf(h.label)
    const g = all.get(key)
    if (g) g.rows.push(x)
    else all.set(key, { key, label: h.label.trim(), at: h.at ?? 0, rows: [x] })
  }
  return [...all.values()].sort((a, b) => a.at - b.at || byName(a.label, b.label)).map(({ at: _at, ...g }) => g)
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** The day something was on, as it was where it was done. */
const dayOf = (iso: string): Date | undefined => {
  const d = /^\d{4}-\d\d-\d\d$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso)
  return isNaN(d.getTime()) ? undefined : d
}

/** The month of a date: the latest first, or the soonest first for what is still to come. */
export function monthOf(iso: string | undefined, soonest = false, none = 'No date'): Heading {
  const d = iso ? dayOf(iso) : undefined
  if (!d) return { label: none, at: 1e9 }
  const n = d.getFullYear() * 12 + d.getMonth()
  return { label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, at: soonest ? n : -n }
}

/** How long ago: today, yesterday, this week, and then the month. */
export function whenOf(iso: string | undefined, now = new Date()): Heading {
  const d = iso ? dayOf(iso) : undefined
  if (!d) return { label: 'No date', at: 1e9 }
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(d)) / 86400000)
  if (days <= 0) return { label: 'Today', at: -1e9 }
  if (days === 1) return { label: 'Yesterday', at: -1e9 + 1 }
  if (days < 7) return { label: 'In the last week', at: -1e9 + 2 }
  return monthOf(iso)
}

const words = (typed: string) => typed.toLowerCase().split(/\s+/).filter(Boolean)
/** Every word typed is somewhere in it. */
export const hasWords = (typed: string, text: string): boolean => {
  const all = text.toLowerCase()
  return words(typed).every((w) => all.includes(w))
}

// ───────────────────────── jobs ─────────────────────────

export type JobsBy = 'folders' | 'client' | 'status' | 'when' | 'kind' | 'none'
export type JobsOrder = 'worked' | 'name' | 'client' | 'new' | 'old'
export type JobsShow = 'all' | 'pinned' | 'late' | 'shared' | JobStatus

export const lateOn = (m: ProjectMeta, today: string): number => (m.dues ?? []).filter((d) => d < today).length

const SIDE_WORDS: Record<Side, string> = { build: 'build', certs: 'certificates only', paper: '' }

export function findJobs(rows: readonly ProjectMeta[], typed: string, f: Filing): ProjectMeta[] {
  if (!words(typed).length) return [...rows]
  return rows.filter((m) =>
    hasWords(typed, [m.name, m.ref, m.siteAddress, m.postcode, m.postcode?.replace(/\s/g, ''), m.clientName, m.sharedBy, m.status && JOB_STATUS[m.status]?.label, pathName(f, folderOf(f, m.id)), isAway(f, m.id) && 'archive', SIDE_WORDS[sideOf(m)], ...(m.certs ?? []).flatMap((c) => [lineShort(c), lineCut(c), c.no, certKind(kindOfForm(c.formId)).name]), ...(m.papers ?? []).flatMap((l) => [l.no, l.title, l.invoice?.no])].filter(Boolean).join(' ')),
  )
}

export const isShown = (m: ProjectMeta, show: JobsShow, f: Filing, today: string): boolean => {
  if (show === 'all') return true
  if (show === 'pinned') return isPinned(f, m.id)
  if (show === 'late') return !m.sharedBy && lateOn(m, today) > 0
  if (show === 'shared') return !!m.sharedBy
  return !m.sharedBy && m.status === show
}

/** In the order asked for, with the pinned ones at the top of it. */
export function inOrder(rows: readonly ProjectMeta[], order: JobsOrder, f: Filing): ProjectMeta[] {
  const later = (a: string | undefined, b: string | undefined) => (b ?? '').localeCompare(a ?? '')
  const by: Record<JobsOrder, (a: ProjectMeta, b: ProjectMeta) => number> = {
    worked: (a, b) => later(a.updated, b.updated),
    name: (a, b) => byName(a.name, b.name),
    // one with nobody down for it yet goes to the end
    client: (a, b) => Number(!a.clientName.trim()) - Number(!b.clientName.trim()) || byName(a.clientName, b.clientName) || byName(a.name, b.name),
    new: (a, b) => later(a.created, b.created),
    old: (a, b) => later(b.created, a.created),
  }
  return [...rows].sort((a, b) => Number(isPinned(f, b.id)) - Number(isPinned(f, a.id)) || by[order](a, b) || later(a.updated, b.updated))
}

/** What a job is, in the words of the list: the builds first, then the certificates with nothing drawn by what they are. */
export function kindOf(m: ProjectMeta): Heading {
  if (m.sharedBy) return { label: 'Copies shared with you', at: 99 }
  const side = sideOf(m)
  if (side === 'paper') return { label: SIDE.paper, at: 98 }
  if (side === 'build') return m.kind === 'site' ? { label: 'Sites', at: 2 } : { label: 'Houses and single buildings', at: 1 }
  const kinds = kindsOn(m)
  if (kinds.length === 1) return { label: certKind(kinds[0]).name, at: 10 + kindAt(kinds[0]) }
  return kinds.length ? { label: 'More than one kind of certificate', at: 50 } : { label: 'No certificate on it yet', at: 51 }
}

/** The jobs put apart: the builds, the ones that are only certificates, and what has come of a quote. Empty ones are left out. */
export const bySide = (rows: readonly ProjectMeta[]): { side: Side; rows: ProjectMeta[] }[] => (['build', 'certs', 'paper'] as const).map((side) => ({ side, rows: rows.filter((m) => sideOf(m) === side) })).filter((x) => x.rows.length > 0)

export function jobHeading(m: ProjectMeta, by: Exclude<JobsBy, 'folders' | 'none'>): Heading {
  if (by === 'client') return m.clientName.trim() ? { label: m.clientName } : { label: 'No client yet', at: 1 }
  if (by === 'when') return whenOf(m.updated)
  if (by === 'kind') return kindOf(m)
  const at = JOB_STATUSES.findIndex((s) => s.id === m.status)
  return at < 0 ? { label: 'Not set', at: 99 } : { label: JOB_STATUSES[at].label, at }
}
