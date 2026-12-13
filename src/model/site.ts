// Sites: the open ground between buildings, the roads on it, the equipment
// that stands out of doors, and the codes every building's assets go by.

import { closestOnSeg, fromSite, pointInPoly, toSite, v } from '../geom/geom'
import { pointKind } from './catalog'
import { addAsset, newBuilding, uid } from './ops'
import type { Asset, AssetCategory, Board, Building, ID, Placed, Point, Project, Road, Vec2 } from './types'

// ───────────────────────── Site grounds ─────────────────────────

export const groundsOf = (p: Project): Building | undefined => p.buildings.find((b) => b.grounds)

/** The open ground of the site, made the first time something is put on it. */
export function ensureGrounds(p: Project): Building {
  const have = groundsOf(p)
  if (have) return have
  // a house has a garden; a site has grounds
  const b = newBuilding(p.kind === 'site' ? 'Site grounds' : 'Garden')
  b.grounds = true
  b.code = uniqueCode(p, 'EXT')
  b.levels[0].name = 'Ground'
  b.levels[0].height = 3
  p.buildings.push(b)
  return b
}

/** Buildings proper, leaving out the open ground. */
export const realBuildings = (p: Project): Building[] => p.buildings.filter((b) => !b.grounds)

// ───────────────────────── Building and asset codes ─────────────────────────

const clean = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6)

function uniqueCode(p: Project, want: string, except?: ID): string {
  const taken = new Set(p.buildings.filter((b) => b.id !== except && b.code).map((b) => b.code!.toUpperCase()))
  if (!taken.has(want)) return want
  for (let n = 2; ; n++) if (!taken.has(`${want}${n}`)) return `${want}${n}`
}

/** The code a building's assets are numbered under: its own if it has been given one, else B01, B02… in order. */
export function buildingCode(p: Project, b: Building | undefined): string {
  if (!b) return 'GEN'
  if (b.code) return b.code
  if (b.grounds) return 'EXT'
  const n = realBuildings(p).indexOf(b) + 1
  return `B${String(Math.max(1, n)).padStart(2, '0')}`
}

/** Set a building's code, tidied to capitals and figures and kept different from every other building's. */
export function setBuildingCode(p: Project, buildingId: ID, code: string) {
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return
  const c = clean(code)
  if (!c) delete b.code
  else b.code = uniqueCode(p, c, b.id)
}

export interface AssetType {
  id: string
  label: string
  category: AssetCategory
  /** The letters this type goes by in an asset code. */
  code: string
  /** Size of the box it is drawn as, metres. */
  w: number
  d: number
  ht: number
  /** Stands out of doors: offered first on the site grounds. */
  outdoor?: boolean
}

