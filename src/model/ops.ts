// Pure operations on a (draft) project. Used by the store inside immer
// producers and by the demo builder.

import { bbox, closestOnSeg, detectFaces, dist, hasOwnWalls, interiorPoint, lerp, levelPoints, levelWalls, mul, nearestWall, norm, pointInPoly, polyArea, roomForItem, stairLayout, stairSteps, sub, v } from '../geom/geom'
import { CABLE_TYPE } from '../elec/bs7671'
import { CIRCUIT_COLORS, CIRCUIT_TEMPLATES, ROOM_TYPE, pointKind } from './catalog'
import { mergeSpec } from '../elec/cables'
import { autoSwitch, isLighting, noteCut, rewireLighting, roleFor, tidySwitching, tieDrawn, unCut } from './lighting'
import type {
  Asset,
  AssetCategory,
  Board,
  Building,
  Cable, CableSpec,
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
  Stair,
  Supply,
  Vec2,
  Wall,
} from './types'

export const uid = (): ID => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const nowIso = () => new Date().toISOString()
/** Today's date where the engineer is (not in UTC, which is yesterday or tomorrow for part of the day), yyyy-mm-dd. */
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * The supply a new job starts with. The figures are assumptions for the
 * calculations to run on, not findings: nothing is confirmed, and certificates
 * leave them out until they have been entered or confirmed.
 */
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
    bondWater: false,
    bondGas: false,
    bondOil: false,
    bondSteel: false,
    bondOther: '',
    electrodeType: '',
    dno: '',
    mpan: '',
    polarityConfirmed: false,
  }
}

export function newLevel(name: string, elevation: number, height = 2.4): Level {
  return { id: uid(), name, elevation, height, rooms: [], openings: [], walls: [], stairs: [] }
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
    switching: [],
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
  for (const b of p.buildings) for (const l of b.levels) for (const q of levelPoints(l, b)) maxX = Math.max(maxX, b.origin.x + q.x)
  const real = p.buildings.filter((x) => !x.grounds).length
  const b = newBuilding(name ?? `Building ${real + 1}`, v(Math.ceil(maxX + 4), 0))
  // the grounds of a site stay last in the list
  const at = p.buildings.findIndex((x) => x.grounds)
  if (at < 0) p.buildings.push(b)
  else p.buildings.splice(at, 0, b)
  return b
}

export function addLevel(p: Project, buildingId: ID, name?: string): Level | undefined {
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return undefined
  // a new storey goes on top of the others; an attic moves up to stay over it
  const own = b.levels.filter((l) => !l.attic)
  const top = own.reduce((m, l) => (l.elevation > m.elevation ? l : m), own[0])
  const names = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor']
  const l = newLevel(name ?? names[own.length] ?? `Level ${own.length}`, top ? top.elevation + top.height + 0.3 : 0, top?.height ?? 2.4)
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

// ───────────────────────── Walls and the spaces they enclose ─────────────────────────

export function addWall(p: Project, buildingId: ID, levelId: ID, a: Vec2, b: Vec2, thickness?: number): Wall | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l || dist(a, b) < 0.05) return undefined
  l.walls ??= []
  // drawing over a wall that is already there adds nothing
  if (l.walls.some((w) => (dist(w.a, a) < 0.012 && dist(w.b, b) < 0.012) || (dist(w.a, b) < 0.012 && dist(w.b, a) < 0.012))) return undefined
  const w: Wall = { id: uid(), a: { ...a }, b: { ...b }, thickness }
  l.walls.push(w)
  syncSpaces(l)
  return w
}

export function findWall(p: Project, id: ID): { b: Building; l: Level; w: Wall } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const w of l.walls ?? []) if (w.id === id) return { b, l, w }
  return undefined
}

export function findStair(p: Project, id: ID): { b: Building; l: Level; s: Stair } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const s of l.stairs ?? []) if (s.id === id) return { b, l, s }
  return undefined
}

export function addStair(p: Project, buildingId: ID, levelId: ID, o: Partial<Stair> & { x: number; y: number }): Stair | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l) return undefined
  l.stairs ??= []
  const n = l.stairs.length
  const s: Stair = { id: uid(), name: n ? `Stairs ${n + 1}` : 'Stairs', angle: -Math.PI / 2, width: 0.9, going: 0.22, turns: [], ...o }
  l.stairs.push(s)
  return s
}

