// Quick scheduling: what is offered for a column, and filling a run of boxes in
// one go. No screen code, so it can be tested.

import { OCPD_TYPES, OPEN_OHMS, parseReading } from '../elec/bs7671'
import { ringR1R2 } from '../elec/ring'
import { blank, FIRST_RESULT, CIRCUIT_COLS, isExpectedIn, isSpare, markExpected, type ColumnDef, type Row } from './schema'

const OHMS = ['LIM', 'N/A']

/** Marks and values offered for a column of the circuit schedule, commonest first. */
const OFFER: Record<string, string[]> = {
  wiring: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'O'],
  method: ['A', 'B', 'C', '100', '101', '102', '103', 'D'],
  live: ['1', '1.5', '2.5', '4', '6', '10', '16'],
  cpc: ['1', '1.5', '2.5', '4', '6'],
  maxT: ['0.4', '5', '0.2', '1'],
  bs: ['BS EN 60898', 'BS EN 61009', 'BS 3036', 'BS 88-3', 'BS 88-2', 'BS 3871', 'BS 1361'],
  type: ['B', 'C', 'D', 'gG'],
  rating: ['6', '10', '16', '20', '32', '40'],
  ka: ['6', '10', '16'],
  maxZs: OHMS,
  rcdBs: ['BS EN 61008', 'BS EN 61009', 'N/A'],
  rcdType: ['A', 'AC', 'F', 'B', 'N/A'],
  rcdIdn: ['30', '100', '300', 'N/A'],
  rcdRating: ['63', '80', '100', 'N/A'],
  r1: OHMS,
  rn: OHMS,
  r2: OHMS,
  r1r2: OHMS,
  r2only: OHMS,
  irV: ['250', '500', '1000', 'N/A'],
  irLL: ['>999', 'LIM', 'N/A'],
  irLE: ['>999', 'LIM', 'N/A'],
  zs: OHMS,
  rcdMs: OHMS,
  // columns of the other tables
  ir: ['>999', 'LIM', 'N/A'],
  earth: OHMS,
  fuse: ['3', '5', '13', 'N/A'],
}

const TICKS = ['✓', '✗', 'LIM', 'N/A']

/** Columns whose last-used values are worth keeping from one job to the next: never readings, names or numbers. */
export const KEPT_COLS = new Set(['wiring', 'method', 'maxT', 'bs', 'ka', 'rcdBs', 'irV', 'remarks', 'notes'])

/** The rating and the type of a device go by the standard beside them: the older ones have ratings of their own, and a fuse has no letter. */
function suits(col: string, bs = ''): string[] | undefined {
  const d = OCPD_TYPES.find((o) => o.bs === bs.trim())
  if (!d?.fuse && d?.id !== 'BS3871') return undefined
  if (col === 'rating') return d.ratings.filter((a) => a <= 50).map(String)
  if (col === 'type') return d.curves ? [...d.curves] : d.id.startsWith('BS88') ? ['gG'] : ['N/A']
}

/** What can be tapped into a column: its marks, then what the certificate and the last jobs used there. `row`: the one it is for. */
export function offered(col: ColumnDef, rows: readonly Row[], remembered: readonly string[] = [], row?: Row, max = 9): string[] {
  if (col.type === 'tick') return TICKS
  if (col.type === 'date') return []
  if (col.type === 'select') return (col.options ?? []).filter(Boolean)
  const base = suits(col.id, row?.bs) ?? OFFER[col.id] ?? []
  const out = [...base]
  const add = (v: string) => {
    const t = v.trim()
    if (t && t.length <= 28 && !out.includes(t)) out.push(t)
  }
  if (KEPT_COLS.has(col.id)) {
    for (const r of rows) add(r[col.id] ?? '')
    for (const v of remembered) add(v)
  }
  return out.slice(0, Math.max(max, base.length))
}