export const ASSET_TYPES: AssetType[] = [
  // out of doors
  { id: 'lighting-column', label: 'Lighting column', category: 'lighting', code: 'LC', w: 0.3, d: 0.3, ht: 6, outdoor: true },
  { id: 'bollard-light', label: 'Bollard light', category: 'lighting', code: 'BL', w: 0.2, d: 0.2, ht: 1, outdoor: true },
  { id: 'floodlight-mast', label: 'Floodlight mast', category: 'lighting', code: 'FM', w: 0.4, d: 0.4, ht: 8, outdoor: true },
  { id: 'illuminated-sign', label: 'Illuminated sign', category: 'lighting', code: 'SGN', w: 0.9, d: 0.2, ht: 2.5, outdoor: true },
  { id: 'feeder-pillar', label: 'Feeder pillar', category: 'distribution', code: 'FP', w: 0.8, d: 0.35, ht: 1.2, outdoor: true },
  { id: 'substation', label: 'Substation / transformer', category: 'distribution', code: 'SUB', w: 3, d: 2.5, ht: 2.4, outdoor: true },
  { id: 'meter-kiosk', label: 'Meter kiosk', category: 'distribution', code: 'MK', w: 1, d: 0.5, ht: 1.6, outdoor: true },
  { id: 'draw-pit', label: 'Draw pit / duct chamber', category: 'distribution', code: 'DP', w: 0.6, d: 0.6, ht: 0.05, outdoor: true },
  { id: 'earth-pit', label: 'Earth electrode pit', category: 'distribution', code: 'EP', w: 0.3, d: 0.3, ht: 0.05, outdoor: true },
  { id: 'ev-post', label: 'EV charge post', category: 'ev', code: 'EV', w: 0.35, d: 0.25, ht: 1.4, outdoor: true },
  { id: 'gate', label: 'Gate or barrier operator', category: 'security', code: 'GT', w: 0.4, d: 0.4, ht: 1.1, outdoor: true },
  { id: 'cctv-column', label: 'CCTV column', category: 'security', code: 'CAM', w: 0.25, d: 0.25, ht: 5, outdoor: true },
  { id: 'pump-station', label: 'Pump or pumping station', category: 'plant', code: 'PS', w: 1.2, d: 1.2, ht: 0.9, outdoor: true },
  { id: 'generator', label: 'Standby generator', category: 'plant', code: 'GEN', w: 2.4, d: 1.1, ht: 1.6, outdoor: true },
  { id: 'hook-up', label: 'Hook-up or socket pedestal', category: 'distribution', code: 'HU', w: 0.3, d: 0.3, ht: 0.9, outdoor: true },
  // indoors
  { id: 'distribution-board', label: 'Distribution board', category: 'distribution', code: 'DB', w: 0.5, d: 0.15, ht: 0.7 },
  { id: 'fire-panel', label: 'Fire alarm panel', category: 'fire', code: 'FAP', w: 0.45, d: 0.12, ht: 0.4 },
  { id: 'emergency-pack', label: 'Emergency lighting unit', category: 'emergency', code: 'EL', w: 0.35, d: 0.1, ht: 0.15 },
  { id: 'ahu', label: 'Air handling unit', category: 'hvac', code: 'AHU', w: 1.6, d: 0.9, ht: 1.2 },
  { id: 'boiler', label: 'Boiler', category: 'hvac', code: 'BLR', w: 0.5, d: 0.4, ht: 0.8 },
  { id: 'heat-pump', label: 'Heat pump', category: 'hvac', code: 'HP', w: 1, d: 0.4, ht: 0.9 },
  { id: 'machine', label: 'Machine or plant item', category: 'plant', code: 'PL', w: 1.2, d: 0.8, ht: 1.2 },
  { id: 'inverter', label: 'PV inverter or battery', category: 'renewables', code: 'PV', w: 0.5, d: 0.2, ht: 0.6 },
  { id: 'access-panel', label: 'Access control or alarm panel', category: 'security', code: 'SEC', w: 0.35, d: 0.1, ht: 0.35 },
  { id: 'comms-rack', label: 'Comms rack', category: 'it', code: 'IT', w: 0.6, d: 0.8, ht: 1.8 },
  { id: 'appliance', label: 'Appliance (PAT)', category: 'appliance', code: 'APP', w: 0.5, d: 0.5, ht: 0.8 },
  { id: 'other', label: 'Other equipment', category: 'other', code: 'EQ', w: 0.6, d: 0.4, ht: 0.8 },
]
export const ASSET_TYPE: Record<string, AssetType> = Object.fromEntries(ASSET_TYPES.map((t) => [t.id, t]))

const CATEGORY_CODE: Record<AssetCategory, string> = {
  distribution: 'DB',
  fire: 'FA',
  emergency: 'EL',
  hvac: 'HV',
  plant: 'PL',
  ev: 'EV',
  renewables: 'PV',
  security: 'SEC',
  it: 'IT',
  appliance: 'APP',
  lighting: 'LTG',
  other: 'EQ',
}

/** The letters in the middle of an asset's code: those of its type, else of its category. */
export const typeCode = (a: Pick<Asset, 'kind' | 'category'>): string => (a.kind && ASSET_TYPE[a.kind]?.code) || CATEGORY_CODE[a.category] || 'EQ'

/** The next free code for an asset of a type in a building: B01-LC-003. */
export function nextAssetCode(p: Project, buildingId: ID, code: string, except?: ID): string {
  const prefix = `${buildingCode(p, p.buildings.find((b) => b.id === buildingId))}-${code}-`
  let top = 0
  for (const a of p.assets) {
    if (a.id === except || !a.tag.startsWith(prefix)) continue
    const n = Number(a.tag.slice(prefix.length))
    if (Number.isInteger(n)) top = Math.max(top, n)
  }
  return `${prefix}${String(top + 1).padStart(3, '0')}`
}

/** Whether a tag was made by `nextAssetCode` (or by the old A001 numbering), rather than typed in. */
export const isAutoCode = (tag: string): boolean => !tag || /^A\d{3,}$/.test(tag) || /^[A-Z0-9]{1,8}-[A-Z]{1,4}-\d{3,}$/.test(tag)