/**
 * Slide a staircase sideways so its bottom steps sit against a wall they run
 * alongside, rather than through it. A staircase that doubles back towards
 * that wall is moved clear of it by the width of the returning flight.
 */
export function seatStair(l: Level, s: Stair, n?: number) {
  const d = v(Math.cos(s.angle), Math.sin(s.angle))
  // only a wall running the same way as the steps, and close enough to be the one they are fixed to
  const alongside = levelWalls(l).filter((w) => {
    const wd = norm(sub(w.b, w.a))
    return Math.abs(wd.x * d.y - wd.y * d.x) < 0.12
  })
  const nw = nearestWall(alongside, v(s.x + d.x * 0.15, s.y + d.y * 0.15), s.width / 2 + 0.4)
  if (!nw || nw.d > s.width / 2 + nw.wall.thickness / 2 + 0.12) return
  const off = s.width / 2 + nw.wall.thickness / 2
  const at = v(nw.pt.x + nw.normal.x * off, nw.pt.y + nw.normal.y * off)
  // keep the bottom step where it is along the wall; only move across
  const across = (at.x - s.x) * -d.y + (at.y - s.y) * d.x
  s.x = Math.round((s.x - d.y * across) * 100) / 100
  s.y = Math.round((s.y + d.x * across) * 100) / 100
  if (!n || !s.turns.length) return
  let over = 0
  for (const q of stairLayout(s, n).outline) over = Math.min(over, (q.x - nw.pt.x) * nw.normal.x + (q.y - nw.pt.y) * nw.normal.y - nw.wall.thickness / 2)
  if (over < -0.01 && -over <= s.width + 0.05) {
    s.x = Math.round((s.x - nw.normal.x * over) * 100) / 100
    s.y = Math.round((s.y - nw.normal.y * over) * 100) / 100
  }
}

/** Turn a staircase a quarter turn on the spot: the middle of its footprint stays where it is. */
export function rotateStair(s: Stair, n: number, by = Math.PI / 2) {
  const mid = (x: Stair) => {
    const bb = bbox(stairLayout(x, n).outline)
    return v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2)
  }
  const before = mid(s)
  s.angle = Math.atan2(Math.sin(s.angle + by), Math.cos(s.angle + by))
  const after = mid(s)
  s.x = Math.round((s.x + before.x - after.x) * 100) / 100
  s.y = Math.round((s.y + before.y - after.y) * 100) / 100
}

/**
 * Bring a staircase saved by an earlier version (a centre point, a length and
 * 'straight' or 'dogleg') up to the current shape, keeping its footprint.
 */
export function upgradeStair(old: Record<string, unknown>, rise: number): Stair {
  const num = (k: string, fallback: number) => (typeof old[k] === 'number' && Number.isFinite(old[k]) ? (old[k] as number) : fallback)
  const angle = num('angle', -Math.PI / 2)
  const run = Math.max(0.6, num('run', 2.6))
  const width = Math.max(0.5, num('width', 0.9))
  const d = v(Math.cos(angle), Math.sin(angle))
  const r = v(-d.y, d.x)
  const cx = num('x', 0)
  const cy = num('y', 0)
  const n = stairSteps(rise)
  const base = { id: String(old.id ?? uid()), name: String(old.name ?? 'Stairs'), angle, notes: typeof old.notes === 'string' ? old.notes : undefined }
  if (old.kind === 'dogleg') {
    // two flights side by side: up the right-hand half, round a half landing, back down the left
    const fw = width / 2
    const treads = Math.max(2, n - 1)
    const up = Math.max(1, Math.ceil((treads - 1) / 2))
    const back = Math.max(0, treads - 1 - up)
    const going = Math.max(0.12, (run - fw) / Math.max(up, back, 1))
    return {
      ...base,
      x: Math.round((cx - (d.x * run) / 2 + (r.x * fw) / 2) * 1000) / 1000,
      y: Math.round((cy - (d.y * run) / 2 + (r.y * fw) / 2) * 1000) / 1000,
      width: fw,
      going,
      turns: [
        { after: up, dir: 'left', steps: 1 },
        { after: 0, dir: 'left', steps: 0 },
      ],
    }
  }
  return {
    ...base,
    x: Math.round((cx - (d.x * run) / 2) * 1000) / 1000,
    y: Math.round((cy - (d.y * run) / 2) * 1000) / 1000,
    width,
    going: Math.max(0.12, run / Math.max(1, n - 1)),
    turns: [],
  }
}

