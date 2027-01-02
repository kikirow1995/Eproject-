import { beforeAll, describe, expect, it } from 'vitest'
import { roofForm } from '../geom/roof'
import { loadShelf } from '../model/library'
import { addBoard, addCircuit, addPoint, newProject } from '../model/ops'
import type { Asset, Board, Building, Cable, Circuit, CircuitTest, Ground, Level, Note, Observation, Opening, PointTest, Point, Project, Road, RoofWindow, Room, Stair, Supply, Wall } from '../model/types'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { boxesOf, panelOf, type PanelOf } from './panel'
import { readPlan } from './plan'
import { refsOf, type RefKind } from './refs'

beforeAll(() => loadShelf())

/**
 * Every field of every thing that a build is made of: the box of its panel that fills it in, or after a dash why the AI has no need of one.
 * With a new field in types.ts this does not compile until one of the two is said of it here, so that nothing is added to the app again
 * that they can change by hand and the AI cannot.
 */
type Every<T> = Record<keyof Required<T>, string>
const PLACE = '- move puts it somewhere else'
const OWN = '- what it is known by'
const COVERED = {
  building: {
    id: OWN, name: 'name', origin: PLACE, rotation: 'turn', levels: '- its floors have references of their own', roof: 'roof', roofParts: 'roofs', roofEach: '- a box of each floor: roof_each', noAttic: 'attic', noAtticOver: '- a box of each floor: attic',
    finish: 'walls', clad: 'walls', code: 'code', grounds: '- the app keeps it for what is out of doors', notes: 'notes',
  } satisfies Every<Building>,
  floor: {
    id: OWN, name: 'name', elevation: 'level', height: 'height', rooms: '- each has a reference', openings: '- each has a reference', walls: '- each has a reference', stairs: '- each has a reference', underlay: '- a picture that they trace over: only they have it',
    floor: 'floor', joists: 'joists', ceilingJoists: 'ceiling_joists', attic: 'attic', roofWindows: 'roof_windows', facings: 'outside_walls',
  } satisfies Every<Level>,
  room: {
    id: OWN, name: 'name', type: 'type', poly: 'box', open: 'open', source: 'open', named: '- follows from name', tint: 'tint', unwalled: '- the app keeps it', joists: 'joists', floor: 'floor', walls: 'walls', ceiling: 'ceiling', make: 'conservatory', roof: 'roof',
    had: '- what it was before it was glass', stand: 'look_from', built: '- only says what it was put up as', notes: 'notes',
  } satisfies Every<Room>,
  wall: { id: OWN, a: 'line', b: 'line', thickness: 'thickness', make: 'glass', clad: 'outside' } satisfies Every<Wall>,
  opening: {
    id: OWN, kind: 'kind', x: PLACE, y: PLACE, angle: '- as the wall that it is in', width: 'width', height: 'height', sill: 'sill', hinge: 'hung_other_side', swing: 'opens_other_way', style: 'style', open: 'open', panels: 'panels', colour: 'colour', out: 'out', bars: 'bars', frosted: 'frosted', lib: 'part', arch: 'arch',
  } satisfies Every<Opening>,
  stairs: { id: OWN, name: 'name', x: PLACE, y: PLACE, angle: '- move: towards', width: 'width', going: 'going', turns: 'turns', steps: 'steps', cut: 'opening', noBanister: 'banister', noGuard: 'guard', notes: 'notes' } satisfies Every<Stair>,
  roofwindow: { id: OWN, kind: 'kind', x: PLACE, y: PLACE, width: 'width', height: 'height', roof: 'roof' } satisfies Every<RoofWindow>,
  item: {
    id: OWN, kind: 'kind', label: 'label', lib: '- what it looks like goes by its kind', circuitId: '- wire', kw: 'kw', amps: 'amps', notes: 'notes', test: 'readings', joins: 'joins',
    buildingId: PLACE, levelId: PLACE, x: PLACE, y: PLACE, h: PLACE, angle: 'faces', fixed: '- move: on', proud: '- follows from what it is fixed to',
  } satisfies Every<Point>,
  board: {
    id: OWN, name: 'name', kind: 'kind', phases: 'phases', ways: 'ways', mainType: 'main_type', mainRating: 'main', mainBs: 'main_bs', mainIdn: 'main_rcd_ma', mainRcdType: 'main_rcd_type', mainDelay: 'main_rcd_delay', fedBy: 'fed_by', zdb: 'zdb', ipf: 'ipf', spd: 'spd', spdType: 'spd_type', spdOk: 'spd_ok', mainPoles: 'main_poles',
    mainFuse: 'main_fuse', phaseSeq: 'phase_sequence', polarity: 'polarity', said: '- follows from main and the rest', make: 'make', notes: 'notes', buildingId: PLACE, levelId: PLACE, x: PLACE, y: PLACE, h: PLACE, angle: PLACE, fixed: '- move: on', proud: '- follows from what it is fixed to',
  } satisfies Every<Board>,
  circuit: {
    id: OWN, boardId: 'board', way: 'way', phase: 'phase', name: 'name', kind: 'kind', color: 'colour', ocpd: 'device', rcd: 'rcd', rcdType: 'rcd_type', rcdIdn: 'rcd_ma', afdd: 'afdd', cable: 'cable', csa: 'csa', cpc: 'cpc', method: 'method', ib: 'ib', loadManaged: 'load_managed', cookerSocket: 'cooker_socket', ambient: 'ambient',
    groundTemp: 'ground_temp', grouped: 'grouped', insulationMm: 'insulation_mm', lengthOverride: 'length', spurLength: 'spur_length', route: 'route', lightWiring: 'light_wiring', cut: 'wire_again', maxVd: 'max_volt_drop', test: 'readings', notes: 'notes',
  } satisfies Every<Circuit>,
  cable: {
    id: OWN, circuitId: 'circuit', a: '- draw another and delete this one', b: '- draw another and delete this one', route: 'route', via: 'corners', manual: 'corners', legs: 'corners', outside: 'outdoors', outsideAt: 'outdoors_at', lengthOverride: 'length', role: '- follows from uses', group: '- follows from works', drawn: '- follows from being changed',
    roleSet: '- follows from uses', spec: 'type', uses: 'uses', measured: 'readings', test: 'readings',
  } satisfies Every<Cable>,
  asset: {
    id: OWN, name: 'name', lib: 'type', plain: '- follows from type', tints: 'colours', faced: '- finish, for a part of the building', frame: '- frame, for a section of wall', elec: 'plate', tag: 'number', category: 'category', make: 'make', model: 'model', serial: 'serial', installed: 'installed', lastService: 'last_service', nextDue: 'next_due', condition: 'condition',
    circuitId: 'supplied_by', kind: 'type', front: '- follows from move', pointId: '- the record of an item', boardId: '- the record of a board', notes: 'notes', w: 'size', d: 'size', ht: 'size', pat: '- a test that was done is written down by whoever did it', missed: '- the same',
    buildingId: PLACE, levelId: PLACE, x: PLACE, y: PLACE, h: PLACE, angle: PLACE, fixed: '- move: on', proud: '- follows from what it is fixed to',
  } satisfies Every<Asset>,
  supply: {
    earthing: 'earthing', phases: 'phases', u0: 'volts', frequency: 'hertz', ze: 'ze', pfc: 'ipf', fuseBs: 'fuse_bs', fuseType: 'fuse_type', fuseRating: 'main_fuse', tailsCsa: 'tails', earthCsa: 'earthing_conductor', bondCsa: 'bonding_conductor', bondWater: 'bonded_water', bondGas: 'bonded_gas', bondOil: 'bonded_oil', bondSteel: 'bonded_steel',
    bondOther: 'bonded_other', electrodeType: 'electrode', electrodeRa: 'electrode_ra', dno: 'distributor', mpan: 'mpan', polarityConfirmed: 'polarity', said: '- follows from the rest', how: 'found_by', electrodeWhere: 'electrode_where', earthChecked: 'earthing_checked', bondChecked: 'bonding_checked',
  } satisfies Every<Supply>,
  ground: { id: OWN, name: 'name', kind: 'kind', pts: 'corners', level: 'level', to: 'slope_to', dir: 'towards', look: 'finish', road: '- what it was put in as', notes: 'notes' } satisfies Every<Ground>,
  road: { id: OWN, name: 'name', code: 'code', kind: 'kind', pts: 'corners', width: 'width', look: 'finish', notes: 'notes' } satisfies Every<Road>,
  note: { id: OWN, text: 'text', kind: 'kind', who: 'who', done: 'done', doneAt: '- the day it is done', on: '- given when it is made', at: '- given when it is made', client: '- what a customer sees is theirs to say', due: 'due', by: '- who wrote it', from: '- where it came from', created: '- the day', updated: '- the day', place: '- follows from on' } satisfies Every<Note>,
  observation: {
    id: OWN, code: 'code', text: 'text', where: 'where', buildingId: '- given when it is made', levelId: '- given when it is made', x: '- given when it is made', y: '- given when it is made', h: '- given when it is made', on: '- given when it is made', circuitId: '- follows from on', created: '- the day', resolved: 'done', from: '- where it came from',
    item: '- chosen on the report itself',
  } satisfies Every<Observation>,
} satisfies Partial<Record<PanelOf, Record<string, string>>>