/** Where an asset is: its own place, or that of the wired point it is the record for. */
export function assetPlace(p: Project, a: Asset): Placed {
  const it = a.pointId ? p.points.find((x) => x.id === a.pointId) : a.boardId ? p.boards.find((x) => x.id === a.boardId) : undefined
  return it ?? a
}

/** Add an asset of a listed type, coded for the building it is in. */
export function addAssetOfType(p: Project, at: Placed, typeId: string, opts: Partial<Asset> = {}): Asset {
  const t = ASSET_TYPE[typeId] ?? ASSET_TYPE.other
  const a = addAsset(p, at, t.label, t.category, { kind: t.id, w: t.w, d: t.d, ht: t.ht, ...opts })
  a.tag = nextAssetCode(p, at.buildingId, t.code, a.id)
  return a
}

/** The asset type that a kind of wired point is also kept on the register as. */
export const ASSET_FOR_POINT: Record<string, string> = {
  'lamp-post': 'lighting-column',
  'bollard-light': 'bollard-light',
  'flood-mast': 'floodlight-mast',
  'sign-light': 'illuminated-sign',
  'ev-post': 'ev-post',
  'gate-motor': 'gate',
  'cctv-column': 'cctv-column',
  pump: 'pump-station',
  'hook-up': 'hook-up',
}

/** A wired item that is also an asset gets its record on the register, numbered for its building. */
export function registerPoint(p: Project, pt: Point): Asset | undefined {
  const typeId = ASSET_FOR_POINT[pt.kind]
  if (!typeId || p.assets.some((a) => a.pointId === pt.id)) return undefined
  const { buildingId, levelId, x, y, h, angle } = pt
  const a = addAssetOfType(p, { buildingId, levelId, x, y, h, angle }, typeId, { pointId: pt.id, circuitId: pt.circuitId })
  if (!pt.label) pt.label = a.tag
  return a
}

/** On a site, every board and feeder pillar is on the register too. */
export function registerBoard(p: Project, b: Board): Asset | undefined {
  if (p.assets.some((a) => a.boardId === b.id)) return undefined
  const { buildingId, levelId, x, y, h, angle } = b
  return addAssetOfType(p, { buildingId, levelId, x, y, h, angle }, b.kind === 'feeder-pillar' ? 'feeder-pillar' : 'distribution-board', { boardId: b.id, name: b.name })
}

/** Whether an asset is the record of something wired — a point or a board — and so is drawn and moved as that thing. */
export const isLinked = (a: Pick<Asset, 'pointId' | 'boardId'>): boolean => !!(a.pointId || a.boardId)

/** Keep each such record in step with what it is the record of: same place, same circuit, same name; gone when that has gone. */
export function syncPointAssets(p: Project) {
  if (!p.assets.some(isLinked)) return
  const pts = new Map(p.points.map((pt) => [pt.id, pt]))
  const bds = new Map(p.boards.map((b) => [b.id, b]))
  if (p.assets.some((a) => (a.pointId && !pts.has(a.pointId)) || (a.boardId && !bds.has(a.boardId)))) p.assets = p.assets.filter((a) => (!a.pointId || pts.has(a.pointId)) && (!a.boardId || bds.has(a.boardId)))
  for (const a of p.assets) {
    const it = a.pointId ? pts.get(a.pointId) : a.boardId ? bds.get(a.boardId) : undefined
    if (!it) continue
    if (a.buildingId !== it.buildingId) {
      // moved to another building: it takes that building's code, unless its code was typed in by hand
      a.buildingId = it.buildingId
      if (isAutoCode(a.tag)) {
        const was = a.tag
        a.tag = nextAssetCode(p, a.buildingId, typeCode(a), a.id)
        if (a.pointId && 'label' in it && it.label === was) it.label = a.tag
      }
    }
    if (a.levelId !== it.levelId || a.x !== it.x || a.y !== it.y) {
      a.levelId = it.levelId
      a.x = it.x
      a.y = it.y
    }
    if (a.pointId) {
      const cid = (it as Point).circuitId
      if (a.circuitId !== cid) a.circuitId = cid
    } else if (a.name !== (it as Board).name) a.name = (it as Board).name
  }
}