/** Add a level on top of the building with the same walls, rooms and windows as an existing one. */
export function addLevelLike(p: Project, buildingId: ID, levelId: ID): Level | undefined {
  const src = getLevel(p, buildingId, levelId)
  const nl = addLevel(p, buildingId)
  if (!src || !nl) return nl
  nl.height = src.height
  nl.walls = (src.walls ?? []).map((w) => ({ ...w, id: uid(), a: { ...w.a }, b: { ...w.b } }))
  // the same shapes, but left unlabelled: the rooms upstairs are rarely the rooms downstairs
  nl.rooms = src.rooms
    .filter((r) => !r.open && r.source !== 'zone')
    .map((r, i) => ({ id: uid(), name: `Space ${i + 1}`, type: 'other' as const, poly: r.poly.map((q) => ({ ...q })), source: r.source }))
  nl.openings = src.openings.filter((o) => o.kind === 'window').map((o) => ({ ...o, id: uid() }))
  syncSpaces(nl)
  return nl
}

const nextSpaceName = (l: Level) => {
  const used = new Set(l.rooms.map((r) => r.name))
  let n = 1
  while (used.has(`Space ${n}`)) n++
  return `Space ${n}`
}

/** A name that no other room on the level is using: "Bedroom", then "Bedroom 2"… */
export function uniqueRoomName(l: Level, base: string, exceptId?: ID): string {
  const used = new Set(l.rooms.filter((r) => r.id !== exceptId).map((r) => r.name))
  if (!used.has(base)) return base
  let n = 2
  while (used.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/**
 * Keep the spaces of a level in step with its walls. Every area the walls close
 * in becomes a space that can be labelled; a hand-drawn room that walls now
 * divide is turned into walls plus the spaces either side, keeping its name.
 */
export function syncSpaces(l: Level) {
  l.walls ??= []
  const traced = l.rooms.filter((r) => r.source === 'walls')
  if (l.walls.length === 0 && traced.length === 0) return
  const edgesOf = (poly: Vec2[]) => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] }))
  const solid = l.rooms.filter(hasOwnWalls)
  const faces = detectFaces([...l.walls.map((w) => ({ a: w.a, b: w.b })), ...solid.flatMap((r) => edgesOf(r.poly))]).map((poly) => ({
    poly,
    area: Math.abs(polyArea(poly)),
    at: interiorPoint(poly),
    taken: false,
  }))

  // areas that are simply a hand-drawn room need nothing doing
  const whole = new Set<ID>()
  for (const f of faces) {
    const r = solid.find((x) => !whole.has(x.id) && pointInPoly(f.at, x.poly) && Math.abs(Math.abs(polyArea(x.poly)) - f.area) < Math.max(0.05, f.area * 0.04))
    if (r) {
      whole.add(r.id)
      f.taken = true
    }
  }

  // a hand-drawn room cut up by walls becomes walls plus spaces
  const settled = new Set<ID>()
  for (const r of solid) {
    if (whole.has(r.id)) continue
    const inside = faces.filter((f) => !f.taken && pointInPoly(f.at, r.poly))
    const area = Math.abs(polyArea(r.poly))
    if (inside.length < 1 || inside.reduce((a, f) => a + f.area, 0) < area * 0.9) continue
    for (const e of edgesOf(r.poly)) {
      if (dist(e.a, e.b) < 0.05) continue
      if (l.walls.some((w) => (dist(w.a, e.a) < 0.012 && dist(w.b, e.b) < 0.012) || (dist(w.a, e.b) < 0.012 && dist(w.b, e.a) < 0.012))) continue
      l.walls.push({ id: uid(), a: { ...e.a }, b: { ...e.b } })
    }
    const at = interiorPoint(r.poly)
    const heir = inside.find((f) => pointInPoly(at, f.poly)) ?? inside.reduce((m, f) => (f.area > m.area ? f : m), inside[0])
    r.poly = heir.poly
    r.source = 'walls'
    r.named = true
    heir.taken = true
    settled.add(r.id)
  }

  // spaces already traced follow their walls; named ones first so they keep their area
  const followers = l.rooms.filter((r) => r.source === 'walls' && !settled.has(r.id))
  followers.sort((a, b) => Number(!!b.named) - Number(!!a.named))
  const gone = new Set<ID>()
  for (const r of followers) {
    const at = interiorPoint(r.poly)
    const f = faces.filter((x) => !x.taken && pointInPoly(at, x.poly)).sort((a, b) => a.area - b.area)[0]
    if (f) {
      r.poly = f.poly
      f.taken = true
    } else if (!r.named) gone.add(r.id)
  }
  if (gone.size) l.rooms = l.rooms.filter((r) => !gone.has(r.id))

  // anything newly closed in is a new space
  for (const f of faces) {
    if (f.taken) continue
    l.rooms.push({ id: uid(), name: nextSpaceName(l), type: 'other', poly: f.poly, source: 'walls' })
  }
}

