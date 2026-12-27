// Schema-driven certificates. A form is a list of sections; the editor, the
// autofill and the PDF writer all work from the same definition.

import type { Certificate } from '../model/types'

export type FieldType = 'text' | 'area' | 'number' | 'date' | 'select' | 'check' | 'choice'

export interface FieldDef {
  id: string
  label: string
  type: FieldType
  /** Width in twelfths on a wide screen (default 6). */
  w?: 2 | 3 | 4 | 6 | 8 | 12
  options?: string[]
  unit?: string
  hint?: string
  placeholder?: string
  /** Counted from what is on the certificate wherever there is something to count: see `counted`. */
  auto?: boolean
  /** Printed only where there is something in it. */
  quiet?: boolean
  /** A date or a tick that can also be said not to apply. */
  na?: boolean
  /** Asked for only once another box says so, as in "liveConductors=Other", or where it has something in it already. */
  when?: string
}
/** The boxes that are there to be filled in, going by what the others say. */
export function askedFor(fields: readonly FieldDef[], data: Record<string, unknown>): FieldDef[] {
  return fields.filter((f) => {
    if (f.when === undefined || !blank(data[f.id])) return true
    const [id, v] = f.when.split('=')
    return str(data[id]) === v
  })
}

export interface CheckItem {
  no: string
  /** The number it is shown and printed with, where that is not what it is kept under. */
  as?: string
  text: string
  /** Heading row — no outcome is recorded against it. */
  head?: boolean
  /** Regulation reference shown in small print. */
  ref?: string
  /** A heading that is only something to be read. */
  note?: boolean
  /** What it is is written in by hand, over the words it has here. What to say in the empty box. */
  typed?: string
  /** What is looked at for it: help on the screen, never printed. */
  covers?: string
  /** It can be crossed as well, where the rest of the list is coded. */
  cross?: boolean
}

export interface ColumnDef {
  id: string
  label: string
  /** Relative width for the PDF and minimum input width on screen. */
  w?: number
  type?: 'text' | 'tick' | 'select' | 'date'
  options?: string[]
  /** Short heading used in the PDF when space is tight. */
  short?: string
}

export interface SignRole {
  id: string
  label: string
  declaration?: string
}

interface SectionHead {
  id: string
  title: string
  /** Part of the certificate: shown on screen and printed. */
  note?: string
  /** Help for whoever is filling it in: never printed. */
  screenNote?: string
}

export type SectionDef = SectionHead &
  (
    | { kind: 'fields'; fields: FieldDef[] }
    | { kind: 'checklist'; outcomes: string[]; items: CheckItem[] }
    | { kind: 'table'; columns: ColumnDef[]; addLabel?: string }
    | { kind: 'boards' }
    | { kind: 'observations' }
    | { kind: 'signatures'; roles: SignRole[]; /** What is printed once in place of all of them, where one person signs for the lot. */ one?: SignRole }
    | { kind: 'text'; body: string[] }
  )

export type FormCategory = 'BS 7671 model forms' | 'BS 7671 follow-up' | 'Fire detection and alarm' | 'Emergency lighting' | 'EV, solar and storage' | 'Safety and site records' | 'Appliances'

export interface Assessment {
  level: 'ok' | 'bad' | 'warn' | 'none'
  label: string
  text: string
}

export interface FormDef {
  id: string
  title: string
  short: string
  /** Prefix for certificate numbers. */
  prefix: string
  standard: string
  category: FormCategory
  description: string
  sections: SectionDef[]
  assess?: (data: Record<string, unknown>) => Assessment
}

// ───────── Stored shapes ─────────

/**
 * One line of a schedule or a table. One filled from the project also carries what it came from,
 * which is never shown or printed: `cid` the circuit, `rid` the asset, point or observation,
 * `tested` the day its readings were taken, and `exp` which of them are only expected (see `expectedIn`).
 */
export type Row = Record<string, string>

export interface BoardSched {
  id: string
  /** Board fields, keyed by BOARD_FIELDS ids. */
  f: Row
  circuits: Row[]
}

export interface ObsRow {
  code: string
  text: string
  where: string
  /** The item on the inspection schedule it stands for. */
  item: string
  /** The circuit it is on, in words: printed after where it is. */
  circuit?: string
  /** The observation of the job that it is: what is changed on one is changed on the other. */
  oid?: string
  /** The number it had on a certificate it was copied from, where it is to keep it, and the board it was on a list of its own for. */
  n?: string
  board?: string
}

