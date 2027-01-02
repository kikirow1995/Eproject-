// Sites: the open ground between buildings, the roads on it, the equipment
// that stands out of doors, and the codes every building's assets go by.

import { original, isDraft } from 'immer'
import { closestOnSeg, fromSite, pointInPoly, v } from '../geom/geom'
import { kindName, pointKind } from './catalog'
import { fabricOf } from './fabric'
import { lettersOf, libOf } from './library'
import { addAsset, buildingCode, newBuilding, uid } from './ops'
import type { Asset, AssetCategory, Board, Building, Ground, ID, Placed, Point, Project, Road, Vec2 } from './types'

// ───────────────────────── Site grounds ─────────────────────────

export const groundsOf = (p: Project): Building | undefined => p.buildings.find((b) => b.grounds)

/** What the open ground is called until somebody calls it something else: a site has grounds, a home has a garden, and the car park of a shop or an office is neither. */
export const outsideCalled = (p: Pick<Project, 'kind' | 'premises'>): string => (p.kind === 'site' ? 'Site grounds' : p.premises === 'domestic' ? 'Garden' : 'Outside')
/** Change what sort of place it is. The open ground goes by the new name for it, unless it has been given one of its own. */
function become(p: Project, to: Partial<Pick<Project, 'kind' | 'premises'>>): void {
  const was = outsideCalled(p)
  Object.assign(p, to)
  const g = groundsOf(p)
  if (g?.name === was) g.name = outsideCalled(p)
}
export const setPremises = (p: Project, premises: Project['premises']): void => become(p, { premises })

/** The open ground of the site, made the first time something is put on it. */
export function ensureGrounds(p: Project): Building {
  const have = groundsOf(p)
  if (have) return have
  const b = newBuilding(outsideCalled(p))
  b.grounds = true
  b.code = uniqueCode(p, 'EXT')
  b.levels[0].name = 'Ground'
  b.levels[0].height = 3
  p.buildings.push(b)
  return b
}

