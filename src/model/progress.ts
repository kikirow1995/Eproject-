// Progress on the job: the stages of the work, how far on each is, and the
// log the engineer fills in at the end of every working day.

import { today, uid } from './ops'
import { realBuildings } from './site'
import type { Building, DayLog, ID, JobProgress, JobStage, JobStatus, Project } from './types'

/** Where a job can have got to, in the order it goes through them. `tone` is the colour of its label. */
export const JOB_STATUSES: { id: JobStatus; label: string; tone: string }[] = [
  { id: 'quoted', label: 'Quoted', tone: '' },
  { id: 'booked', label: 'Booked in', tone: 'blue' },
  { id: 'on', label: 'On the go', tone: 'accent' },
  { id: 'finished', label: 'Finished', tone: 'ok' },
  { id: 'invoiced', label: 'Invoiced', tone: 'warn' },
  { id: 'paid', label: 'Paid', tone: 'ok' },
]
export const JOB_STATUS = Object.fromEntries(JOB_STATUSES.map((s) => [s.id, s])) as Record<JobStatus, (typeof JOB_STATUSES)[number]>

/** Move a job on to where it has now got to. One already further on is left there. */
export function moveOn(p: Project, to: JobStatus) {
  const at = (s?: JobStatus) => JOB_STATUSES.findIndex((x) => x.id === s)
  if (at(to) > at(p.status)) p.status = to
}

export interface StageTemplate {
  name: string
  weight: number
}

/** Stages for the work in one building, with roughly the share of the labour each takes. */
export const BUILDING_STAGES: Record<string, { label: string; stages: StageTemplate[] }> = {
  install: {
    label: 'New installation or rewire',
    stages: [
      { name: 'Set-up, isolation and strip-out', weight: 8 },
      { name: 'First fix — boxes, containment and cable runs', weight: 36 },
      { name: 'Second fix — sockets, switches and lights', weight: 26 },
      { name: 'Board, bonding and final connections', weight: 12 },
      { name: 'Inspection and testing', weight: 10 },
      { name: 'Snagging, certificates and handover', weight: 8 },
    ],
  },
  alteration: {
    label: 'Alteration or addition',
    stages: [
      { name: 'Survey and isolation', weight: 10 },
      { name: 'Cable runs and containment', weight: 40 },
      { name: 'Accessories and connections', weight: 25 },
      { name: 'Inspection and testing', weight: 15 },
      { name: 'Certificate and handover', weight: 10 },
    ],
  },
  inspection: {
    label: 'Inspection and test (EICR)',
    stages: [
      { name: 'Visual inspection', weight: 25 },
      { name: 'Dead tests', weight: 30 },
      { name: 'Live tests', weight: 25 },
      { name: 'Report and remedials list', weight: 20 },
    ],
  },
}

/** Work on a site that belongs to no one building. */
export const SITE_STAGES: StageTemplate[] = [
  { name: 'Ducts, trenches and draw pits', weight: 30 },
  { name: 'External cables and feeder pillars', weight: 30 },
  { name: 'Lighting columns and outdoor equipment', weight: 25 },
  { name: 'Site testing and handover', weight: 15 },
]

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)))

/** Start keeping progress, with stages from a template: for the job as a whole, or for each building on a site. */
export function startProgress(p: Project, template: keyof typeof BUILDING_STAGES | string): JobProgress {
  const t = BUILDING_STAGES[template] ?? BUILDING_STAGES.install
  const stages: JobStage[] = []
  const blds = realBuildings(p)
  if (p.kind === 'site') {
    for (const b of blds) for (const s of t.stages) stages.push({ id: uid(), name: s.name, weight: s.weight, done: 0, buildingId: b.id })
    for (const s of SITE_STAGES) stages.push({ id: uid(), name: s.name, weight: s.weight, done: 0 })
  } else for (const s of t.stages) stages.push({ id: uid(), name: s.name, weight: s.weight, done: 0 })
  p.progress = { ...p.progress, start: p.progress?.start || today(), kind: template, stages, days: p.progress?.days ?? [] }
  return p.progress
}

