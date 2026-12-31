// Find anything on a job: every building, storey, room, board, circuit, item, cable, asset, garden piece, road, note,
// observation, certificate, quote, photo, day in the log and diagram goes into one list that can be searched in plain
// words and gone to.

import type { LucideIcon } from 'lucide-react'
import { ONE_OF, sideOf } from '../certs/kinds'
import { certTitle, formTitle, nameAndNo, OTHER } from '../certs/names'
import { andAttics, storeys } from '../geom/attic'
import { roomForItem, roomNameAt } from '../geom/geom'
import { floorArea } from '../geom/regions'
import { inOneLine } from './address'
import { ASSET_CATEGORY, BOARD_KIND_LABEL, CIRCUIT_KIND_LABEL, ROOM_TYPE, kindName, pointKind } from './catalog'
import { GROUND_KIND } from './ground'
import { otherNames } from './itemsearch'
import { coreLetters, switchWays, type Way } from './lighting'
import { NOTE_KIND, allNotes, placeWords } from './notes'
import { circuitRef } from './ops'
import { paperRows, STATE_WORD } from './papers'
import { photoSubject } from './photos'
import { fmtDate, JOB_STATUS } from './progress'
import { money } from './quote'
import { ASSET_TYPE, ROAD_KIND, buildingCode, isLinked } from './site'
import type { Target } from './store'
import { certName } from './today'
import type { CertLine, Circuit, ID, NodeRef, Party, Project, ProjectMeta } from './types'

export type FoundType = 'building' | 'level' | 'room' | 'stair' | 'board' | 'circuit' | 'point' | 'cable' | 'asset' | 'ground' | 'road' | 'note' | 'issue' | 'cert' | 'diagram' | 'quote' | 'invoice' | 'day' | 'photo' | 'job' | 'page'
export type FindGroup = 'jobs' | 'places' | 'circuits' | 'items' | 'assets' | 'outside' | 'notes' | 'issues' | 'certs' | 'papers' | 'days' | 'photos' | 'app'

export const FIND_GROUPS: { id: FindGroup; label: string }[] = [
  { id: 'jobs', label: 'Jobs' },
  { id: 'places', label: 'Rooms' },
  { id: 'circuits', label: 'Circuits' },
  { id: 'items', label: 'Electrical' },
  { id: 'assets', label: 'Assets' },
  { id: 'outside', label: 'Outside' },
  { id: 'notes', label: 'Notes' },
  { id: 'issues', label: 'Observations' },
  { id: 'certs', label: 'Certificates' },
  { id: 'papers', label: 'Quotes' },
  { id: 'days', label: 'Daily log' },
  { id: 'photos', label: 'Photos' },
  { id: 'app', label: 'In the app' },
]

export interface Found {
  key: string
  type: FoundType
  group: FindGroup
  id: ID
  title: string
  /** What it is. */
  sub: string
  /** Where it is. */
  where: string
  /** A tag, code or reference that is searched for exactly: an asset tag, C2, circuit 4. */
  code?: string
  /** Where to go to see it. */
  target?: Target
  circuitId?: ID
  /** The kind of item or asset, for its picture, and what its wiring makes of it if it is a switch. */
  kind?: string
  way?: Way
  color?: string
  /** Everything searched, in lower case. */
  hay: string
  /** How early it comes among equals: places before items, items before cables. */
  rank: number
  /** Of a job: what its picture goes by. */
  job?: { only?: ProjectMeta['only']; kind?: ProjectMeta['kind']; certs?: readonly Pick<CertLine, 'formId' | 'old'>[]; counts?: Pick<ProjectMeta['counts'], 'certificates'> }
  /** Set when searching every build: the one it is in. */
  projectId?: ID
  projectName?: string
  /** A page of the app itself, a part of its settings or a calculator: its picture, and what opens it. */
  icon?: LucideIcon
  run?: () => void
}

