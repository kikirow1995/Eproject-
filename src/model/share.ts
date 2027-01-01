// Handing a job to the client: a copy they can look round, search, and read the
// results from — and cannot change. The copy holds only what was chosen to be
// shown; everything else is left out of it, not just hidden.

import { untied } from './explain'
import { isWritten } from './notes'
import { defaultSupply, nowIso, uid } from './ops'
import { paperId } from './papers'
import { paperOf } from './quotefor'
import { anySaid, saidOf, SUPPLY_BOXES } from './supply'
import type { Photo, Project, Settings, SharedCopy, ShareOpts, Wish } from './types'
import { wishesOf } from './wishes'

export const defaultShare = (): ShareOpts => ({ certs: 'issued', readings: true, remarks: true, photos: true, progress: true, dayLog: false })

/** What to start from for this job: what was chosen the last time, or what most people want. */
export const shareFor = (p: Pick<Project, 'share'>): ShareOpts => ({ ...defaultShare(), ...p.share })

export const sameShare = (a: ShareOpts, b: ShareOpts): boolean => (Object.keys(defaultShare()) as (keyof ShareOpts)[]).every((k) => a[k] === b[k])

/**
 * What must have been chosen for a copy that was made before the choices were kept in it. Where the job has something of the
 * sort and the copy has none of it, it was left out, and it stays left out. Readings are the exception: a job is often shared
 * as it was drawn, and tested afterwards.
 */
export function guessShare(p: Project, copy: Project): ShareOpts {
  const o = defaultShare()
  const remarks = (x: Project) => {
    let n = 0
    eachRemark(x, (at, key) => void (key !== 'make' && typeof at[key] === 'string' && at[key].trim() && n++))
    return n
  }
  const made = copy.shared?.at ?? ''
  if (copy.certificates.some((c) => c.status !== 'issued')) o.certs = 'all'
  else if (!copy.certificates.length && p.certificates.some((c) => c.status === 'issued' && (c.issued ?? '') < made.slice(0, 10))) o.certs = 'none'
  if (!remarks(copy) && remarks(p)) o.remarks = false
  if (!copy.photos?.length && clientCopy(p, { name: '', phone: '', email: '', website: '', logo: '' }).photos?.some((x) => x.created < made)) o.photos = false
  if (!copy.progress && p.progress) o.progress = false
  o.dayLog = !!copy.progress?.days.length
  return o
}

/** The choices in a few words, for a line that opens out to them. */
export function sayShare(o: ShareOpts, n?: ReturnType<typeof shareCounts>): string {
  const count = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`
  const parts = n
    ? [
        n.certs && count(n.certs, 'certificate'),
        o.readings && 'test results',
        o.photos ? n.photos && count(n.photos, 'photo') : n.printed && `the ${count(n.printed, 'photo')} printed with ${n.certs === 1 ? 'it' : 'them'}`,
        o.remarks && n.remarks && count(n.remarks, 'remark'),
        o.progress && n.stages && `progress${o.dayLog && n.days ? ' and the daily log' : ''}`,
        n.notes && count(n.notes, 'note'),
      ]
    : [o.certs === 'issued' ? 'certificates' : o.certs === 'all' ? 'every certificate' : '', o.readings && 'test results', o.photos && 'photos', o.remarks && 'remarks', o.progress && `progress${o.dayLog ? ' and the daily log' : ''}`]
  const said = ['the drawing', ...parts.filter((x) => typeof x === 'string' && x)] as string[]
  const all = said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}` : said[0]
  return all[0].toUpperCase() + all.slice(1)
}

/** On a copy that has been handed over, the pages of it that have nothing on them. They are left out: there is nothing there to look at, and nothing to do. */
export function emptyPages(p: Project): string[] {
  const read = (x: { test?: object }) => !!x.test && Object.keys(x.test).length > 0
  return [
    !p.circuits.length && !p.boards.length && 'circuits',
    !p.circuits.some(read) && !p.points.some(read) && !p.cables.some(read) && 'test',
    !p.certificates.length && 'certs',
    !p.assets.length && 'assets',
    !p.progress?.stages.length && 'progress',
    !p.notebook?.length && !p.observations.length && 'notes',
    !p.explains?.length && 'jobs',
  ].filter((x) => x !== false)
}

export const sharedBy = (s: Settings): SharedCopy['by'] => ({ name: s.company.name, phone: s.company.phone, email: s.company.email, website: s.company.website, logo: s.company.logo })

