// What there is to do, for every job at once and without opening any of them: it is all drawn from the jobs' own lines.
// Each thing has one button that does what comes next. And the same for one job: the next thing to do on it.

import { lineTitle } from '../certs/kinds'
import { dueState, runsFrom } from '../certs/due'
import { familyOf, nextWord } from '../certs/names'
import { bare, inOneLine, isSamePlace, splitAddress } from './address'
import { byName, isAway } from './filing'
import { bookedWord, daysOf, daysTo, dayTitle, dayWord } from './dates'
import { whoWhere } from './party'
import { money } from './basics'
import { paperRows, type PaperKind, type PaperRow } from './paperrows'
import type { CertLine, Filing, ID, ProjectMeta } from './types'

export type Does = 'open' | 'materials' | 'book' | 'log' | 'cert' | 'certs' | 'bill' | 'send' | 'ask' | 'remind' | 'tell' | 'done' | 'job' | 'assets' | 'archive'

export interface Next {
  does: Does
  label: string
  paper?: { id: ID; kind: PaperKind }
  cert?: ID
  note?: ID
  /** One of the jobs on it. */
  job?: ID
}

/** What a certificate in the list is called: its form, or what was said of one from outside, and its number. */
export const certName = (c: Pick<CertLine, 'formId' | 'file' | 'no'>): string => {
  const { what, no } = lineTitle(c)
  return `${what} ${no}`.trim()
}

const paperName = (r: PaperRow) => `${r.kind === 'invoice' ? 'invoice' : 'quote'} ${r.no}`.trim()
const isOurs = (m: ProjectMeta) => !m.sharedBy && !m.from
const notStarted = (m: ProjectMeta) => !m.status || m.status === 'quoted' || m.status === 'booked'
const under = (m: ProjectMeta) => m.status === 'on' || (m.progress !== undefined && m.progress > 0 && m.progress < 100)

/** The next thing to do on a job, by where it has got to. None where there is nothing in particular. */
export function nextStep(m: ProjectMeta, today: string): Next | undefined {
  if (!isOurs(m)) return undefined
  const papers = m.papers ?? []
  if (m.status === 'paid') return { does: 'archive', label: 'Archive it' }
  const late = papers.find((x) => x.invoice?.step === 'sent' && x.invoice.due < today && (daysSince(x.invoice.asked, today) ?? 99) >= AGAIN)
  if (late) return { does: 'remind', label: 'Remind them', paper: { id: late.id, kind: 'invoice' } }
  const unsent = papers.find((x) => x.invoice?.step === 'draft' && x.total > 0)
  if (m.status === 'finished' || (m.progress === 100 && m.status !== 'invoiced')) {
    const draft = m.certs?.find((c) => c.status !== 'issued' && !c.old)
    if (draft) return { does: 'cert', label: 'Finish the certificate', cert: draft.id }
    if (!m.certs?.length && m.counts.circuits > 0) return { does: 'certs', label: 'Certificate' }
    if (unsent) return { does: 'send', label: 'Send the invoice', paper: { id: unsent.id, kind: 'invoice' } }
    if (!papers.some((x) => x.invoice)) return { does: 'bill', label: 'Invoice' }
    return undefined
  }
  if (m.status === 'invoiced') return unsent ? { does: 'send', label: 'Send the invoice', paper: { id: unsent.id, kind: 'invoice' } } : undefined
  if (under(m) || (m.booked && daysOf(m.booked).includes(today))) return m.logged === today ? undefined : { does: 'log', label: 'Log today' }
  if (!m.booked && (m.status === 'booked' || papers.some((x) => !x.direct && x.step === 'accepted'))) return { does: 'book', label: 'Book it in' }
  return undefined
}

/** Asked or reminded this many days ago, it is worth doing again. */
const AGAIN = 7
/** A quote is given this many days before it is asked after. */
const QUIET = 7
const daysSince = (day: string | undefined, today: string): number | undefined => (day ? daysTo(day.slice(0, 10), today) : undefined)

export interface DayLine {
  /** What is put away when it is not wanted: the thing, and the day it is about, so that something new about it still shows. */
  key: string
  m: ProjectMeta
  about: 'booked' | 'yes' | 'job' | 'note' | 'late' | 'missed' | 'bill' | 'draft' | 'quote' | 'week' | 'test' | 'kit' | 'unsent'
  title: string
  say: string
  tone?: 'bad' | 'warn' | 'ok'
  next: Next
}