/** The kind of job the stages are for. Where it was never written down, the one most of them belong to. */
export function kindOf(pr: JobProgress): string | undefined {
  if (pr.kind && BUILDING_STAGES[pr.kind]) return pr.kind
  const has = new Set(pr.stages.map((s) => s.name))
  const best = Object.entries(BUILDING_STAGES)
    .map(([id, t]) => ({ id, n: t.stages.filter((s) => has.has(s.name)).length / t.stages.length }))
    .sort((a, b) => b.n - a.n)[0]
  return best && best.n > 0.5 ? best.id : undefined
}

/**
 * It turns out to be another kind of job: its stages take the place of the ones there,
 * and what has been done is carried over wherever a stage goes by the same name. Any
 * stage the engineer added is theirs, and stays.
 */
export function changeKind(p: Project, template: string): void {
  const pr = p.progress
  const t = BUILDING_STAGES[template]
  if (!pr || !t) return
  const same = (a: JobStage, b: { name: string; buildingId?: ID }) => a.name.trim().toLowerCase() === b.name.toLowerCase() && a.buildingId === b.buildingId
  const listed = new Set([...Object.values(BUILDING_STAGES).flatMap((x) => x.stages), ...SITE_STAGES].map((s) => s.name.toLowerCase()))
  const own = pr.stages.filter((s) => !listed.has(s.name.trim().toLowerCase()))
  const before = pr.stages
  startProgress(p, template)
  const next = p.progress!
  next.stages = next.stages.map((s) => {
    const was = before.find((x) => same(x, s))
    return was ? { ...s, id: was.id, done: was.done, weight: was.weight } : s
  })
  next.stages.push(...own)
}

/** Give a building that has been added since its own set of stages. */
export function addBuildingStages(p: Project, buildingId: ID, template: string = 'install') {
  if (!p.progress || p.progress.stages.some((s) => s.buildingId === buildingId)) return
  const t = BUILDING_STAGES[template] ?? BUILDING_STAGES.install
  const at = p.progress.stages.findIndex((s) => !s.buildingId)
  const fresh = t.stages.map((s) => ({ id: uid(), name: s.name, weight: s.weight, done: 0, buildingId }))
  p.progress.stages.splice(at < 0 ? p.progress.stages.length : at, 0, ...fresh)
}

/** Per cent complete of a set of stages, each counting for its weight. */
export function percent(stages: JobStage[]): number {
  const total = stages.reduce((n, s) => n + Math.max(0, s.weight), 0)
  if (total <= 0) return 0
  return stages.reduce((n, s) => n + Math.max(0, s.weight) * clamp(s.done), 0) / total
}

/** Per cent complete of the whole job. */
export const overall = (pr: JobProgress | undefined): number => (pr ? percent(pr.stages) : 0)

export interface Group {
  /** Undefined for the job as a whole, or the site works on a site job. */
  building?: Building
  /** Two buildings may go by one name. */
  key: ID
  label: string
  stages: JobStage[]
  percent: number
}

/** The stages gathered by building, in the order of the buildings, with the site works last. */
export function groups(p: Project): Group[] {
  const pr = p.progress
  if (!pr) return []
  const out: Group[] = []
  for (const b of p.buildings) {
    const st = pr.stages.filter((s) => s.buildingId === b.id)
    if (st.length) out.push({ building: b, key: b.id, label: b.name, stages: st, percent: percent(st) })
  }
  const known = new Set(p.buildings.map((b) => b.id))
  const rest = pr.stages.filter((s) => !s.buildingId || !known.has(s.buildingId))
  if (rest.length) out.push({ key: 'site', label: out.length ? 'Site works' : 'The job', stages: rest, percent: percent(rest) })
  return out
}

/** The days worked so far, oldest first. */
export const daysSorted = (pr: JobProgress): DayLog[] => [...pr.days].sort((a, b) => a.date.localeCompare(b.date) || 0)

export interface Forecast {
  done: number
  left: number
  /** Working days with an entry in the log. */
  daysWorked: number
  hours: number
  /** Per cent gained per working day, over the days logged. */
  rate: number
  /** Working days still needed at that rate; undefined until there is a rate to go on. */
  daysLeft?: number
  /** yyyy-mm-dd the job would finish on, counting Monday to Friday. */
  finish?: string
  /** Days late (+) or early (−) against the date the job is due, in calendar days. */
  slip?: number
}