const RANK: Record<FoundType, number> = { room: 0, building: 1, level: 2, board: 3, circuit: 4, asset: 5, point: 6, ground: 7, road: 7, stair: 8, page: 9, cert: 9, diagram: 9, quote: 9, invoice: 9, note: 10, issue: 10, day: 11, photo: 11, cable: 12, job: 13 }

const lower = (...parts: (string | number | undefined | false)[]) =>
  parts
    .filter((x) => x !== undefined && x !== false && x !== '')
    .join(' ')
    .toLowerCase()

const ocpdWords = (c: Circuit) => `${c.ocpd.type} ${c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? c.ocpd.curve : ''}${c.ocpd.rating} ${c.ocpd.rating}A`

/** Something to be found, before the words it is found by are made out. `words`: what else people might type for it. */
type Entry = Omit<Found, 'key' | 'rank' | 'hay'> & { words?: string }
export const entered = ({ words, ...f }: Entry): Found => ({ ...f, key: `${f.type}:${f.id}`, rank: RANK[f.type], hay: lower(f.title, f.sub, f.where, f.code, words) })
const into = (out: Found[]) => (f: Entry) => void out.push(entered(f))

/** The job itself, as well known from its line in the list as from the whole of it. */
const jobEntry = (j: Pick<ProjectMeta, 'id' | 'name' | 'ref' | 'siteAddress' | 'postcode' | 'clientName' | 'status'> & NonNullable<Found['job']> & { client?: Party }, words?: string): Entry => ({
  type: 'job',
  group: 'jobs',
  id: j.id,
  job: j,
  title: j.name,
  sub: [ONE_OF[sideOf(j)], j.clientName && j.clientName !== j.name && `for ${j.clientName}`, j.status && JOB_STATUS[j.status].label].filter(Boolean).join(' · '),
  where: inOneLine(j.siteAddress, j.postcode),
  code: j.ref || undefined,
  // a postcode or a phone number is found however it was spaced
  words: lower('job', j.client?.address, j.client?.postcode, j.client?.email, j.client?.phone, words, [j.postcode, j.client?.postcode, j.client?.phone].map((x) => (x ?? '').replace(/\s+/g, '')).join(' '), 'client customer address job project'),
})

/** The quotes and invoices of a job, as its line in the list has them. */
export function papersFound(m: ProjectMeta): Found[] {
  const out: Found[] = []
  const push = into(out)
  for (const r of paperRows([m]))
    push({
      type: r.kind,
      group: 'papers',
      id: r.line.id,
      title: r.title,
      sub: [r.kind === 'invoice' ? 'Invoice' : 'Quote', money(r.total), STATE_WORD[r.state].toLowerCase()].join(' · '),
      where: [r.who, fmtDate(r.date)].filter(Boolean).join(' · '),
      code: r.no || undefined,
      words: lower(r.kind === 'invoice' ? 'invoice bill payment' : 'quote quotation estimate price', m.siteAddress, m.postcode, r.total, r.line.invoice?.no, r.line.no),
    })
  return out
}

/** What is known of a job before it has been opened: who it is for and where it is, its certificates, and its quotes and invoices. */
export function lineFound(m: ProjectMeta): Found[] {
  const out: Found[] = []
  const push = into(out)
  push(jobEntry(m))
  for (const c of m.certs ?? []) {
    const kind = c.formId === OTHER && typeof c.file === 'string' ? c.file : undefined
    push({
      type: 'cert',
      group: 'certs',
      id: c.id,
      kind: c.formId,
      title: certName(c),
      sub: [kind ?? formTitle(c.formId), c.old ? 'superseded' : c.file ? 'imported' : c.status].join(' · '),
      where: (c.issued ?? c.updated).slice(0, 10),
      code: c.no || undefined,
      words: lower('certificate cert report form', c.client, c.address, c.file && 'imported pdf'),
    })
  }
  return [...out, ...papersFound(m)]
}

const cache = new WeakMap<Project, Found[]>()