/** Everywhere on a job that somebody can have typed a remark: `fn` is handed what holds it, and under what name. */
function eachRemark(p: Project, fn: (holder: Record<string, unknown>, key: string) => void) {
  const at = (x: object | undefined, key = 'notes') => x && fn(x as Record<string, unknown>, key)
  at(p)
  for (const b of p.buildings) {
    at(b)
    for (const l of b.levels) for (const x of [...l.rooms, ...(l.stairs ?? [])]) at(x)
  }
  for (const x of [...p.boards, ...p.circuits, ...p.points, ...p.assets, ...(p.roads ?? []), ...(p.ground ?? []), ...(p.schematics ?? [])]) at(x)
  // notes were once typed in with the make of a board
  for (const b of p.boards) at(b, 'make')
  for (const c of p.circuits) at(c.test, 'remarks')
  for (const x of p.points) {
    at(x.test, 'note')
    for (const j of Object.values(x.joins ?? {})) at(j, 'note')
  }
  for (const k of p.cables) at(k.test, 'note')
  for (const a of p.assets) for (const r of a.pat) at(r, 'note')
}

/** The photos printed with the certificates in a build. A certificate goes whole, as it was issued, and these with it. */
const printed = (d: Project): Set<string> => new Set(d.certificates.flatMap((c) => (c.photos ?? []).map((x) => x.id)))

/** A photo goes only if what it is of goes too, and it has not been marked to stay behind. `d` is the copy, with everything else already left out of it. */
function goes(d: Project, x: Photo): boolean {
  if (x.private) return false
  // printed with a certificate that goes: part of it, whatever has become of what it was taken of
  if (printed(d).has(x.id)) return true
  switch (x.on.t) {
    case 'note':
      return !!d.notebook?.some((n) => n.id === x.on.id)
    case 'obs':
      return d.observations.some((o) => o.id === x.on.id)
    case 'day':
      return !!d.progress?.days.some((y) => y.id === x.on.id)
    case 'cert':
      return d.certificates.some((c) => c.id === x.on.id)
    default:
      return true
  }
}

/** What a copy made with these choices would hold. */
export function shareCounts(p: Project, o: ShareOpts) {
  let remarks = 0
  eachRemark(p, (x, key) => void (key !== 'make' && typeof x[key] === 'string' && x[key].trim() && remarks++))
  // as the copy would come out with photos wanted: the ones left out are left out for some other reason
  const copy = p.photos?.length || p.certificates.some((c) => c.photos?.length) ? clientCopy(p, { name: '', phone: '', email: '', website: '', logo: '' }, { ...o, photos: true }) : undefined
  const photos = copy?.photos?.length ?? 0
  return {
    notes: (p.notebook ?? []).filter((n) => n.client).length,
    private: (p.notebook ?? []).filter((n) => !n.client).length,
    remarks,
    photos,
    /** Photos that go whatever is chosen, being printed with a certificate that does. */
    printed: copy ? printed(copy).size : 0,
    photosKept: (p.photos?.length ?? 0) - photos,
    certs: p.certificates.filter((c) => (o.certs === 'all' ? true : o.certs === 'issued' ? c.status === 'issued' && !c.replacedBy : false)).length,
    drafts: p.certificates.filter((c) => c.status !== 'issued').length,
    issues: p.observations.filter((x) => isWritten(x) && x.code !== 'NOTE').length,
    days: p.progress?.days.length ?? 0,
    stages: p.progress?.stages.length ?? 0,
  }
}

/** The copy of a job that is handed over. */
export function clientCopy(p: Project, by: SharedCopy['by'], o: ShareOpts = defaultShare(), pack?: string): Project {
  const d = structuredClone(p) as Project
  // what they are being quoted for is shown to them where it is to go, once they have the quote. The rest of what is asked for, or being thought about, is not
  const offers = wishesOf(p).flatMap((w): Wish[] => {
    const q = paperOf(p, w.id)
    const { ask: _a, got: _g, ...rest } = w
    return q?.sent && !q.declined ? [{ ...rest, offer: { paper: paperId(q), no: q.number } }] : []
  })
  d.shared = { by: { ...by }, at: nowIso(), o: { ...o }, ...(pack ? { pack } : {}) }
  // what the job is priced at, and how the electrician keeps track of it, are never handed over
  delete d.quote
  delete d.quotes
  delete d.extras
  delete d.status
  delete d.booked
  delete d.asked
  if (offers.length) d.wishes = offers
  else delete d.wishes
  delete d.share
  delete d.from
  // nothing that was pointed out is shown to them, so there is nothing to keep put away: only that the drawing is not to scale still counts
  if (d.away?.loose) d.away = { loose: true }
  else delete d.away
  // what somebody looked at and said was right, with their name and why, is for the firm
  delete d.checked
  // and so is which of the notes the app itself had pointed out
  for (const x of [...d.observations, ...(d.notebook ?? [])]) delete x.from
  // the drawing a floor was traced from is usually someone else's, and has done its job
  for (const b of d.buildings) for (const l of b.levels) delete l.underlay
  // what was made for the job goes, so that it looks as it should, but not who made it or what was said of it
  for (const t of Array.isArray(d.lib) ? d.lib : []) for (const k of ['made', 'by', 'state', 'answer'] as const) delete t?.[k]
  // only what was marked for the client to see
  d.notebook = (d.notebook ?? []).filter((n) => n.client)
  const told = (d.explains ?? []).filter((e) => e.client)
  if (told.length) d.explains = told.map(untied)
  else delete d.explains
  // one with nothing to say yet, in words or in a photo, is only begun
  d.observations = d.observations.filter((x) => isWritten(x) || (!!x.code && d.photos?.some((y) => y.on.t === 'obs' && y.on.id === x.id && !y.private)))
  d.certificates = o.certs === 'none' ? [] : o.certs === 'issued' ? d.certificates.filter((c) => c.status === 'issued' && !c.replacedBy) : d.certificates
  // what was looked at and accepted before issue, where it was filled from, and who has been notified are the electrician's own record. So is how one that is not issued yet is being written: what was typed on it and put by again is on no page of it
  for (const c of d.certificates) {
    // what there was to look at when it was brought in is for the firm
    if (c.from) delete c.from.see
    for (const k of ['accepted', 'away', 'checked', 'pulled', 'notice', 'sent', 'gave', 'apart', 'usual', 'putBy'] as const) delete c[k]
  }
  if (!o.remarks) {
    eachRemark(d, (x, key) => {
      if (key === 'notes' || key === 'make' || key === 'note') x[key] = ''
      else delete x[key]
    })
    // a pin dropped as a note to self is a remark too; coded observations belong to the report
    d.observations = d.observations.filter((x) => x.code !== 'NOTE')
  }
  if (!o.readings) {
    for (const c of d.circuits) c.test = {}
    for (const x of d.points) x.test = {}
    for (const k of d.cables) {
      delete k.measured
      delete k.test
    }
    for (const b of d.boards) for (const k of ['zdb', 'ipf', 'polarity', 'phaseSeq', 'spdOk'] as const) delete b[k]
    for (const a of d.assets) {
      a.pat = []
      delete a.missed
    }
    // the design figures still need something to start from: what they start from on any job where nobody has read them, so that nothing is taken for a reading. How they were come by, and what was looked at there, are left out with them
    const s = d.supply
    const { ze, pfc } = defaultSupply()
    const said = SUPPLY_BOXES.filter((k) => k !== 'ze' && k !== 'pfc' && saidOf(s, k))
    Object.assign(s, { said, ze, pfc, polarityConfirmed: false, ...(anySaid(s) ? {} : { bondWater: false, bondGas: false }) })
    for (const k of ['how', 'electrodeRa', 'earthChecked', 'bondChecked'] as const) delete s[k]
  }
  if (!o.progress) delete d.progress
  else if (d.progress && !o.dayLog) d.progress.days = []
  for (const x of d.progress?.days ?? []) {
    delete x.held
    delete x.billed
  }
  if (d.photos) {
    d.photos = o.photos ? d.photos.filter((x) => goes(d, x)) : []
    if (!d.photos.length) delete d.photos
  }
  return d
}

export interface Pack {
  app: 'eproject'
  kind: 'client-pack'
  version: 1
  id: string
  made: string
  by: SharedCopy['by']
  projects: Project[]
  /** The pictures these builds need, by number: put in as the file is written (see backup.ts). */
  pictures?: Record<string, string>
}

/** One file holding the client's copy of one build, or of several. */
export function makePack(projects: Project[], by: SharedCopy['by'] | ((p: Project) => SharedCopy['by']), o: ShareOpts = defaultShare()): Pack {
  const id = uid()
  // each comes from whoever's job it is
  const of = (p: Project) => (typeof by === 'function' ? by(p) : by)
  return { app: 'eproject', kind: 'client-pack', version: 1, id, made: nowIso(), by: { ...(projects.length ? of(projects[0]) : { name: '', phone: '', email: '', website: '', logo: '' }) }, projects: projects.map((p) => clientCopy(p, of(p), o, id)) }
}

const isProject = (x: unknown): x is Project => !!x && typeof x === 'object' && Array.isArray((x as Project).buildings) && Array.isArray((x as Project).circuits)

/** What a file that was opened holds: a backup of one job, or a client's copy of one or more. */
export function readPack(raw: unknown): { projects: Project[]; shared: boolean; pictures?: unknown } | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as { kind?: string; project?: unknown; projects?: unknown; by?: SharedCopy['by']; made?: string; id?: string; pictures?: unknown }
  if (r.kind === 'client-pack' && Array.isArray(r.projects)) {
    const list = r.projects.filter(isProject)
    if (!list.length) return undefined
    // a copy stays a copy, whatever the file says inside
    for (const p of list) p.shared ??= { by: r.by ?? { name: '', phone: '', email: '', website: '', logo: '' }, at: r.made ?? nowIso(), pack: r.id }
    return { projects: list, shared: true, pictures: r.pictures }
  }
  const one = r.project ?? raw
  if (isProject(one)) return { projects: [one], shared: !!one.shared, pictures: r.pictures }
  return undefined
}