/** What matters most comes first. */
const ORDER: DayLine['about'][] = ['booked', 'yes', 'late', 'job', 'note', 'missed', 'week', 'draft', 'bill', 'quote', 'unsent', 'test', 'kit']

const ofJob = (m: ProjectMeta) => m.name || m.clientName || 'No name'

/** Whoever does one of these goes over all there is of its sort at a place. A round of appliances, the test of a charger and what was put in since may each be of others than the first, and a list does not say which. */
const OVER_ALL = /^(eicr|visual|fire-(domestic-)?service|el-(existing|periodic|monthly)|pv-inspect)$/
/**
 * The certificates whose next one has been done since on another job, for the same people at the same place: there is nobody to be
 * told that it is due. It was done by a later one of the sort that is for all of it and says itself when the next is: about the
 * wiring a report on the whole, and a monthly test does for nothing but the one of the month before. On one job that is known
 * already, and such a line has no date (see followedBy in certs/follow.ts). `of`: the ones that are asked about.
 */
export function doneSince(index: readonly ProjectMeta[], of: (c: CertLine) => boolean = () => true): Set<ID> {
  const all = index.filter(isOurs).flatMap((m) => (m.certs ?? []).flatMap((c) => (c.due && c.issued && !c.old ? [{ m, c, sort: familyOf(c.formId, typeof c.file === 'string' ? c.file : '') }] : [])))
  type One = (typeof all)[number]
  const out = ({ c }: One) => (runsFrom(c) ?? c.issued!).slice(0, 10)
  const every = (x: One) => daysTo(out(x), x.c.due!)
  const who = ({ m, c }: One) => (c.client || m.clientName).trim().toLowerCase()
  const at = ({ m, c }: One) => (c.address ? { address: c.address } : { address: m.siteAddress, postcode: m.postcode })
  // the ones that can be the same sort at the same place, so that each is held against a few and not against every one there is. Of one with no address nobody can say where it was
  const key = (x: One) => {
    const place = bare(splitAddress(at(x).address, at(x).postcode).address)
    return place.trim() && x.sort + place
  }
  const alike = new Map<string, One[]>()
  for (const x of all) {
    const k = key(x)
    const those = alike.get(k)
    if (those) those.push(x)
    else if (k) alike.set(k, [x])
  }
  const does = (n: One, x: One) =>
    OVER_ALL.test(n.c.formId) && n.m.id !== x.m.id && n.c.id !== x.c.id && out(n) > out(x) && n.c.due! > x.c.due! &&
    (x.sort !== 'circuits' || (n.c.formId === 'eicr' && /^(Whole|Every|$)/.test(n.c.covers ?? '')) || (n.c.formId === 'visual' && x.c.formId === 'visual')) &&
    (x.sort !== 'emergency' || every(n) * 1.25 > every(x)) &&
    (!who(n) || !who(x) || who(n) === who(x)) &&
    isSamePlace(at(n), at(x))
  return new Set(all.filter((x) => of(x.c) && alike.get(key(x))?.some((n) => does(n, x))).map((x) => x.c.id))
}

/**
 * Everything there is to do, the most pressing first, and never many of one kind before the first of another. What has
 * been put away is left out, and what is in the archive counts only for money and for tests that come due.
 */