export interface Worked {
  v: string
  /** How it was arrived at, for the button, and what goes in the remarks. */
  how: string
  remark: string
}
/**
 * What a result can be worked out from, out of what is on the row already: the
 * R1+R2 of a ring from r1 and r2, and Zs from R1+R2 and the Zdb of its board.
 */
export function workedOut(r: Row, col: string, board?: Row): Worked | undefined {
  const ohms = (v: string | undefined) => {
    const n = blank(v) ? undefined : parseReading('ohm', v!)
    return typeof n === 'number' ? n : undefined
  }
  if (col === 'r1r2') {
    const rr = ringR1R2(ohms(r.r1), ohms(r.r2))
    return rr === undefined ? undefined : { v: rr.toFixed(2), how: '(r1 + r2) ÷ 4', remark: 'R1+R2 calculated from the ring, (r1 + r2) ÷ 4' }
  }
  if (col === 'zs') {
    const zdb = ohms(board?.zdb)
    const rr = ohms(r.r1r2)
    if (zdb === undefined || rr === undefined || zdb + rr > OPEN_OHMS) return undefined
    return { v: (zdb + rr).toFixed(2), how: 'Zdb + R1+R2', remark: 'Zs calculated (Zdb + R1+R2)' }
  }
  return undefined
}

/** Next mark when a tick box is tapped: ✓, ✗, N/A, LIM, then empty again. */
export const nextTick = (v: string): string => (v === '' ? '✓' : v === '✓' ? '✗' : v === '✗' ? 'N/A' : v === 'N/A' ? 'LIM' : '')

/** A key pressed in a tick box. */
export const tickKey = (key: string): string | undefined => {
  switch (key.toLowerCase()) {
    case 'y':
    case '/':
    case '1':
      return '✓'
    case 'x':
      return '✗'
    case 'n':
      return 'N/A'
    case 'l':
      return 'LIM'
    case 'backspace':
    case 'delete':
      return ''
  }
  return undefined
}

/** Copy the box at `from` into the empty boxes below it. Boxes with something in them are left as they are. */
export function fillDown(rows: readonly Row[], from: number, col: string): Row[] {
  const v = rows[from]?.[col] ?? ''
  if (blank(v)) return [...rows]
  return rows.map((r, i) => {
    if (i <= from || !blank(r[col])) return r
    const next = { ...r, [col]: v }
    if (isExpectedIn(rows[from], col)) markExpected(next, col, true)
    return next
  })
}

/** Put a value in every empty box of a column. */
export const fillBlanks = (rows: readonly Row[], col: string, value: string): Row[] => rows.map((r) => (blank(r[col]) ? { ...r, [col]: value } : r))

export const blanksBelow = (rows: readonly Row[], from: number, col: string): number => rows.reduce((n, r, i) => n + (i > from && blank(r[col]) ? 1 : 0), 0)
export const blanksIn = (rows: readonly Row[], col: string): number => rows.reduce((n, r) => n + (blank(r[col]) ? 1 : 0), 0)

const RESULTS = CIRCUIT_COLS.slice(FIRST_RESULT).filter((c) => c.id !== 'remarks' && c.id !== 'r2only')
/** Result boxes still empty on a circuit's row. R1+R2 or R2 will do, not both; a spare way has nothing to test. */
export function gapsIn(r: Row): number {
  if (isSpare(r)) return 0
  return RESULTS.filter((c) => blank(r[c.id]) && !(c.id === 'r1r2' && !blank(r.r2only))).length
}

/** Tidy what was typed in a reading box: "999+" and ">999" are one thing, "lim" is LIM, "na" is N/A. */
export function tidy(col: ColumnDef, v: string): string {
  const t = v.trim()
  if (/^lim$/i.test(t)) return 'LIM'
  if (/^n\/?a$/i.test(t)) return 'N/A'
  if ((col.id === 'irLL' || col.id === 'irLE' || col.id === 'ir') && /^(?:>\s*)?999\s*\+?$/.test(t)) return '>999'
  return col.type || /^[a-z]/i.test(t) ? t : t.replace(/^(\d+),(\d+)$/, '$1.$2')
}
