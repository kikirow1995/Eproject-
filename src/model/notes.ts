// Notes, things to do and hold-ups — each pinned to what it is about, and all
// of them gathered on one screen with everything else that has been written
// down on the job: the remarks typed against items, the observations dropped on
// the plan, and the hold-ups recorded in the daily log.

import { roomForItem } from '../geom/geom'
import { certShort, certTitle } from '../certs/names'
import { kindName, pointKind } from './catalog'
import { GROUND_KIND } from './ground'
import { circuitRef, nowIso, uid } from './ops'
import { ROAD_KIND } from './site'
import type { Target } from './store'
import type { Building, Certificate, ID, Level, Note, NoteKind, NoteOn, ObsCode, Project } from './types'

export const NOTE_KINDS: { id: NoteKind; label: string; plural: string; color: string; hint: string }[] = [
  { id: 'note', label: 'Note', plural: 'Notes', color: '#38bdf8', hint: 'Kept for reference' },
  { id: 'todo', label: 'To do', plural: 'To do', color: '#f59e0b', hint: 'Something still to be done' },
  { id: 'waiting', label: 'Waiting on', plural: 'Waiting', color: '#a78bfa', hint: 'Held up until someone else has done their part' },
  { id: 'snag', label: 'Snag', plural: 'Snags', color: '#f43f5e', hint: 'Something to put right' },
]
export const NOTE_KIND = Object.fromEntries(NOTE_KINDS.map((k) => [k.id, k])) as Record<NoteKind, (typeof NOTE_KINDS)[number]>

/** The trades and people a job most often waits on. */
export const WAITING_ON = ['Plumber', 'Builder', 'Plasterer', 'Joiner', 'Tiler', 'Decorator', 'Kitchen fitter', 'Roofer', 'Client', 'Supplier', 'DNO', 'Building control']

const several = (p: Project) => p.buildings.filter((b) => !b.grounds).length > 1

/** "Kitchen · Ground floor · House": the building only where there is more than one. */
export function placeWords(p: Project, b: Building | undefined, l: Level | undefined, room?: string): string {
  return [room, b?.grounds ? b.name : l?.name, b && !b.grounds && several(p) ? b.name : ''].filter(Boolean).join(' · ')
}

export interface Subject {
  name: string
  where: string
  /** Where to go to see it, if it is somewhere. */
  target?: Target
}

