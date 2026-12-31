// The lines of a table on the quick way through a certificate: which boxes of a line are asked for and which can wait, what a
// line says in a few words, and what can be put down a whole column at one press. No screen code, so that it can be tested.

import { mayBeToday, toneOf } from './answers'
import { isCrossed } from './lists'
import { againstPass } from './looks'
import { offered } from './quick'
import { gapsOn, goodIn, leftOut, notFor } from './quickSteps'
import { blank, isCode, notHere, rowsOf, tblKey, type ColumnDef, type Row } from './schema'
import { boxesOf, goOn, isNumber, isResult, newLine, saysMore, type Table } from './tables'

type Data = Record<string, unknown>

/** The unit a heading has in brackets, and the heading without it: "Earth continuity (Ω)". */
export function unitIn(label: string): [name: string, unit: string | undefined] {
  const m = /^(.*\S)\s*\(([^()]{1,8})\)$/.exec(label)
  return m && UNITS.has(m[2]) ? [m[1], m[2]] : [label, undefined]
}
const UNITS = new Set(['Ω', 'MΩ', 'V', 'A', 'mA', 'kA', 'kW', 'W/m²', 'mm²', 'ms'])
/** A box for a figure: it has the number pad. */
export const isFigure = (c: ColumnDef): boolean => !c.type && (!!unitIn(c.label)[1] || /^(minutes|year made|modules|quantity\b.*|qty)$/i.test(c.label))

/** Where there is something to be said about a line, or something was done about it. */
const isAbout = (c: ColumnDef) => c.id === 'notes' || c.id === 'remarks' || c.id === 'comments' || c.id === 'action'
/** Something on it was not right. */
export const isBad = (t: Table, r: Row): boolean => boxesOf(t).some((c) => isResult(c) && (isCrossed(r[c.id]) || /^(unsatisfactory|urgent)/i.test(r[c.id] ?? '')))

/**
 * The boxes of a line that are asked for, and the rest of them. Asked for is what a line is not finished without, what the
 * form says is different every time, its number where it has none yet, its results, and whatever somebody has filled in on
 * any line so far: once the make of one thing is written down, the make of the next is asked for. What the job knew of its
 * own does not count. Where the form marks none as different every time, what it is and where, and what there are answers to
 * press for, are asked for as well.
 */
export function asksOn(t: Table, rows: readonly Row[], r: Row): { ask: ColumnDef[]; rest: ColumnDef[] } {
  const cols = boxesOf(t)
  const marked = cols.some((c) => c.ask)
  const used = (c: ColumnDef) => !c.auto && [...rows.filter((x) => !x.rid), ...(r.rid ? [] : [r])].some((x) => !blank(x[c.id]) && !notHere(x[c.id]) && x[c.id] !== c.usual)
  const words = cols.filter((c) => !c.type && !isNumber(c) && !isResult(c) && !isAbout(c)).slice(0, 2)
  const why = isBad(t, r) || leftOut(r)
  const ask = cols.filter((c) => !notFor(t, c, r) && (c.need || c.ask || (isNumber(c) && blank(r[c.id])) || !!goodIn(c) || (!isNumber(c) && used(c)) || (isAbout(c) && why) || t.fixed || (cols.length < 7 && !isNumber(c)) || (!marked && (words.includes(c) || (!isAbout(c) && (!!c.options || (isResult(c) && !c.type && offered(c, []).length > 0)))))))
  return { ask, rest: cols.filter((c) => !ask.includes(c)) }
}