/**
 * The boxes of a row — or of a certificate that has one circuit's readings in boxes of its own —
 * that hold the expected figure carried over, not a reading. Kept under `exp`, printed as a mark.
 */
export const expectedIn = (r: Record<string, unknown>): string[] => (typeof r.exp === 'string' && r.exp ? r.exp.split(',') : [])
export const isExpectedIn = (r: Record<string, unknown>, id: string): boolean => typeof r.exp === 'string' && expectedIn(r).includes(id)
export function markExpected(r: Record<string, unknown>, id: string, on: boolean): void {
  const left = expectedIn(r).filter((x) => x !== id)
  if (on) left.push(id)
  if (left.length) r.exp = left.join(',')
  else delete r.exp
}
/** A row with something typed in one of its boxes: what is typed is what was found, so it is no longer an expected figure. */
export function typed(r: Row, id: string, v: string): Row {
  const next = { ...r, [id]: v }
  if (r.exp) markExpected(next, id, false)
  return next
}
/** What is printed beside an expected figure, and what it means. */
export const EXPECTED_MARK = '*'
export const EXPECTED_NOTE = '* Expected from the length and size of the cable. Not measured.'

export const chkKey = (sectionId: string, no: string) => `chk:${sectionId}:${no}`
/** What has been written in for an item that is described by hand. */
export const sayKey = (sectionId: string, no: string) => `say:${sectionId}:${no}`
export const tblKey = (sectionId: string) => `tbl:${sectionId}`
export const sigKey = (roleId: string, part: 'name' | 'position' | 'date' | 'signature' | string) => `sig:${roleId}:${part}`

export const str = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v))

/** Where a certificate is for, by itself: some that were made elsewhere have the client as the first line of the address too. */
export function placeOn(d: Record<string, unknown>): string {
  const [who, at] = [str(d.clientName).trim(), str(d.siteAddress).trim()]
  return who && at.toLowerCase().startsWith(`${who.toLowerCase()},`) ? at.slice(who.length + 1).trim() : at
}

/** A date as it is printed. */
export const dateText = (v: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v)

export const rows = (data: Record<string, unknown>, sectionId: string): Row[] => (data[tblKey(sectionId)] as Row[] | undefined) ?? []
export const boards = (data: Record<string, unknown>): BoardSched[] => (data.boards as BoardSched[] | undefined) ?? []
export const observations = (data: Record<string, unknown>): ObsRow[] => (data.obs as ObsRow[] | undefined) ?? []

/** The roles a certificate can go out without. */
export const OPTIONAL_ROLES = new Set(['customer', 'authoriser', 'restored'])

/** A spare way has nothing on it to test. */
export const isSpare = (r: Row): boolean => /^spare\b/i.test((r.desc ?? '').trim()) && blank(r.zs) && blank(r.r1r2)

/**
 * What a certificate counts for itself. Undefined where there is nothing on it to count, and the
 * figure is then for the person to give.
 */
export function counted(id: string, data: Record<string, unknown>): string | undefined {
  // the inspection schedule is one of the parts of the form
  if (id === 'schedInspections') return '1'
  if (id === 'schedTests') return boards(data).length ? String(boards(data).length) : undefined
  if (id === 'patTested' || id === 'patPassed' || id === 'patFailed') {
    const list = rows(data, 'items')
    if (!list.length) return undefined
    const passed = list.filter((r) => r.result === 'Pass').length
    const failed = list.filter((r) => r.result === 'Fail').length
    return String(id === 'patPassed' ? passed : id === 'patFailed' ? failed : passed + failed)
  }
  return undefined
}

/** What a box says, as shown and as printed. One already issued says what it said that day. */
export function boxValue(f: Pick<FieldDef, 'id' | 'auto'>, data: Record<string, unknown>, issued: boolean): unknown {
  if (!f.auto) return data[f.id]
  return issued && !blank(data[f.id]) ? data[f.id] : (counted(f.id, data) ?? data[f.id])
}

/** Codes from the most serious down. */
const SERIOUS = ['C1', 'C2', 'FI', 'C3']

/** The code an item on the inspection schedule should carry, going by the observations made against it: the most serious of them. */
export function codeFor(list: readonly ObsRow[], item: string): string {
  const codes = list.filter((o) => o.item === item).map((o) => o.code)
  return SERIOUS.find((c) => codes.includes(c)) ?? ''
}