export function syncLevelSpaces(p: Project, buildingId: ID, levelId: ID) {
  const l = getLevel(p, buildingId, levelId)
  if (l) syncSpaces(l)
}

/** The smallest closed-in area around a plan position, whether or not it is a room yet. */
export function enclosureAt(l: Level, at: Vec2): Vec2[] | undefined {
  const edgesOf = (poly: Vec2[]) => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] }))
  const faces = detectFaces([...(l.walls ?? []).map((w) => ({ a: w.a, b: w.b })), ...l.rooms.filter(hasOwnWalls).flatMap((r) => edgesOf(r.poly))])
  return faces.filter((f) => pointInPoly(at, f)).sort((a, b) => Math.abs(polyArea(a)) - Math.abs(polyArea(b)))[0]
}

/** Things fixed to a wall, remembered by how far along it they sit, so they can follow it. */
export interface Hosted {
  t: 'opening' | 'point' | 'board'
  id: ID
  wallId: ID
  along: number
  side: number
}

export function hostedOn(p: Project, l: Level, wallIds: ID[]): Hosted[] {
  const out: Hosted[] = []
  for (const w of (l.walls ?? []).filter((x) => wallIds.includes(x.id))) {
    const L = dist(w.a, w.b)
    if (L < 0.05) continue
    const dir = norm(sub(w.b, w.a))
    const n = v(-dir.y, dir.x)
    for (const o of l.openings) {
      const c = closestOnSeg(v(o.x, o.y), w.a, w.b)
      if (c.d < 0.15 && c.t > 0 && c.t < 1) out.push({ t: 'opening', id: o.id, wallId: w.id, along: c.t, side: 1 })
    }
    const fixed = (t: 'point' | 'board', list: (Point | Board)[]) => {
      for (const it of list) {
        if (it.levelId !== l.id) continue
        if (t === 'point' && pointKind((it as Point).kind).mount !== 'wall') continue
        const c = closestOnSeg(v(it.x, it.y), w.a, w.b)
        if (c.d < 0.06) out.push({ t, id: it.id, wallId: w.id, along: c.t, side: Math.cos(it.angle) * n.x + Math.sin(it.angle) * n.y >= 0 ? 1 : -1 })
      }
    }
    fixed('point', p.points)
    fixed('board', p.boards)
  }
  return out
}

export function moveHosted(p: Project, l: Level, hosted: Hosted[]) {
  for (const h of hosted) {
    const w = (l.walls ?? []).find((x) => x.id === h.wallId)
    if (!w || dist(w.a, w.b) < 0.05) continue
    const at = lerp(w.a, w.b, h.along)
    const dir = norm(sub(w.b, w.a))
    if (h.t === 'opening') {
      const o = l.openings.find((x) => x.id === h.id)
      if (!o) continue
      o.x = at.x
      o.y = at.y
      o.angle = Math.atan2(dir.y, dir.x)
    } else {
      const it = h.t === 'point' ? p.points.find((x) => x.id === h.id) : p.boards.find((x) => x.id === h.id)
      if (!it) continue
      const n = mul(v(-dir.y, dir.x), h.side)
      it.x = at.x
      it.y = at.y
      it.angle = Math.atan2(n.y, n.x)
    }
  }
}

/** Wall ends that meet at a position: dragging one drags them all, so corners stay joined. */
export function jointAt(l: Level, at: Vec2): { wallId: ID; end: 'a' | 'b' }[] {
  const out: { wallId: ID; end: 'a' | 'b' }[] = []
  for (const w of l.walls ?? []) {
    if (dist(w.a, at) < 0.012) out.push({ wallId: w.id, end: 'a' })
    else if (dist(w.b, at) < 0.012) out.push({ wallId: w.id, end: 'b' })
  }
  return out
}

