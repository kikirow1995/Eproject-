// What another engineer is given when one note, or one job, is shared with them: the drawing it is on, to look round and to go
// and stand in, with that one thing on it, and where it is if they are to be told that. Nothing else of the build goes: no prices,
// client, certificates, test results, or other notes.

import { addressLines } from './address'
import { untied } from './explain'
import { subjectOf } from './notes'
import { clientCopy } from './share'
import type { Explain, ExplainStep, ID, Note, Project, SharedCopy } from './types'

export type What = { kind: 'note'; id: ID } | { kind: 'steps'; id: ID }

const NOBODY = { name: '', phone: '', email: '', address: '', postcode: '' }

/** `address`: they are to be told where it is. */
export function lookCopy(p: Project, what: What, by: SharedCopy['by'], o: { address?: boolean } = {}): Omit<Project, 'client' | 'certificates'> | undefined {
  const note = what.kind === 'note' ? p.notebook?.find((n) => n.id === what.id) : undefined
  const steps = what.kind === 'steps' ? p.explains?.find((e) => e.id === what.id) : undefined
  if (!note && !steps) return undefined
  const { client: _client, certificates: _certificates, ...d } = clientCopy({ ...p, certificates: [] }, by, { certs: 'none', readings: false, remarks: false, photos: false, progress: false, dayLog: false })
  delete d.shared!.o
  for (const k of ['progress', 'schematics', 'drawings', 'away', 'asked', 'wishes', 'extras', 'quote', 'quotes', 'booked', 'status', 'explains', 'notebook', 'photos'] as const) delete d[k]
  Object.assign(d, { ref: '', ...(o.address ? {} : { siteAddress: '', sitePostcode: '' }), occupier: '', notes: '', observations: [] })
  // a supply number says where it is as well as an address does, and what the equipment is and when it was seen to is on the firm's own register
  Object.assign(d.supply, { mpan: '', dno: '' })
  for (const a of d.assets) Object.assign(a, { make: '', model: '', serial: '', installed: '', lastService: '', nextDue: '' })
  if (note) {
    // that the app itself had pointed it out first is for the firm
    const { client: _seen, place: _place, from: _from, ...rest } = structuredClone(note)
    d.notebook = [rest]
    const photos = p.photos?.filter((x) => x.on.t === 'note' && x.on.id === note.id && !x.private)
    if (photos?.length) d.photos = structuredClone(photos)
  }
  if (steps) {
    const { ask: _ask, client: _seen, came: _came, ...rest } = structuredClone(untied(steps))
    for (const s of rest.steps) delete s.came
    d.explains = [rest]
  }
  return d
}

/** One that has come, made whole again to be opened. `id`: what it goes by in the account. */
export const lookedAt = (d: Omit<Project, 'client' | 'certificates'>, id: ID, by: { name: string; email: string }, at: string): Project => ({
  ...d,
  id: `look-${id}`,
  client: NOBODY,
  certificates: [],
  shared: { ...(d.shared ?? { by: { phone: '', website: '', logo: '', ...by } }), at, look: id },
})

/** What a note is about, and where that is, in words. */
export function placeOfNote(p: Project, n: Pick<Note, 'on' | 'at'>): string {
  const s = n.on.t === 'job' && !n.at ? undefined : subjectOf(p, n.on, n.at)
  return s ? [...new Set([s.name, s.where].filter(Boolean))].join(' · ') : ''
}

/** The first of them that is not done yet, or the first of all. */
export const nextStep = (e: Pick<Explain, 'steps'>): ExplainStep | undefined => e.steps.find((s) => !s.done) ?? e.steps[0]

/** What the job is called, to whoever has not got it. */
export const jobCalled = (p: Pick<Project, 'name' | 'siteAddress'>): string => p.name.trim() || addressLines(p.siteAddress)[0] || 'A build'
/** Where it is, to go with its name: what that says already is not said again. */
export function whereIs(p: Pick<Project, 'name' | 'siteAddress' | 'sitePostcode'>): string {
  const name = jobCalled(p)
  const at = addressLines(p.siteAddress, p.sitePostcode, name).join(', ')
  return at === name || at.startsWith(`${name},`) ? at.slice(name.length).replace(/^[,\s]+/, '') : at
}