/** Everything on a job that can be looked up. Worked out once for each state of the job. */
export function buildIndex(p: Project): Found[] {
  const hit = cache.get(p)
  if (hit) return hit
  const out: Found[] = []
  const push = into(out)
  const nodeName = (n: NodeRef) => (n.t === 'b' ? p.boards.find((x) => x.id === n.id)?.name : p.points.find((x) => x.id === n.id)?.label || kindName(p.points.find((x) => x.id === n.id)?.kind ?? '')) ?? '—'
  const circuitOf = new Map(p.circuits.map((c) => [c.id, c]))
  const site = p.kind === 'site'

  // which room every item is in, and what each room holds
  const roomOf = new Map<ID, { name?: string; id?: ID }>()
  const holds = new Map<ID, Map<string, number>>()
  const levelOf = new Map<ID, { b: Project['buildings'][number]; l: Project['buildings'][number]['levels'][number] }>()
  for (const b of p.buildings) for (const l of b.levels) levelOf.set(l.id, { b, l })
  const place = (it: { id: ID; levelId: ID; x: number; y: number; angle?: number }, tally?: string) => {
    const loc = levelOf.get(it.levelId)
    const r = roomForItem(loc?.l, it)
    const name = r?.name ?? roomNameAt(loc?.l, it)
    roomOf.set(it.id, { name, id: r?.id })
    if (r && tally) {
      const m = holds.get(r.id) ?? new Map<string, number>()
      m.set(tally, (m.get(tally) ?? 0) + 1)
      holds.set(r.id, m)
    }
    return placeWords(p, loc?.b, loc?.l, name)
  }
  const TALLY: Record<string, string> = { Power: 'socket or outlet', Lighting: 'light', Control: 'switch or control', 'Fire & safety': 'alarm', 'Data & ELV': 'data point', Equipment: 'appliance', 'Site & outdoors': 'outdoor item' }
  const wherePt = new Map<ID, string>()
  for (const pt of p.points) wherePt.set(pt.id, place(pt, TALLY[pointKind(pt.kind).group]))
  const whereBd = new Map<ID, string>()
  for (const b of p.boards) whereBd.set(b.id, place(b, 'board'))

  // what is still to be got for it, or was used on no day in particular, is found as the job
  const more = (p.extras ?? []).filter((x) => x.text.trim())
  push(jobEntry({ ...p, postcode: p.sitePostcode, clientName: p.client.name, certs: p.certificates.map((c) => ({ formId: c.formId, old: c.replacedBy ? (true as const) : undefined })), counts: { certificates: p.certificates.length } }, lower(p.occupier, ...more.filter((x) => !p.progress?.days.some((d) => d.date === x.day)).map((x) => x.text))))

  for (const b of p.buildings) {
    const code = site ? buildingCode(p, b) : undefined
    push({
      type: 'building',
      group: b.grounds ? 'outside' : 'places',
      id: b.id,
      title: b.name,
      sub: b.grounds ? (site ? 'The grounds of the site' : 'The garden') : `Building · ${storeys(b).length} storey${storeys(b).length === 1 ? '' : 's'}${andAttics(b)}`,
      where: '',
      code,
      target: { t: 'building', id: b.id },
      words: lower(b.notes, b.grounds ? 'garden grounds outside outdoors site' : 'building house'),
    })
    if (b.grounds) continue
    for (const l of b.levels) {
      // a label put on part of a room makes no more rooms of it
      const spaces = l.rooms.filter((r) => r.source !== 'zone').length
      push({ type: 'level', group: 'places', id: l.id, title: l.name, sub: `Storey · ${spaces} space${spaces === 1 ? '' : 's'}`, where: placeWords(p, b, undefined), target: { t: 'level', id: l.id }, words: 'level floor storey' })
      for (const r of l.rooms) {
        const m = holds.get(r.id)
        const inside = m ? [...m.entries()].map(([k, n]) => `${n} ${k}${n === 1 ? '' : 's'}`.replace('socket or outlets', 'sockets and outlets').replace('switch or controls', 'switches and controls')).join(', ') : ''
        push({
          type: 'room',
          group: r.type === 'outdoor' ? 'outside' : 'places',
          id: r.id,
          title: r.name,
          sub: [ROOM_TYPE[r.type]?.label, `${floorArea(l, r).toFixed(1)} m²`, inside].filter(Boolean).join(' · '),
          where: placeWords(p, b, l),
          target: { t: 'room', id: r.id },
          color: ROOM_TYPE[r.type]?.color,
          words: lower(r.notes, 'room space'),
        })
      }
      for (const st of l.stairs ?? []) push({ type: 'stair', group: 'places', id: st.id, title: st.name, sub: 'Stairs', where: placeWords(p, b, l), target: { t: 'stair', id: st.id }, words: 'staircase stairwell steps' })
    }
  }

  for (const b of p.boards) {
    const n = p.circuits.filter((c) => c.boardId === b.id).length
    push({
      type: 'board',
      group: 'items',
      id: b.id,
      title: b.name,
      sub: [BOARD_KIND_LABEL[b.kind] ?? 'Board', `${n} circuit${n === 1 ? '' : 's'}`, b.mainRating ? `${b.mainRating} A main switch` : '', b.make].filter(Boolean).join(' · '),
      where: whereBd.get(b.id) ?? '',
      target: { t: 'board', id: b.id },
      code: p.assets.find((a) => a.boardId === b.id)?.tag,
      words: lower(b.notes, 'board db cu consumer unit fuse box fuseboard distribution', b.spd && 'spd surge'),
    })
  }

  for (const c of p.circuits) {
    const pts = p.points.filter((x) => x.circuitId === c.id)
    const board = p.boards.find((b) => b.id === c.boardId)
    const rooms = [...new Set(pts.map((x) => roomOf.get(x.id)?.name).filter(Boolean))]
    push({
      type: 'circuit',
      group: 'circuits',
      id: c.id,
      title: `${circuitRef(p, c)}. ${c.name}`,
      sub: [CIRCUIT_KIND_LABEL[c.kind], `${c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? c.ocpd.curve : ''}${c.ocpd.rating} A ${c.ocpd.type}`, `${c.csa}/${c.cpc} mm²`, `${pts.length} point${pts.length === 1 ? '' : 's'}`].join(' · '),
      where: [board?.name, rooms.slice(0, 4).join(', ') + (rooms.length > 4 ? '…' : '')].filter(Boolean).join(' · '),
      code: circuitRef(p, c),
      target: { t: 'circuit', id: c.id },
      circuitId: c.id,
      color: c.color,
      words: lower(c.notes, 'circuit breaker way', ocpdWords(c), c.rcd && `rcd ${c.rcdIdn}ma type ${c.rcdType}`, c.afdd && 'afdd', c.cable, `${c.csa}mm ${c.csa} mm`, `method ${c.method}`, rooms.join(' ')),
    })
  }

  const ways = switchWays(p)
  for (const pt of p.points) {
    const k = pointKind(pt.kind)
    const c = pt.circuitId ? circuitOf.get(pt.circuitId) : undefined
    push({
      type: 'point',
      group: p.buildings.find((b) => b.id === pt.buildingId)?.grounds ? 'outside' : 'items',
      id: pt.id,
      title: pt.label || kindName(pt.kind),
      sub: [pt.label ? k.label : '', c ? `${circuitRef(p, c)}. ${c.name}` : 'not wired'].filter(Boolean).join(' · '),
      where: wherePt.get(pt.id) ?? '',
      target: { t: 'point', id: pt.id },
      circuitId: pt.circuitId,
      kind: pt.kind,
      way: ways.get(pt.id),
      color: c?.color,
      code: p.assets.find((a) => a.pointId === pt.id)?.tag,
      words: lower(pt.notes, k.label, k.short, k.group, otherNames(k), kindName(pt.kind), pt.test.note),
    })
  }

  for (const k of p.cables) {
    const c = circuitOf.get(k.circuitId)
    const a = nodeName(k.a)
    const b = nodeName(k.b)
    push({
      type: 'cable',
      group: 'items',
      id: k.id,
      title: `${a} to ${b}`,
      sub: [k.role === 'feed' && !k.uses ? 'Cable leg' : `Cable · ${coreLetters(p, k)}`, c ? `${circuitRef(p, c)}. ${c.name}` : ''].filter(Boolean).join(' · '),
      where: (k.a.t === 'b' ? whereBd.get(k.a.id) : wherePt.get(k.a.id)) ?? '',
      target: { t: 'cable', id: k.id },
      circuitId: k.circuitId,
      color: c?.color,
      words: lower('cable leg run wire', k.test?.note, k.outside),
    })
  }

  for (const a of p.assets) {
    // the record kept for a wired item goes to that item
    const target: Target = a.pointId ? { t: 'point', id: a.pointId } : a.boardId ? { t: 'board', id: a.boardId } : { t: 'asset', id: a.id }
    push({
      type: 'asset',
      group: 'assets',
      id: a.id,
      title: a.name,
      sub: [(a.kind && ASSET_TYPE[a.kind]?.label) || ASSET_CATEGORY[a.category]?.label, [a.make, a.model].filter(Boolean).join(' '), a.serial && `s/n ${a.serial}`, a.nextDue && `due ${a.nextDue}`].filter(Boolean).join(' · '),
      where: isLinked(a) ? (a.pointId ? wherePt.get(a.pointId) : whereBd.get(a.boardId!)) ?? '' : place({ ...a, id: `asset:${a.id}` }),
      code: a.tag,
      target,
      kind: a.kind && ASSET_TYPE[a.kind] ? a.kind : a.category,
      color: ASSET_CATEGORY[a.category]?.color,
      words: lower(a.notes, a.condition, 'asset equipment register', a.installed, a.lastService),
    })
  }

  for (const g of p.ground ?? [])
    push({ type: 'ground', group: 'outside', id: g.id, title: g.name, sub: GROUND_KIND[g.kind]?.label ?? 'Garden', where: 'Out of doors', target: { t: 'ground', id: g.id }, words: lower(g.notes, 'garden outside ground') })
  for (const r of p.roads ?? [])
    push({ type: 'road', group: 'outside', id: r.id, title: r.name, sub: ROAD_KIND[r.kind].label, where: 'Out of doors', code: r.code, target: { t: 'road', id: r.id }, words: lower(r.notes, 'outside site road path yard parking') })

  for (const n of allNotes(p)) {
    // it is found as part of its certificate too, but going to it by its words is quicker
    const issue = (n.source === 'issue' || n.source === 'cert') && n.code !== 'NOTE'
    const kind = n.kind === 'issue' ? undefined : NOTE_KIND[n.kind]
    push({
      type: issue ? 'issue' : 'note',
      group: issue ? 'issues' : 'notes',
      id: n.key,
      title: n.text || (issue ? 'Observation' : 'Note'),
      sub: [issue ? (n.code ? `Observation ${n.code}` : 'Observation, no code yet') : n.kind === 'waiting' && n.who ? `Waiting on ${n.who}` : kind?.label, n.done ? 'done' : n.open ? 'outstanding' : '', n.client && !issue ? 'client can see' : ''].filter(Boolean).join(' · '),
      where: [n.about, n.where].filter(Boolean).join(' · '),
      code: (issue && n.code) || undefined,
      target: n.target,
      color: issue ? undefined : kind?.color,
      words: lower(issue ? 'observation issue defect fault' : 'note', n.who, n.by, n.source === 'day' && 'hold-up daily log', n.source === 'remark' && 'remark'),
    })
  }

  for (const c of p.certificates)
    push({
      type: 'cert',
      group: 'certs',
      id: c.id,
      kind: c.formId,
      title: nameAndNo(c),
      sub: [certTitle(c), c.replacedBy ? 'superseded' : c.file ? 'imported' : c.status === 'issued' ? 'issued' : c.status === 'complete' ? 'complete' : 'draft'].join(' · '),
      where: (c.issued ?? c.updated ?? c.created ?? '').slice(0, 10),
      code: c.number,
      words: lower('certificate cert report form', c.file && 'imported pdf', c.file?.by, c.file && String(c.data.clientName ?? ''), c.file && String(c.data.siteAddress ?? '')),
    })

  for (const d of p.progress?.days ?? []) {
    const used = more.filter((x) => x.day === d.date).map((x) => x.text)
    push({
      type: 'day',
      group: 'days',
      id: d.id,
      title: d.notes.trim().split('\n')[0] || 'A day on the job',
      sub: ['Daily log', d.engineer, `${d.hours} h`].filter(Boolean).join(' · '),
      where: fmtDate(d.date),
      words: lower(d.notes, d.date, 'day worked', ...used),
    })
  }

  for (const x of p.photos ?? []) {
    const of = x.on.t === 'job' ? undefined : photoSubject(p, x.on)
    push({
      type: 'photo',
      group: 'photos',
      id: x.id,
      title: x.caption?.trim() || (of ? `Photo of ${of.name}` : 'Photo of the job'),
      sub: ['Photo', x.caption?.trim() && of?.name].filter(Boolean).join(' · '),
      where: [of?.where, fmtDate(x.created)].filter(Boolean).join(' · '),
      target: of?.target,
      words: 'picture image',
    })
  }

  for (const s of p.schematics ?? []) {
    const c = s.circuitId ? circuitOf.get(s.circuitId) : undefined
    push({ type: 'diagram', group: 'circuits', id: s.id, title: s.name, sub: 'Working diagram', where: c ? `${circuitRef(p, c)}. ${c.name}` : '', circuitId: s.circuitId, color: c?.color, words: lower('diagram schematic control circuit wiring how it works', s.notes, s.parts.map((x) => x.label).join(' ')) })
  }

  // where nothing is drawn, the empty building every job starts with is not somewhere to go
  const found = p.only ? out.filter((f) => f.type !== 'building' && f.type !== 'level') : out
  cache.set(p, found)
  return found
}