export function moveJoint(l: Level, joint: { wallId: ID; end: 'a' | 'b' }[], to: Vec2) {
  for (const j of joint) {
    const w = (l.walls ?? []).find((x) => x.id === j.wallId)
    if (w) w[j.end] = { ...to }
  }
}

export function removeWall(p: Project, id: ID) {
  const f = findWall(p, id)
  if (!f) return
  f.l.walls = f.l.walls.filter((w) => w.id !== id)
  syncSpaces(f.l)
}

export function removeRoom(p: Project, id: ID) {
  const f = findRoom(p, id)
  if (!f) return
  f.l.rooms = f.l.rooms.filter((r) => r.id !== id)
  syncSpaces(f.l)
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
  phaseFeeder(p, b)
  return b
}

/** Say what a board is supplied from. Never from a circuit that it feeds itself. A three-phase board is fed on all three. */
export function feedBoard(p: Project, boardId: ID, fedBy: 'origin' | ID): boolean {
  const b = p.boards.find((x) => x.id === boardId)
  if (!b) return false
  if (fedBy !== 'origin') {
    // follow the supply back from that circuit: it must not come round to this board
    const seen = new Set<ID>()
    for (let by: string | undefined = fedBy; by && by !== 'origin'; ) {
      const c = p.circuits.find((x) => x.id === by)
      if (!c) break
      if (c.boardId === boardId || seen.has(c.boardId)) return false
      seen.add(c.boardId)
      by = p.boards.find((x) => x.id === c.boardId)?.fedBy
    }
  }
  b.fedBy = fedBy
  phaseFeeder(p, b)
  return true
}

/** The circuit to a three-phase board is a three-phase one, where the board it starts from has three phases to give. */
function phaseFeeder(p: Project, b: Board) {
  const feeder = b.fedBy === 'origin' ? undefined : p.circuits.find((x) => x.id === b.fedBy)
  if (feeder && b.phases === 3 && p.boards.find((x) => x.id === feeder.boardId)?.phases === 3) feeder.phase = '3P'
}

/** Change a board between single and three phase: its circuits are shared out over the phases, or put back on one. */
export function setBoardPhases(p: Project, boardId: ID, phases: 1 | 3) {
  const b = p.boards.find((x) => x.id === boardId)
  if (!b || b.phases === phases) return
  b.phases = phases
  for (const c of p.circuits) {
    if (c.boardId !== boardId) continue
    if (phases === 1) c.phase = 'L1'
    else if (c.phase !== '3P') c.phase = (['L1', 'L2', 'L3'] as const)[(c.way - 1) % 3]
  }
  phaseFeeder(p, b)
  if (phases === 3) for (const x of p.boards) phaseFeeder(p, x)
}

export function nextWay(p: Project, boardId: ID): number {
  const used = new Set(p.circuits.filter((c) => c.boardId === boardId).map((c) => c.way))
  let w = 1
  while (used.has(w)) w++
  return w
}