/** What a note is pinned to: its name, where it is, and how to get there. Undefined: it has gone. */
export function subjectOf(p: Project, on: { t: NoteOn; id?: ID }): Subject | undefined {
  const at = (it: { buildingId: ID; levelId: ID; x: number; y: number; angle: number }) => {
    const b = p.buildings.find((x) => x.id === it.buildingId)
    const l = b?.levels.find((x) => x.id === it.levelId)
    return placeWords(p, b, l, roomForItem(l, it)?.name)
  }
  switch (on.t) {
    case 'job':
      return { name: p.name, where: '' }
    case 'building': {
      const b = p.buildings.find((x) => x.id === on.id)
      return b && { name: b.name, where: '', target: { t: 'building', id: b.id } }
    }
    case 'level':
      for (const b of p.buildings) {
        const l = b.levels.find((x) => x.id === on.id)
        if (l) return { name: l.name, where: several(p) ? b.name : '', target: { t: 'level', id: l.id } }
      }
      return undefined
    case 'room':
      for (const b of p.buildings)
        for (const l of b.levels) {
          const r = l.rooms.find((x) => x.id === on.id)
          if (r) return { name: r.name, where: placeWords(p, b, l), target: { t: 'room', id: r.id } }
        }
      return undefined
    case 'stair':
      for (const b of p.buildings)
        for (const l of b.levels) {
          const s = (l.stairs ?? []).find((x) => x.id === on.id)
          if (s) return { name: s.name, where: placeWords(p, b, l), target: { t: 'stair', id: s.id } }
        }
      return undefined
    case 'board': {
      const b = p.boards.find((x) => x.id === on.id)
      return b && { name: b.name, where: at(b), target: { t: 'board', id: b.id } }
    }
    case 'circuit': {
      const c = p.circuits.find((x) => x.id === on.id)
      return c && { name: `${circuitRef(p, c)}. ${c.name}`, where: p.boards.find((b) => b.id === c.boardId)?.name ?? '', target: { t: 'circuit', id: c.id } }
    }
    case 'point': {
      const pt = p.points.find((x) => x.id === on.id)
      return pt && { name: pt.label || kindName(pt.kind) || pointKind(pt.kind).label, where: at(pt), target: { t: 'point', id: pt.id } }
    }
    case 'cable': {
      const k = p.cables.find((x) => x.id === on.id)
      if (!k) return undefined
      const c = p.circuits.find((x) => x.id === k.circuitId)
      const end = (n: { t: 'b' | 'p'; id: ID }) => (n.t === 'b' ? p.boards.find((x) => x.id === n.id)?.name : p.points.find((x) => x.id === n.id)?.label || pointKind(p.points.find((x) => x.id === n.id)?.kind ?? '').label) ?? '—'
      return { name: `Cable: ${end(k.a)} to ${end(k.b)}`, where: c ? c.name : '', target: { t: 'cable', id: k.id } }
    }
    case 'asset': {
      const a = p.assets.find((x) => x.id === on.id)
      return a && { name: [a.tag, a.name].filter(Boolean).join(' '), where: at({ ...a, angle: a.angle ?? 0 }), target: a.pointId ? { t: 'point', id: a.pointId } : a.boardId ? { t: 'board', id: a.boardId } : { t: 'asset', id: a.id } }
    }
    case 'road': {
      const r = (p.roads ?? []).find((x) => x.id === on.id)
      return r && { name: r.name, where: ROAD_KIND[r.kind].label, target: { t: 'road', id: r.id } }
    }
    case 'ground': {
      const g = (p.ground ?? []).find((x) => x.id === on.id)
      return g && { name: g.name, where: GROUND_KIND[g.kind]?.label ?? 'Garden', target: { t: 'ground', id: g.id } }
    }
    case 'cert': {
      const c = p.certificates.find((x) => x.id === on.id)
      return c && { name: `${certShort(c)} ${c.number}`.trim(), where: certTitle(c) }
    }
  }
}

// ───────────────────────── Changing them ─────────────────────────

export function addNote(p: Project, n: Partial<Note> & { text: string }): Note {
  p.notebook ??= []
  const note: Note = { id: uid(), kind: 'note', on: { t: 'job' }, created: nowIso(), ...n }
  // newest first: the list reads like a log
  p.notebook.unshift(note)
  return note
}

export function editNote(p: Project, id: ID, fn: (n: Note) => void) {
  const n = p.notebook?.find((x) => x.id === id)
  if (!n) return
  fn(n)
  n.updated = nowIso()
}

export function setDone(p: Project, id: ID, done: boolean) {
  const n = p.notebook?.find((x) => x.id === id)
  if (!n) return
  n.done = done
  if (done) n.doneAt = nowIso()
  else delete n.doneAt
}

export function removeNote(p: Project, id: ID) {
  if (p.notebook) p.notebook = p.notebook.filter((x) => x.id !== id)
}

/** A note is outstanding while it asks for something and that has not been done. A plain note never is. */
export const isOpen = (n: Pick<Note, 'kind' | 'done'>): boolean => n.kind !== 'note' && !n.done

/**
 * Take a line of the notes page away altogether: a note, an observation, a
 * remark, or an observation that is only on a draft certificate. False: it is on
 * a certificate that has been issued, or in the daily log, and is not to be lost.
 */
export function dropLine(p: Project, v: NoteView): boolean {
  if (v.source === 'notebook') removeNote(p, v.id)
  else if (v.source === 'issue') p.observations = p.observations.filter((o) => o.id !== v.id)
  else if (v.source === 'remark') setRemark(p, v.on, '')
  else if (v.source === 'cert') {
    const c = p.certificates.find((x) => x.id === v.id)
    const i = Number(v.key.slice(v.key.lastIndexOf(':') + 1))
    if (!c || c.status === 'issued' || !Array.isArray(c.data.obs) || !Number.isInteger(i)) return false
    c.data.obs = c.data.obs.filter((_, n) => n !== i)
  } else return false
  return true
}