export interface LineWords {
  no: string
  title: string
  more: string
  /** How bad it is, where the line is about something that was given a code. */
  code?: string
}
/** The boxes of a line that say what it is, and what was read on it. */
function saysOn(t: Table, r: Row): ColumnDef[] {
  const cols = boxesOf(t)
  const [number, coded] = [cols.find((c) => isNumber(c)), cols.find((c) => c.type === 'select' && isCode(r[c.id]))]
  return cols.filter((c) => c !== number && c !== coded && !isAbout(c) && c.type !== 'tick' && c.type !== 'date' && !goodIn(c) && !blank(r[c.id]) && !notHere(r[c.id]) && !/^[—–-]$/.test(r[c.id]) && r[c.id] !== c.usual)
}
/** Which of the zones it is in: it shares that with the others there. */
const isZone = (c: ColumnDef): boolean => /^zone$/i.test(c.label.trim())
/** The box that a line goes by the words of. A figure is nothing to be called by: a string of twelve modules is String 1, and not 12. Nor is its zone. */
export const titleOf = (t: Table, r: Row): ColumnDef | undefined => saysOn(t, r).find((c) => !isResult(c) && !isFigure(c) && !isZone(c))
/** What a line says in a few words: its number, what it is, and what else there is to know it by. */
export function lineWords(t: Table, r: Row, i: number): LineWords {
  const cols = boxesOf(t)
  const number = cols.find((c) => isNumber(c))
  const coded = cols.find((c) => c.type === 'select' && isCode(r[c.id]))
  const says = saysOn(t, r)
  // where the form has the lines on it already, each figure goes by the name of its column
  const named = t.fixed && !cols.some(isResult)
  const words = (c: ColumnDef) => {
    const [name, unit] = unitIn(c.label)
    return named ? `${name} ${r[c.id]}` : unit ? `${r[c.id]} ${unit}` : isFigure(c) ? `${name} ${r[c.id]}` : /^class$/i.test(c.label) ? `Class ${r[c.id]}` : isZone(c) && /^\w{1,3}$/.test(r[c.id]) ? `Zone ${r[c.id]}` : r[c.id]
  }
  // what is read on it comes after what it is
  const [is, read] = [says.filter((c) => !isResult(c)), says.filter(isResult)]
  const about = cols.filter((c) => isAbout(c) && !blank(r[c.id])).map((c) => r[c.id])
  const [title, no] = [titleOf(t, r), t.numbered ? String(i + 1) : number ? (r[number.id] ?? '').trim() : '']
  const counted = number ?? t.columns.find((c) => c.id === t.numbered)
  return { ...(coded ? { code: r[coded.id] } : {}), no, title: title ? r[title.id].trim() : says.length && no && counted ? `${counted.label} ${no}` : '', more: [...is.filter((c) => c !== title).slice(0, 3).map(words), ...read.slice(0, 4).map(words), ...about].join(' · ') }
}

/** What a line came to: what is left on it, or its result. */
export function lineCame(t: Table, r: Row): { says: string; tone: 'ok' | 'bad' | 'warn' | '' } {
  const left = gapsOn(t, r).length
  const cols = boxesOf(t).filter((c) => !!goodIn(c))
  const crossed = cols.find((c) => isCrossed(r[c.id])) ?? (isBad(t, r) ? cols.find((c) => c.type === 'select') : undefined)
  if (crossed) return { says: crossed.type === 'select' ? r[crossed.id] : `✗ ${crossed.short ?? crossed.label}`, tone: 'bad' }
  if (left) return { says: `${left} to fill in`, tone: 'warn' }
  const result = cols.find((c) => c.type === 'select' && !blank(r[c.id]))
  if (result) return { says: r[result.id], tone: toneOf(r[result.id]) === '' ? 'ok' : '' }
  return cols.some((c) => r[c.id] === '✓') ? { says: '✓', tone: 'ok' } : { says: '', tone: '' }
}

/** Each line is a thing by itself: something that was wrong, or one of the different things that the form has a line for to begin with. What is on one of them says nothing of the next. */
export const isApart = (t: Table): boolean => t.columns.some((c) => c.options?.some(isCode)) || !!t.starts?.some((r) => Object.values(r).some((v) => !blank(v)))

/** What is mostly the same on all of them, and still to be said of more than one: the lamps of a building are of one kind, the extinguishers were all given the same service, and one press says so. Never what was found. */
export function alikeOn(t: Table, rows: readonly Row[]): { c: ColumnDef; options: string[]; n: number }[] {
  return boxesOf(t).flatMap((c) => {
    const n = rows.filter((r) => isToSay(t, c, r)).length
    // what was found is put right in one day more often than not
    const options = c.options ?? (c.type === 'date' && mayBeToday(c) ? ['Today'] : [])
    return c.need && options.some(Boolean) && (c.type === 'date' || !isResult(c) || c.id === 'codes') && n > 1 ? [{ c, options: options.filter(Boolean), n }] : []
  })
}
const isToSay = (t: Table, c: ColumnDef, r: Row): boolean => blank(r[c.id]) && !notFor(t, c, r)
/** The lines with that said of each that was still to be given it. `day`: what is meant by today. */
export const putAlike = (t: Table, rows: readonly Row[], c: ColumnDef, says: string, day: string): Row[] => rows.map((r) => ((t.fixed || isLine(t, r)) && isToSay(t, c, r) ? { ...r, [c.id]: c.type === 'date' ? day : says } : r))