/** The other circuits numbered on the same way of the same board. On a three-phase board each phase of a way is one of its own. */
export function sameWay(p: Project, c: Circuit): Circuit[] {
  const three = p.boards.find((b) => b.id === c.boardId)?.phases === 3
  return p.circuits.filter((x) => x.id !== c.id && x.boardId === c.boardId && x.way === c.way && (!three || x.phase === c.phase || x.phase === '3P' || c.phase === '3P'))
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

/**
 * Join two things with a cable. The same two are not joined twice on one
 * circuit — except `twin`, for the one case where that is right: a ring with a
 * single socket on it, whose two legs both run between the socket and the board.
 */
export function connect(p: Project, circuitId: ID, a: NodeRef, b: NodeRef, role: Cable['role'] = 'feed', twin = false): Cable | undefined {
  if (sameNode(a, b)) return undefined
  // both ends have to be there
  const there = (n: NodeRef) => (n.t === 'b' ? p.boards : p.points).some((x) => x.id === n.id)
  if (!there(a) || !there(b)) return undefined
  const already = p.cables.filter((c) => c.circuitId === circuitId && ((sameNode(c.a, a) && sameNode(c.b, b)) || (sameNode(c.a, b) && sameNode(c.b, a)))).length
  if (already > (twin ? 1 : 0)) return undefined
  const cable: Cable = { id: uid(), circuitId, a, b, route: 'auto', via: [], role }
  p.cables.push(cable)
  return cable
}

export function isRingClosed(p: Project, circuitId: ID): boolean {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return false
  return p.cables.filter((x) => x.circuitId === circuitId && (sameNode(x.a, { t: 'b', id: c.boardId }) || sameNode(x.b, { t: 'b', id: c.boardId }))).length >= 2
}

/**
 * The far end of a ring that has not yet been brought back to its board: the
 * socket the second leg has to leave from. Undefined for a ring that is closed,
 * one with nothing on it, or a circuit that is not a ring.
 */
export function ringTail(p: Project, circuitId: ID): NodeRef | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || c.kind !== 'ring' || isRingClosed(p, circuitId)) return undefined
  const feeds = p.cables.filter((x) => x.circuitId === circuitId && x.role === 'feed')
  if (!feeds.length) return undefined
  const key = (n: NodeRef) => `${n.t}:${n.id}`
  const next = new Map<string, NodeRef[]>()
  for (const f of feeds) {
    next.set(key(f.a), [...(next.get(key(f.a)) ?? []), f.b])
    next.set(key(f.b), [...(next.get(key(f.b)) ?? []), f.a])
  }
  const ends = (n: NodeRef) => n.t === 'p' && (next.get(key(n))?.length ?? 0) === 1
  // normally the last socket wired
  const last = chainTail(p, circuitId)
  if (last && ends(last)) return last
  // otherwise the dead end furthest round from the board
  const board: NodeRef = { t: 'b', id: c.boardId }
  const hops = new Map<string, number>([[key(board), 0]])
  const queue: NodeRef[] = [board]
  let best: NodeRef | undefined
  while (queue.length) {
    const n = queue.shift()!
    for (const m of next.get(key(n)) ?? []) {
      if (hops.has(key(m))) continue
      hops.set(key(m), hops.get(key(n))! + 1)
      queue.push(m)
      if (ends(m) && (!best || hops.get(key(m))! >= hops.get(key(best))!)) best = m
    }
  }
  return best
}

/** Bring a ring back to its board from its last socket, or from `from` where that is given. */
export function closeRing(p: Project, circuitId: ID, from?: NodeRef): Cable | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  const tail = from ?? ringTail(p, circuitId) ?? chainTail(p, circuitId)
  if (!c || !tail || tail.t === 'b') return undefined
  return connect(p, circuitId, tail, { t: 'b', id: c.boardId }, 'feed', c.kind === 'ring')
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
  if (isLighting(circuit)) {
    // lighting is laid out to suit what switches what; a supply run asked for by hand is kept where it can be
    const live = p.points.find((x) => x.id === pt.id) ?? pt
    autoSwitch(p, live)
    if (from) drawCable(p, circuitId, from, me)
    else rewireLighting(p, circuitId)
    return pt
  }
  if (from) {
    connect(p, circuitId, from, me, k.control ? 'switch' : 'feed')
    return pt
  }
  const tail = chainTail(p, circuitId)
  if (tail) connect(p, circuitId, tail, me, 'feed')
  return pt
}

/**
 * A cable drawn by hand between two things. It stays as it was drawn; on a
 * lighting circuit the rest is laid out round it, and the switching follows
 * from what has been joined to what. `note` says what came of it.
 */
export function drawCable(p: Project, circuitId: ID, a: NodeRef, b: NodeRef, opts: { spec?: CableSpec; twin?: boolean } = {}): { cable: Cable | undefined; note?: string } {
  const circuit = p.circuits.find((x) => x.id === circuitId)
  if (!circuit) return { cable: undefined }
  const job = roleFor(p, circuitId, a, b)
  const made = connect(p, circuitId, a, b, job.role, opts.twin)
  if (!made) return { cable: undefined }
  made.drawn = true
  if (job.group) made.group = job.group
  const spec = opts.spec && mergeSpec(circuit, undefined, opts.spec)
  if (spec) made.spec = spec
  unCut(p, made)
  const note = tieDrawn(p, circuitId, a, b)
  if (isLighting(circuit)) rewireLighting(p, circuitId)
  else if (note) tidySwitching(p)
  return { cable: p.cables.find((k) => k.id === made.id), note }
}

/** Keep a cable that was put in automatically just as it is from now on: it has been changed by hand. */
export function keepCable(k: Cable) {
  k.drawn = true
}