/**
 * Give every asset a code for the building it is in. With `all`, codes that
 * were made by the app are made again (after a building's code has been
 * changed, say); codes typed in by hand are always left alone.
 */
export function codeAssets(p: Project, all = false): number {
  let n = 0
  const todo = p.assets.filter((a) => (all ? isAutoCode(a.tag) : !a.tag || /^A\d{3,}$/.test(a.tag)))
  for (const a of todo) a.tag = ''
  for (const a of todo) {
    a.tag = nextAssetCode(p, a.buildingId, typeCode(a), a.id)
    const pt = a.pointId ? p.points.find((x) => x.id === a.pointId) : undefined
    if (pt && (!pt.label || isAutoCode(pt.label))) pt.label = a.tag
    n++
  }
  return n
}

// ───────────────────────── Roads, paths and hard-standings ─────────────────────────

export const ROAD_KINDS: { id: Road['kind']; label: string; code: string; width: number; area?: boolean }[] = [
  { id: 'road', label: 'Road', code: 'R', width: 5.5 },
  { id: 'path', label: 'Footpath', code: 'P', width: 1.8 },
  { id: 'parking', label: 'Car park or yard', code: 'CP', width: 0, area: true },
]
export const ROAD_KIND = Object.fromEntries(ROAD_KINDS.map((k) => [k.id, k])) as Record<Road['kind'], (typeof ROAD_KINDS)[number]>

export function addRoad(p: Project, kind: Road['kind'], pts: Vec2[]): Road {
  const k = ROAD_KIND[kind]
  p.roads ??= []
  const n = p.roads.filter((r) => r.kind === kind).length + 1
  const r: Road = { id: uid(), name: `${k.label} ${n}`, code: `${k.code}${n}`, kind, pts, width: k.width }
  p.roads.push(r)
  return r
}

/** Whether a place on the site is on a road, path or hard-standing. */
export function onRoad(r: Road, at: Vec2, margin = 0): boolean {
  if (r.kind === 'parking') return r.pts.length >= 3 && pointInPoly(at, r.pts)
  for (let i = 1; i < r.pts.length; i++) if (closestOnSeg(at, r.pts[i - 1], r.pts[i]).d <= r.width / 2 + margin) return true
  return false
}

/** The roads a straight run across the site passes over or under. */
export function roadsCrossed(p: Project, a: Vec2, b: Vec2): Road[] {
  const roads = p.roads ?? []
  if (!roads.length) return []
  const L = Math.hypot(b.x - a.x, b.y - a.y)
  const n = Math.max(1, Math.ceil(L / 0.25))
  const hit = new Set<Road>()
  for (let k = 0; k <= n; k++) {
    const q = v(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)
    for (const r of roads) if (!hit.has(r) && onRoad(r, q)) hit.add(r)
  }
  return [...hit]
}

// ───────────────────────── What is where ─────────────────────────

/** Where an item is on the site, on plan. */
export function sitePlace(p: Project, it: Placed): Vec2 {
  const b = p.buildings.find((x) => x.id === it.buildingId)
  return b ? toSite(b, v(it.x, it.y)) : v(it.x, it.y)
}

/** Move an item on the site grounds to a place given in site coordinates. */
export function groundsPlace(p: Project, site: Vec2, h = 0): Placed {
  const g = ensureGrounds(p)
  const q = fromSite(g, site)
  return { buildingId: g.id, levelId: g.levels[0].id, x: q.x, y: q.y, h, angle: 0 }
}

/** Whether a kind of wired item stands on its own out of doors (a column, a post, a pillar). */
export const standsOutside = (kind: string): boolean => !!ASSET_FOR_POINT[kind] && pointKind(kind).mount === 'floor'

/** After any change: every column, post and pillar that is wired has its record, in the right place. */
export function keepRegister(p: Project) {
  let linked: Set<ID> | undefined
  for (const pt of p.points) {
    if (!ASSET_FOR_POINT[pt.kind]) continue
    linked ??= new Set(p.assets.filter((a) => a.pointId).map((a) => a.pointId!))
    if (!linked.has(pt.id)) registerPoint(p, pt)
  }
  if (p.kind === 'site' && p.boards.length) {
    const have = new Set(p.assets.filter((a) => a.boardId).map((a) => a.boardId!))
    for (const b of p.boards) if (!have.has(b.id)) registerBoard(p, b)
  }
  syncPointAssets(p)
}