const addWorkingDays = (from: string, n: number): string => {
  const d = new Date(`${from}T12:00:00`)
  let left = Math.ceil(n)
  while (left > 0) {
    d.setDate(d.getDate() + 1)
    const wd = d.getDay()
    if (wd !== 0 && wd !== 6) left--
  }
  return d.toISOString().slice(0, 10)
}

/** How much is done, how much is left, and when the job would finish at the rate it has been going. */
export function forecast(pr: JobProgress | undefined, now = today()): Forecast {
  const done = overall(pr)
  const days = pr ? daysSorted(pr) : []
  const dates = new Set(days.map((d) => d.date))
  const hours = days.reduce((n, d) => n + (d.hours || 0), 0)
  const out: Forecast = { done, left: 100 - done, daysWorked: dates.size, hours, rate: 0 }
  if (!pr || !dates.size) return out
  // what the logged days added between them: from where the job stood before the first of them
  // — a day written up late may say it began from further on than one that is dated after it
  const before = Math.max(0, Math.min(...days.map((d) => Math.min(d.overall, d.overall - (d.gain ?? d.overall)))))
  const gained = done - before
  out.rate = gained > 0 ? gained / dates.size : 0
  if (out.left <= 0.05) {
    out.daysLeft = 0
    out.finish = days[days.length - 1].date
  } else if (out.rate > 0.05) {
    out.daysLeft = Math.ceil(out.left / out.rate - 1e-9)
    out.finish = addWorkingDays(now > days[days.length - 1].date ? now : days[days.length - 1].date, out.daysLeft)
  }
  if (out.finish && pr.due) out.slip = Math.round((new Date(`${out.finish}T12:00:00`).getTime() - new Date(`${pr.due}T12:00:00`).getTime()) / 86400000)
  return out
}

export interface DayEntry {
  date: string
  engineer: string
  hours: number
  people: number
  notes: string
  holdUps: string
  /** Where each stage stands now: stage id → per cent. */
  stages: Record<ID, number>
}

/**
 * Record a working day. The stages are set to where the entry says they
 * stand, and the day keeps a note of how far the whole job had got. A second
 * entry for the same date and engineer replaces the first.
 */
export function logDay(p: Project, e: DayEntry, id?: ID): DayLog {
  p.progress ??= { stages: [], days: [] }
  const pr = p.progress
  const was = overall(pr)
  for (const s of pr.stages) if (e.stages[s.id] !== undefined) s.done = clamp(e.stages[s.id])
  const now = overall(pr)
  const snap: Record<ID, number> = {}
  for (const s of pr.stages) snap[s.id] = s.done
  const old = pr.days.find((d) => (id ? d.id === id : d.date === e.date && d.engineer.trim().toLowerCase() === e.engineer.trim().toLowerCase()))
  const day: DayLog = {
    id: old?.id ?? uid(),
    date: e.date,
    engineer: e.engineer.trim(),
    hours: Math.max(0, e.hours || 0),
    people: Math.max(1, Math.round(e.people || 1)),
    notes: e.notes.trim(),
    holdUps: e.holdUps.trim(),
    stages: snap,
    overall: now,
    gain: old ? (old.gain ?? 0) + (now - was) : now - was,
    // the note it made and the invoice it is on are still its own when what it says is put right
    ...(old?.held ? { held: old.held } : {}),
    ...(old?.billed ? { billed: old.billed } : {}),
  }
  if (old) pr.days.splice(pr.days.indexOf(old), 1, day)
  else pr.days.push(day)
  // it was started no later than the first day that was worked
  const first = daysSorted(pr)[0].date
  if (!pr.start || first < pr.start) pr.start = first
  return day
}

/** Correct what a day's entry says without touching where the stages stand. */
export function editDay(p: Project, id: ID, patch: Partial<Pick<DayLog, 'date' | 'engineer' | 'hours' | 'people' | 'notes' | 'holdUps'>>) {
  const d = p.progress?.days.find((x) => x.id === id)
  if (!d) return
  if (patch.date) d.date = patch.date
  if (patch.engineer !== undefined) d.engineer = patch.engineer.trim()
  if (patch.hours !== undefined) d.hours = Math.max(0, patch.hours || 0)
  if (patch.people !== undefined) d.people = Math.max(1, Math.round(patch.people || 1))
  if (patch.notes !== undefined) d.notes = patch.notes.trim()
  if (patch.holdUps !== undefined) d.holdUps = patch.holdUps.trim()
}

/** Take a day out of the log. The stages stay where they are. */
export function removeDay(p: Project, id: ID) {
  if (p.progress) p.progress.days = p.progress.days.filter((d) => d.id !== id)
}

/** The latest day in the log: the only one whose stage figures can still be changed. */
export const lastDay = (pr: JobProgress | undefined): DayLog | undefined => (pr?.days.length ? daysSorted(pr)[pr.days.length - 1] : undefined)

export function addStage(p: Project, buildingId: ID | undefined, name = 'New stage', weight = 10): JobStage | undefined {
  const pr = p.progress
  if (!pr) return
  const s: JobStage = { id: uid(), name, weight, done: 0, ...(buildingId ? { buildingId } : {}) }
  // keep a building's stages together, and the site works last
  let at = -1
  pr.stages.forEach((x, i) => {
    if (x.buildingId === buildingId) at = i
  })
  if (at < 0 && buildingId) at = pr.stages.findIndex((x) => !x.buildingId) - 1
  if (at < 0 && buildingId && pr.stages.some((x) => !x.buildingId)) pr.stages.unshift(s)
  else pr.stages.splice(at < 0 ? pr.stages.length : at + 1, 0, s)
  return s
}

export function removeStage(p: Project, id: ID) {
  if (p.progress) p.progress.stages = p.progress.stages.filter((s) => s.id !== id)
}

/** How much of the whole job a stage is, in per cent. */
export function share(pr: JobProgress, s: JobStage): number {
  const total = pr.stages.reduce((n, x) => n + Math.max(0, x.weight), 0)
  return total > 0 ? (Math.max(0, s.weight) / total) * 100 : 0
}

export { today as localToday } from './ops'

/** How much each logged day added, newest first, for the history list. */
export function history(pr: JobProgress): (DayLog & { gained: number })[] {
  return daysSorted(pr)
    .map((d) => ({ ...d, gained: d.gain ?? 0 }))
    .reverse()
}

/** A date with its day of the week, for the log and the plan of work. */
export const fmtDate = (iso: string | undefined): string => {
  if (!iso) return '—'
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`)
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

// ───────────────────────── Timesheet ─────────────────────────

export interface SheetRow {
  engineer: string
  /** Hours on each day of the week, Monday first. */
  days: number[]
  total: number
  /** Some of the hours were worked by more than the one person. */
  shared: boolean
}

/** The Monday of the week a day falls in. */
export function weekOf(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

/** The weeks that have anything in the log, newest first, each by its Monday. */
export const weeksLogged = (pr: JobProgress | undefined): string[] => [...new Set((pr?.days ?? []).map((d) => weekOf(d.date)))].sort().reverse()

/** Who worked what in one week, going by the daily log. A name typed two ways in capitals and small letters is one person. */
export function timesheet(pr: JobProgress | undefined, monday: string): SheetRow[] {
  const rows = new Map<string, SheetRow>()
  for (const d of daysSorted(pr ?? { stages: [], days: [] })) {
    if (weekOf(d.date) !== monday) continue
    const name = d.engineer.trim()
    const key = name.toLowerCase()
    const r = rows.get(key) ?? { engineer: name || 'No name given', days: [0, 0, 0, 0, 0, 0, 0], total: 0, shared: false }
    r.days[(new Date(`${d.date}T12:00:00Z`).getUTCDay() + 6) % 7] += d.hours
    r.total += d.hours
    if (d.people > 1) r.shared = true
    rows.set(key, r)
  }
  return [...rows.values()].sort((a, b) => a.engineer.localeCompare(b.engineer))
}

/** Every week of the job as rows for a spreadsheet. */
export function timesheetRows(pr: JobProgress | undefined): (string | number)[][] {
  const out: (string | number)[][] = [['Week starting', 'Engineer', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Total hours', 'Note']]
  for (const w of weeksLogged(pr).reverse()) for (const r of timesheet(pr, w)) out.push([w, r.engineer, ...r.days, r.total, r.shared ? 'Includes hours of others on the job' : ''])
  return out
}