/** Split what was typed into words; quoted words stay together. */
export function terms(q: string): string[] {
  const out: string[] = []
  const re = /"([^"]+)"|(\S+)/g
  let m: RegExpExecArray | null
  // "2 way" is one thing, however it is typed
  while ((m = re.exec(q.toLowerCase().replace(/\b(?:2|two)[ -]way\b/g, 'two-way')))) out.push((m[1] ?? m[2]).trim())
  return out.filter(Boolean)
}

/** Words people type for things the app calls something else. */
const ALIAS: Record<string, string> = {
  plug: 'socket',
  plugs: 'socket',
  lamp: 'light',
  lamps: 'light',
  luminaire: 'light',
  luminaires: 'light',
  fusebox: 'fuse box',
  fuseboard: 'fuse box',
  breaker: 'circuit',
  breakers: 'circuit',
  bedroom: 'bed',
  loo: 'wc',
  toilet: 'wc',
  oven: 'cooker',
  hob: 'cooker',
  charger: 'ev',
  todo: 'to do',
  snags: 'snag',
  loft: 'attic',
  attic: 'loft',
}

/** The ways one typed word may be found: as typed, without its plural ending, or by another name for either. */
function forms(w: string): { w: string; other?: boolean }[] {
  const out = [w]
  if (w.length > 3 && w.endsWith('ies')) out.push(`${w.slice(0, -3)}y`)
  if (w.length > 3 && w.endsWith('es')) out.push(w.slice(0, -2))
  if (w.length > 2 && w.endsWith('s') && !w.endsWith('ss')) out.push(w.slice(0, -1))
  const others = [...new Set(out.map((x) => ALIAS[x]).filter((x) => x && !out.includes(x)))]
  return [...out.map((x) => ({ w: x })), ...others.map((x) => ({ w: x, other: true }))]
}