/** It turns out to be a site after all, or only a house: nothing drawn is lost either way. */
export function setBuildKind(p: Project, kind: 'house' | 'site'): void {
  if ((p.kind ?? 'house') === kind) return
  become(p, { kind })
  if (kind === 'site') ensureGrounds(p)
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

export { buildingCode }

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
  { id: 'ev-point', label: 'EV charge point', category: 'ev', code: 'EV', w: 0.3, d: 0.15, ht: 0.4 },
  { id: 'fire-panel', label: 'Fire alarm panel', category: 'fire', code: 'FAP', w: 0.45, d: 0.12, ht: 0.4 },
  { id: 'alarm', label: 'Smoke, heat or CO alarm', category: 'fire', code: 'AL', w: 0.12, d: 0.12, ht: 0.05 },
  { id: 'fire-extinguisher', label: 'Fire extinguisher', category: 'fire', code: 'FE', w: 0.2, d: 0.2, ht: 0.55 },
  { id: 'fire-blanket', label: 'Fire blanket', category: 'fire', code: 'FB', w: 0.2, d: 0.06, ht: 0.3 },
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

/** The letters in the middle of an asset's code: those that it has in the library, or those of its type, else of its category. `p`: the job, which may have the thing with it. */
export const typeCode = (a: Pick<Asset, 'kind' | 'category' | 'lib'> & { tag?: string }, p?: Pick<Project, 'lib'>): string => lettersOf(a, p) || (a.kind && ASSET_TYPE[a.kind]?.code) || CATEGORY_CODE[a.category] || 'EQ'

/** The letters that start again at 001 in every building: those of what the app lists itself. What is out of the library, and whatever plugs in, has one run of numbers for the whole job, and so keeps its number wherever it is taken. */
const BY_BUILDING = new Set([...ASSET_TYPES.map((t) => t.code), ...Object.values(CATEGORY_CODE)].filter((c) => c !== 'APP'))

/** A code in capitals, with a plain dash for each of those that a phone puts in by itself. */
const inCapitals = (tag: string): string => tag.trim().toUpperCase().replace(/[‐-―−]/g, '-')
/** A code in its parts, however many noughts it was typed with: the building, the letters, the number, and the run of numbers that it is one of. Nothing, for one that was made up by hand. */
export function codeParts(tag: string): { building: string; letters: string; n: number; run: string } | undefined {
  const m = /^([A-Z0-9]{1,8})-([A-Z]{1,4})-0*(\d{1,6})$/.exec(inCapitals(tag))
  return m ? { building: m[1], letters: m[2], n: Number(m[3]), run: BY_BUILDING.has(m[2]) ? `${m[1]}-${m[2]}` : m[2] } : undefined
}
/** The run of numbers that one is of, and how far along it is: one that somebody typed without its building as well, "OCH-7" or "och 007", where there is one run for the whole job. */
function inRun(tag: string): { run: string; n: number } | undefined {
  const c = codeParts(tag)
  if (c) return c
  const m = /^([A-Z]{1,4})[\s-]*0*(\d{1,6})$/.exec(inCapitals(tag))
  return m && !BY_BUILDING.has(m[1]) ? { run: m[1], n: Number(m[2]) } : undefined
}
/** What a number comes to, however it was written: two that come to the same are one number. */
const comesTo = (tag: string): string => ((c) => (c ? `${c.run} ${c.n}` : inCapitals(tag)))(inRun(tag))

/** The number of something as somebody typed it, to look for it by. */
export interface Typed {
  building?: string
  letters?: string
  n: number
}
/**
 * What was typed as a number, in any way that people write one: "OCH-003", "och3", "B1 och no. 3", "#3", or only "3". A dash may be any
 * of those that a phone puts in, and a letter O may stand for a nought. Without any dashes the letters of the building are in front of
 * those of the thing: "HHOCH003" of the building HH, which only the number itself can tell from a thing with five letters.
 */
export function numberTyped(q: string): Typed | undefined {
  const said = q
    .toLowerCase()
    .replace(/[\s.,:;/\\#_()'"‘’“”\-‐-―−]+/g, ' ')
    .replace(/\b[o\d]*\d[o\d]*\b/g, (x) => x.replace(/o/g, '0'))
    .replace(/\b(?:no|nr|number) ?(?=\d)/g, '')
    .trim()
  const m = /^(?:(b\d{1,3}) ?(?=[a-z]+ ?\d)|([a-z0-9]{1,8}) (?=[a-z]+ ?\d))?(?:([a-z]{1,8}) ?)?0*(\d{1,6})$/.exec(said)
  if (m) return { building: m[1] ?? m[2], letters: m[3], n: Number(m[4]) }
  const run = /^([a-z]+\d+[a-z]{1,4})0*(\d{1,6})$/.exec(said)
  return run ? { letters: run[1], n: Number(run[2]) } : undefined
}
/** How well the number of a thing is the one that was typed: 3 with its letters, 2 with letters that are nearly those ("ochr 3"), 1 where only a number was typed, and 0 if it is another. */
export function answersTo(tag: string, q: Typed): 0 | 1 | 2 | 3 {
  const code = tag.trim().toLowerCase()
  const m = /([a-z]*)[^a-z0-9]*0*(\d{1,6})$/.exec(code)
  if (!m || Number(m[2]) !== q.n) return 0
  // "b1" is B01
  const short = (x: string) => x.replace(/[^a-z0-9]+/g, '').replace(/([a-z])0+(?=\d)/g, '$1')
  if (q.building && short(q.building) !== short(code.slice(0, m.index))) return 0
  if (!q.letters) return 1
  if (q.letters === m[1] || (!q.building && m.index > 0 && short(q.letters) === short(code.slice(0, m.index) + m[1]))) return 3
  return m[1].length > 1 && q.letters.length > 1 && (q.letters.startsWith(m[1]) || m[1].startsWith(q.letters)) ? 2 : 0
}
const inFull = (building: string, letters: string, n: number): string => `${building}-${letters}-${String(n).padStart(3, '0')}`

/** The next free codes, one after another, for as many as are put in at once: every asset of the job is looked at once. A number is not given out again after the thing that had it has gone, since there may be a label with it on somewhere. */
export function numbersFor(p: Project, except?: ID): (buildingId: ID, letters: string) => string {
  const tops = new Map(Object.entries(p.numbered ?? {}).map(([run, n]) => [run, Number(n) || 0]))
  for (const a of p.assets) {
    const c = a.id === except ? undefined : inRun(a.tag)
    if (c && c.n > (tops.get(c.run) ?? 0)) tops.set(c.run, c.n)
  }
  return (buildingId, letters) => {
    const building = buildingCode(p, p.buildings.find((b) => b.id === buildingId))
    const run = BY_BUILDING.has(letters) ? `${building}-${letters}` : letters
    const n = (tops.get(run) ?? 0) + 1
    tops.set(run, n)
    return inFull(building, letters, n)
  }
}

/** The next free code for an asset of a type in a building: B01-LC-003. */
export const nextAssetCode = (p: Project, buildingId: ID, code: string, except?: ID): string => numbersFor(p, except)(buildingId, code)

/** The other one on the job that has this number already, if there is one: none is ever given twice. */
export function whoHas(p: Pick<Project, 'assets'>, tag: string, but?: ID): Asset | undefined {
  const want = comesTo(tag)
  return want ? p.assets.find((a) => a.id !== but && comesTo(a.tag) === want) : undefined
}

/** The code of something that is in another building now. Its number goes with it where there is one run of them for the whole job, and only the letters of the building change. One that was typed in by hand is left alone. */
export function codeWhereItIs(p: Project, a: Asset): void {
  if (!isAutoCode(a.tag)) return
  const c = codeParts(a.tag)
  const letters = typeCode(a, p)
  const same = c && c.run === c.letters && c.letters === letters ? inFull(buildingCode(p, p.buildings.find((b) => b.id === a.buildingId)), letters, c.n) : undefined
  a.tag = same && !whoHas(p, same, a.id) ? same : nextAssetCode(p, a.buildingId, letters, a.id)
}

/** Remember how far the numbers had got when what had the last of them is taken away. `was`: the assets as they were before the change. */
function keepNumbers(p: Project, was: readonly Asset[]) {
  const left = new Set(p.assets.map((a) => a.id))
  for (const a of was) {
    const c = left.has(a.id) ? undefined : inRun(a.tag)
    if (c && c.n > (Number(p.numbered?.[c.run]) || 0)) (p.numbered ??= {})[c.run] = c.n
  }
}

/** Whether a tag was made by `nextAssetCode` (or by the old A001 numbering), rather than typed in. */
export const isAutoCode = (tag: string): boolean => !tag || /^A\d{3,}$/.test(tag) || /^[A-Z0-9]{1,8}-[A-Z]{1,4}-\d{3,}$/.test(tag)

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
/** The same on this job: what stands out of doors on any, and on a site its panels, cabinets and plant too. */
const assetFor = (p: Project, kind: string): string | undefined => ASSET_FOR_POINT[kind] ?? (p.kind === 'site' ? pointKind(kind).asset : undefined)

/** What else is worth a record, once somebody asks for it: anything with a maker's plate, a service or a test of its own. */
const WORTH_IT: Record<string, string> = {
  ev: 'ev-point',
  boiler: 'boiler',
  'heat-pump': 'heat-pump',
  inverter: 'inverter',
  battery: 'inverter',
  motor: 'machine',
  smoke: 'alarm',
  heat: 'alarm',
  co: 'alarm',
  'emergency-light': 'emergency-pack',
  'exit-sign': 'emergency-pack',
}
const worthIt = (kind: string): string | undefined => ASSET_FOR_POINT[kind] ?? pointKind(kind).asset ?? WORTH_IT[kind]

/** What an item would be on the register as. A shower, a heater or a camera may go on it too, though they are never offered; a socket or a switch has no record. */
export const recordType = (p: Project, kind: string): string | undefined =>
  assetFor(p, kind) ?? worthIt(kind) ?? (['Equipment', 'Fire & safety'].includes(pointKind(kind).group) || kind === 'cctv' || kind === 'wap' ? 'other' : undefined)

/** Whether a record is there for as long as the thing it is of: what the app keeps on the register of its own accord. Any other may be taken off it and leave the item where it is. */
export const staysOn = (p: Project, a: Pick<Asset, 'pointId' | 'boardId'>): boolean => (a.boardId ? p.kind === 'site' : !!a.pointId && !!assetFor(p, p.points.find((x) => x.id === a.pointId)?.kind ?? ''))

/** Things there are several of close together: only a record right beside one is known to be of it. */
const ONE_OF_MANY = new Set(['alarm', 'emergency-pack', 'machine'])

/** A record of the same sort placed by hand beside something drawn, or fed by the same circuit: the two are one thing. */
function besideIt(p: Project, at: Pick<Point, 'levelId' | 'x' | 'y' | 'circuitId'>, typeId: string): Asset | undefined {
  if (typeId === 'other') return undefined
  const t = ASSET_TYPE[typeId]
  const words = (s: string): string[] => s.toLowerCase().match(/[a-z]{4,}/g) ?? []
  const many = ONE_OF_MANY.has(typeId)
  // one from before the types were listed is known by its name; that of a whole alarm system is not one of its alarms
  const alike = (a: Asset) => (a.kind ? ASSET_TYPE[a.kind]?.code === t.code : !many && a.category === t.category && words(a.name).some((w) => words(t.label).includes(w)))
  const far = (a: Asset) => Math.hypot(a.x - at.x, a.y - at.y)
  const near = (a: Asset) => (a.circuitId && a.circuitId !== at.circuitId ? false : far(a) <= (many ? 0.6 : 2) || (!many && !!a.circuitId))
  return p.assets.filter((a) => !isLinked(a) && a.levelId === at.levelId && alike(a) && near(a)).sort((a, b) => far(a) - far(b))[0]
}

/** Put something drawn on the register because somebody asked. A record of it that was placed beside it by hand becomes this one, with all it holds. */
export function putOnRegister(p: Project, of: { pointId: ID } | { boardId: ID }): Asset | undefined {
  const board = 'boardId' in of ? p.boards.find((x) => x.id === of.boardId) : undefined
  const pt = 'pointId' in of ? p.points.find((x) => x.id === of.pointId) : undefined
  const it = pt ?? board
  const typeId = board ? (board.kind === 'feeder-pillar' ? 'feeder-pillar' : 'distribution-board') : pt && recordType(p, pt.kind)
  if (!it || !typeId || p.assets.some((a) => (pt ? a.pointId === pt.id : a.boardId === it.id))) return undefined
  const there = besideIt(p, it as Point, typeId)
  if (there) {
    if (pt) there.pointId = pt.id
    else there.boardId = it.id
    there.kind ??= typeId
    syncPointAssets(p)
    return there
  }
  if (board) return registerBoard(p, board)
  const { buildingId, levelId, x, y, h, angle } = pt!
  // the supply to a boiler is there for the boiler
  const name = pt!.label.trim() || kindName(pt!.kind).replace(/ supply$/i, '')
  return addAssetOfType(p, { buildingId, levelId, x, y, h, angle }, typeId, { pointId: pt!.id, circuitId: pt!.circuitId, name })
}

/** What an asset put down here by hand would be the record of: the boiler that is drawn on the very spot, or the board. */
export function drawnThere(p: Project, typeId: string, at: Pick<Placed, 'levelId' | 'x' | 'y'>): { pointId: ID } | { boardId: ID } | undefined {
  const code = typeId === 'other' ? undefined : ASSET_TYPE[typeId]?.code
  if (!code) return undefined
  const on = new Set(p.assets.flatMap((a) => a.pointId ?? a.boardId ?? []))
  const far = (x: Point | Board) => Math.hypot(x.x - at.x, x.y - at.y)
  const is = (x: Point | Board, type?: string) => !!type && ASSET_TYPE[type]?.code === code && x.levelId === at.levelId && !on.has(x.id) && far(x) <= 0.6
  const pt = p.points.filter((x) => is(x, recordType(p, x.kind))).sort((a, b) => far(a) - far(b))[0]
  if (pt) return { pointId: pt.id }
  const board = p.boards.find((x) => is(x, x.kind === 'feeder-pillar' ? 'feeder-pillar' : 'distribution-board'))
  return board && { boardId: board.id }
}

/** What is drawn, worth a record and not on the register, sort by sort: the fewest of a sort first, since those are the ones with the most to say. */
export function notOnRegister(p: Project): { kind: string; ids: ID[] }[] {
  const on = new Set(p.assets.map((a) => a.pointId))
  const by = new Map<string, ID[]>()
  for (const pt of p.points) {
    const typeId = worthIt(pt.kind)
    if (!typeId || on.has(pt.id) || besideIt(p, pt, typeId)) continue
    const ids = by.get(pt.kind)
    if (ids) ids.push(pt.id)
    else by.set(pt.kind, [pt.id])
  }
  return [...by].map(([kind, ids]) => ({ kind, ids })).sort((a, b) => a.ids.length - b.ids.length)
}

/** An item has been changed for something else: its record is of that now, by the name and the code the app gives it, unless those were typed in. */
export function retypeRecord(p: Project, pt: Point, was: string) {
  const a = p.assets.find((x) => x.pointId === pt.id)
  const [from, to] = [recordType(p, was), recordType(p, pt.kind)]
  // an oven out of the library that was wired in has gone, whatever is there now
  const own = !!a?.lib && !pt.lib
  if (!a || (!own && (a.kind !== from || from === to))) return
  const tag = isAutoCode(a.tag) ? a.tag : undefined
  if (!to && !a.make && !a.model && !a.serial && !a.installed && !a.lastService && !a.nextDue && !a.notes && !a.pat.length) {
    // now a thing that nobody keeps a record of, and there is nothing in the one it had
    p.assets = p.assets.filter((x) => x.id !== a.id)
    if (tag && pt.label === tag) pt.label = ''
    return
  }
  const t = ASSET_TYPE[to ?? 'other']
  if ([from && ASSET_TYPE[from]?.label, pointKind(was).label, kindName(was), libOf(p, a.lib)?.name].includes(a.name)) a.name = t.id === 'other' ? kindName(pt.kind) : t.label
  if (own) for (const k of ['lib', 'plain', 'tints', 'elec'] as const) delete a[k]
  a.kind = t.id
  a.category = t.category
  if (!tag) return
  a.tag = nextAssetCode(p, a.buildingId, t.code, a.id)
  if (pt.label === tag) pt.label = a.tag
}

/** A wired item that is also an asset gets its record on the register, numbered for its building. */
export function registerPoint(p: Project, pt: Point): Asset | undefined {
  const typeId = assetFor(p, pt.kind)
  if (!typeId || p.assets.some((a) => a.pointId === pt.id)) return undefined
  const { buildingId, levelId, x, y, h, angle } = pt
  const a = addAssetOfType(p, { buildingId, levelId, x, y, h, angle }, typeId, { pointId: pt.id, circuitId: pt.circuitId, ...(ASSET_FOR_POINT[pt.kind] ? {} : { name: pointKind(pt.kind).label }) })
  if (!pt.label) pt.label = a.tag
  return a
}

/** On a site, every board and feeder pillar is on the register too. */
export function registerBoard(p: Project, b: Board): Asset | undefined {
  if (p.assets.some((a) => a.boardId === b.id)) return undefined
  const { buildingId, levelId, x, y, h, angle } = b
  return addAssetOfType(p, { buildingId, levelId, x, y, h, angle }, b.kind === 'feeder-pillar' ? 'feeder-pillar' : 'distribution-board', { boardId: b.id, name: b.name, make: b.make })
}

/**
 * Who made a board is written on its panel and on its record. The two are one: whichever has just been changed is right,
 * and one that is blank takes what the other says. Where they were different before, each stays as it was written.
 */
function sameMaker(b: Board, a: Asset, before?: Project) {
  if (a.make === b.make) return
  const was = [before?.boards.find((x) => x.id === b.id)?.make, before?.assets.find((x) => x.id === a.id)?.make]
  if (was[0] !== undefined && was[0] === was[1]) {
    if (b.make !== was[0]) a.make = b.make
    else b.make = a.make
  } else if (!a.make) a.make = b.make
  else if (!b.make) b.make = a.make
}

/** Whether an asset is the record of something wired — a point or a board — and so is drawn and moved as that thing. */
export const isLinked = (a: Pick<Asset, 'pointId' | 'boardId'>): boolean => !!(a.pointId || a.boardId)

/** Whether it is furniture and the like, or equipment, that it is put out of sight with. A television goes with the stand that it is on, though it is tested and the stand is not. */
export const withFurniture = (a: Pick<Asset, 'lib' | 'plain'>): boolean => !!(a.lib || a.plain)
/** Whether something on the register, or furniture, is on show as things are set. A pillar is part of the building, and is there whatever is put out of sight. One that is the record of a column or a board is drawn as that, and never here. */
export const showsAsset = (a: Asset, on: { assets: boolean; furniture: boolean }): boolean => !isLinked(a) && (!!fabricOf(a) || (withFurniture(a) ? on.furniture : on.assets))

/** Keep each such record in step with what it is the record of: same place, same circuit, same name; gone when that has gone. */
export function syncPointAssets(p: Project) {
  if (!p.assets.some(isLinked)) return
  const pts = new Map(p.points.map((pt) => [pt.id, pt]))
  const bds = new Map(p.boards.map((b) => [b.id, b]))
  const before = isDraft(p) ? original(p) : undefined
  if (p.assets.some((a) => (a.pointId && !pts.has(a.pointId)) || (a.boardId && !bds.has(a.boardId)))) p.assets = p.assets.filter((a) => (!a.pointId || pts.has(a.pointId)) && (!a.boardId || bds.has(a.boardId)))
  for (const a of p.assets) {
    const it = a.pointId ? pts.get(a.pointId) : a.boardId ? bds.get(a.boardId) : undefined
    if (!it) continue
    if (a.buildingId !== it.buildingId) {
      // moved to another building: it takes that building's code, unless its code was typed in by hand
      a.buildingId = it.buildingId
      const was = a.tag
      codeWhereItIs(p, a)
      if (a.pointId && was !== a.tag && 'label' in it && it.label === was) it.label = a.tag
    }
    if (a.levelId !== it.levelId || a.x !== it.x || a.y !== it.y) {
      a.levelId = it.levelId
      a.x = it.x
      a.y = it.y
    }
    if (a.pointId) {
      const cid = (it as Point).circuitId
      if (a.circuitId !== cid) a.circuitId = cid
    } else {
      if (a.name !== (it as Board).name) a.name = (it as Board).name
      sameMaker(it as Board, a, before)
    }
  }
}

/**
 * Those with no code of their own: none at all, one of the old sort, or one that another before it in the list has too, as older copies of the
 * app allowed. Each building once had numbers of its own for everything, so there can be a first appliance in each of two of them: with the
 * building in front those are two codes, and they are on labels.
 */
export function uncoded(p: Pick<Project, 'assets'>): Asset[] {
  const had = new Set<string>()
  return p.assets.filter((a) => {
    if (!isAutoCode(a.tag)) return false
    const c = codeParts(a.tag)
    const code = c && inFull(c.building, c.letters, c.n)
    const own = !!code && !had.has(code)
    if (code) had.add(code)
    return !own
  })
}

/**
 * Give every asset a code for the building it is in. With `all`, codes that
 * were made by the app are made again (after a building's code has been
 * changed, say); codes typed in by hand are always left alone, and so are the
 * numbers of a run that goes through the whole job, which are for good.
 */
export function codeAssets(p: Project, all = false): number {
  const had = new Set(all ? p.assets.filter((a) => !isAutoCode(a.tag)).map((a) => comesTo(a.tag)) : [])
  // the letters are had before the code is taken off: they may be known by nothing else
  const todo = (all ? p.assets.filter((a) => isAutoCode(a.tag)) : uncoded(p)).map((a) => {
    const [letters, c] = [typeCode(a, p), codeParts(a.tag)]
    const keeps = all && c && c.run === c.letters && c.letters === letters && !had.has(comesTo(a.tag))
    if (keeps) had.add(comesTo(a.tag))
    return { a, letters, code: keeps ? inFull(buildingCode(p, p.buildings.find((b) => b.id === a.buildingId)), letters, c.n) : '' }
  })
  for (const { a, code } of todo) a.tag = code
  if (all) for (const run of Object.keys(p.numbered ?? {})) if (run.includes('-')) delete p.numbered![run]
  const next = numbersFor(p)
  const pts = todo.some((x) => x.a.pointId) ? new Map(p.points.map((x) => [x.id, x])) : undefined
  for (const { a, letters } of todo) {
    a.tag ||= next(a.buildingId, letters)
    const pt = a.pointId ? pts?.get(a.pointId) : undefined
    if (pt && (!pt.label || isAutoCode(pt.label))) pt.label = a.tag
  }
  return todo.length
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

/** What a cable out of doors crosses that somebody drives or walks along. */
export type Crossed = Pick<Road, 'id' | 'name' | 'kind'>
/** The roads a straight run across the site passes over or under, with those that were given a height and are a piece of the ground now. */
export function roadsCrossed(p: Project, a: Vec2, b: Vec2): Crossed[] {
  const roads = p.roads ?? []
  const raised = (p.ground ?? []).filter((g) => g.road && g.pts.length >= 3)
  if (!roads.length && !raised.length) return []
  const L = Math.hypot(b.x - a.x, b.y - a.y)
  const n = Math.max(1, Math.ceil(L / 0.25))
  const hit = new Set<Road>()
  const over = new Set<Ground>()
  for (let k = 0; k <= n; k++) {
    const q = v(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)
    for (const r of roads) if (!hit.has(r) && onRoad(r, q)) hit.add(r)
    for (const g of raised) if (!over.has(g) && pointInPoly(q, g.pts)) over.add(g)
  }
  return [...hit, ...[...over].map((g) => ({ id: g.id, name: g.name, kind: g.road! }))]
}

// ───────────────────────── What is where ─────────────────────────

/** Move an item on the site grounds to a place given in site coordinates. */
export function groundsPlace(p: Project, site: Vec2, h = 0): Placed {
  const g = ensureGrounds(p)
  const q = fromSite(g, site)
  return { buildingId: g.id, levelId: g.levels[0].id, x: q.x, y: q.y, h, angle: 0 }
}

/** After any change: every column, post and pillar that is wired has its record, in the right place. */
export function keepRegister(p: Project) {
  let linked: Set<ID> | undefined
  for (const pt of p.points) {
    if (!assetFor(p, pt.kind)) continue
    linked ??= new Set(p.assets.filter((a) => a.pointId).map((a) => a.pointId!))
    if (!linked.has(pt.id)) registerPoint(p, pt)
  }
  if (p.kind === 'site' && p.boards.length) {
    const have = new Set(p.assets.filter((a) => a.boardId).map((a) => a.boardId!))
    for (const b of p.boards) if (!have.has(b.id)) registerBoard(p, b)
  }
  syncPointAssets(p)
  // a list with something taken out of it is a new list, or a shorter one: any other change has no number to remember
  const was = isDraft(p) ? original(p)?.assets : undefined
  if (was?.length && (p.assets.length < was.length || !isDraft(p.assets))) keepNumbers(p, was)
}
