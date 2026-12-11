// Pure operations on a (draft) project. Used by the store inside immer
// producers and by the demo builder.

import { dist, roomForItem, v } from '../geom/geom'
import { CABLE_TYPE } from '../elec/bs7671'
import { CIRCUIT_COLORS, CIRCUIT_TEMPLATES, POINT_KIND, ROOM_TYPE, pointKind } from './catalog'
import type {
  Asset,
  AssetCategory,
  Board,
  Building,
  Cable,
  Circuit,
  ID,
  Level,
  NodeRef,
  Observation,
  Opening,
  Placed,
  Point,
  Project,
  Room,
  RoomType,
  Supply,
  Vec2,
} from './types'

export const uid = (): ID => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const nowIso = () => new Date().toISOString()
export const today = () => new Date().toISOString().slice(0, 10)

export function defaultSupply(): Supply {
  return {
    earthing: 'TN-C-S (PME)',
    phases: 1,
    u0: 230,
    frequency: 50,
    ze: 0.35,
    pfc: 1.6,
    fuseBs: 'BS 88-3',
    fuseType: 'gG',
    fuseRating: 100,
    tailsCsa: 25,
    earthCsa: 16,
    bondCsa: 10,
    bondWater: true,
    bondGas: true,
    bondOil: false,
    bondSteel: false,
    bondOther: '',
    electrodeType: '',
    dno: '',
    mpan: '',
    polarityConfirmed: true,
  }
}

export function newLevel(name: string, elevation: number, height = 2.4): Level {
  return { id: uid(), name, elevation, height, rooms: [], openings: [] }
}

export function newBuilding(name: string, origin: Vec2 = v(0, 0)): Building {
  return { id: uid(), name, origin, rotation: 0, levels: [newLevel('Ground floor', 0)] }
}

export function newProject(name: string): Project {
  const t = nowIso()
  return {
    id: uid(),
    name,
    ref: '',
    client: { name: '', address: '', postcode: '', phone: '', email: '' },
    siteAddress: '',
    sitePostcode: '',
    occupier: '',
    premises: 'domestic',
    created: t,
    updated: t,
    supply: defaultSupply(),
    buildings: [newBuilding('Main building')],
    boards: [],
    circuits: [],
    points: [],
    cables: [],
    assets: [],
    observations: [],
    certificates: [],
    slackPct: 10,
    notes: '',
  }
}

export function getLevel(p: Project, buildingId: ID, levelId: ID): Level | undefined {
  return p.buildings.find((b) => b.id === buildingId)?.levels.find((l) => l.id === levelId)
}

export function addBuilding(p: Project, name?: string): Building {
  // Place new buildings to the right of everything already on the site.
  let maxX = 0
  for (const b of p.buildings) for (const l of b.levels) for (const r of l.rooms) for (const q of r.poly) maxX = Math.max(maxX, b.origin.x + q.x)
  const b = newBuilding(name ?? `Building ${p.buildings.length + 1}`, v(Math.ceil(maxX + 4), 0))
  p.buildings.push(b)
  return b
}

export function addLevel(p: Project, buildingId: ID, name?: string): Level | undefined {
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return undefined
  const top = b.levels.reduce((m, l) => (l.elevation > m.elevation ? l : m), b.levels[0])
  const names = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor']
  const l = newLevel(name ?? names[b.levels.length] ?? `Level ${b.levels.length}`, top ? top.elevation + top.height + 0.3 : 0, top?.height ?? 2.4)
  b.levels.push(l)
  return l
}

export function addRoom(p: Project, buildingId: ID, levelId: ID, poly: Vec2[], type: RoomType = 'other', name?: string): Room | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l) return undefined
  const base = ROOM_TYPE[type].label
  let n = name
  if (!n) {
    const same = l.rooms.filter((r) => r.type === type).length
    n = type === 'other' ? `Room ${l.rooms.length + 1}` : same ? `${base} ${same + 1}` : base
  }
  const room: Room = { id: uid(), name: n, type, poly, open: ROOM_TYPE[type].open }
  l.rooms.push(room)
  return room
}

