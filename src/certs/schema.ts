// Schema-driven certificates. A form is a list of sections; the editor, the
// autofill and the PDF writer all work from the same definition.

import type { Certificate, Project, Settings } from '../model/types'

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
}

export interface CheckItem {
  no: string
  text: string
  /** Heading row — no outcome is recorded against it. */
  head?: boolean
  /** Regulation reference shown in small print. */
  ref?: string
}

export interface ColumnDef {
  id: string
  label: string
  /** Relative width for the PDF and minimum input width on screen. */
  w?: number
  type?: 'text' | 'tick' | 'select'
  options?: string[]
  /** Short heading used in the PDF when space is tight. */
  short?: string
}

export interface SignRole {
  id: string
  label: string
  declaration?: string
  /** Extra free-text boxes recorded with the signature. */
  extra?: FieldDef[]
}

export type SectionDef =
  | { kind: 'fields'; id: string; title: string; note?: string; fields: FieldDef[] }
  | { kind: 'checklist'; id: string; title: string; note?: string; outcomes: string[]; items: CheckItem[] }
  | { kind: 'table'; id: string; title: string; note?: string; columns: ColumnDef[]; addLabel?: string }
  | { kind: 'boards'; id: string; title: string; note?: string }
  | { kind: 'observations'; id: string; title: string; note?: string }
  | { kind: 'signatures'; id: string; title: string; note?: string; roles: SignRole[] }
  | { kind: 'text'; id: string; title: string; body: string[] }

export type FormCategory = 'BS 7671 model forms' | 'Fire detection and alarm' | 'Emergency lighting' | 'EV, solar and storage' | 'Safety and site records' | 'Appliances'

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

export interface AutofillCtx {
  p: Project
  s: Settings
}

// ───────── Stored shapes ─────────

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
  item: string
}

export const chkKey = (sectionId: string, no: string) => `chk:${sectionId}:${no}`
export const tblKey = (sectionId: string) => `tbl:${sectionId}`
export const sigKey = (roleId: string, part: 'name' | 'position' | 'date' | 'signature' | string) => `sig:${roleId}:${part}`

export const str = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v))

export const rows = (data: Record<string, unknown>, sectionId: string): Row[] => (data[tblKey(sectionId)] as Row[] | undefined) ?? []
export const boards = (data: Record<string, unknown>): BoardSched[] => (data.boards as BoardSched[] | undefined) ?? []
export const observations = (data: Record<string, unknown>): ObsRow[] => (data.obs as ObsRow[] | undefined) ?? []

/** How complete a section is, for the progress ticks in the editor. */
export function sectionProgress(sec: SectionDef, data: Record<string, unknown>): { done: number; total: number } {
  switch (sec.kind) {
    case 'fields': {
      const f = sec.fields.filter((x) => x.type !== 'check')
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
  { id: 'phases', label: 'No. of phases', type: 'select', options: ['1', '3'], w: 2 },
  { id: 'zdb', label: 'Zdb', type: 'text', unit: 'Ω', w: 2 },
  { id: 'ipf', label: 'Ipf', type: 'text', unit: 'kA', w: 2 },
  { id: 'ocpdBs', label: 'Supply device BS (EN)', type: 'text', w: 3 },
  { id: 'ocpdRating', label: 'Supply device rating', type: 'text', unit: 'A', w: 3 },
  { id: 'rcdBs', label: 'Board RCD BS (EN)', type: 'text', w: 3 },
  { id: 'rcdType', label: 'RCD type', type: 'select', options: ['', 'AC', 'A', 'F', 'B', 'N/A'], w: 3 },
  { id: 'rcdRating', label: 'RCD rating', type: 'text', unit: 'A', w: 3 },
  { id: 'rcdIdn', label: 'RCD IΔn', type: 'text', unit: 'mA', w: 3 },
  { id: 'spdType', label: 'SPD type(s)', type: 'select', options: ['', 'T1', 'T2', 'T3', 'T1+2', 'T2+3', 'N/A'], w: 3 },
  { id: 'spdStatus', label: 'SPD status indicator checked', type: 'select', options: ['', 'Operational', 'Not operational', 'N/A'], w: 3 },
  { id: 'polarity', label: 'Supply polarity confirmed', type: 'select', options: ['', 'Yes', 'No'], w: 3 },
  { id: 'phaseSeq', label: 'Phase sequence confirmed', type: 'select', options: ['', 'Yes', 'No', 'N/A'], w: 3 },
]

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
  { id: 'bs', label: 'Protective device BS (EN)', short: 'BS (EN)', w: 5 },
  { id: 'type', label: 'Device type', short: 'Type', w: 3 },
  { id: 'rating', label: 'Rating (A)', short: 'In', w: 3 },
  { id: 'ka', label: 'Breaking capacity (kA)', short: 'kA', w: 3 },
  { id: 'maxZs', label: 'Maximum permitted Zs (Ω)', short: 'Max Zs', w: 4 },
  { id: 'rcdBs', label: 'RCD BS (EN)', short: 'RCD BS', w: 5 },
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

/** Board boxes that are findings rather than details. */
export const BOARD_RESULTS = new Set(['zdb', 'ipf', 'spdStatus', 'polarity', 'phaseSeq'])

/** Nothing has been put in a box. "N/A", "LIM" and the like are something. */
export const blank = (v: unknown): boolean => str(v).trim() === ''

/** A reading as a number, where it is one: ">999" is 999, "LIM" and "N/A" are not numbers. */
export function reading(v: unknown): number | undefined {
  const m = /^\s*[<>≥≤]?\s*(\d+(?:[.,]\d+)?)\s*$/.exec(str(v))
  return m ? Number(m[1].replace(',', '.')) : undefined
}

export const WIRING_CODES =
  'Type of wiring: A thermoplastic insulated/sheathed cables · B thermoplastic cables in metallic conduit · C thermoplastic cables in non-metallic conduit · D thermoplastic cables in metallic trunking · E thermoplastic cables in non-metallic trunking · F thermoplastic SWA cables · G thermosetting SWA cables · H mineral-insulated cables · O other'

/** Items added on a certificate are kept as X1, X2 …, and shown and printed as A1, A2 … under a heading of their own. */
export const isAdded = (no: string): boolean => /^X\d+$/.test(no)
export const itemLabel = (no: string): string => (isAdded(no) ? `A${no.slice(1)}` : no === '+' ? 'A' : no)
export const extraItems = (data: Record<string, unknown>, sectionId: string): CheckItem[] => (data[`extra:${sectionId}`] as CheckItem[] | undefined) ?? []

/** Built-in checklist items plus any the user added on this certificate. */
export function allItems(sec: Extract<SectionDef, { kind: 'checklist' }>, data: Record<string, unknown>): CheckItem[] {
  const extra = extraItems(data, sec.id)
  return extra.length ? [...sec.items, { no: '+', text: 'Additional items', head: true }, ...extra] : sec.items
}

export const isCode = (v: unknown): v is 'C1' | 'C2' | 'C3' | 'FI' => v === 'C1' || v === 'C2' || v === 'C3' || v === 'FI'