/** The inspection schedule observations are made against, where the form has one. */
export const codedSchedule = (form: FormDef): Extract<SectionDef, { kind: 'checklist' }> | undefined => form.sections.find((x): x is Extract<SectionDef, { kind: 'checklist' }> => x.kind === 'checklist' && x.outcomes.includes('C1'))
/** Which part of a condition report that is: known here without its form. */
export const CODED = 'insp'

/** Bring an item on the inspection schedule into step with the observations made against it. */
export function keepCode(data: Record<string, unknown>, item: string | undefined): void {
  if (!item) return
  const code = codeFor(observations(data), item)
  const k = chkKey(CODED, item)
  if (code) data[k] = code
  // nothing coded against it any more: it is left to be recorded afresh
  else if (isCode(data[k])) data[k] = ''
}

/** Observations in the order they are printed, C1 and C2 first, each with its number, its place in the list, and what stands for its number where it had one already. */
export function numbered(list: readonly ObsRow[]): { o: ObsRow; i: number; n: number; says: string }[] {
  const urgent = (o: ObsRow) => o.code === 'C1' || o.code === 'C2'
  const all = list.map((o, i) => ({ o, i }))
  // those that have numbers of their own are in the order of those
  const as = list.some((o) => o.n) ? all : [...all.filter((x) => urgent(x.o)), ...all.filter((x) => !urgent(x.o))]
  return as.map((x, k) => ({ ...x, n: k + 1, says: x.o.n || String(k + 1) }))
}

/** What each code asks for, with the observations that have it: said once under the list of them. */
export const ASKS: [code: string, asks: string][] = [
  ['C1', 'Immediate remedial action required for items'],
  ['C2', 'Urgent remedial action required for items'],
  ['C3', 'Improvement recommended for items'],
  ['FI', 'Further investigation required for items'],
]

/** How complete a section is, for the progress ticks in the editor. */
export function sectionProgress(sec: SectionDef, data: Record<string, unknown>): { done: number; total: number } {
  switch (sec.kind) {
    case 'fields': {
      const f = sec.fields.filter((x) => x.type !== 'check' && !x.auto && !x.quiet)
      return { done: f.filter((x) => str(data[x.id]).trim() !== '').length, total: f.length }
    }
    case 'checklist': {
      const items = allItems(sec, data).filter((i) => !i.head)
      return { done: items.filter((i) => str(data[chkKey(sec.id, i.no)]) !== '').length, total: items.length }
    }
    case 'table':
      return { done: rows(data, sec.id).length ? 1 : 0, total: 1 }
    case 'boards': {
      const b = boards(data)
      return { done: b.length && b.every((x) => x.circuits.length) ? 1 : 0, total: 1 }
    }
    case 'observations':
      return { done: 1, total: 1 }
    case 'signatures':
      return { done: sec.roles.filter((r) => str(data[sigKey(r.id, 'name')]) && str(data[sigKey(r.id, 'signature')])).length, total: sec.roles.length }
    case 'text':
      return { done: 1, total: 1 }
  }
}

export function certProgress(form: FormDef, cert: Certificate): number {
  let done = 0
  let total = 0
  for (const s of form.sections) {
    const pr = sectionProgress(s, cert.data)
    done += pr.done
    total += pr.total
  }
  return total ? done / total : 0
}

// ───────── Schedule of circuit details and test results ─────────

export const BOARD_FIELDS: FieldDef[] = [
  { id: 'name', label: 'Distribution board designation', type: 'text', w: 4 },
  { id: 'location', label: 'Location', type: 'text', w: 4 },
  { id: 'suppliedFrom', label: 'Supplied from', type: 'text', w: 4 },
  { id: 'phases', label: 'No. of phases', type: 'select', options: ['1', '2', '3'], w: 2 },
  { id: 'zdb', label: 'Zdb', type: 'text', unit: 'Ω', w: 2 },
  { id: 'ipf', label: 'Ipf', type: 'text', unit: 'kA', w: 2 },
  { id: 'ocpdBs', label: 'Supply device BS (EN)', type: 'text', w: 3 },
  { id: 'ocpdType', label: 'Supply device type', type: 'text', w: 3 },
  { id: 'ocpdRating', label: 'Supply device rating', type: 'text', unit: 'A', w: 3 },
  { id: 'rcdBs', label: 'Board RCD BS (EN)', type: 'text', w: 3 },
  { id: 'rcdType', label: 'RCD type', type: 'select', options: ['', 'AC', 'A', 'F', 'B', 'N/A'], w: 3 },
  { id: 'rcdRating', label: 'RCD rating', type: 'text', unit: 'A', w: 3 },
  { id: 'rcdIdn', label: 'RCD IΔn', type: 'text', unit: 'mA', w: 3 },
  { id: 'spdType', label: 'SPD type(s)', type: 'select', options: ['', 'T1', 'T2', 'T3', 'T1+2', 'T2+3', 'T1+2+3', 'N/A'], w: 3 },
  { id: 'spdStatus', label: 'SPD status indicator checked', type: 'select', options: ['', 'Operational', 'Not operational', 'N/A'], w: 3 },
  { id: 'polarity', label: 'Supply polarity confirmed', type: 'select', options: ['', 'Yes', 'No'], w: 3 },
  { id: 'phaseSeq', label: 'Phase sequence confirmed', type: 'select', options: ['', 'Yes', 'No', 'N/A'], w: 3 },
  { id: 'other', label: 'What O, other type of wiring, stands for', type: 'text', w: 4, quiet: true },
]
/** Who tested a board, where that is not whoever signed for the testing: kept with the board, and printed at the foot of its schedule. */
export const BOARD_TESTER = ['byName', 'byPosition', 'byDate', 'bySignature'] as const