export function addOpening(p: Project, buildingId: ID, levelId: ID, o: Omit<Opening, 'id'>): Opening | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l) return undefined
  const op = { ...o, id: uid() }
  l.openings.push(op)
  return op
}

export function addBoard(p: Project, at: Placed, opts: Partial<Board> = {}): Board {
  const n = p.boards.length
  const b: Board = {
    id: uid(),
    name: n === 0 ? 'Consumer unit' : `DB${n + 1}`,
    kind: n === 0 ? 'consumer-unit' : 'distribution-board',
    phases: 1,
    ways: 12,
    mainType: 'switch',
    mainRating: 100,
    mainBs: 'BS EN 60947-3',
    fedBy: 'origin',
    spd: true,
    spdType: 'T2',
    make: '',
    notes: '',
    ...at,
    ...opts,
  }
  p.boards.push(b)
  return b
}

export function nextWay(p: Project, boardId: ID): number {
  const used = new Set(p.circuits.filter((c) => c.boardId === boardId).map((c) => c.way))
  let w = 1
  while (used.has(w)) w++
  return w
}

export function addCircuit(p: Project, boardId: ID, templateId: string, opts: Partial<Circuit> = {}): Circuit {
  const t = CIRCUIT_TEMPLATES.find((x) => x.id === templateId) ?? CIRCUIT_TEMPLATES[0]
  const board = p.boards.find((b) => b.id === boardId)
  const way = nextWay(p, boardId)
  const usedColors = new Set(p.circuits.map((c) => c.color))
  const color = CIRCUIT_COLORS.find((c) => !usedColors.has(c)) ?? CIRCUIT_COLORS[p.circuits.length % CIRCUIT_COLORS.length]
  const c: Circuit = {
    id: uid(),
    boardId,
    way,
    phase: board?.phases === 3 ? (['L1', 'L2', 'L3'] as const)[(way - 1) % 3] : 'L1',
    name: t.label.split(',')[0].split(' — ').pop()!.replace(/^./, (m) => m.toUpperCase()),
    kind: t.kind,
    color,
    ocpd: { ...t.ocpd },
    rcd: t.rcd,
    rcdType: 'A',
    rcdIdn: 30,
    afdd: false,
    cable: t.cable,
    csa: t.csa,
    cpc: t.cpc,
    method: t.method,
    ib: t.ib,
    ambient: 30,
    grouped: 1,
    insulationMm: 0,
    route: 'auto',
    test: {},
    notes: '',
    ...opts,
  }
  p.circuits.push(c)
  return c
}

export const sameNode = (a: NodeRef, b: NodeRef) => a.t === b.t && a.id === b.id

/** The node a newly placed point is chained from. */
export function chainTail(p: Project, circuitId: ID): NodeRef | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return undefined
  const feeds = p.cables.filter((x) => x.circuitId === circuitId && x.role === 'feed')
  if (feeds.length === 0) return { t: 'b', id: c.boardId }
  return feeds[feeds.length - 1].b
}

export function connect(p: Project, circuitId: ID, a: NodeRef, b: NodeRef, role: Cable['role'] = 'feed'): Cable | undefined {
  if (sameNode(a, b)) return undefined
  if (p.cables.some((c) => c.circuitId === circuitId && ((sameNode(c.a, a) && sameNode(c.b, b)) || (sameNode(c.a, b) && sameNode(c.b, a))))) return undefined
  const cable: Cable = { id: uid(), circuitId, a, b, route: 'auto', via: [], role }
  p.cables.push(cable)
  return cable
}

export function isRingClosed(p: Project, circuitId: ID): boolean {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return false
  return p.cables.filter((x) => x.circuitId === circuitId && (sameNode(x.a, { t: 'b', id: c.boardId }) || sameNode(x.b, { t: 'b', id: c.boardId }))).length >= 2
}

export function closeRing(p: Project, circuitId: ID): Cable | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  const tail = chainTail(p, circuitId)
  if (!c || !tail || tail.t === 'b') return undefined
  return connect(p, circuitId, tail, { t: 'b', id: c.boardId })
}

