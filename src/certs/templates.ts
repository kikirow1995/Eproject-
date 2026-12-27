// Certificate templates against the forms: what of a certificate goes into
// one, and what one puts on a certificate. A template never holds anything that
// belongs to one job — who it was for, where, when, what was read, who signed.

import { uid } from '../model/ops'
import type { CertTemplate } from '../model/types'
import { shortList } from './schedules'
import { blank, BOARD_FIELDS, BOARD_RESULTS, boards, CIRCUIT_COLS, observations, RESULT_COLS, rows, tblKey, type BoardSched, type FieldDef, type FormDef, type Row, type SectionDef } from './schema'

type Data = Record<string, unknown>
const clone = <T,>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))

/** Boxes about one job, or one day on it: never in a template. */
const OF_THE_JOB = new Set([
  ...['clientName', 'clientPhone', 'clientEmail', 'clientAddress', 'siteAddress', 'occupier', 'reportNo', 'reportBy', 'jobRef', 'jobArrive', 'jobLeave', 'isoTime', 'isoRestoredTime', 'dangerTime', 'evSerial', 'dbRef', 'circuitRef'],
  // what was read or found
  ...['ze', 'ipf', 'polaritySupply', 'electrodeRa', 'mainTime', 'earthVerified', 'bondVerified', 'earthingAdequate', 'earthPresent', 'wiringAge', 'alterationsAge', 'maxDemand', 'overall', 'remedialResult', 'systemOperational', 'spl', 'battery'],
  ...['r1r2', 'r2', 'ringR1', 'ringRn', 'ringR2', 'irV', 'irLL', 'irLE', 'polarity', 'zs', 'rcdMs', 'rcdBtn', 'afddBtn', 'spdOk', 'circuitRemarks'],
])
/** Columns of the lists on a form that are results, dates, or marks that belong to one item. */
const OF_THE_DAY = new Set(['ir', 'cont', 'earth', 'result', 'visual', 'voc', 'isc', 'irr', 'irV', 'irPos', 'irNeg', 'pol', 'tested', 'linked', 'func', 'duration', 'done', 'date', 'expiry', 'cert', 'tag'])

/** Whether a box is one a template can fill in. */
export const inTemplate = (f: FieldDef): boolean => f.type !== 'date' && !f.auto && !OF_THE_JOB.has(f.id)
const keptColumn = (sec: Extract<SectionDef, { kind: 'table' }>, id: string) => !OF_THE_DAY.has(id) && !['tick', 'date'].includes(sec.columns.find((c) => c.id === id)?.type ?? '')

/** A section as a template has it: without the boxes and columns that are for the job. Undefined: there is nothing in it for a template. */
export function templateSection(sec: SectionDef): SectionDef | undefined {
  if (sec.kind === 'fields') {
    const fields = sec.fields.filter(inTemplate)
    return fields.length ? { ...sec, fields } : undefined
  }
  if (sec.kind === 'table') {
    const columns = sec.columns.filter((c) => keptColumn(sec, c.id))
    return columns.length ? { ...sec, columns } : undefined
  }
  return sec.kind === 'signatures' || sec.kind === 'text' ? undefined : sec
}

export const SUPPLY_SECTIONS = new Set(['supply', 'particulars', 'earthing'])

/** What a template holds, to choose from. */
export interface Parts {
  /** Wording, and everything else in boxes that is not the supply. */
  words: boolean
  supply: boolean
  /** Boards and circuits, and the items on a form's own lists. */
  schedule: boolean
  /** Outcomes on the inspection schedules, and items added to them. */
  outcomes: boolean
  obs: boolean
}
export const ALL_PARTS: Parts = { words: true, supply: true, schedule: true, outcomes: true, obs: true }

const filled = (v: unknown) => v !== false && !blank(v)
const chks = (d: Data, sec: string) => Object.entries(d).filter(([k, v]) => k.startsWith(`chk:${sec}:`) && !blank(v))

/** Which parts a certificate or a template has anything in. */
export function partsOf(form: FormDef, d: Data): Parts {
  const out: Parts = { words: false, supply: false, schedule: false, outcomes: false, obs: false }
  for (const sec of form.sections) {
    if (sec.kind === 'fields' && sec.fields.some((f) => inTemplate(f) && filled(d[f.id]))) out[SUPPLY_SECTIONS.has(sec.id) ? 'supply' : 'words'] = true
    if (sec.kind === 'boards' && boards(d).length) out.schedule = true
    if (sec.kind === 'table' && rows(d, sec.id).length) out.schedule = true
    if (sec.kind === 'checklist' && (chks(d, sec.id).length || (d[`extra:${sec.id}`] as unknown[] | undefined)?.length)) out.outcomes = true
    if (sec.kind === 'observations' && observations(d).length) out.obs = true
  }
  return out
}

/** N/A stays: what a circuit does not have, it does not have on the next job either. */
const without = (v: string | undefined) => (v?.trim() === 'N/A' ? 'N/A' : '')

/** The boards of a certificate as details only: nothing read, and no tie to the job they came from. */
const plainBoards = (list: readonly BoardSched[]): BoardSched[] =>
  list.map((b) => ({
    id: uid(),
    f: Object.fromEntries(BOARD_FIELDS.flatMap((f) => (b.f[f.id] === undefined ? [] : [[f.id, BOARD_RESULTS.has(f.id) ? without(b.f[f.id]) : b.f[f.id]]]))),
    circuits: b.circuits.map((r) => Object.fromEntries(CIRCUIT_COLS.map((c) => [c.id, RESULT_COLS.has(c.id) ? without(r[c.id]) : (r[c.id] ?? '')]))),
  }))

/** What of a certificate goes into a template. */
export function templateData(form: FormDef, d: Data, keep: Parts): Data {
  const out: Data = {}
  for (const sec of form.sections) {
    if (sec.kind === 'fields' && keep[SUPPLY_SECTIONS.has(sec.id) ? 'supply' : 'words']) for (const f of sec.fields) if (inTemplate(f) && filled(d[f.id])) out[f.id] = clone(d[f.id])
    if (sec.kind === 'boards' && keep.schedule && boards(d).length) out.boards = plainBoards(boards(d))
    if (sec.kind === 'table' && keep.schedule && rows(d, sec.id).length) out[tblKey(sec.id)] = rows(d, sec.id).map((r) => Object.fromEntries(sec.columns.map((c) => [c.id, keptColumn(sec, c.id) ? (r[c.id] ?? '') : ''])))
    if (sec.kind === 'checklist' && keep.outcomes) {
      for (const [k, v] of chks(d, sec.id)) out[k] = v
      const extra = d[`extra:${sec.id}`]
      if (Array.isArray(extra) && extra.length) out[`extra:${sec.id}`] = clone(extra)
    }
    if (sec.kind === 'observations' && keep.obs && observations(d).length) out.obs = observations(d).map((o) => ({ code: o.code, text: o.text, where: o.where, item: o.item }))
  }
  return out
}

export interface UseOpts {
  /** Write over what is there, not only what is blank. */
  over?: boolean
  parts?: Parts
  /** A certificate just filled in from a job: what the job knows about its supply stands, and the template has the last word on the rest. */
  fresh?: boolean
}

/**
 * Put a template on a certificate. Boards and lists go on only where there are
 * none, unless they are asked for: circuits already listed are never written
 * over. Observations already there are not put on twice.
 */
export function putTemplate(form: FormDef, d: Data, t: CertTemplate, o: UseOpts = {}): void {
  const parts = o.parts ?? ALL_PARTS
  const from = clone(t.data)
  shortList(form.id, from)
  // items added to an inspection schedule may get another number here, and the observations against them follow
  const now = new Map<string, string>()
  const order = [...form.sections].sort((a, b) => Number(b.kind === 'checklist') - Number(a.kind === 'checklist'))
  for (const sec of order) {
    if (sec.kind === 'fields') {
      const supply = SUPPLY_SECTIONS.has(sec.id)
      if (!parts[supply ? 'supply' : 'words']) continue
      const over = o.fresh ? !supply : o.over
      for (const f of sec.fields) if (inTemplate(f) && filled(from[f.id]) && (over || !filled(d[f.id]))) d[f.id] = from[f.id]
    }
    if (sec.kind === 'boards' && parts.schedule && boards(from).length && (!boards(d).some((b) => b.circuits.length) || (o.parts && !o.fresh))) {
      const had = boards(d).filter((b) => b.circuits.length || Object.values(b.f).some((v) => !blank(v)))
      d.boards = [...had, ...boards(from).map((b) => ({ ...b, id: uid() }))]
    }
    if (sec.kind === 'table' && parts.schedule) {
      const mine = rows(from, sec.id)
      const had = rows(d, sec.id).filter((r) => sec.columns.some((c) => !blank(r[c.id])))
      if (mine.length && (!had.length || (o.parts && !o.fresh))) d[tblKey(sec.id)] = [...had, ...mine] as Row[]
    }
    if (sec.kind === 'checklist' && parts.outcomes) {
      const key = `extra:${sec.id}`
      const had = (d[key] as { no: string; text: string }[] | undefined) ?? []
      let top = had.reduce((n, x) => Math.max(n, Number(x.no.slice(1)) || 0), 0)
      const more: typeof had = []
      for (const x of (from[key] as typeof had | undefined) ?? []) {
        const same = had.find((y) => y.text.trim() === x.text.trim())
        const no = same?.no ?? `X${++top}`
        now.set(x.no, no)
        if (!same) more.push({ no, text: x.text })
      }
      if (more.length) d[key] = [...had, ...more]
      for (const [k, v] of chks(from, sec.id)) {
        const no = k.slice(`chk:${sec.id}:`.length)
        const to = `chk:${sec.id}:${now.get(no) ?? no}`
        if (o.over || blank(d[to])) d[to] = v
      }
    }
    if (sec.kind === 'observations' && parts.obs) {
      const had = observations(d)
      const more = observations(from).map((x) => ({ ...x, item: now.get(x.item) ?? x.item })).filter((x) => !had.some((y) => y.text.trim() === x.text.trim() && y.item === x.item))
      if (more.length) d.obs = [...had, ...more]
    }
  }
}

/** What a template holds, in a line. */
export function saysTemplate(form: FormDef, d: Data): string {
  const has = partsOf(form, d)
  const n = boards(d).reduce((k, b) => k + b.circuits.length, 0)
  const listed = form.sections.reduce((k, s) => k + (s.kind === 'table' ? rows(d, s.id).length : 0), 0)
  const ticks = form.sections.reduce((k, s) => k + (s.kind === 'checklist' ? chks(d, s.id).length : 0), 0)
  const obs = observations(d).length
  const out = [
    has.words && 'wording and details',
    has.supply && 'supply and earthing',
    n > 0 && `${n} circuit${n === 1 ? '' : 's'}`,
    listed > 0 && `${listed} item${listed === 1 ? '' : 's'}`,
    ticks > 0 && `${ticks} inspection outcome${ticks === 1 ? '' : 's'}`,
    obs > 0 && `${obs} observation${obs === 1 ? '' : 's'}`,
  ].filter(Boolean) as string[]
  const text = out.join(', ')
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Nothing filled in yet'
}

export const newTemplate = (formId: string, name: string, data: Data = {}): CertTemplate => {
  const now = new Date().toISOString()
  return { id: uid(), name: name.trim(), formId, data, created: now, updated: now }
}