export function removeCable(p: Project, id: ID) {
  const k = p.cables.find((c) => c.id === id)
  if (!k) return
  noteCut(p, k)
  p.cables = p.cables.filter((c) => c.id !== id)
}

export function removePoint(p: Project, id: ID) {
  const me: NodeRef = { t: 'p', id }
  const was = p.points.find((x) => x.id === id)
  const lighting = isLighting(p.circuits.find((c) => c.id === was?.circuitId))
  const mine = p.cables.filter((c) => sameNode(c.a, me) || sameNode(c.b, me))
  const feeds = mine.filter((c) => c.role === 'feed')
  p.cables = p.cables.filter((c) => !mine.includes(c))
  // Heal a chain: join the two neighbours where the point sat mid-run.
  if (!lighting && feeds.length === 2) {
    const o1 = sameNode(feeds[0].a, me) ? feeds[0].b : feeds[0].a
    const o2 = sameNode(feeds[1].a, me) ? feeds[1].b : feeds[1].a
    connect(p, feeds[0].circuitId, o1, o2, 'feed')
  }
  p.points = p.points.filter((x) => x.id !== id)
  // a lighting circuit is laid out again round the gap
  if (lighting && was?.circuitId) rewireLighting(p, was.circuitId)
  else tidySwitching(p)
}

export function removeCircuit(p: Project, id: ID, withPoints = true) {
  const gone = new Set(withPoints ? p.points.filter((x) => x.circuitId === id).map((x) => x.id) : [])
  // its own cables, and any from another circuit that ran to something going with it
  const ends = (k: Cable) => [k.a, k.b].some((n) => n.t === 'p' && gone.has(n.id))
  p.cables = p.cables.filter((c) => c.circuitId !== id && !ends(c))
  if (withPoints) p.points = p.points.filter((x) => x.circuitId !== id)
  else for (const pt of p.points) if (pt.circuitId === id) pt.circuitId = undefined
  for (const b of p.boards) if (b.fedBy === id) b.fedBy = 'origin'
  for (const a of p.assets) if (a.circuitId === id) a.circuitId = undefined
  for (const o of p.observations) if (o.circuitId === id) o.circuitId = undefined
  p.circuits = p.circuits.filter((c) => c.id !== id)
  tidySwitching(p)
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
  const going = b?.levels.find((l) => l.id === levelId)
  // a building keeps at least one storey, not counting its attic
  if (!b || !going || (!going.attic && b.levels.filter((l) => !l.attic).length <= 1)) return
  if (going.attic?.over) b.noAtticOver = [...new Set([...(b.noAtticOver ?? []), going.attic.over])]
  else if (going.attic) b.noAttic = true
  // the attic over its lower roofs goes with it
  const gone = b.levels.filter((l) => l.id === levelId || l.attic?.over === levelId).map((l) => l.id)
  for (const id of gone) removeLevelItems(p, id)
  b.levels = b.levels.filter((l) => !gone.includes(l.id))
}

export function removeBuilding(p: Project, buildingId: ID) {
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return
  // a project keeps at least one building, and a site keeps its grounds
  if (b.grounds ? p.kind === 'site' : p.buildings.filter((x) => !x.grounds).length <= 1) return
  for (const l of b.levels) removeLevelItems(p, l.id)
  p.buildings = p.buildings.filter((x) => x.id !== buildingId)
  if (b.grounds) p.roads = []
  if (p.progress) p.progress.stages = p.progress.stages.filter((s) => s.buildingId !== buildingId)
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
  const old = p.circuits.find((c) => c.id === pt.circuitId)
  p.cables = p.cables.filter((c) => !mine.includes(c))
  if (!isLighting(old) && feeds.length === 2) {
    const o1 = sameNode(feeds[0].a, me) ? feeds[0].b : feeds[0].a
    const o2 = sameNode(feeds[1].a, me) ? feeds[1].b : feeds[1].a
    connect(p, feeds[0].circuitId, o1, o2, 'feed')
  }
  pt.circuitId = circuitId
  tidySwitching(p)
  if (old && isLighting(old)) rewireLighting(p, old.id)
  if (!circuitId) return
  const next = p.circuits.find((c) => c.id === circuitId)
  if (isLighting(next)) {
    autoSwitch(p, pt)
    rewireLighting(p, circuitId)
    return
  }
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