/**
 * One row per circuit: details (left) then test results (right), in the order
 * of the model schedule. A row filled from the project also carries `cid`, the
 * circuit it came from, which is never shown or printed.
 */
export const CIRCUIT_COLS: ColumnDef[] = [
  { id: 'no', label: 'Circuit number', short: 'No.', w: 3 },
  { id: 'desc', label: 'Circuit description', short: 'Description', w: 11 },
  { id: 'wiring', label: 'Type of wiring', short: 'Wire', w: 3 },
  { id: 'method', label: 'Reference method', short: 'Ref.', w: 3 },
  { id: 'points', label: 'Number of points served', short: 'Pts', w: 3 },
  { id: 'live', label: 'Live conductor (mm²)', short: 'Live', w: 3 },
  { id: 'cpc', label: 'cpc (mm²)', short: 'cpc', w: 3 },
  { id: 'maxT', label: 'Maximum disconnection time (s)', short: 'Max t', w: 3 },
  { id: 'bs', label: 'Protective device BS (EN)', short: 'BS (EN)', w: 6 },
  { id: 'type', label: 'Device type', short: 'Type', w: 3 },
  { id: 'rating', label: 'Rating (A)', short: 'In', w: 3 },
  { id: 'ka', label: 'Breaking capacity (kA)', short: 'kA', w: 3 },
  { id: 'maxZs', label: 'Maximum permitted Zs (Ω)', short: 'Max Zs', w: 4 },
  { id: 'rcdBs', label: 'RCD BS (EN)', short: 'RCD BS', w: 6 },
  { id: 'rcdType', label: 'RCD type', short: 'RCD', w: 3 },
  { id: 'rcdIdn', label: 'RCD IΔn (mA)', short: 'IΔn', w: 3 },
  { id: 'rcdRating', label: 'RCD rating (A)', short: 'RCD In', w: 3 },
  { id: 'r1', label: 'Ring r1 (line) Ω', short: 'r1', w: 3 },
  { id: 'rn', label: 'Ring rn (neutral) Ω', short: 'rn', w: 3 },
  { id: 'r2', label: 'Ring r2 (cpc) Ω', short: 'r2', w: 3 },
  { id: 'r1r2', label: 'R1+R2 (Ω)', short: 'R1+R2', w: 4 },
  { id: 'r2only', label: 'R2 (Ω)', short: 'R2', w: 3 },
  { id: 'irV', label: 'Insulation test voltage (V)', short: 'IR V', w: 3 },
  { id: 'irLL', label: 'Insulation resistance live–live (MΩ)', short: 'L–L', w: 3 },
  { id: 'irLE', label: 'Insulation resistance live–earth (MΩ)', short: 'L–E', w: 3 },
  { id: 'pol', label: 'Polarity', short: 'Pol', w: 3, type: 'tick' },
  { id: 'zs', label: 'Maximum measured Zs (Ω)', short: 'Zs', w: 4 },
  { id: 'rcdMs', label: 'RCD disconnection time (ms)', short: 'ms', w: 3 },
  { id: 'rcdBtn', label: 'RCD test button', short: 'Btn', w: 3, type: 'tick' },
  { id: 'afdd', label: 'AFDD test button', short: 'AFDD', w: 3, type: 'tick' },
  { id: 'remarks', label: 'Remarks', short: 'Remarks', w: 7 },
]