describe('every box in the app', () => {
  it.each(Object.entries(COVERED))('of a %s can be filled in by the AI, or there is a reason why not', (t, fields) => {
    const boxes = boxesOf(t as PanelOf)
    for (const [field, by] of Object.entries(fields)) if (!by.startsWith('- ')) expect([field, boxes.includes(by)]).toEqual([field, true])
    expect(new Set(boxes).size).toBe(boxes.length)
  })
  it('has the readings of a point and a circuit among them', () => {
    const point = { r1r2: 1, zs: 1, ringLN: 1, ringLE: 1, polarity: 1, note: 1, marks: 1, expected: 1 } satisfies Record<keyof Required<PointTest>, 1>
    const circuit = { r1: 1, rn: 1, r2: 1, r1r2: 1, r2only: 1, irLL: 1, irLE: 1, irVolts: 1, polarity: 1, zs: 1, rcdMs: 1, rcdButton: 1, afddButton: 1, remarks: 1, date: 1, marks: 1, zsCalc: 1, rrCalc: 1, expected: 1 } satisfies Record<keyof Required<CircuitTest>, 1>
    expect(Object.keys({ ...point, ...circuit }).length).toBeGreaterThan(18)
  })
})

/** A house of two floors with a wing at the side of it, a board, a ring and some lights. */
function house() {
  const p: Project = newProject('Panels')
  const { plan } = readPlan({
    buildings: [{ name: 'House', floors: [
      { name: 'Ground floor', rooms: [{ name: 'Lounge', box: [0, 0, 6, 5] }, { name: 'Wing', box: [6, 1, 3, 3] }], stairs: [{ room: 'Lounge' }], inside_walls: [] },
      { name: 'First floor', rooms: [{ name: 'Bedroom', box: [0, 0, 6, 5] }] },
    ], roof: { kind: 'gable', pitch: 40 } }],
    outside: [{ kind: 'parking', name: 'Drive', box: [0, 8, 5, 6] }],
    wiring: 'items',
  })
  buildPlan(p, plan)
  const b = p.buildings.find((x) => !x.grounds)!
  const at = { buildingId: b.id, levelId: b.levels[0].id, h: 1, angle: 0 }
  const bd = addBoard(p, { ...at, x: 1, y: 0.1, h: 1.6 }, { name: 'Main' })
  const c = addCircuit(p, bd.id, 'radial', { name: 'Sockets' })
  const [s1, s2] = [2, 4].map((x) => addPoint(p, 'socket2', { ...at, x, y: 0.05, h: 0.45 }, c.id).id)
  return { p, b, l: b.levels[0], bd: () => p.boards[0], c: () => p.circuits.find((x) => x.id === c.id)!, s1, s2 }
}
const of = (p: Project, t: RefKind, id: string) => refsOf(p)(t, id)
const set = (p: Project, t: RefKind, id: string, to: unknown, more: object = {}) => applyChanges(p, [{ id: of(p, t, id), set: to, ...more }])
/** All of it went in, and something was said of it. */
const good = (got: { done: string[]; wrong: string[] }) => {
  expect(got.wrong).toEqual([])
  expect(got.done).toHaveLength(1)
  return got.done[0]
}