/** Something that can be put down a column, on every line that has nothing there. */
export interface Down {
  id: string
  says: string
  /** How many lines it is for. */
  n: number
  cols: string[]
}
/** A box with nothing in it, on a thing that has such a box. */
const isOpen = (t: Table, r: Row, id: string): boolean => boxesOf(t).some((c) => c.id === id && blank(r[id]) && !notFor(t, c, r))
/** Nothing that was read or crossed on it is against it being fine. One that has something is for whoever tested it to say, and nothing is put down for it with the others. */
export const mayBeFine = (t: Table, r: Row): boolean => !againstPass(t, r).length
/** What there is to put down the columns of these lines: all of the good answers at once, and each by itself. */
export function downs(t: Table, all: readonly Row[]): Down[] {
  const lines = all.filter((r) => mayBeFine(t, r))
  const before = doneSoFar(t, all)
  const goes = (id: string) => goodIn(boxesOf(t).find((c) => c.id === id)!) ?? before[id]
  const each = boxesOf(t).flatMap((c): Down[] => {
    const good = goes(c.id)
    const n = good ? lines.filter((r) => isOpen(t, r, c.id)).length : 0
    return n ? [{ id: c.id, says: `${c.label} ${good}`, n, cols: [c.id] }] : []
  })
  if (each.length < 2) return each
  const words = [...new Set(each.map((x) => goes(x.id)))]
  return [{ id: 'all', says: `${each.some((x) => before[x.id]) ? '' : 'All '}${words.join(' and ')}`, n: lines.filter((r) => each.some((x) => isOpen(t, r, x.id))).length, cols: each.map((x) => x.id) }, ...each]
}
/** `before`: what goes in the ones that have no good answer of their own (see `asBefore`). */
export const putDown = (t: Table, r: Row, cols: readonly string[], before: Readonly<Record<string, string>> = {}): Row => {
  const open = boxesOf(t).filter((c) => cols.includes(c.id) && isOpen(t, r, c.id) && !!(goodIn(c) ?? before[c.id]))
  return open.length ? { ...r, ...Object.fromEntries(open.map((c) => [c.id, goodIn(c) ?? before[c.id]])) } : r
}
/**
 * What was done to the one before this, by the box: for the boxes that are chosen in on every line, and have no one answer
 * that is the good one. The work done on a round of extinguishers is the same on nearly all of them. It goes by the last one
 * that had nothing wrong with it.
 */
export function asBefore(t: Table, rows: readonly Row[], i: number): Record<string, string> {
  const last = (c: ColumnDef) => rows.slice(0, i).findLast((x) => !blank(x[c.id]) && !notHere(x[c.id]) && !isBad(t, x))?.[c.id]
  return Object.fromEntries(boxesOf(t).flatMap((c) => (c.type === 'select' && isResult(c) && !goodIn(c) && (c.ask || c.need) && last(c) ? [[c.id, last(c)!]] : [])))
}
/** The same for all of the lines at once: what was done to every one that it has been said of. Where that is two different things, which it was has to be said. */
const doneSoFar = (t: Table, rows: readonly Row[]): Record<string, string> => Object.fromEntries(Object.entries(asBefore(t, rows, rows.length)).filter(([id, v]) => rows.every((r) => blank(r[id]) || isBad(t, r) || r[id] === v)))

/** The lines of a table with something on them, and which each is. */
export const linesOf = (t: Table, data: Data): { r: Row; i: number }[] => rowsOf(t, data).flatMap((r, i) => (t.fixed || isLine(t, r) ? [{ r, i }] : []))
const isLine = (t: Table, r: Row) => !!r.rid || boxesOf(t).some((c) => !blank(r[c.id]))
/** A line that has only what the form began it with. */
export const isStart = (t: Table, x: { r: Row; i: number }): boolean => !!t.starts?.[x.i] && !saysMore(t, x.r, t.starts[x.i])
/** Whether what is said of all the lines at once goes for this one: for each of them where they are always the same ones, and elsewhere for those that somebody has put something on. How many a press says it is for and what the press writes both go by this. */
export const isOfAll = (t: Table, x: { r: Row; i: number }): boolean => !!t.fixed || (isLine(t, x.r) && !isStart(t, x))
/** All of those lines with these put down on them, but for the ones that something read on them is against. */
export function fillDown(t: Table, rows: readonly Row[], cols: readonly string[]): Row[] {
  const before = doneSoFar(t, rows)
  return rows.map((r, i) => (isOfAll(t, { r, i }) && mayBeFine(t, r) ? putDown(t, r, cols, before) : r))
}
export const putLines = (d: Data, t: Table, fn: (rows: Row[]) => Row[]): void => void (d[tblKey(t.id)] = fn(rowsOf(t, d)))

/** The last line so many times more, each with the next number, and none of what was found on it. */
export function more(t: Table, rows: readonly Row[], times: number): { rows: Row[]; at: number } | undefined {
  let out: { rows: Row[]; at: number } | undefined
  let first = -1
  for (let k = 0; k < times; k++) {
    const next = goOn(t, out?.rows ?? rows)
    if (!next) break
    if (first < 0) first = next.at
    out = next
  }
  return out && { rows: out.rows, at: first }
}
/** Another line, of another kind of thing: only its number goes on from the last, and where that was. */
export function another(t: Table, rows: readonly Row[]): { rows: Row[]; at: number } {
  const next = goOn(t, rows)
  const keep = boxesOf(t).filter((c) => isNumber(c) || (/^(location|where|room|area|floor|zone)\b/i.test(c.label) && !c.type))
  const line: Row = { ...newLine(t), ...Object.fromEntries(boxesOf(t).filter((c) => c.usual && !isResult(c)).map((c) => [c.id, c.usual!])) }
  if (!next) {
    const at = rows.findIndex((r) => !isLine(t, r))
    return at < 0 ? { rows: [...rows, line], at: rows.length } : { rows: rows.map((r, i) => (i === at ? { ...r, ...line } : r)), at }
  }
  const [from, before] = [next.rows[next.at], rows[next.at - 1]]
  for (const c of keep) line[c.id] = isNumber(c) ? (from[c.id] ?? '') : (before?.[c.id] ?? '')
  return { rows: next.rows.map((r, i) => (i === next.at ? { ...r, ...line } : r)), at: next.at }
}
/** What a place is called on a line. */
export const isWhere = (c: ColumnDef): boolean => !c.type && /^(location|where|room|area)\b/i.test(c.label)
/**
 * What the next line is told from this one by, so that pressing it begins one: what it is, on a list of all sorts of things that
 * are in one place, and where it is, for the same thing in one place after another. Nothing, where neither is so.
 */
export function nextBy(t: Table): { col: ColumnDef; same: boolean } | undefined {
  if (t.fixed || t.starts) return undefined
  const cols = boxesOf(t).filter((c) => !c.type && !isNumber(c) && !isResult(c))
  const [what, where] = [cols.find((c) => c.need && !isWhere(c)), cols.find(isWhere)]
  return what ? { col: what, same: false } : where && { col: where, same: true }
}
/** What there is to press for it. A place comes after the one that this is in, as somebody goes round; a thing that has been put down here before comes first. */
export function nextOnes(by: { col: ColumnDef; same: boolean }, r: Row, list: readonly string[]): string[] {
  const [v, all] = [(r[by.col.id] ?? '').trim(), [...new Set(list.map((x) => x.trim()).filter(Boolean))]]
  const at = all.indexOf(v)
  return by.same ? [...all.slice(at + 1), ...all.slice(0, Math.max(at, 0))] : all.filter((x) => x !== v)
}
/** The next line, with that on it already. */
export function nextWith(t: Table, rows: readonly Row[], by: { col: ColumnDef; same: boolean }, v: string): { rows: Row[]; at: number } {
  const next = (by.same ? more(t, rows, 1) : undefined) ?? another(t, rows)
  return { at: next.at, rows: next.rows.map((r, i) => (i === next.at ? likeThat(t, next.rows, r, by.col, v) : r)) }
}
/** What a tester shows for more than it can read is no reading, and is the same on one line after another: what stands for it here already is offered on the next. */
export const overRange = (c: ColumnDef, rows: readonly Row[]): string[] => (c.type ? [] : [...new Set([...rows].reverse().map((x) => (x[c.id] ?? '').trim()).filter((v) => /^>\s*\d/.test(v)))])
/** Nothing has been put on it but what it began with. */
export const isBare = (t: Table, r: Row | undefined, start: Row): boolean => !!r && boxesOf(t).every((c) => (r[c.id] ?? '') === (start[c.id] ?? ''))
/** What it is has been chosen from what is there already: it has the rest of what that one was, where nothing is said of this. */
export function likeThat(t: Table, rows: readonly Row[], r: Row, col: ColumnDef, v: string): Row {
  const next = { ...r, [col.id]: v }
  if (col.type || isResult(col) || isNumber(col) || boxesOf(t).filter((c) => !c.type && !isNumber(c) && !isResult(c)).findIndex((c) => c.need) < 0 || !col.need) return next
  const was = [...rows].reverse().find((x) => x !== r && (x[col.id] ?? '').trim() === v.trim())
  if (!was) return next
  for (const c of boxesOf(t)) if (c.type === 'select' && !isResult(c) && blank(next[c.id]) && !blank(was[c.id])) next[c.id] = was[c.id]
  return next
}