export function toDo(index: readonly ProjectMeta[], f: Filing, today: string, putBy: readonly string[] = []): DayLine[] {
  const out: (DayLine & { at: string })[] = []
  const had = new Set<string>()
  // a job kept in two versions has the same certificates and notes in both: there is still only one thing to do
  const add = (at: string, line: DayLine) => {
    if (had.has(line.key)) return
    had.add(line.key)
    out.push({ ...line, at })
  }
  const mine = index.filter(isOurs)
  const rows = paperRows(mine, today)
  // somebody who has never made an invoice here does it somewhere else
  const bills = rows.some((r) => r.kind === 'invoice')
  const near = (c: CertLine) => !!c.due && ['soon', 'overdue'].includes(dueState(c.due, today, runsFrom(c)))
  const done = doneSince(mine, near)
  for (const m of mine) {
    const away = isAway(f, m.id)
    for (const c of m.certs ?? [])
      if (c.due && near(c) && !done.has(c.id)) {
        const reach = m.client?.phone.trim() || m.client?.email.trim()
        const late = c.due < today
        add(String(Math.abs(daysTo(today, c.due))).padStart(6, '0'), {
          key: `test:${c.id}:${c.due}`,
          m,
          about: 'test',
          title: `Next ${nextWord(c.formId)} ${late ? 'was due' : 'due'} ${dayWord(c.due, today)}`,
          say: [certName(c), c.client || m.clientName, inOneLine(c.address ?? m.siteAddress)].filter(Boolean).join(' · '),
          tone: late ? 'warn' : undefined,
          next: reach ? { does: 'tell', label: 'Tell them', cert: c.id } : { does: 'cert', label: 'Look at it', cert: c.id },
        })
      }
    if (away) continue
    if (m.booked) {
      const days = daysOf(m.booked)
      const n = days.indexOf(today)
      const to = daysTo(today, m.booked.day)
      const over = m.status === 'finished' || m.status === 'invoiced' || m.status === 'paid'
      if (n >= 0 && !over)
        add('', { key: `booked:${m.id}:${today}`, m, about: 'booked', title: ofJob(m), say: [days.length > 1 ? `Day ${n + 1} of ${days.length}` : 'Booked in for today', whoWhere(m, true)].filter(Boolean).join(' · '), tone: 'ok', next: m.logged === today ? { does: 'open', label: 'Open' } : { does: 'log', label: 'Log today' } })
      else if (to > 0 && to <= 7 && !over) add(m.booked.day, { key: `week:${m.id}:${m.booked.day}`, m, about: 'week', title: ofJob(m), say: [dayTitle(m.booked.day, today) + bookedWord(m.booked, today).slice(dayWord(m.booked.day, today).length), whoWhere(m, true)].filter(Boolean).join(' · '), next: m.counts.points ? { does: 'materials', label: 'Materials' } : { does: 'open', label: 'Open' } })
      else if (days[days.length - 1] < today && notStarted(m) && (m.logged ?? '') < m.booked.day) add(m.booked.day, { key: `missed:${m.id}:${m.booked.day}`, m, about: 'missed', title: ofJob(m), say: [`Was booked in for ${bookedWord(m.booked, today)}`, whoWhere(m, true)].filter(Boolean).join(' · '), tone: 'warn', next: { does: 'book', label: 'Change the day' } })
    }
    for (const j of m.jobs ?? [])
      if (j.urgent || (j.due && daysTo(today, j.due) <= 7))
        add(j.urgent ? '' : j.due!, {
          key: `job:${j.id}:${j.due ?? ''}`,
          m,
          about: 'job',
          title: j.name,
          // the build it is on comes first: it may be any of them
          say: [ofJob(m), j.urgent && 'Urgent', j.due && (j.due < today ? `Was wanted ${dayWord(j.due, today)}` : `Wanted ${dayWord(j.due, today)}`), j.who].filter(Boolean).join(' · '),
          tone: j.urgent || (j.due && j.due < today) ? 'bad' : undefined,
          next: { does: 'job', label: 'Look at it', job: j.id },
        })
    for (const n of m.todo ?? [])
      if (daysTo(today, n.due) <= 7)
        add(n.due, { key: `note:${n.id}:${n.due}`, m, about: 'note', title: n.text || 'A note with no words yet', say: [n.due < today ? `Was for ${dayWord(n.due, today)}` : `For ${dayWord(n.due, today)}`, ofJob(m)].join(' · '), tone: n.due < today ? 'bad' : n.due === today ? 'warn' : undefined, next: { does: 'done', label: 'Done', note: n.id } })
    for (const c of m.certs ?? [])
      if (c.status !== 'issued' && !c.old) add(byLatest(c.updated), { key: `draft:${c.id}`, m, about: 'draft', title: certName(c), say: [c.status === 'complete' ? 'Ready to issue' : 'Not finished', ofJob(m)].join(' · '), next: { does: 'cert', label: c.status === 'complete' ? 'Issue it' : 'Carry on', cert: c.id } })
    if (bills && m.status === 'finished' && !(m.papers ?? []).some((x) => x.invoice)) add(byLatest(m.updated), { key: `bill:${m.id}`, m, about: 'bill', title: ofJob(m), say: ['Finished, with no invoice yet', whoWhere(m, true)].filter(Boolean).join(' · '), next: { does: 'bill', label: 'Invoice' } })
    if (m.kit && ['soon', 'overdue'].includes(dueState(m.kit, today))) add(m.kit, { key: `kit:${m.id}:${m.kit}`, m, about: 'kit', title: `Equipment ${m.kit < today ? 'was due' : 'due'} a service ${dayWord(m.kit, today)}`, say: ofJob(m), tone: m.kit < today ? 'warn' : undefined, next: { does: 'assets', label: 'See what' } })
  }
  for (const r of rows) {
    const m = r.job
    const paper = { id: r.line.id, kind: r.kind }
    const who = r.who.trim() || ofJob(m)
    const what = [paperName(r).replace(/^./, (c) => c.toUpperCase()), r.title !== who && r.title].filter(Boolean).join(' · ')
    if (r.state === 'late') {
      const asked = r.line.invoice?.asked
      // nobody is chased for a job that is said to be paid for
      if (m.status === 'paid' || (daysSince(asked, today) ?? 99) < AGAIN) continue
      add(r.line.invoice!.due, { key: `late:${m.id}:${r.line.id}:${asked ?? r.line.invoice!.due}`, m, about: 'late', title: `${who} owes ${money(r.left)}`, say: [what, asked ? `reminded ${dayWord(asked, today)}` : `was due ${dayWord(r.line.invoice!.due, today)}`].filter(Boolean).join(' · '), tone: 'bad', next: { does: 'remind', label: 'Remind them', paper } })
    } else if (r.kind === 'quote' && r.state === 'accepted') {
      // it goes on being booked in, done and charged for as a job
      if (!m.booked && notStarted(m) && !isAway(f, m.id)) add(byLatest(r.line.answer ?? r.date), { key: `yes:${m.id}:${r.line.id}`, m, about: 'yes', title: `${who} said yes`, say: [money(r.total), what].join(' · '), tone: 'ok', next: { does: 'book', label: 'Book it in' } })
    } else if (r.kind === 'quote' && (r.state === 'waiting' || r.state === 'old')) {
      const sent = r.line.asked ?? r.line.sent ?? r.date
      if ((daysSince(sent, today) ?? 0) < QUIET) continue
      add(sent, { key: `quote:${m.id}:${r.line.id}:${sent.slice(0, 10)}`, m, about: 'quote', title: `No answer from ${who}`, say: [money(r.total), what, r.line.asked ? `asked ${dayWord(r.line.asked, today)}` : `sent ${dayWord(sent.slice(0, 10), today)}`, r.state === 'old' && `stood until ${dayWord(r.line.until, today)}`].filter(Boolean).join(' · '), next: { does: 'ask', label: 'Ask them', paper } })
    } else if (r.state === 'draft' && r.total > 0 && !isAway(f, m.id)) add(byLatest(r.date), { key: `unsent:${m.id}:${r.line.id}:${r.kind}`, m, about: 'unsent', title: `${paperName(r).replace(/^./, (c) => c.toUpperCase())} is not sent`, say: [money(r.total), who, r.title !== who && r.title].filter(Boolean).join(' · '), next: { does: 'send', label: 'Send it', paper } })
  }
  const gone = new Set(putBy)
  const lines = out.filter((x) => !gone.has(x.key)).sort((a, b) => ORDER.indexOf(a.about) - ORDER.indexOf(b.about) || a.at.localeCompare(b.at) || byName(a.title, b.title))
  // two of a kind, and then what else there is before the rest of them. What is on today always comes first
  const n = new Map<string, number>()
  const turn = (x: DayLine) => {
    if (x.about === 'booked') return 0
    const i = n.get(x.about) ?? 0
    n.set(x.about, i + 1)
    return Math.floor(i / 2)
  }
  return lines
    .map((x) => ({ x, turn: turn(x) }))
    .sort((a, b) => a.turn - b.turn)
    .map(({ x: { at: _at, ...line } }) => line)
}

/** So that the latest sorts first among things that otherwise go by the soonest. */
const byLatest = (iso: string) => String(9e12 - (Date.parse(iso) || 0)).padStart(14, '0')

/** The most that are remembered as put away: long enough for anything that could still come up. */
const KEPT = 400
export const putAwayToo = (putBy: readonly string[] | undefined, key: string): string[] => [...(putBy ?? []).filter((k) => k !== key), key].slice(-KEPT)

/** What is booked in on some of the same days as this, to be seen while a day is being chosen. */
export function alsoOn(index: readonly ProjectMeta[], id: ID, day: string, days = 1): ProjectMeta[] {
  const want = new Set(daysOf({ day, days }))
  return index.filter((m) => m.id !== id && isOurs(m) && m.booked && m.status !== 'finished' && m.status !== 'invoiced' && m.status !== 'paid' && daysOf(m.booked).some((d) => want.has(d))).sort((a, b) => a.booked!.day.localeCompare(b.booked!.day))
}
