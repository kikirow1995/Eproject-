// What a document is called once it is a file, wherever in either half of the app it is saved or sent from: what it is, the number of its job, and a
// number of its own, as CERT-CP-27-0042-1. The next certificate for that job is 2, and so on. One that has been saved from this device keeps what it
// was called then, so that the latest of it takes the place of the one before and is never a second copy. The rest are numbered from the oldest on,
// which comes to the same on any other device.

import { type DocKind, type Listed, theOne } from '../model/doc'
import { remember, remembered } from './kv'

export type Sort = DocKind | 'build'
/** What each of them begins with. */
export const FRONT: Record<Sort, string> = { quote: 'QUOTE', invoice: 'INVOICE', certificate: 'CERT', report: 'REPORT', drawing: 'DRAWING', other: 'DOC', build: 'BUILD' }

export interface Thing {
  /** What it is known by, on either side. The first is its own. */
  ids: readonly string[]
  sort: Sort
  job_no: string
  /** The day of it: the oldest is numbered first. */
  on: string
  /** What the file of it is called already, for one that was kept as a file. */
  file?: string
}
/** Nothing that a folder, the shortcut or another sort of computer would take for something else. */
const tidy = (s: string): string => s.normalize('NFC').toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60)
export const frontOf = (x: Pick<Thing, 'sort' | 'job_no'>): string => `${FRONT[x.sort]}-${tidy(x.job_no) || 'NO-JOB'}`
/** Whether that is a name of this front with a number of its own behind it. */
const fits = (name: string | undefined, front: string): name is string => !!name && name.startsWith(`${front}-`) && /^\d+$/.test(name.slice(front.length + 1))

/** What each of them is called, by all that it is known by. `kept`: what was saved from here already, which nothing else is called even once that has been deleted. */
export function namesOf(list: readonly Thing[], kept: Readonly<Record<string, string>> = keptNames()): Map<string, string> {
  const out = new Map<string, string>()
  const mine = new Set<string>()
  const call = (x: Thing, name: string) => {
    mine.add(name)
    for (const id of x.ids) out.set(id, name)
  }
  const left = (some: readonly Thing[], was: (x: Thing) => readonly (string | undefined)[]) =>
    some.filter((x) => {
      const front = frontOf(x)
      const name = was(x).find((n) => fits(n, front) && !mine.has(n))
      if (name) call(x, name)
      return !name
    })
  const rest = left(left(list, (x) => [x.file]), (x) => x.ids.map((id) => kept[id]))
  const used = new Set([...Object.values(kept), ...mine])
  const next = new Map<string, number>()
  for (const x of [...rest].sort((a, b) => (a.on === b.on ? (a.ids[0] < b.ids[0] ? -1 : 1) : a.on < b.on ? -1 : 1))) {
    const front = frontOf(x)
    let n = next.get(front) ?? 1
    while (used.has(`${front}-${n}`)) n++
    next.set(front, n + 1)
    call(x, `${front}-${n}`)
  }
  return out
}

const KEPT = 'cp-named'
/** As many as are remembered: the ones from longest ago are forgotten first. */
const MOST = 6000
export function keptNames(): Record<string, string> {
  try {
    return (JSON.parse(remembered(KEPT) ?? 'null') as Record<string, string> | null) ?? {}
  } catch {
    return {}
  }
}
export function keepName(ids: readonly string[], name: string): void {
  const kept = keptNames()
  if (ids.every((id) => kept[id] === name)) return
  for (const id of ids) {
    delete kept[id]
    kept[id] = name
  }
  remember(KEPT, JSON.stringify(Object.fromEntries(Object.entries(kept).slice(-MOST))))
}

/** What one of them is called from now on. `list`: all that there are, for what the others are called, and which job each is for. One that is not among them yet comes after them. */
export function nameFor(one: Thing, list: readonly Thing[], keep = true): string {
  const same = (x: Thing) => x.ids.some((id) => one.ids.includes(id))
  const was = list.find(same)
  const it: Thing = was ? { ...was, ids: [...new Set([...one.ids, ...was.ids])], job_no: was.job_no || one.job_no } : { ...one, on: '~' }
  const name = namesOf([...list.filter((x) => !same(x)), it]).get(one.ids[0])!
  if (keep) keepName(it.ids, name)
  return name
}

/** One of the list of documents. Where it is in both halves it is known by what it is in each. */
export const thingOf = (d: Listed): Thing => {
  const one = theOne(d)
  return { ids: [...new Set([one.key, d.key, d.also?.key, d.link].filter((x) => x !== undefined))], sort: d.kind, job_no: d.job_no || one.job_no, on: one.on, ...(one.file ? { file: one.file } : {}) }
}
/** All that are finished. A draft is given its number once it is looked at or sent. */
export const thingsOf = (list: readonly Listed[]): Thing[] => list.filter((d) => !d.draft).map(thingOf)
export const buildThing = (b: { id: string; ref: string; on?: string }): Thing => ({ ids: [`b:${b.id}`], sort: 'build', job_no: b.ref, on: b.on ?? '' })

/** The name with the ending that the file had. */
export const withEnd = (name: string, was: string): string => `${name}${/(\.eproject\.json|\.[a-z0-9]{2,5})$/i.exec(was)?.[0].toLowerCase() ?? '.pdf'}`