/** Where the test results begin: everything before is circuit details. */
export const FIRST_RESULT = CIRCUIT_COLS.findIndex((c) => c.id === 'r1')
export const RESULT_COLS = new Set(CIRCUIT_COLS.slice(FIRST_RESULT).map((c) => c.id))

/** Boxes marked N/A where the circuit or the board has nothing of the kind: a ring, an RCD, an AFDD, a surge device. */
export const NA_COLS = new Set(['rcdBs', 'rcdType', 'rcdIdn', 'rcdRating', 'r1', 'rn', 'r2', 'rcdMs', 'rcdBtn', 'afdd'])
export const NA_BOARD = new Set(['rcdBs', 'rcdType', 'rcdRating', 'rcdIdn', 'spdType', 'spdStatus', 'phaseSeq'])

/** Board boxes that are findings rather than details. */
export const BOARD_RESULTS = new Set(['zdb', 'ipf', 'spdStatus', 'polarity', 'phaseSeq'])

/** Whether anything has been read on a circuit. What does not apply to it is not a reading. */
export const hasReadings = (r: Row): boolean => CIRCUIT_COLS.some((c) => c.id !== 'remarks' && RESULT_COLS.has(c.id) && !blank(r[c.id]) && r[c.id] !== 'N/A')

/** Nothing has been put in a box. "N/A", "LIM" and the like are something. */
export const blank = (v: unknown): boolean => str(v).trim() === ''
/** Said not to apply. No reading, so it is as true on the next visit. */
export const notHere = (v: unknown): boolean => str(v).trim() === 'N/A'

/** A reading as a number, where it is one: ">999" is 999, "LIM" and "N/A" are not numbers. */
export function reading(v: unknown): number | undefined {
  const m = /^\s*[<>≥≤]?\s*(\d+(?:[.,]\d+)?)\s*$/.exec(str(v))
  return m ? Number(m[1].replace(',', '.')) : undefined
}

/** What the letters for the type of wiring stand for. */
export const WIRING_KEY: [letter: string, says: string][] = [
  ['A', 'Thermoplastic insulated/sheathed cables'],
  ['B', 'Thermoplastic cables in metallic conduit'],
  ['C', 'Thermoplastic cables in non-metallic conduit'],
  ['D', 'Thermoplastic cables in metallic trunking'],
  ['E', 'Thermoplastic cables in non-metallic trunking'],
  ['F', 'Thermoplastic SWA cables'],
  ['G', 'Thermosetting SWA cables'],
  ['H', 'Mineral-insulated cables'],
  ['O', 'Other'],
]
export const WIRING_CODES = `Type of wiring: ${WIRING_KEY.map(([k, v]) => `${k} ${v[0].toLowerCase()}${v.slice(1)}`).join(' · ')}`

/** Items added on a certificate are kept as X1, X2 …, and shown and printed as A1, A2 … under a heading of their own. */
export const isAdded = (no: string): boolean => /^X\d+$/.test(no)
/** The number an item is shown and printed with. `items`: the list it is on, as some are kept under another. */
export const itemLabel = (no: string, items?: readonly CheckItem[]): string => items?.find((x) => x.no === no)?.as ?? (isAdded(no) ? `A${no.slice(1)}` : no === '+' ? 'A' : no)
export const extraItems = (data: Record<string, unknown>, sectionId: string): CheckItem[] => (data[`extra:${sectionId}`] as CheckItem[] | undefined) ?? []

/** A certificate copied from one made elsewhere has the list that one had: the items the form has too by what they are kept under here, and any others in full. */
export const listKey = (sectionId: string) => `items:${sectionId}`

/** Built-in checklist items plus any the user added on this certificate. */
export function allItems(sec: { id: string; items: CheckItem[] }, data: Record<string, unknown>): CheckItem[] {
  const [extra, own] = [extraItems(data, sec.id), data[listKey(sec.id)] as (string | CheckItem)[] | undefined]
  let list = own ? own.flatMap((x) => (typeof x === 'string' ? (sec.items.find((y) => y.no === x) ?? []) : [x])) : sec.items
  if (list.some((x) => x.typed && str(data[sayKey(sec.id, x.no)]).trim())) list = list.map((x) => (x.typed ? { ...x, text: str(data[sayKey(sec.id, x.no)]).trim() || x.text } : x))
  return extra.length ? [...list, { no: '+', text: 'Additional items', head: true }, ...extra] : list
}

export const isCode = (v: unknown): v is 'C1' | 'C2' | 'C3' | 'FI' => v === 'C1' || v === 'C2' || v === 'C3' || v === 'FI'