export const notesOn = (p: Project, on: { t: NoteOn; id?: ID }): Note[] => (p.notebook ?? []).filter((n) => n.on.t === on.t && (n.on.id ?? '') === (on.id ?? ''))

/**
 * A note outlives what it was pinned to: when that is deleted the note moves to
 * the job as a whole and keeps the name of what it was about.
 */
export function keepNotes(p: Project) {
  if (!p.notebook?.length) return
  for (const n of p.notebook) {
    if (n.on.t === 'job') continue
    if (subjectOf(p, n.on)) continue
    n.on = { t: 'job' }
  }
}

// ───────────────────────── Everything written down, in one list ─────────────────────────

export interface NoteView {
  key: string
  /** Where it is kept: the notebook, the remarks box of an item, an observation on the job, one written only on a certificate, or the daily log. */
  source: 'notebook' | 'remark' | 'issue' | 'cert' | 'day'
  id: ID
  text: string
  kind: NoteKind | 'issue'
  code?: ObsCode
  who?: string
  /** Still wants something doing. */
  open: boolean
  done: boolean
  client: boolean
  on: { t: NoteOn; id?: ID }
  /** What it is about, in words. */
  about: string
  where: string
  target?: Target
  /** ISO time, or a date for the daily log. */
  when?: string
  due?: string
  by?: string
}

/**
 * What to look at first: anything still to deal with that has a date, soonest first,
 * so that what is overdue heads the list; then the rest of what is still to deal
 * with; then everything else. Within each, the newest first.
 */
const byUrgency = (a: NoteView, b: NoteView): number =>
  Number(b.open) - Number(a.open) || (a.open ? (a.due ?? '9').localeCompare(b.due ?? '9') : 0) || (b.when ?? '').localeCompare(a.when ?? '')

type OnCert = { code: ObsCode; text: string; where: string; oid?: ID }

/**
 * The observations written straight onto a certificate, which the job itself does
 * not hold: on a job with nothing drawn that is all of them. Only the latest of a
 * certificate that has been amended counts.
 */
export function certObservations(p: Project): { c: Certificate; o: OnCert; i: number; done: boolean }[] {
  const own = new Set(p.observations.map((o) => o.id))
  return p.certificates.flatMap((c) => {
    if (c.replacedBy || !Array.isArray(c.data.obs)) return []
    // this certificate and the ones it took the place of: what was dealt with before an amendment still is
    const line = new Set<Certificate>()
    for (let x: Certificate | undefined = c; x && !line.has(x); x = p.certificates.find((y) => y.id === x?.replaces)) line.add(x)
    const dealt = new Set([...line].flatMap((x) => x.dealt ?? []))
    // a line of an issued confirmation ticked as done, for one that has no observation on the job to mark
    for (const r of p.certificates)
      if (r.formId === 'remedial' && r.status === 'issued' && !r.replacedBy && [...line].some((x) => x.id === r.about))
        for (const w of Array.isArray(r.data['tbl:works']) ? (r.data['tbl:works'] as Record<string, string>[]) : []) if (w.done === '✓' && w.fault) dealt.add(w.fault)
    // brought back by hand since: that is the last word on it
    const again = new Set([...line].flatMap((x) => x.reopened ?? []))
    return (c.data.obs as OnCert[]).flatMap((o, i) => {
      if (!o.text?.trim() && !o.where?.trim()) return []
      if (o.oid && own.has(o.oid)) return []
      return [{ c, o, i, done: !again.has(o.text) && (dealt.has(o.text) || dealt.has([o.text, o.where].filter(Boolean).join(' — '))) }]
    })
  })
}

/** Tick off, or bring back, an observation that is only on a certificate. The certificate itself is not changed. */
export function setDealt(p: Project, certId: ID, text: string, done: boolean) {
  const first = p.certificates.find((x) => x.id === certId)
  const been = new Set<ID>()
  for (let c = first; c && !been.has(c.id); c = p.certificates.find((x) => x.id === c?.replaces)) {
    been.add(c.id)
    const rest = (c.dealt ?? []).filter((t) => t !== text)
    if (rest.length) c.dealt = rest
    else delete c.dealt
    const open = (c.reopened ?? []).filter((t) => t !== text)
    if (open.length) c.reopened = open
    else delete c.reopened
  }
  if (!first) return
  if (done) first.dealt = [...(first.dealt ?? []), text]
  // where a confirmation of remedial work says it is done, that has to be overruled
  else if (certObservations(p).some((x) => x.c.id === first.id && x.done && x.o.text === text)) first.reopened = [...(first.reopened ?? []), text]
}

