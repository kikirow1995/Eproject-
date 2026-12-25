// What goes along with a day in the daily log: the job moves on with it, what held it up is kept as a note that can be
// ticked off, and a job sheet or an invoice can start from it.

import { keepExtras } from './extras'
import { addNote, guessKind, isOpen, removeNote } from './notes'
import { daysSorted, editDay, lastDay, logDay, moveOn, overall, type DayEntry } from './progress'
import type { DayLog, Extra, ID, Project } from './types'

/** Finished, as near as rounding lets it say so. */
const DONE = 99.95

/** Only the newest day can move the stages: an older one is history. */
export const movesStages = (p: Project, id?: ID): boolean => !id || lastDay(p.progress)?.id === id

/** Save a day: a new one, or one that is being put right. */
export function saveDay(p: Project, e: DayEntry, id?: ID): DayLog {
  const was = overall(p.progress)
  const old = p.progress?.days.find((d) => (id ? d.id === id : d.date === e.date && d.engineer.trim().toLowerCase() === e.engineer.trim().toLowerCase()))
  const said = old?.holdUps
  if (movesStages(p, id)) logDay(p, e, id)
  else editDay(p, id!, e)
  // by its place in the job, not as it was handed back: what goes in the job is a copy
  const day = p.progress!.days.find((d) => d.id === (old?.id ?? p.progress!.days[p.progress!.days.length - 1].id))!
  if (day.holdUps !== said) keepHold(p, day)
  if (!old) moveOn(p, 'on')
  if (p.progress!.stages.length && was < DONE && overall(p.progress) >= DONE) moveOn(p, 'finished')
  return day
}

/** What is holding the job up is a note of its own, so that it can be ticked off. It follows the day's words when they are put right. */
function keepHold(p: Project, d: DayLog): void {
  const note = d.held ? p.notebook?.find((n) => n.id === d.held) : undefined
  if (d.held && !note) return
  if (!d.holdUps) {
    // one that has been dealt with did hold the job up, and stays
    if (note && isOpen(note)) {
      removeNote(p, note.id)
      delete d.held
    }
    return
  }
  const who = guessKind(d.holdUps)?.who
  if (note) Object.assign(note, { text: d.holdUps, ...(who ? { who } : {}) })
  else d.held = addNote(p, { kind: 'waiting', text: d.holdUps, ...(who ? { who } : {}), ...(d.engineer ? { by: d.engineer } : {}) }).id
}

/** The words in a box when the day turns out to have an entry already: what has been typed stays, after what was there. */
export const addWords = (was: string, typed: string): string => (!typed.trim() ? was : !was.trim() || typed.includes(was.trim()) ? typed : `${was.trim()}\n${typed}`)

/** What a day's sheet was opened with of the things used, put back as it was left. The rest of what the job takes is not touched. */
export function putUsed(p: Project, had: readonly Extra[], left: readonly Extra[], day: string): void {
  const ids = new Set(had.map((x) => x.id))
  keepExtras(p, [...(p.extras ?? []).filter((x) => !ids.has(x.id)), ...left.map((x) => ({ ...x, day }))])
}

export interface WorkDone {
  /** The first and the last day of it, yyyy-mm-dd. */
  from: string
  to: string
  hours: number
  engineers: string[]
  /** What was done, in the words of the log, oldest first. */
  words: string
  /** What is still holding it up. */
  waiting: string
  materials: Pick<Extra, 'text' | 'qty'>[]
}

/**
 * What the daily log says of the work, for a job sheet: on one day, on the days after one, or all of it. Undefined
 * where nothing has been written down.
 */
export function workDone(p: Project, o: { day?: string; since?: string } = {}): WorkDone | undefined {
  const within = (day: string) => (o.day ? day === o.day : !o.since || day > o.since)
  const days = daysSorted(p.progress ?? { stages: [], days: [] }).filter((d) => within(d.date))
  // something used that was not put down to a day is told with the whole of it only
  const used = (p.extras ?? []).filter((x) => x.at === 'used' && !!x.text.trim() && x.qty > 0 && (x.day ? within(x.day) : !o.day && !o.since))
  if (!days.length && !used.length) return undefined
  const dates = [...days.map((d) => d.date), ...used.flatMap((x) => x.day ?? [])].sort()
  const names = new Map<string, string>()
  for (const d of days) if (d.engineer.trim()) names.set(d.engineer.trim().toLowerCase(), names.get(d.engineer.trim().toLowerCase()) ?? d.engineer.trim())
  const stillOn = (d: DayLog) => (d.held ? (p.notebook ?? []).some((n) => n.id === d.held && isOpen(n)) : d.id === lastDay(p.progress)?.id)
  return {
    from: dates[0] ?? '',
    to: dates[dates.length - 1] ?? '',
    hours: Math.round(days.reduce((n, d) => n + d.hours, 0) * 100) / 100,
    engineers: [...names.values()],
    words: days.map((d) => d.notes.trim()).filter(Boolean).join('\n'),
    waiting: days.filter((d) => d.holdUps.trim() && stillOn(d)).map((d) => d.holdUps.trim()).join('\n'),
    materials: used.map((x) => ({ text: x.text, qty: x.qty })),
  }
}
