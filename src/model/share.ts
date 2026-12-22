// Handing a job to the client: a copy they can look round, search, and read the
// results from — and cannot change. The copy holds only what was chosen to be
// shown; everything else is left out of it, not just hidden.

import { nowIso, uid } from './ops'
import type { Project, Settings, SharedCopy } from './types'

export interface ShareOpts {
  /** Which certificates go with it. */
  certs: 'issued' | 'all' | 'none'
  /** Measured test results, as well as the design figures. */
  readings: boolean
  /** The remarks typed against rooms, items and circuits. */
  remarks: boolean
  /** How far on the job is, stage by stage. */
  progress: boolean
  /** The day-by-day log of who did what. */
  dayLog: boolean
}

export const defaultShare = (): ShareOpts => ({ certs: 'issued', readings: true, remarks: true, progress: true, dayLog: false })

export const sharedBy = (s: Settings): SharedCopy['by'] => ({ name: s.company.name, phone: s.company.phone, email: s.company.email, website: s.company.website, logo: s.company.logo })

/** What a copy made with these choices would hold. */
export function shareCounts(p: Project, o: ShareOpts) {
  const remarks = [p.notes, ...p.buildings.flatMap((b) => [b.notes, ...b.levels.flatMap((l) => l.rooms.map((r) => r.notes))]), ...p.boards.map((b) => b.notes), ...p.circuits.map((c) => c.notes), ...p.points.map((x) => x.notes), ...p.assets.map((a) => a.notes)].filter((x) => x?.trim()).length
  return {
    notes: (p.notebook ?? []).filter((n) => n.client).length,
    private: (p.notebook ?? []).filter((n) => !n.client).length,
    remarks,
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
  // only what was marked for the client to see
  d.notebook = (d.notebook ?? []).filter((n) => n.client)
  d.certificates = o.certs === 'none' ? [] : o.certs === 'issued' ? d.certificates.filter((c) => c.status === 'issued' && !c.replacedBy) : d.certificates
  // what was looked at and accepted before issue is the electrician's own record
  for (const c of d.certificates) delete c.accepted
  if (!o.remarks) {
    d.notes = ''
    for (const b of d.buildings) {
      b.notes = ''
      for (const l of b.levels) for (const r of l.rooms) r.notes = ''
    }
    for (const b of d.boards) b.notes = ''
    for (const c of d.circuits) c.notes = ''
    for (const x of d.points) x.notes = ''
    for (const a of d.assets) a.notes = ''
    for (const r of d.roads ?? []) r.notes = ''
    for (const g of d.ground ?? []) g.notes = ''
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
  }
  if (!o.progress) delete d.progress
  else if (d.progress && !o.dayLog) d.progress.days = []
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
}

/** One file holding the client's copy of one build, or of several. */
export function makePack(projects: Project[], by: SharedCopy['by'], o: ShareOpts = defaultShare()): Pack {
  const id = uid()
  return { app: 'eproject', kind: 'client-pack', version: 1, id, made: nowIso(), by: { ...by }, projects: projects.map((p) => clientCopy(p, by, o, id)) }
}

const isProject = (x: unknown): x is Project => !!x && typeof x === 'object' && Array.isArray((x as Project).buildings) && Array.isArray((x as Project).circuits)

/** What a file that was opened holds: a backup of one job, or a client's copy of one or more. */
export function readPack(raw: unknown): { projects: Project[]; shared: boolean } | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as { kind?: string; project?: unknown; projects?: unknown; by?: SharedCopy['by']; made?: string; id?: string }
  if (r.kind === 'client-pack' && Array.isArray(r.projects)) {
    const list = r.projects.filter(isProject)
    if (!list.length) return undefined
    // a copy stays a copy, whatever the file says inside
    for (const p of list) p.shared ??= { by: r.by ?? { name: '', phone: '', email: '', website: '', logo: '' }, at: r.made ?? nowIso(), pack: r.id }
    return { projects: list, shared: true }
  }
  const one = r.project ?? raw
  if (isProject(one)) return { projects: [one], shared: !!one.shared }
  return undefined
}