const startsWord = (text: string, w: string) => {
  let i = text.indexOf(w)
  while (i >= 0) {
    // two letters such as EV or WC have to stand on their own, or they are found in the middle of half the language
    if ((i === 0 || !/[a-z0-9]/.test(text[i - 1])) && (w.length > 2 || !/[a-z0-9]/.test(text[i + w.length] ?? ''))) return true
    i = text.indexOf(w, i + 1)
  }
  return false
}

function scoreWord(f: Found, title: string, code: string | undefined, w: string, other?: boolean): number {
  if (!f.hay.includes(w)) return 0
  // another name for what was typed has to be a word of its own
  if (other && !startsWord(f.hay, w)) return 0
  if (code && code === w) return 140
  if (title === w) return 130
  if (title.startsWith(w)) return 100
  if (startsWord(title, w)) return 70
  if (title.includes(w)) return 45
  if (code && code.includes(w)) return 40
  const sub = f.sub.toLowerCase()
  const where = f.where.toLowerCase()
  if (startsWord(sub, w)) return 18
  if (startsWord(where, w)) return 12
  // another word for it comes before the middle of one: VAT is not in observations, nor PME in equipment
  if (startsWord(f.hay, w)) return 8
  return sub.includes(w) ? 3 : where.includes(w) ? 2 : 1
}

