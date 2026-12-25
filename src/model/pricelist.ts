// The electrician's own price list: what there is that can have a price, finding something in it, and taking it out to
// a spreadsheet and bringing it back.

import { deviceName, MAT_GROUPS, type MatGroup, type MatRow } from './materials'
import { asWired } from './lighting'
import { CIRCUIT_TEMPLATES, POINT_KINDS, pointKind } from './catalog'
import { usualMins } from './quote'
import type { Circuit, Price } from './types'
import { isXlsx, pagesOf } from './xlsx'

export type ListGroup = MatGroup | 'own'
export const LIST_GROUPS: { id: ListGroup; title: string }[] = [{ id: 'item', title: MAT_GROUPS.find((g) => g.id === 'item')!.title }, ...MAT_GROUPS.filter((g) => g.id !== 'item'), { id: 'own', title: 'Your own' }]

export interface ListLine {
  key: string
  group: ListGroup
  label: string
  /** By the metre rather than each. */
  metre: boolean
  cost?: number
  mins: number
  /** The minutes are the starting guess. */
  guess: boolean
}

type Prices = Record<string, Price>
export const ownKey = (label: string): string => `own:${label.trim().replace(/\s+/g, ' ')}`
const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, ' ').trim()

/** What a key on the list stands for. Only an item is kept by something other than its own name. */
export function nameOf(key: string): { group: ListGroup; label: string; kind?: string } {
  const at = key.indexOf(':')
  const group = key.slice(0, at) as ListGroup
  const rest = key.slice(at + 1)
  if (group !== 'item') return { group, label: rest }
  const [kind, way] = rest.split(':')
  return { group, kind, label: `${pointKind(kind).label}${way ? `, ${way}` : ''}` }
}

/** The protective devices that a job here starts with, so that they can be priced before there is one. */
const EVERYDAY = [...new Set(CIRCUIT_TEMPLATES.map((t) => `device:${deviceName({ ocpd: t.ocpd, rcdIdn: 30, rcdType: 'A', phase: 'L1' } as Circuit)}`))]

/** Everything that can have a price: all there is to put on a drawing, what has one already, and what is on the job that is open. */
export function listLines(prices: Prices, rows: readonly MatRow[] = []): ListLine[] {
  const keys = new Set([...POINT_KINDS.map((k) => `item:${asWired(k.id).key}`), ...EVERYDAY, ...rows.map((r) => r.key), ...Object.keys(prices)])
  const line = (key: string): ListLine => {
    const n = nameOf(key)
    const own = prices[key]
    const label = rows.find((r) => r.key === key)?.label ?? n.label
    return { key, group: n.group, label, metre: n.group === 'cable', cost: own?.cost, mins: own?.mins ?? (n.group === 'own' ? 0 : usualMins({ group: n.group, label, kind: n.kind })), guess: own?.mins === undefined }
  }
  const at = LIST_GROUPS.map((g) => g.id)
  return [...keys].map(line).sort((a, b) => at.indexOf(a.group) - at.indexOf(b.group) || (a.group === 'item' ? 0 : a.label.localeCompare(b.label, 'en', { numeric: true })))
}

/** Finding something by the start of any of its words, or by what else it is called. */
export function findLines(lines: readonly ListLine[], typed: string): ListLine[] {
  const words = flat(typed).split(' ').filter(Boolean)
  if (!words.length) return [...lines]
  return lines.filter((l) => {
    const k = l.group === 'item' ? pointKind(nameOf(l.key).kind ?? '') : undefined
    const all = ` ${flat(`${l.label} ${k?.name ?? ''} ${k?.also ?? ''}`)}`
    return words.every((w) => all.includes(` ${w}`))
  })
}

/** What something typed in by hand costs, where the list has it under that name. */
export function costOf(prices: Prices, text: string): number | undefined {
  const want = flat(text)
  if (!want) return undefined
  const key = Object.keys(prices).find((k) => prices[k].cost !== undefined && (flat(nameOf(k).label) === want || flat(pointKind(nameOf(k).kind ?? '').name ?? '') === want))
  return key === undefined ? undefined : prices[key].cost
}

/** What to charge for something that costs this much, to the penny. */
export const chargeFor = (cost: number, markup: number): number => Math.round(cost * (1 + markup / 100) * 100) / 100

/** The names of what has a price, to be offered while a line is typed. */
export const pricedNames = (prices: Prices): string[] => [...new Set(Object.keys(prices).filter((k) => prices[k].cost !== undefined).map((k) => nameOf(k).label))].sort((a, b) => a.localeCompare(b))

// ───────────────────────── out to a spreadsheet, and back ─────────────────────────

