// Answering for what the check found. Whoever was there has looked at it and says that it is right as it is: with their name
// and the day beside it, and a reason where a figure is over its limit. It stays in the list, to be looked at again, and is
// asked about afresh only where the thing itself has changed. What is kept of it when the certificate is issued is for the
// firm to read. It is never printed, and never goes to a customer.

import { create } from 'zustand'
import { tickOff, untick } from '../model/checked'
import { settingsOn } from '../model/company'
import { writer } from '../model/notes'
import { useStore } from '../model/store'
import type { Certificate, Checked, ID, Project } from '../model/types'
import { lookOver, saidThen, type CheckRow, type Looked } from './check'
import { writeIn } from './device'
import { formOf } from './forms'
import { dayWords } from './looks'
import { said } from './said'

/** What a row stands for: the same words may be about several circuits, and each of them is looked at by itself. */
const eachOf = (r: CheckRow): readonly CheckRow[] => r.each ?? [r]
/** What it says, without what it is about. r1 stays small: R1 is another reading. */
export const plainly = (r: CheckRow): string => {
  const t = r.about && r.text.startsWith(r.about) ? r.text.slice(r.about.length).replace(/^:\s*/, '') : r.text
  return /^r[12n]\b/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1)
}

/** It is right as it is. What the job has to say of the same circuit is answered on the job, so that it is said once and holds in both places. */
export function answerFor(d: Project, id: ID, rows: readonly CheckRow[], by?: string, why?: string): void {
  const c = d.certificates.find((x) => x.id === id)
  if (!c || (c.status === 'issued' && !c.from)) return
  const form = formOf(c)
  for (const r of rows.flatMap(eachOf)) tickOff(r.job ? d : c, { key: r.key, title: r.about ?? form?.sections.find((s) => s.id === r.section)?.title ?? '', text: plainly(r), ...(r.mark ? { mark: r.mark } : {}) }, by, why)
  c.updated = new Date().toISOString()
}

/** To be looked at again. One from before each had a name of its own goes by its words. */
export function lookAgain(d: Project, id: ID, rows: readonly CheckRow[]): void {
  const c = d.certificates.find((x) => x.id === id)
  if (!c || (c.status === 'issued' && !c.from)) return
  for (const r of rows.flatMap(eachOf)) {
    untick(r.job ? d : c, r.key)
    if (c.away) c.away = c.away.filter((t) => !saidThen(t, r.text))
  }
  if (!c.away?.length) delete c.away
  c.updated = new Date().toISOString()
}

/**
 * Moved to another job, its boards and circuits go by other names. What was looked at before it went and reads the same there
 * is still right as it is, with the same name, day and reason beside it.
 */
export function goesAlong(was: Certificate, from: Project, d: Project): void {
  const c = d.certificates.find((x) => x.id === was.id)
  const form = c && formOf(c)
  if (!c || !form) return
  const had = new Map(lookOver(form, was, from).fine.flatMap(eachOf).flatMap((r) => (r.was ? [[`${r.code} ${r.text}`, r.was] as const] : [])))
  if (!had.size) return
  for (const r of lookOver(form, c, d).open.flatMap(eachOf)) {
    const x = had.get(`${r.code} ${r.text}`)
    if (!x || !r.can) continue
    const on = r.job ? d : c
    tickOff(on, { key: r.key, title: x.title, text: x.text, ...(r.mark ? { mark: r.mark } : {}) }, x.by, x.why)
    on.checked![r.key].at = x.at
  }
}