describe('a panel', () => {
  it('lists what is in each box and what can be, for every kind of thing there is', () => {
    const { p, b, l, bd, c, s1 } = house()
    const say = (t: RefKind, id: string) => panelOf(p, { t, id })!
    expect(say('building', b.id)).toMatch(/roofs: \[.*"over":"Wing"/)
    expect(say('floor', l.id)).toMatch(/level: 0 \(metres its floor is above the ground, minus for below\)/)
    expect(say('room', l.rooms[0].id)).toContain('width: 6')
    expect(say('stairs', l.stairs[0].id)).toContain('banister: true')
    expect(say('item', s1)).toContain('faces: 0')
    expect(say('board', bd().id)).toContain('kind: consumer-unit')
    expect(say('circuit', c().id)).toMatch(/draw: \["k:.... b:.... to i:....",/)
    expect(say('cable', p.cables[0].id)).toMatch(/uses: \["L","N"/)
    expect(say('road', p.roads![0].id)).toContain('level: 0')
    expect(panelOf(p, 'supply')).toContain('earthing')
    expect(panelOf(p, 'build')).toContain('slack')
    expect(panelOf(p, { t: 'room', id: 'nothing' })).toBeUndefined()
  })
  it('says where to look when a box was not understood', () => {
    const { p, c } = house()
    expect(set(p, 'circuit', c().id, { wobble: 3 }).wrong.join()).toMatch(/wobble.*read_build \{ part: "panel", id: "c:/)
  })
})

describe('what could only be done by hand before', () => {
  it('a building: its code, notes, the roof over each part, an attic, and another the same', () => {
    const { p, b } = house()
    good(set(p, 'building', b.id, { code: 'HQ', notes: 'Listed', roofs: [{ over: 'Wing', kind: 'hip', pitch: 30 }], attic: true }))
    expect(b).toMatchObject({ code: 'HQ', notes: 'Listed' })
    expect(roofForm(b)!.parts.find((x) => x.name === 'Wing')!.roof).toMatchObject({ kind: 'hip', pitch: 30 })
    expect(b.roof).toMatchObject({ kind: 'gable', pitch: 40 })
    const attic = b.levels.find((x) => x.attic)!
    expect(attic).toBeDefined()
    const said = good(set(p, 'floor', attic.id, { roof_windows: [{ kind: 'dormer', at: [3, 1.5], roof: 'gable' }, { kind: 'window', at: [3, 4] }] }))
    expect(said).toMatch(/a dormer v:.*a roof window v:/)
    expect(attic.roofWindows).toHaveLength(2)
    const [d, w] = attic.roofWindows!
    expect(d.roof).toBe('gable')
    good(set(p, 'roofwindow', w.id, { width: 0.9 }))
    expect(w.width).toBe(0.9)
    good(applyChanges(p, [{ id: of(p, 'roofwindow', w.id), delete: true }]))
    expect(attic.roofWindows).toHaveLength(1)
    expect(good(set(p, 'building', b.id, { copy: { name: 'Next door', mirror: true } }))).toMatch(/the new one is Next door h:/)
    expect(p.buildings.filter((x) => !x.grounds)).toHaveLength(2)
    expect(set(p, 'building', b.id, { roofs: [{ over: 'Nowhere', kind: 'flat' }] }).wrong.join()).toContain('there is no roof over "Nowhere"')
  })
  it('a floor: how high it is, what it is made of and which way its joists go', () => {
    const { p, l } = house()
    good(set(p, 'floor', l.id, { level: -0.3, floor: 'timber', joists: 'down', ceiling_joists: 'across' }))
    expect(l).toMatchObject({ elevation: -0.3, floor: 'timber', joists: 'y', ceilingJoists: 'x' })
  })
  it('a room: its size, whether it has walls, its joists, a roof of its own, where it is looked at from, another the same', () => {
    const { p, l } = house()
    const wing = l.rooms[1]
    good(set(p, 'room', wing.id, { width: 4, joists: 'across', roof: { kind: 'flat' }, look_from: { at: [7, 2], towards: 'right' } }))
    expect(Math.max(...wing.poly.map((q) => q.x)) - Math.min(...wing.poly.map((q) => q.x))).toBeCloseTo(4)
    expect(wing).toMatchObject({ joists: 'x', roof: { kind: 'flat' }, stand: { turn: 0 } })
    good(set(p, 'room', wing.id, { look_from: 'doorway', roof: 'none', open: true }))
    expect(wing.stand).toBeUndefined()
    expect(wing.roof).toBeUndefined()
    expect(wing.source).toBe('zone')
    expect(good(set(p, 'room', l.rooms[0].id, { copy: true }))).toMatch(/copied: the new one is Lounge/)
    expect(l.rooms).toHaveLength(3)
  })
  it('stairs: their turns, the hole over them, rails, and turning them about', () => {
    const { p, l } = house()
    const s = l.stairs[0]
    const was = s.angle
    good(set(p, 'stairs', s.id, { name: 'Main stairs', turns: [{ after: 4, dir: 'right', steps: 3 }], opening: 'all', banister: false, guard: false, do: 'rotate' }))
    expect(s).toMatchObject({ name: 'Main stairs', turns: [{ after: 4, dir: 'right', steps: 3 }], cut: 'all', noBanister: true, noGuard: true })
    expect(s.angle).not.toBe(was)
  })
  it('a wall: where it goes, how thick it is and whether it is glass', () => {
    const { p, l } = house()
    l.walls.push({ id: 'wall0001', a: { x: 12, y: 0 }, b: { x: 12, y: 3 } })
    const w = () => l.walls.find((x) => x.id === 'wall0001')!
    good(set(p, 'wall', w().id, { length: 4, thickness: 0.2, glass: { low_wall: 0.6 } }))
    expect(w()).toMatchObject({ b: { x: 12, y: 4 }, thickness: 0.2, make: { glass: true, dwarf: 0.6 } })
    good(applyChanges(p, [{ id: of(p, 'wall', w().id), move: { at: [14, 2] } }]))
    expect(w()).toMatchObject({ a: { x: 14, y: 0 }, b: { x: 14, y: 4 } })
    good(set(p, 'wall', w().id, { line: [[14, 0], [18, 0]], glass: false }))
    expect(w().b).toEqual({ x: 18, y: 0 })
    expect(w().make).toBeUndefined()
  })
  it('an item: the way it faces, what was read there and how it is joined', () => {
    const { p, s1 } = house()
    const x = () => p.points.find((q) => q.id === s1)!
    good(set(p, 'item', s1, { faces: 'left', readings: { zs: 0.42, r1r2: 'LIM', polarity: true }, joins: { N: 'lever' } }))
    expect(x().angle).toBeCloseTo(Math.PI)
    expect(x().test).toMatchObject({ zs: 0.42, marks: { r1r2: 'LIM' }, polarity: true })
    expect(x().joins).toEqual({ N: { type: 'lever' } })
  })
  it('a board and the supply, down to what is stamped on them', () => {
    const { p, bd } = house()
    good(set(p, 'board', bd().id, { kind: 'distribution-board', main_poles: 2, main_bs: 'BS EN 61008', main_type: 'rcd', main_rcd_type: 'A', main_rcd_delay: 40, spd: true, spd_type: 'T1+2', polarity: true }))
    expect(bd()).toMatchObject({ kind: 'distribution-board', mainPoles: 2, mainBs: 'BS EN 61008', mainType: 'rcd', mainRcdType: 'A', mainDelay: 40, spdType: 'T1+2', polarity: true, said: true })
    const got = applyChanges(p, [{ id: 'supply', set: { bonded_gas: true, mpan: '1200', found_by: 'measurement', electrode: 'Rod', electrode_ra: 80, ze: 0.2, polarity: true } }, { id: 'build', set: { slack: 12 } }])
    expect(got.wrong).toEqual([])
    expect(p.supply).toMatchObject({ bondGas: true, mpan: '1200', how: 'Measurement', electrodeType: 'Rod', electrodeRa: 80, ze: 0.2, polarityConfirmed: true })
    expect(p.slackPct).toBe(12)
  })
  it('a circuit: what it is, its phase and route, its limits, and N/A or a limitation for a reading', () => {
    const { p, c } = house()
    good(set(p, 'circuit', c().id, { kind: 'cooker', cooker_socket: true, phase: 'L2', route: 'floor', max_volt_drop: 3, ground_temp: 15, readings: { zs: 'N/A', ir_le: 200, afdd_button: true, date: '2027-01-02' } }))
    expect(c()).toMatchObject({ kind: 'cooker', cookerSocket: true, phase: 'L2', route: 'floor', maxVd: 3, groundTemp: 15, test: { marks: { zs: 'N/A' }, irLE: 200, afddButton: true, date: '2027-01-02' } })
  })
  it('a cable: drawn, routed, made another sort, and taken out', () => {
    const { p, bd, c, s1, s2 } = house()
    const end = (id: string) => p.cables.some((k) => k.circuitId === c().id && [k.a.id, k.b.id].includes(id))
    for (const k of [...p.cables]) good(applyChanges(p, [{ id: of(p, 'cable', k.id), delete: true }]))
    expect(p.cables).toHaveLength(0)
    expect(good(set(p, 'circuit', c().id, { draw: [[of(p, 'board', bd().id), of(p, 'item', s1)], [of(p, 'item', s1), of(p, 'item', s2)]] }))).toMatch(/cable k:.* drawn, cable k:.* drawn/)
    expect([end(s1), end(s2)]).toEqual([true, true])
    const k = () => p.cables[1]
    good(set(p, 'cable', k().id, { type: 'swa90', csa: 6, corners: [{ at: [2, 2], in: 'floor' }, [4, 2]], outdoors: 'buried', outdoors_at: 0.6, length: 12, readings: { r1: 0.1 } }))
    expect(k()).toMatchObject({ spec: { type: 'swa90', csa: 6 }, manual: true, via: [{ x: 2, y: 2 }, { x: 4, y: 2 }], outside: 'buried', outsideAt: 0.6, lengthOverride: 12, test: { r1: 0.1 }, drawn: true })
    expect(k().legs).toMatchObject([{ in: 'floor' }, null, null])
    good(set(p, 'cable', k().id, { as_circuit: true, corners: [], route: 'ceiling' }))
    expect(k().spec).toBeUndefined()
    expect(k()).toMatchObject({ manual: false, route: 'ceiling' })
  })
  it('equipment: what it is on and what its plate says', () => {
    const { p, b, l, c } = house()
    buildPlan(p, readPlan({ buildings: [{ name: b.name, floors: [{ name: l.name, assets: [{ type: 'boiler', room: 'Lounge', wall: 'left' }] }] }] }).plan)
    const a = p.assets.find((x) => x.kind === 'boiler')!
    good(set(p, 'asset', a.id, { supplied_by: 'Sockets', plate: { class: 'I', fuse: 3, watts: 150 }, category: 'hvac' }))
    expect(a).toMatchObject({ circuitId: c().id, category: 'hvac', elec: { cls: 'I', fuse: 3, watts: 150, read: { cls: true, fuse: true, watts: true } } })
  })
})