export const HEAD = ['Section', 'Item', 'Unit', 'Cost each £', 'Minutes to fit']

export const listCsv = (lines: readonly ListLine[]): (string | number)[][] => [HEAD, ...lines.map((l) => [LIST_GROUPS.find((g) => g.id === l.group)!.title, l.label, l.metre ? 'm' : 'each', l.cost ?? '', l.guess ? '' : l.mins])]

/** The boxes of a file of rows and columns: with commas, semicolons or tabs between them, and quotes round what has one of those in it. */
export function cellsOf(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, '')
  // the one that the most lines have, as there may be a title above them. A price list has a comma in a line here and there whatever is between its boxes.
  const lines = body.split(/\r?\n/, 40)
  const by = ['\t', ';', ','].map((c) => ({ c, n: lines.filter((l) => l.includes(c)).length })).sort((a, b) => b.n - a.n)[0].c
  const out: string[][] = []
  let row: string[] = []
  let cell = ''
  let inside = false
  for (let i = 0; i < body.length; i++) {
    const c = body[i]
    if (inside) {
      if (c !== '"') cell += c
      else if (body[i + 1] === '"') cell += body[++i]
      else inside = false
    } else if (c === '"' && !cell.trim()) {
      inside = true
      cell = ''
    } else if (c === by) {
      row.push(cell.trim())
      cell = ''
    } else if (c === '\n') {
      row.push(cell.trim())
      out.push(row)
      row = []
      cell = ''
    } else if (c !== '\r') cell += c
  }
  row.push(cell.trim())
  out.push(row)
  return out.filter((r) => r.some(Boolean))
}

const number = (s: string | undefined): number | undefined => {
  const n = Number((s ?? '').replace(/[£,\s]/g, ''))
  return s?.trim() && isFinite(n) && n >= 0 ? n : undefined
}

export interface FromSheet {
  prices: Prices
  /** How many of them are for things that the app counts, and how many are kept as the electrician's own. */
  known: number
  own: number
}

/** The prices in a file: a spreadsheet from Excel, or one saved as CSV. Undefined where none were found in it. */
export async function pricesInFile(data: ArrayBuffer): Promise<FromSheet | undefined> {
  const pages = isXlsx(data) ? await pagesOf(data) : [cellsOf(wordsOf(data))]
  for (const rows of pages) {
    const x = pricesFrom(rows)
    if (x && x.known + x.own > 0) return x
  }
  return undefined
}
/** Older copies of Excel write a pound sign in a way of their own. */
function wordsOf(data: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    return new TextDecoder('windows-1252').decode(data)
  }
}

/**
 * The prices in rows of boxes: the app's own list, filled in, or anybody's with a column for what a thing is and one for
 * what it costs. A line with no price in it changes nothing. Undefined where there are no such columns.
 */
export function pricesFrom(rows: readonly string[][]): FromSheet | undefined {
  const find = (r: string[], want: RegExp, not?: RegExp) => r.findIndex((c) => want.test(c) && !(not?.test(c) ?? false))
  const col = (r: string[]) => ({
    what: find(r, /^(item|description|product|name|material|details?)\b/i),
    cost: find(r, /cost each|each|unit (price|cost)|^(net |trade |your |nett )?(price|cost)\b/i, /^cost £$/i),
    mins: find(r, /^min/i),
    in: find(r, /^section$/i),
  })
  const head = rows.findIndex((r) => col(r).what >= 0 && col(r).cost >= 0)
  if (head < 0) return undefined
  const c = col(rows[head])
  const names = new Map<string, string>()
  for (const l of listLines({})) names.set(flat(l.label), l.key)
  for (const k of POINT_KINDS) for (const way of ['two-way', 'intermediate']) names.set(flat(`${k.label}, ${way}`), `item:${k.id}:${way}`)
  const out: FromSheet = { prices: {}, known: 0, own: 0 }
  for (const r of rows.slice(head + 1)) {
    const label = (r[c.what] ?? '').replace(/\s+/g, ' ').trim()
    const cost = number(r[c.cost])
    const mins = c.mins >= 0 ? number(r[c.mins]) : undefined
    if (!label || (cost === undefined && mins === undefined)) continue
    const g = LIST_GROUPS.find((x) => x.title.toLowerCase() === (r[c.in] ?? '').toLowerCase())?.id
    const key = g && g !== 'item' && g !== 'own' ? `${g}:${label}` : (names.get(flat(label)) ?? ownKey(label))
    if (key.startsWith('own:')) out.own++
    else out.known++
    out.prices[key] = { ...(cost === undefined ? {} : { cost }), ...(mins === undefined ? {} : { mins }) }
  }
  return out
}