export function addPoint(
  p: Project,
  kind: string,
  at: Placed,
  circuitId?: ID,
  from?: NodeRef,
  opts: Partial<Point> = {},
): Point {
  const k = pointKind(kind)
  const pt: Point = { id: uid(), kind, label: '', circuitId, notes: '', test: {}, photoIds: [], ...at, ...opts }
  p.points.push(pt)
  if (!circuitId) return pt
  const circuit = p.circuits.find((c) => c.id === circuitId)
  if (!circuit) return pt
  const me: NodeRef = { t: 'p', id: pt.id }
  if (from) {
    connect(p, circuitId, from, me, k.control ? 'switch' : 'feed')
    return pt
  }
  if (k.control && circuit.kind === 'lighting') {
    // Switch drop from the nearest luminaire of this circuit on the same level.
    const level = getLevel(p, at.buildingId, at.levelId)
    const room = roomForItem(level, at)
    const lights = p.points.filter(
      (o) => o.id !== pt.id && o.circuitId === circuitId && o.levelId === at.levelId && !pointKind(o.kind).control && POINT_KIND[o.kind]?.group === 'Lighting',
    )
    const inRoom = lights.filter((o) => roomForItem(level, o)?.id === room?.id)
    const pool = inRoom.length ? inRoom : lights
    if (pool.length) {
      const near = pool.reduce((m, o) => (dist(v(o.x, o.y), v(at.x, at.y)) < dist(v(m.x, m.y), v(at.x, at.y)) ? o : m), pool[0])
      connect(p, circuitId, { t: 'p', id: near.id }, me, 'switch')
      return pt
    }
  }
  const tail = chainTail(p, circuitId)
  if (tail) connect(p, circuitId, tail, me, 'feed')
  return pt
}

export function removeCable(p: Project, id: ID) {
  p.cables = p.cables.filter((c) => c.id !== id)
}

export function removePoint(p: Project, id: ID) {
  const me: NodeRef = { t: 'p', id }
  const mine = p.cables.filter((c) => sameNode(c.a, me) || sameNode(c.b, me))
  const feeds = mine.filter((c) => c.role === 'feed')
  p.cables = p.cables.filter((c) => !mine.includes(c))
  // Heal a chain: join the two neighbours where the point sat mid-run.
  if (feeds.length === 2) {
    const o1 = sameNode(feeds[0].a, me) ? feeds[0].b : feeds[0].a
    const o2 = sameNode(feeds[1].a, me) ? feeds[1].b : feeds[1].a
    connect(p, feeds[0].circuitId, o1, o2, 'feed')
  }
  p.points = p.points.filter((x) => x.id !== id)
}

export function removeCircuit(p: Project, id: ID, withPoints = true) {
  p.cables = p.cables.filter((c) => c.circuitId !== id)
  if (withPoints) p.points = p.points.filter((x) => x.circuitId !== id)
  else for (const pt of p.points) if (pt.circuitId === id) pt.circuitId = undefined
  for (const b of p.boards) if (b.fedBy === id) b.fedBy = 'origin'
  for (const a of p.assets) if (a.circuitId === id) a.circuitId = undefined
  p.circuits = p.circuits.filter((c) => c.id !== id)
}

export function removeBoard(p: Project, id: ID) {
  for (const c of p.circuits.filter((x) => x.boardId === id)) removeCircuit(p, c.id)
  p.cables = p.cables.filter((c) => !(c.a.t === 'b' && c.a.id === id) && !(c.b.t === 'b' && c.b.id === id))
  p.boards = p.boards.filter((b) => b.id !== id)
}

export function removeLevelItems(p: Project, levelId: ID) {
  for (const pt of p.points.filter((x) => x.levelId === levelId)) removePoint(p, pt.id)
  for (const b of p.boards.filter((x) => x.levelId === levelId)) removeBoard(p, b.id)
  p.assets = p.assets.filter((a) => a.levelId !== levelId)
  p.observations = p.observations.filter((o) => o.levelId !== levelId)
}

export function removeLevel(p: Project, buildingId: ID, levelId: ID) {
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b || b.levels.length <= 1) return
  removeLevelItems(p, levelId)
  b.levels = b.levels.filter((l) => l.id !== levelId)
}