/** How well one thing answers what was typed: 0 is not at all. Every word has to be found somewhere. */
export function score(f: Found, words: string[]): number {
  let total = 0
  const title = f.title.toLowerCase()
  const code = f.code?.toLowerCase()
  for (const w of words) {
    let best = 0
    const fs = forms(w)
    for (let i = 0; i < fs.length; i++) {
      // the word as it was typed counts for a little more than a guess at what was meant
      const s = scoreWord(f, title, code, fs[i].w, fs[i].other) - (i ? 0.5 : 0)
      if (s > best) best = s
    }
    if (best <= 0) return 0
    total += best
  }
  return total * (WEIGHT[f.type] ?? 1)
}

/** What is looked for less often gives way to what is looked for more: a socket before the cable that feeds it. */
const WEIGHT: Partial<Record<FoundType, number>> = { cable: 0.6, page: 0.95, job: 0.9, note: 0.9, issue: 0.9, day: 0.85, photo: 0.85, level: 0.95 }

export interface FindOpts {
  group?: FindGroup
  limit?: number
}

/** The things that answer what was typed, best first. With nothing typed: everything in the group asked for. */
export function find(index: Found[], q: string, opts: FindOpts = {}): Found[] {
  const words = terms(q)
  const pool = opts.group ? index.filter((f) => f.group === opts.group) : index
  const limit = opts.limit ?? 200
  if (!words.length) {
    if (!opts.group) return []
    return [...pool].sort((a, b) => a.rank - b.rank || a.where.localeCompare(b.where) || natural(a.title, b.title)).slice(0, limit)
  }
  const scored: { f: Found; s: number }[] = []
  for (const f of pool) {
    const s = score(f, words)
    if (s > 0) scored.push({ f, s })
  }
  scored.sort((a, b) => b.s - a.s || a.f.rank - b.f.rank || natural(a.f.title, b.f.title))
  return scored.slice(0, limit).map((x) => x.f)
}

/** How many things in each group answer what was typed. */
export function tally(index: Found[], q: string): Record<FindGroup, number> {
  const words = terms(q)
  const n = Object.fromEntries(FIND_GROUPS.map((g) => [g.id, 0])) as Record<FindGroup, number>
  for (const f of index) if (!words.length || score(f, words) > 0) n[f.group]++
  return n
}

/** One made once: to ask for it by its options for every two that are compared takes a hundred times as long, at every letter typed. */
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare
