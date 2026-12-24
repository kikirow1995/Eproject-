// Handing a job to the client: a copy they can look round, search, and read the
// results from — and cannot change. The copy holds only what was chosen to be
// shown; everything else is left out of it, not just hidden.

import { defaultSupply, nowIso, uid } from './ops'
import type { Photo, Project, Settings, SharedCopy } from './types'

export interface ShareOpts {
  /** Which certificates go with it. */
  certs: 'issued' | 'all' | 'none'
  /** Measured test results, as well as the design figures. */
  readings: boolean
  /** The remarks typed against rooms, items and circuits. */
  remarks: boolean
  /** Photos of the job, other than those marked to be kept out. */
  photos: boolean
  /** How far on the job is, stage by stage. */
  progress: boolean
  /** The day-by-day log of who did what. */
  dayLog: boolean
}

export const defaultShare = (): ShareOpts => ({ certs: 'issued', readings: true, remarks: true, photos: true, progress: true, dayLog: false })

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
    issues: p.observations.filter((x) => x.code !== 'NOTE').length,
    days: p.progress?.days.length ?? 0,
    stages: p.progress?.stages.length ?? 0,
  }
}

/** The copy of a job that is handed over. */
export function clientCopy(p: Project, by: SharedCopy['by'], o: ShareOpts = defaultShare(), pack?: string): Project {
  const d = structuredClone(p) as Project
  d.shared = { by: { ...by }, at: nowIso(), ...(pack ? { pack } : {}) }
  // what the job is priced at, and how the electrician keeps track of it, are never handed over
  delete d.quote
  delete d.quotes
  delete d.status
  delete d.from
  // what was put away stays out of sight, but not the words it had
  for (const m of [d.away?.one, d.away?.kinds]) for (const k of Object.keys(m ?? {})) m![k] = { title: '', text: '', at: '' }
  // the drawing a floor was traced from is usually someone else's, and has done its job
  for (const b of d.buildings) for (const l of b.levels) delete l.underlay
  // only what was marked for the client to see
  d.notebook = (d.notebook ?? []).filter((n) => n.client)
  d.certificates = o.certs === 'none' ? [] : o.certs === 'issued' ? d.certificates.filter((c) => c.status === 'issued' && !c.replacedBy) : d.certificates
  // what was looked at and accepted before issue, where it was filled from, and who has been notified are the electrician's own record
  for (const c of d.certificates) {
    delete c.accepted
    delete c.away
    delete c.pulled
    delete c.notice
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
    for (const b of d.boards) {
      delete b.zdb
      delete b.ipf
    }
    for (const a of d.assets) a.pat = []
    // the design figures still need something to start from: what a supplier usually declares
    d.supply.ze = d.supply.earthing === 'TN-S' ? 0.8 : defaultSupply().ze
    d.supply.pfc = defaultSupply().pfc
    delete d.supply.electrodeRa
  }
  if (!o.progress) delete d.progress
  else if (d.progress && !o.dayLog) d.progress.days = []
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