export function removeBuilding(p: Project, buildingId: ID) {
  if (p.buildings.length <= 1) return
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return
  for (const l of b.levels) removeLevelItems(p, l.id)
  p.buildings = p.buildings.filter((x) => x.id !== buildingId)
}

export function addAsset(p: Project, at: Placed, name: string, category: AssetCategory, opts: Partial<Asset> = {}): Asset {
  const a: Asset = {
    id: uid(),
    name,
    tag: `A${String(p.assets.length + 1).padStart(3, '0')}`,
    category,
    make: '',
    model: '',
    serial: '',
    installed: '',
    lastService: '',
    nextDue: '',
    condition: 'good',
    notes: '',
    photoIds: [],
    w: 0.6,
    d: 0.4,
    ht: 0.8,
    pat: [],
    ...at,
    ...opts,
  }
  p.assets.push(a)
  return a
}

export function addObservation(p: Project, o: Partial<Observation>): Observation {
  const ob: Observation = { id: uid(), code: 'C3', text: '', where: '', photoIds: [], created: nowIso(), resolved: false, ...o }
  p.observations.push(ob)
  return ob
}

/** Keep cpc consistent when cable type or size changes on a fixed-cpc cable. */
export function normaliseCable(c: Circuit) {
  const t = CABLE_TYPE[c.cable]
  if (!t.sizes.includes(c.csa)) c.csa = t.sizes.find((s) => s >= c.csa) ?? t.sizes[t.sizes.length - 1]
  if (t.cpc) c.cpc = t.cpc[c.csa] ?? c.cpc
  else if (!c.cpc) c.cpc = c.csa
  if (!t.methods.includes(c.method)) c.method = t.methods[0]
}

export function circuitRef(p: Project, c: Circuit): string {
  const b = p.boards.find((x) => x.id === c.boardId)
  return b && b.phases === 3 && c.phase !== '3P' ? `${c.way}${c.phase}` : String(c.way)
}

export function itemName(p: Project, pt: Point): string {
  return pt.label || pointKind(pt.kind).label
}

/** Move a point onto another circuit (or off all circuits), rewiring it from that circuit's tail. */
export function assignCircuit(p: Project, pointId: ID, circuitId: ID | undefined) {
  const pt = p.points.find((x) => x.id === pointId)
  if (!pt || pt.circuitId === circuitId) return
  const me: NodeRef = { t: 'p', id: pointId }
  const mine = p.cables.filter((c) => sameNode(c.a, me) || sameNode(c.b, me))
  const feeds = mine.filter((c) => c.role === 'feed')
  p.cables = p.cables.filter((c) => !mine.includes(c))
  if (feeds.length === 2) {
    const o1 = sameNode(feeds[0].a, me) ? feeds[0].b : feeds[0].a
    const o2 = sameNode(feeds[1].a, me) ? feeds[1].b : feeds[1].a
    connect(p, feeds[0].circuitId, o1, o2, 'feed')
  }
  pt.circuitId = circuitId
  if (!circuitId) return
  const tail = chainTail(p, circuitId)
  if (tail) connect(p, circuitId, tail, me, pointKind(pt.kind).control ? 'switch' : 'feed')
}

export function findRoom(p: Project, id: ID): { b: Building; l: Level; r: Room } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const r of l.rooms) if (r.id === id) return { b, l, r }
  return undefined
}

export function findOpening(p: Project, id: ID): { b: Building; l: Level; o: Opening } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const o of l.openings) if (o.id === id) return { b, l, o }
  return undefined
}

/** Everything that sits inside a room. */
export function roomContents(p: Project, levelId: ID, level: Level, roomId: ID | undefined) {
  const inRoom = (it: { levelId?: ID; x?: number; y?: number; angle?: number }) =>
    it.levelId === levelId && it.x !== undefined && it.y !== undefined && roomForItem(level, { x: it.x, y: it.y, angle: it.angle ?? 0 })?.id === roomId
  return {
    boards: p.boards.filter(inRoom),
    points: p.points.filter(inRoom),
    assets: p.assets.filter(inRoom),
    observations: p.observations.filter(inRoom),
  }
}
