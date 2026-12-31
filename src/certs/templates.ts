// Certificate templates against the forms: what of a certificate goes into
// one, and what one puts on a certificate. A template never holds anything that
// belongs to one job — who it was for, where, when, what was read, who signed.

import { uid } from '../model/ops'
import type { CertTemplate } from '../model/types'
import { itemsAcross, joinWork, splitWork } from './cuts'
import { inCut, onNewest, pickOn } from './forms'
import { FOUND, TABLE_RESULTS } from './life'
import { shortList } from './schedules'
import { blank, BOARD_FIELDS, BOARD_RESULTS, boards, CIRCUIT_COLS, holds, observations, partsOn, RESULT_COLS, rows, rowsOf, str, tblKey, type BoardSched, type FieldDef, type FormDef, type Row, type SectionDef } from './schema'

type Data = Record<string, unknown>
type Table = Extract<SectionDef, { kind: 'table' }>
const clone = <T,>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))

/** Boxes about one job, or one day on it: never in a template. */
const OF_THE_JOB = new Set([
  ...['clientName', 'clientPhone', 'clientEmail', 'clientAddress', 'siteAddress', 'occupier', 'reportNo', 'reportBy', 'jobRef', 'jobArrive', 'jobLeave', 'isoTime', 'isoRestoredTime', 'dangerTime', 'evSerial', 'dbRef', 'circuitRef', 'belongsTo', 'agreedWith'],
  // what was read or found
  ...['ze', 'ipf', 'polaritySupply', 'electrodeRa', 'mainTime', 'earthVerified', 'bondVerified', 'earthingAdequate', 'earthPresent', 'existingComments', 'wiringAge', 'alterations', 'alterationsAge', 'recordsAvailable', 'maxDemand', 'overall', 'remedialResult', 'systemOperational', 'spl', 'battery', 'workCert'],
  ...['r1r2', 'r2', 'ringR1', 'ringRn', 'ringR2', 'irV', 'irLL', 'irLE', 'polarity', 'zs', 'rcdMs', 'rcdBtn', 'afddBtn', 'spdOk', 'circuitRemarks'],
  // what was varied, found and handed over on one fire alarm, and the papers that go with it
  ...['related', 'variations', 'nonCompliances', 'outstanding', 'outstandingBy', 'falseAlarms', 'falseAlarmRate', 'falseAlarmCauses', 'defectsReported', 'logEntered', 'resultsTo', 'drawingsTo'],
  // how much of it there is and where its panel is, how old that building is, what was done on the visit, and the condition that this or anything else was found in
  ...['zones', 'devices', 'panelLocation', 'propertyAge', 'workDone', 'generalCondition'],
  // the emergency lighting of one place, how much of it there is and how long it was on its batteries, and what had to be put right there or anywhere else
  ...['systemInstaller', 'systemInstallerPhone', 'commissioned', 'modifiedSince', 'elCount', 'onBattery', 'defects'],
  // one solar system, whose it is, and the papers and the figures that are its own
  ...['pvWhere', 'circuitsTested', 'evDno', 'stringsIn', 'refInspection', 'refTest', 'refArrayInspection', 'refArrayTest', 'acInspected', 'testConditions', 'meterSerial', 'meterReading', 'mcsNo', 'ofgemNo', 'exportMpan', 'pvYield', 'pvKk', 'pvShade', 'pvSelf'],
  ...['mpan', 'dnoRef', 'genWhere', 'genIso', 'diagramSent', 'clientMobile', 'ownerIs', 'ownerName', 'ownerPhone', 'ownerMobile', 'ownerAddress'],
  // one circuit or board, how it looked, and what was made safe, left on or left to do
  ...['circuitNo', 'dbWhere', 'earthCondition', 'metCondition', 'cuCondition', 'wiringCondition', 'dangerWhere', 'dangerLive', 'dangerWhyOn', 'dangerTold'],
  ...['equipmentWhere', 'isoWhere', 'isoLock', 'isoKey', 'isoHow', 'isoHowOther', 'isoLocksAt', 'isoNoticesAt', 'isoOther', 'isoHandedTo', 'isoTested', 'raOthers', 'raLive', 'raLiveWhy', 'raResidual', 'raChanges', 'raHospital'],
  ...['jobDone', 'jobRest', 'jobExtra', 'jobHours', 'jobCerts', 'jobComments', 'evSmart', 'evSmartRegs', 'evPhases', 'evLooped', 'evDnoRef', 'evCert'],
])
/** Columns of the lists on a form that are results, dates, or marks that belong to one item. */
const OF_THE_DAY = new Set([
  ...['ir', 'cont', 'earth', 'result', 'visual', 'voc', 'isc', 'irr', 'irV', 'irPos', 'irNeg', 'pol', 'tested', 'linked', 'func', 'duration', 'done', 'date', 'expiry', 'cert', 'tag'],
  ...['serial', 'leak', 'rcdMs', 'polarity', 'works', 'lux', 'spl', 'weight', 'temp', 'vmp', 'imp', 'zs', 'lamp', 'charge', 'action', 'last', 'next'],
  ...['normal', 'minutes', 'test', 'which', 'safeguard', 'rectify', 'codes', 'label', 'made', 'why', 'fuse'],
])

/** Whether a box is one a template can fill in. */
export const inTemplate = (f: FieldDef): boolean => f.type !== 'date' && !f.auto && !OF_THE_JOB.has(f.id)
/** A list of what was found, of the faults that is or of what was not tested, is about one job whatever its columns are. */
const keptColumn = (sec: Table, id: string) => !FOUND.has(sec.id) && !OF_THE_DAY.has(id) && !['tick', 'date'].includes(sec.columns.find((c) => c.id === id)?.type ?? '')

/** A section as a template has it: without the boxes and columns that are for the job. Undefined: there is nothing in it for a template. */
export function templateSection(sec: SectionDef): SectionDef | undefined {
  if (sec.kind === 'fields') {
    const fields = sec.fields.filter(inTemplate)
    return fields.length ? { ...sec, fields } : undefined
  }
  if (sec.kind === 'table') {
    const columns = sec.columns.filter((c) => keptColumn(sec, c.id))
    // the headings over several columns are over the ones of theirs that are left
    let at = 0
    const groups = sec.groups?.flatMap(([label, over]): [string, number][] => {
      const left = sec.columns.slice(at, (at += over)).filter((c) => keptColumn(sec, c.id)).length
      return left ? [[label, left]] : []
    })
    return columns.length ? { ...sec, columns, ...(groups ? { groups } : {}) } : undefined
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
/** What is written in by hand for the items of a list: what an item is, and on one of what applies the box beside it as well, as that is about the place. On any other list that box holds what was read. */
const typedIn = (d: Data, sec: Extract<SectionDef, { kind: 'checklist' }>) => Object.entries(d).filter(([k, v]) => (k.startsWith(`say:${sec.id}:`) || (!!sec.pick && k.startsWith(`ask:${sec.id}:`))) && !blank(v))
/** The lines of a list that say more than the form begins with. */
const linesOn = (sec: Table, list: readonly Row[]): Row[] => list.filter((r, i) => sec.columns.some((c) => c.id !== sec.numbered && !blank(r[c.id]) && r[c.id] !== sec.starts?.[i]?.[c.id]))

/** What is in a template as it is on the form of today: one made before that was laid out anew has its answers with the items that have the same words now. */
function newest(formId: string, was: Data): Data {
  const data = clone(was)
  onNewest({ formId, data })
  return data
}
export const upToDate = (t: CertTemplate): CertTemplate => ({ ...t, data: newest(t.formId, t.data) })
/** The ones that can be put on a certificate of this form: first those for the same cut of it, and then those for another, which has much of it in common. */
export function templatesFor(list: readonly CertTemplate[] | undefined, pick: string): CertTemplate[] {
  const mine = (list ?? []).filter((t) => t.formId === pick.split(':')[0])
  return [...mine.filter((t) => pickOn(t) === pick), ...mine.filter((t) => pickOn(t) !== pick)]
}

/** Which parts a certificate or a template has anything in. */
export function partsOf(form: FormDef, d: Data): Parts {
  const out: Parts = { words: false, supply: false, schedule: false, outcomes: false, obs: false }
  for (const sec of partsOn(form, d)) {
    if (sec.kind === 'fields' && sec.fields.some((f) => inTemplate(f) && filled(d[f.id]))) out[SUPPLY_SECTIONS.has(sec.id) ? 'supply' : 'words'] = true
    if (sec.kind === 'boards' && boards(d).length) out.schedule = true
    if (sec.kind === 'table' && linesOn(sec, rows(d, sec.id)).length) out.schedule = true
    // which things apply is said of the place, as its details are, and is not what came of an inspection
    if (sec.kind === 'checklist' && (chks(d, sec.id).length || (d[`extra:${sec.id}`] as unknown[] | undefined)?.length)) out[sec.pick ? 'words' : 'outcomes'] = true
    if (sec.kind === 'observations' && observations(d).length) out.obs = true
  }
  return out
}

/** Whether there are circuits, or other things, listed on it already. */
export const listsAny = (form: FormDef, d: Data): boolean => boards(d).some((b) => b.circuits.length) || partsOn(form, d).some((s) => s.kind === 'table' && linesOn(s, rows(d, s.id)).length > 0)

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
  for (const sec of partsOn(form, d)) {
    if (sec.kind === 'fields' && keep[SUPPLY_SECTIONS.has(sec.id) ? 'supply' : 'words']) for (const f of sec.fields) if (inTemplate(f) && filled(d[f.id])) out[f.id] = clone(d[f.id])
    if (sec.kind === 'boards' && keep.schedule && boards(d).length) out.boards = plainBoards(boards(d))
    if (sec.kind === 'table' && keep.schedule) {
      const list = rows(d, sec.id).map((r) => Object.fromEntries(sec.columns.map((c) => [c.id, keptColumn(sec, c.id) && !TABLE_RESULTS.has(c.id) ? (r[c.id] ?? '') : ''])))
      if (linesOn(sec, list).length) out[tblKey(sec.id)] = list
    }
    if (sec.kind === 'checklist' && keep[sec.pick ? 'words' : 'outcomes']) {
      for (const [k, v] of [...chks(d, sec.id), ...typedIn(d, sec)]) out[k] = v
      const extra = d[`extra:${sec.id}`]
      if (Array.isArray(extra) && extra.length) out[`extra:${sec.id}`] = clone(extra)
    }
    if (sec.kind === 'observations' && keep.obs && observations(d).length) out.obs = observations(d).map((o) => ({ code: o.code, text: o.text, where: o.where, item: o.item }))
  }
  // which circuits it was on is for the job, and not what was done to them
  if (out.extent) out.extent = splitWork(out.extent).done
  if (!out.extent) delete out.extent
  if (form.variant) out.variant = form.variant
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
  // a certificate that is still on the layout before has the items of that
  const from = form.laid === undefined ? newest(t.formId, t.data) : clone(t.data)
  shortList(form.id, from)
  // one for another cut of the form says what it does of the items that this one has too
  if (form.laid === undefined) itemsAcross(from, inCut(t.formId, t.data.variant) ?? form, form, from)
  // what was done goes before the circuits that this one is for, and not with the ones it was written of
  const { done } = splitWork(from.extent)
  const own = !splitWork(d.extent).done
  if (done) from.extent = joinWork(done, own ? d.extent : '')
  else delete from.extent
  // nothing goes in a part that will not be on it
  const said = Object.fromEntries(Object.entries(d).filter(([, v]) => filled(v)))
  const on = partsOn(form, o.over ? { ...said, ...from } : { ...from, ...said })
  // items added to an inspection schedule may get another number here, and the observations against them follow
  const now = new Map<string, string>()
  const order = [...on].sort((a, b) => Number(b.kind === 'checklist') - Number(a.kind === 'checklist'))
  for (const sec of order) {
    if (sec.kind === 'fields') {
      const supply = SUPPLY_SECTIONS.has(sec.id)
      if (!parts[supply ? 'supply' : 'words']) continue
      const over = o.fresh ? !supply : o.over
      /** It goes by what another box says, and here that says something else. */
      const idle = (f: FieldDef) => !!f.when && !holds(f.when, d) && filled(d[/^[^!=]+/.exec(f.when)![0]]) && str(from[f.id]).trim() !== 'N/A'
      for (const f of sec.fields) if (inTemplate(f) && filled(from[f.id]) && !idle(f) && (over || !filled(d[f.id]) || (f.id === 'extent' && own))) d[f.id] = from[f.id]
    }
    if (sec.kind === 'boards' && parts.schedule && boards(from).length && (!boards(d).some((b) => b.circuits.length) || (o.parts && !o.fresh))) {
      const had = boards(d).filter((b) => b.circuits.length || Object.values(b.f).some((v) => !blank(v)))
      d.boards = [...had, ...boards(from).map((b) => ({ ...b, id: uid() }))]
    }
    if (sec.kind === 'table' && parts.schedule) {
      const mine = linesOn(sec, rows(from, sec.id))
      const had = linesOn(sec, rows(d, sec.id))
      // where the lines are always the same ones, each takes what is still empty on it
      if (mine.length && sec.fixed) {
        const theirs = rows(from, sec.id)
        d[tblKey(sec.id)] = rowsOf(sec, d).map((r, i) => ({ ...r, ...Object.fromEntries(Object.entries(theirs[i] ?? {}).filter(([k, v]) => !blank(v) && (o.over || blank(r[k]) || r[k] === sec.starts?.[i]?.[k]))) }))
      } else if (mine.length && (!had.length || (o.parts && !o.fresh))) d[tblKey(sec.id)] = had.length ? [...had, ...mine] : rows(from, sec.id)
    }
    // a list of what applies has been gone through once anything on it is ticked
    if (sec.kind === 'checklist' && parts[sec.pick ? 'words' : 'outcomes'] && !(sec.pick && !o.over && chks(d, sec.id).length)) {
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
      for (const [k, v] of typedIn(from, sec)) if (o.over || blank(d[k])) d[k] = v
    }
    if (sec.kind === 'observations' && parts.obs) {
      const had = observations(d)
      const more = observations(from).map((x) => ({ ...x, item: now.get(x.item) ?? x.item })).filter((x) => !had.some((y) => y.text.trim() === x.text.trim() && y.item === x.item))
      if (more.length) d.obs = [...had, ...more]
    }
  }
}

/** What a template holds, in a line. */
export function saysTemplate(form: FormDef, was: Data): string {
  const d = form.laid === undefined ? newest(form.id, was) : was
  const has = partsOf(form, d)
  const n = boards(d).reduce((k, b) => k + b.circuits.length, 0)
  const on = partsOn(form, d)
  const listed = on.reduce((k, s) => k + (s.kind === 'table' ? linesOn(s, rows(d, s.id)).length : 0), 0)
  const ticks = on.reduce((k, s) => k + (s.kind === 'checklist' && !s.pick ? chks(d, s.id).length : 0), 0)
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

/** `pick`: the form it is for, and the cut of it where there is more than one, as in "eicr:full". */
export const newTemplate = (pick: string, name: string, data: Data = {}): CertTemplate => {
  const now = new Date().toISOString()
  const [formId, variant] = pick.split(':')
  return { id: uid(), name: name.trim(), formId, data: variant ? { ...data, variant } : data, created: now, updated: now }
}
