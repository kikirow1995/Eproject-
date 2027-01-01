// A job copied for another place. How it is drawn and wired is what is wanted again. What was measured, noted, agreed and
// written up at the first one belongs to that one, and comes only if it is asked for.

import { unread } from './assets'
import { untied } from './explain'
import type { Project } from './types'

export interface Bring {
  /** Readings, and the certificates started from them. */
  results?: boolean
  /** Notes, observations and photos. */
  notes?: boolean
  /** The daily log, and how far on each stage is. */
  log?: boolean
  quote?: boolean
}

/** Everything that is only the first one's taken out of the copy of it. */
export function startAgain(p: Project, bring: Bring): void {
  p.ref = ''
  p.occupier = ''
  // no two places have the same supply number
  p.supply.mpan = ''
  delete p.booked
  delete p.share
  // its drawings have a number of their own, and start from the first revision
  delete p.drawings
  // and what was taken away from the first one leaves no gap here
  delete p.numbered
  leaveAsked(p, bring)
  if (!bring.results) leaveResults(p)
  if (!bring.notes) leaveNotes(p)
  else if (p.explains) p.explains = p.explains.map(untied)
  if (!bring.log && p.progress) p.progress = { ...p.progress, days: [], stages: p.progress.stages.map((s) => ({ ...s, done: 0 })), start: undefined, due: undefined }
  if (!bring.log) {
    delete p.extras
    if (!p.progress?.stages.length) delete p.progress
  }
  if (!bring.quote) {
    delete p.quote
    delete p.quotes
  }
}

/** What the first one's customer asked for was asked for there. What is on a quote that comes too is what is being proposed here, by whoever has the job. */
function leaveAsked(p: Project, bring: Bring): void {
  delete p.asked
  const quoted = new Set(bring.quote ? p.quote?.proposes : [])
  const left = p.wishes?.flatMap(({ ask, ...w }) => (!ask || quoted.has(w.id) ? [w] : []))
  if (left?.length) p.wishes = left
  else delete p.wishes
}

function leaveResults(p: Project): void {
  p.certificates = []
  for (const c of p.circuits) c.test = {}
  for (const x of p.points) x.test = {}
  for (const k of p.cables) {
    delete k.measured
    delete k.test
  }
  for (const b of p.boards) for (const k of ['zdb', 'ipf', 'spdOk', 'polarity', 'phaseSeq'] as const) delete b[k]
  // the supply is still what the sums run on, but nobody has found it to be that at the new place
  const s = p.supply
  Object.assign(s, { said: [], polarityConfirmed: false })
  for (const k of ['how', 'electrodeRa', 'electrodeWhere', 'earthChecked', 'bondChecked'] as const) delete s[k]
  for (const a of p.assets) {
    Object.assign(a, { pat: [], serial: '', installed: '', lastService: '', nextDue: '', condition: 'good' })
    delete a.missed
    if (a.elec) a.elec = unread(a.elec)
  }
}

function leaveNotes(p: Project): void {
  p.notes = ''
  p.observations = []
  delete p.notebook
  delete p.photos
  // the jobs there were on it, which its client may have been shown
  delete p.explains
  // remarks on the parts of it as well
  for (const x of [...p.circuits, ...p.points, ...p.boards, ...p.assets]) x.notes = ''
  for (const x of [...p.buildings, ...p.buildings.flatMap((b) => b.levels.flatMap((l) => [...l.rooms, ...l.stairs])), ...(p.roads ?? []), ...(p.ground ?? []), ...(p.schematics ?? [])]) delete x.notes
  for (const x of p.points) for (const j of Object.values(x.joins ?? {})) delete j.note
}