/** Who looked at it and when, as it is said: "Sam Carter, 3 March 2027". */
export const whoWhen = (x: Pick<Checked, 'by' | 'at'>): string => [x.by, dayWords(dayOf(x.at))].filter(Boolean).join(', ')
/** The day it was where they are, whatever it was in Greenwich. */
const dayOf = (at: string) => {
  const d = new Date(at)
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const UNIT = '(?:MΩ|Ω|%|kW|kA|mA|mm²|ms|s|dB\\(A\\)|m|A|V)(?![A-Za-z²])'
const FIGURES = new RegExp(`\\d+(?:\\.\\d+)?\\s?${UNIT}`, 'g')
const PARTED = new RegExp(`(\\d) (?=${UNIT})`, 'g')
/** What it says, as it is shown: no figure is parted from its unit at the end of a line. */
export const unparted = (text: string): string => text.replace(PARTED, '$1\u00a0')
const NUMBERED = '[^\\s,:()]{0,8}\\d[^,:()]{0,16}'
const A_LOT = new RegExp(`\\b([a-z]{3,16}s (?:${NUMBERED}, ){2}${NUMBERED})(?:, ${NUMBERED})+ and ${NUMBERED}?(?=[:)]|\\.(?!\\d)| are )`, 'gi')
/** And as it is said on the bar, which has room for a few lines: of a great many circuits or items the first three are named, so that what is said of them is not pushed off it. The list names them all. */
export const inShort = (text: string): string => unparted(text.replace(A_LOT, (all, few: string) => (all.length > 44 ? `${few} and others` : all)))
/** What is said of one that somebody answered for and that has changed since: who, when, and what it was then. */
export function sinceThen(r: CheckRow): string {
  const was = r.was
  if (!was) return ''
  const now = plainly(r)
  const [old, is] = [was.text.match(FIGURES) ?? [], new Set(now.match(FIGURES) ?? [])]
  const gone = old.filter((x) => !is.has(x))
  const then = gone.length ? ` It was ${gone.join(' and ')}.` : was.text !== now ? ` It said: ${was.text}` : ''
  return `${was.by ? `${was.by} checked this on ${dayWords(dayOf(was.at))}` : `This was checked on ${dayWords(dayOf(was.at))}`}, and it has changed since.${then}${was.why ? ` The reason was: ${was.why}${/[.!?]$/.test(was.why) ? '' : '.'}` : ''}`
}

/**
 * What comes first when it is asked to go out from the page it is signed on: what it cannot go out with, then what there is to
 * look at that nobody has been shown, and then who signs it. Nothing goes out unsigned for being pressed on: somebody says that
 * it is to be signed on the printed copy.
 */
export function beforeIssue(open: readonly CheckRow[], signs: readonly string[], shown: ReadonlySet<string>, onPaper: boolean): { stop: CheckRow } | 'look' | 'sign' | undefined {
  const stop = open.find((r) => r.level === 'error')
  if (stop) return { stop }
  if (open.some((r) => !signs.includes(r.section) && !shown.has(r.key))) return 'look'
  return !onPaper && open.some((r) => signs.includes(r.section)) ? 'sign' : undefined
}

/** What is kept on the certificate of what was looked at before it went out: in words, for the firm to read again. What somebody put their name to comes first. */
export const acceptedOf = ({ open, fine }: Pick<Looked, 'open' | 'fine'>): string[] => [
  ...fine.flatMap((r) => (r.was ? [`${r.text.replace(/\.$/, '')} — checked${r.was.by ? ` by ${r.was.by}` : ''}, ${dayWords(dayOf(r.was.at))}${r.was.why ? `: ${r.was.why}` : ''}`] : [])),
  ...[...open, ...fine.filter((r) => !r.was)].map((r) => r.text),
]

/** Reasons that are a press away. What is only still to be filled in has others than a figure has. */
export const reasonsFor = (rows: readonly CheckRow[], departures: boolean): string[] =>
  rows.every((r) => r.gap)
    ? ['It does not apply here', 'It is not known', 'It is filled in on the printed copy', 'Agreed with the client']
    : [...(rows.some((r) => r.over) ? ['It is written up as an observation'] : []), 'Measured again, and it is right', 'It was there before this work', 'The maker’s instructions allow it', ...(departures ? ['It is written down as a departure'] : []), 'Agreed with the client']

/**
 * Its press, as the certificate stands now. The list may be a moment behind what has just been typed, or pressed, and a press
 * for a schedule holds the whole of it: what was true when the list was made is not written over what has been done since.
 */
export function pressFix(id: ID, r: CheckRow, setCert: (fn: (c: Certificate) => void) => void): void {
  const { project: p } = useStore.getState()
  const at = p?.certificates.find((x) => x.id === id)
  const form = at && formOf(at)
  if (!p || !form) return
  const now = lookOver(form, at, p)
  const values = [...now.open, ...now.know].find((x) => x.key === r.key)?.fix?.values
  if (!values) return
  // a copy of its own: what is written in is written on again by whoever types next
  setCert((c) => writeIn(c, structuredClone(values), r.code))
  said(r.fix!.says ?? 'Put right')
}

// ───────── Asking who says so, and why ─────────

export interface Asking {
  /** The certificate. */
  id: ID
  rows: readonly CheckRow[]
  /** The others in the list that are the same thing of another circuit: one reason may do for all of them. */
  like: readonly CheckRow[]
  /** Nobody has said yet whose phone this is. */
  who: boolean
  /** A reason is wanted. */
  why: boolean
  then?: () => void
}
/** What is being asked just now: the sheet for it is there once, over whatever it was asked from. */
export const useAsking = create<{ on?: Asking }>(() => ({}))
export const askNoMore = (): void => useAsking.setState({ on: undefined })

/** They would rather not say who they are: it is not asked again until the app is opened again. */
let nameless = false
export const leaveNameOut = (): void => void (nameless = true)

const settingsNow = () => {
  const { project, settings } = useStore.getState()
  return project ? settingsOn(project, settings) : settings
}

const SAY_WHY = 'Say why'
/** Kept, and said, with a way to take it back and one to say why. */
export function keepAnswer(id: ID, rows: readonly CheckRow[], why?: string): void {
  const { mutate, toastUndo } = useStore.getState()
  const by = writer(settingsNow())
  mutate((d) => answerFor(d, id, rows, by, why))
  // as many as were in the list: one that is about several circuits is one of them
  const n = rows.length
  // once the change itself has gone in
  window.setTimeout(() => toastUndo(n > 1 ? `${n} checked` : 'Checked', why ? undefined : { label: SAY_WHY, run: () => useAsking.setState({ on: { id, rows, like: [], who: false, why: true } }) }), 0)
}

/** It is over its limit, so somebody says why it is right. */
export const wantsWhy = (r: Pick<CheckRow, 'level' | 'over'>): boolean => r.level === 'error' || !!r.over

/** "It is fine": done at once for what is only pointed out. A figure over its limit is asked about first, and so is whose phone it is, where several share the app and nobody has said. */
export function itIsFine(id: ID, rows: readonly CheckRow[], o: { like?: readonly CheckRow[]; then?: () => void } = {}): void {
  const s = settingsNow()
  const who = !nameless && !writer(s) && s.engineers.some((e) => e.name.trim())
  const why = rows.some(wantsWhy)
  if (who || why) {
    // what is still being said of the one before: why that one is fine is not what is asked now
    const told = useStore.getState().said
    if (told?.more?.label === SAY_WHY) useStore.setState({ said: { ...told, more: undefined } })
    return useAsking.setState({ on: { id, rows, like: o.like ?? [], who, why, then: o.then } })
  }
  keepAnswer(id, rows)
  o.then?.()
}

/** What it is called to say that a row is right. Beside a press that fills in what is blank, as "This is what is there", "Confirmed" or "Today" do, "It is fine" would read as the same thing, and it is the opposite: nothing is filled in. */
export const fineWords = (r: Pick<CheckRow, 'gap' | 'say' | 'fix'>): string => (r.say || (r.gap && r.fix) ? 'Leave it' : 'It is fine')

/** The others in the list that say the same thing of another circuit, or of another line. */
export const likeIt = (list: readonly CheckRow[], r: CheckRow): CheckRow[] => list.filter((x) => x !== r && x.code === r.code && x.level === r.level && !!x.can)