/** Every note on the job, most pressing first. */
export function allNotes(p: Project): NoteView[] {
  const out: NoteView[] = []
  for (const n of p.notebook ?? []) {
    const s = subjectOf(p, n.on)
    out.push({
      key: `n:${n.id}`,
      source: 'notebook',
      id: n.id,
      text: n.text,
      kind: n.kind,
      who: n.who,
      open: isOpen(n),
      done: !!n.done,
      client: !!n.client,
      on: n.on,
      about: n.on.t === 'job' ? '' : s?.name ?? '',
      where: s?.where ?? '',
      target: s?.target,
      when: n.created,
      due: n.due,
      by: n.by,
    })
  }
  const remark = (t: NoteOn, id: ID | undefined, text: string | undefined) => {
    if (!text?.trim()) return
    const s = subjectOf(p, { t, id })
    out.push({ key: `r:${t}:${id ?? ''}`, source: 'remark', id: id ?? '', text: text.trim(), kind: 'note', open: false, done: false, client: false, on: { t, id }, about: t === 'job' ? '' : s?.name ?? '', where: s?.where ?? '', target: s?.target })
  }
  remark('job', undefined, p.notes)
  for (const b of p.buildings) {
    remark('building', b.id, b.notes)
    for (const l of b.levels) {
      for (const r of l.rooms) remark('room', r.id, r.notes)
      for (const st of l.stairs ?? []) remark('stair', st.id, st.notes)
    }
  }
  for (const b of p.boards) remark('board', b.id, b.notes)
  for (const c of p.circuits) remark('circuit', c.id, c.notes)
  for (const pt of p.points) remark('point', pt.id, pt.notes)
  // a record kept for a wired item shares that item's place, but its remarks are its own
  for (const a of p.assets) remark('asset', a.id, a.notes)
  for (const r of p.roads ?? []) remark('road', r.id, r.notes)
  for (const g of p.ground ?? []) remark('ground', g.id, g.notes)

  for (const o of p.observations) {
    const b = p.buildings.find((x) => x.id === o.buildingId)
    const l = b?.levels.find((x) => x.id === o.levelId)
    const room = l && o.x !== undefined && o.y !== undefined ? roomForItem(l, { x: o.x, y: o.y, angle: 0 })?.name : undefined
    out.push({
      key: `o:${o.id}`,
      source: 'issue',
      id: o.id,
      text: o.text,
      kind: o.code === 'NOTE' ? 'note' : 'issue',
      code: o.code,
      open: o.code !== 'NOTE' && !o.resolved,
      done: o.resolved,
      client: o.code !== 'NOTE',
      on: { t: 'job' },
      about: o.where,
      where: placeWords(p, b, l, room),
      target: o.x !== undefined && o.buildingId ? { t: 'obs', id: o.id } : undefined,
      when: o.created,
    })
  }

  for (const { c, o, i, done } of certObservations(p))
    out.push({
      key: `c:${c.id}:${i}`,
      source: 'cert',
      id: c.id,
      text: o.text,
      kind: 'issue',
      code: o.code,
      open: !done,
      done,
      client: true,
      on: { t: 'cert', id: c.id },
      about: o.where,
      where: `${certShort(c)} ${c.number}`.trim(),
      when: c.issued ?? c.created,
    })

  const days = [...(p.progress?.days ?? [])].sort((a, b) => b.date.localeCompare(a.date))
  days.forEach((d, i) => {
    if (!d.holdUps?.trim()) return
    // only what was holding the job up on the last day logged is taken as still holding it up
    out.push({ key: `d:${d.id}`, source: 'day', id: d.id, text: d.holdUps.trim(), kind: 'waiting', open: i === 0, done: i > 0, client: false, on: { t: 'job' }, about: 'Daily log', where: '', when: d.date, by: d.engineer })
  })
  return out.sort(byUrgency)
}

/** How many things are still to deal with: the same ones the Notes screen lists as such, counted without working out where each of them is. */
export function openCount(p: Project): number {
  const last = p.progress?.days.reduce<{ date: string; holdUps: string } | undefined>((a, d) => (!a || d.date > a.date ? d : a), undefined)
  return (p.notebook ?? []).filter(isOpen).length + p.observations.filter((o) => o.code !== 'NOTE' && !o.resolved).length + certObservations(p).filter((x) => !x.done).length + (last?.holdUps?.trim() ? 1 : 0)
}

/** Change the remarks typed against an item — the same text as in its own panel. */
export function setRemark(p: Project, on: { t: NoteOn; id?: ID }, text: string) {
  switch (on.t) {
    case 'job':
      p.notes = text
      return
    case 'building': {
      const b = p.buildings.find((x) => x.id === on.id)
      if (b) b.notes = text
      return
    }
    case 'room':
      for (const b of p.buildings) for (const l of b.levels) for (const r of l.rooms) if (r.id === on.id) r.notes = text
      return
    case 'stair':
      for (const b of p.buildings) for (const l of b.levels) for (const st of l.stairs ?? []) if (st.id === on.id) st.notes = text
      return
    case 'board': {
      const b = p.boards.find((x) => x.id === on.id)
      if (b) b.notes = text
      return
    }
    case 'circuit': {
      const c = p.circuits.find((x) => x.id === on.id)
      if (c) c.notes = text
      return
    }
    case 'point': {
      const pt = p.points.find((x) => x.id === on.id)
      if (pt) pt.notes = text
      return
    }
    case 'asset': {
      const a = p.assets.find((x) => x.id === on.id)
      if (a) a.notes = text
      return
    }
    case 'road': {
      const r = p.roads?.find((x) => x.id === on.id)
      if (r) r.notes = text
      return
    }
    case 'ground': {
      const g = p.ground?.find((x) => x.id === on.id)
      if (g) g.notes = text
      return
    }
  }
}

/** How long ago, in a few words. */
export function ago(iso: string | undefined, now = Date.now()): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (isNaN(t)) return ''
  const d = Math.floor((now - t) / 86400000)
  if (d <= 0) {
    const h = Math.floor((now - t) / 3600000)
    return h <= 0 ? 'just now' : h === 1 ? 'an hour ago' : `${h} hours ago`
  }
  if (d === 1) return 'yesterday'
  if (d < 14) return `${d} days ago`
  if (d < 70) return `${Math.round(d / 7)} weeks ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * What kind of note a line reads like: "waiting for the plumber to move the
 * pipework" is a hold-up, on the plumber. Undefined: an ordinary note.
 */
export function guessKind(text: string): { kind: NoteKind; who?: string } | undefined {
  const t = text.trim()
  const w = /^(?:still\s+)?wait(?:ing)?\s+(?:for|on)\s+(?:the\s+|a\s+)?([a-z][a-z' -]*?)(?=\s+(?:to|for|before|so|who|until|till|-)\b|\s*[-–—:,.;(]|$)/i.exec(t)
  if (w) {
    const who = w[1].trim().split(/\s+/).slice(0, 3).join(' ')
    return { kind: 'waiting', who: who ? who[0].toUpperCase() + who.slice(1).toLowerCase() : undefined }
  }
  if (/^(to[\s-]?do|need(s)? to|must|remember to|don'?t forget)\b/i.test(t)) return { kind: 'todo' }
  if (/^snag\b/i.test(t)) return { kind: 'snag' }
  return undefined
}

/** How many outstanding notes are waiting on each trade or person, most first. */
export function waitingOn(p: Project): { who: string; n: number }[] {
  const m = new Map<string, number>()
  for (const n of p.notebook ?? []) if (n.kind === 'waiting' && !n.done) m.set(n.who?.trim() || 'Someone', (m.get(n.who?.trim() || 'Someone') ?? 0) + 1)
  return [...m.entries()].map(([who, n]) => ({ who, n })).sort((a, b) => b.n - a.n || a.who.localeCompare(b.who))
}
