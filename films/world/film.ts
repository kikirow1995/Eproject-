// The buildings of the films, made with the app's own tools: a house on its street, a housing site, and an office.
// None of them is real. In the films' copy of the app these take the place of its two examples.
import { calcAll } from '../elec/calc'
import { rectPoly, v } from '../geom/geom'
import { defaultRoof } from '../geom/roof'
import { addGrid, placeAuto } from './auto'
import { copyBuilding } from './copying'
import { addGround } from './ground'
import { addBoard, addBuilding, addCircuit, addLevel, addOpening, addPoint, addRoom, addStair, connect, newProject } from './ops'
import { logDay, startProgress } from './progress'
import { addAssetOfType, addRoad, ensureGrounds, groundsPlace, keepRegister, putOnRegister } from './site'
import { say, SUPPLY_BOXES } from './supply'
import type { Asset, ID, PatRecord, Placed, Project, RoomType, Vec2 } from './types'

const N = Math.PI / 2, S = -Math.PI / 2, E = 0, W = Math.PI
const day = (n: number) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const box = (x0: number, y0: number, x1: number, y1: number) => rectPoly(v(x0, y0), v(x1, y1))
const dig = (p: Project, ids: Set<ID>, how: 'buried' | 'duct' = 'buried') => { for (const k of p.cables) if ((k.a.t === 'p' && ids.has(k.a.id)) || (k.b.t === 'p' && ids.has(k.b.id))) Object.assign(k, { outside: how, outsideAt: 0.6 }) }

/** The example house, stood on a street: its garage turned to face the road, with a drive, a path to the door and a front garden. */
export function filmHouse(p: Project): Project {
  p.name = '8 Orchard Road'
  const [house, garage] = p.buildings
  garage.rotation = 180
  garage.origin = v(16.1, 6.5)
  p.ground = []
  addGround(p, 'patio', box(0, 7, 9, 10), { name: 'Patio' })
  addGround(p, 'lawn', box(0, 10, 16.5, 17), { name: 'Back lawn' })
  addGround(p, 'gravel', box(9, 0.2, 12.5, 10), { name: 'Side path' })
  addGround(p, 'bed', box(0, 17, 16.5, 18), { name: 'Back border' })
  addGround(p, 'lawn', box(-1, -6.2, 4.7, -0.5), { name: 'Front lawn' })
  addGround(p, 'lawn', box(6.1, -6.2, 11.8, -0.5), { name: 'Front lawn, right' })
  addGround(p, 'bed', box(-1, -0.5, 4.7, 0), { name: 'Front border' })
  addGround(p, 'bed', box(6.1, -0.5, 9, 0), { name: 'Front border, right' })
  addGround(p, 'paving', box(4.8, -7, 6, 0), { name: 'Front path' })
  addGround(p, 'paving', box(12, -7, 16.6, 0.5), { name: 'Drive' })
  addGround(p, 'fence', [v(0, 7), v(0, 18), v(16.5, 18), v(16.5, 6.5)])
  addGround(p, 'hedge', [v(-1, -6.5), v(4.5, -6.5)])
  addGround(p, 'hedge', [v(6.3, -6.5), v(11.7, -6.5)])
  // three low lights up the front path, with the garden lights
  const lit = p.circuits.find((c) => c.name === 'Garden lights')
  const back = p.points.find((x) => x.label === 'Garden lights switch')
  const ids = new Set<ID>()
  if (lit && back) for (const [x, y] of [[4.55, -1.6], [4.55, -3.7], [4.55, -5.8]] as const) ids.add(addPoint(p, 'bollard-light', groundsPlace(p, v(x, y), 0.3), lit.id, undefined, { label: 'Path light' }).id)
  for (const g of p.switching) if (back && g.switches.includes(back.id)) g.lights.push(...ids)
  dig(p, ids)
  // the front door hung on its other side, clear of the way through to the living room, which has an opening and no door
  for (const l of house.levels) for (const o of l.openings) { if (o.kind === 'door' && o.x === 5.4 && o.y === 0) o.hinge = 'other'; if (o.kind === 'door' && o.x === 4.5 && o.y === 0.5) Object.assign(o, { kind: 'gap', height: 2.1, width: 0.9 }) }
  return p
}

/** What is only for a house stood by itself is left behind: the garage, the garden and its lights. */
function plotHouse(p: Project) {
  const garage = p.buildings.find((b) => b.name === 'Garage')!
  const out = new Set([...p.points, ...p.boards].filter((x) => x.buildingId !== p.buildings[0].id).map((x) => x.id))
  const gone = new Set(p.circuits.filter((c) => ['Garage sub-main', 'Garage sockets', 'Garage lights', 'EV charge point', 'Garden lights'].includes(c.name)).map((c) => c.id))
  p.cables = p.cables.filter((k) => !gone.has(k.circuitId) && !out.has(k.a.id) && !out.has(k.b.id))
  p.points = p.points.filter((x) => !out.has(x.id) && !(x.circuitId && gone.has(x.circuitId)))
  p.boards = p.boards.filter((b) => !out.has(b.id))
  p.circuits = p.circuits.filter((c) => !gone.has(c.id))
  p.switching = p.switching.filter((g) => g.lights.some((x) => p.points.some((y) => y.id === x)))
  p.assets = p.assets.filter((a) => a.buildingId === p.buildings[0].id)
  p.buildings = p.buildings.filter((b) => b.id !== garage.id)
  p.observations = []
  p.ground = []
}

/** Orchard Rise: eight houses either side of a new road, with street lights from a pillar of their own, and each plot as far on as it is. */
export function filmSite(from: Project): Project {
  const p = from
  p.name = 'Orchard Rise'
  p.kind = 'site'
  p.ref = 'J-2314'
  p.client = { name: 'Rowan Homes', address: 'Orchard Rise, Westbury', postcode: 'BA13 4XY', phone: '01632 960 260', email: 'site@rowan.example' }
  p.siteAddress = 'Orchard Rise, Westbury'
  p.sitePostcode = 'BA13 4XY'
  p.notes = ''
  plotHouse(p)
  const one = p.buildings[0]
  const g0 = one.levels[0]
  one.name = 'Plot 1'
  one.code = 'P1'
  const cu = p.boards.find((b) => b.buildingId === one.id)!
  placeAuto(p, 'ev', { buildingId: one.id, levelId: g0.id, x: 9, y: 1.1, h: 1.2, angle: E }, { label: 'EV charge point' })
  void cu
  const finish = ['brick', 'render', 'brick', 'stone', 'render', 'brick', 'timber', 'brick'] as const
  const homes = [one]
  for (let i = 1; i < 8; i++) {
    const id = copyBuilding(p, one.id, { wiring: 'new', mirror: false })!
    const b = p.buildings.find((x) => x.id === id)!
    b.name = `Plot ${i + 1}`
    b.code = `P${i + 1}`
    homes.push(b)
  }
  homes.forEach((b, i) => {
    const south = i % 2 === 0, k = Math.floor(i / 2), x0 = k * 14.5
    b.finish = finish[i]
    b.roof = defaultRoof(i === 3 || i === 4 ? 'hip' : 'gable')
    b.rotation = south ? 0 : 180
    b.origin = south ? v(x0, 10) : v(x0 + 9, -10)
  })
  for (const b of p.boards) { const h = p.buildings.find((x) => x.id === b.buildingId); if (h) b.name = `${h.name} consumer unit` }
  const gr = ensureGrounds(p)
  const gr0 = gr.levels[0]
  const road = addRoad(p, 'road', [v(-18, 0), v(66, 0)]); road.name = 'Orchard Rise'; road.width = 5.5
  const head = addRoad(p, 'road', [v(60, -11), v(60, 11)]); head.name = 'Turning head'; head.width = 5.5
  const a = addRoad(p, 'path', [v(-18, -3.75), v(57.2, -3.75)]); a.name = 'North footpath'; a.width = 1.9
  const b = addRoad(p, 'path', [v(-18, 3.75), v(57.2, 3.75)]); b.name = 'South footpath'; b.width = 1.9
  for (let k = 0; k < 4; k++) {
    const x0 = k * 14.5
    for (const s of [1, -1]) {
      const y = (n: number) => s * n
      const r = (x1: number, y1: number, x2: number, y2: number) => box(Math.min(x1, x2), Math.min(y(y1), y(y2)), Math.max(x1, x2), Math.max(y(y1), y(y2)))
      const drive = s > 0 ? [x0 + 9.7, x0 + 13.2] : [x0 - 4.2, x0 - 0.7]
      const door = s > 0 ? x0 + 5.4 : x0 + 3.6
      addGround(p, 'lawn', r(x0 - (s > 0 ? 0.6 : 0), 4.75, door - 0.75, 9.6))
      addGround(p, 'lawn', r(door + 0.75, 4.75, x0 + (s > 0 ? 9.2 : 9.6), 9.6))
      addGround(p, 'paving', r(door - 0.6, 4.7, door + 0.6, 10), { name: 'Path' })
      addGround(p, 'paving', r(drive[0], 4.7, drive[1], 15), { name: 'Drive' })
      addGround(p, 'patio', r(x0, 17, x0 + 9, 19.4))
      addGround(p, 'lawn', r(x0 - (s > 0 ? 0.6 : 4.4), 19.4, x0 + (s > 0 ? 13.4 : 9.6), 27))
      addGround(p, 'fence', [v(x0 + (s > 0 ? 13.7 : -4.6), y(15)), v(x0 + (s > 0 ? 13.7 : -4.6), y(27.2)), v(x0 + (s > 0 ? -0.8 : 9.9), y(27.2)), v(x0 + (s > 0 ? -0.8 : 9.9), y(16))])
    }
  }
  // the street's own supply: a pillar, and the lamp posts off it one after another
  const at = (x: number, y: number, h = 0.6): Placed => ({ buildingId: gr.id, levelId: gr0.id, x, y, h, angle: 0 })
  addBoard(p, at(-12, -6.2, 1), { name: 'Feeder pillar FP1', kind: 'feeder-pillar', ways: 8, fedBy: 'origin', mainRating: 63, spd: true })
  const posts = new Set<ID>()
  for (const [x, y] of [[-8, 5.2], [6.5, -5.2], [21, 5.2], [35.5, -5.2], [50, 5.2], [63.6, -5.2]] as const) posts.add(placeAuto(p, 'lamp-post', at(x, y)).pointId)
  dig(p, posts, 'duct')
  for (const c of p.circuits) if (p.points.some((x) => x.circuitId === c.id && posts.has(x.id))) Object.assign(c, { cable: 'swa90', method: 'D1', csa: 6, cpc: 6, name: 'Street lighting' })
  p.assets = p.assets.filter((x) => x.pointId || x.boardId)
  keepRegister(p)
  // how far on each plot is
  const pr = startProgress(p, 'install')
  pr.start = day(-70)
  pr.due = day(48)
  const far = [100, 100, 88, 74, 61, 40, 22, 8]
  const set: Record<ID, number> = {}
  homes.forEach((h, i) => {
    const st = pr.stages.filter((s) => s.buildingId === h.id), all = st.reduce((n, s) => n + s.weight, 0)
    let left = (far[i] / 100) * all
    for (const s of st) { const done = Math.max(0, Math.min(1, left / s.weight)); set[s.id] = Math.round((done * 100) / 5) * 5; left -= s.weight }
  })
  pr.stages.filter((s) => !s.buildingId).forEach((s, i) => (set[s.id] = [100, 90, 65, 0][i] ?? 0))
  logDay(p, { date: day(-1), engineer: 'A. Carter', hours: 24, people: 3, notes: 'Plot 5 second fix. Plot 6 first fix. Two more lamp posts stood and wired.', holdUps: '', stages: set })
  return p
}

/** Harbour House: three floors of offices, with everything a business has to keep on top of. */
export function filmOffice(): Project {
  const p = newProject('Harbour House')
  p.premises = 'commercial'
  p.ref = 'J-2307'
  p.client = { name: 'Harbour House Ltd', address: 'Harbour House, Quay Street\nWestbury', postcode: 'BA13 4YZ', phone: '01632 960 270', email: 'keys@harbour.example' }
  p.siteAddress = 'Harbour House, Quay Street, Westbury'
  p.sitePostcode = 'BA13 4YZ'
  p.supply.phases = 3
  p.supply.fuseRating = 200
  say(p.supply, ...SUPPLY_BOXES)
  p.supply.how = 'Measurement'
  const b = p.buildings[0]
  b.name = 'Harbour House'
  b.code = 'HH'
  b.finish = 'render'
  const g = b.levels[0]
  g.height = 3
  const f1 = addLevel(p, b.id, 'First floor')!, f2 = addLevel(p, b.id, 'Second floor')!
  for (const [i, l] of [g, f1, f2].entries()) Object.assign(l, { height: 3, elevation: i * 3.4 })
  b.roof = defaultRoof('flat')
  const room = (l: ID, x0: number, y0: number, x1: number, y1: number, t: RoomType, name: string) => addRoom(p, b.id, l, box(x0, y0, x1, y1), t, name)!
  const plan: [ID, [number, number, number, number, RoomType, string][]][] = [
    [g.id, [[0, 0, 9, 8, 'hall', 'Reception'], [9, 0, 15, 8, 'corridor', 'Entrance lobby'], [15, 0, 24, 8, 'dining', 'Café'], [0, 8, 5, 13, 'office', 'Meeting room 1'], [5, 8, 10, 13, 'office', 'Meeting room 2'], [10, 8, 13.5, 13, 'stairs', 'Stairs'], [13.5, 8, 17, 13, 'wc', 'Toilets'], [17, 8, 20.5, 13, 'plant', 'Plant room'], [20.5, 8, 24, 13, 'store', 'Stores']]],
    [f1.id, [[0, 0, 24, 8, 'office', 'Open-plan office'], [0, 8, 5, 13, 'office', 'Meeting room 3'], [5, 8, 10, 13, 'kitchen', 'Kitchen'], [10, 8, 13.5, 13, 'stairs', 'Stairs'], [13.5, 8, 17, 13, 'wc', 'Toilets'], [17, 8, 20.5, 13, 'plant', 'Comms room'], [20.5, 8, 24, 13, 'office', 'Print room']]],
    [f2.id, [[0, 0, 16, 8, 'office', 'Sales'], [16, 0, 24, 8, 'office', 'Boardroom'], [0, 8, 5, 13, 'office', 'Office 1'], [5, 8, 10, 13, 'office', 'Office 2'], [10, 8, 13.5, 13, 'stairs', 'Stairs'], [13.5, 8, 17, 13, 'wc', 'Toilets'], [17, 8, 20.5, 13, 'plant', 'Riser'], [20.5, 8, 24, 13, 'office', 'Office 3']]],
  ]
  for (const [l, rs] of plan) for (const r of rs) room(l, ...r)
  for (const l of [g.id, f1.id]) addStair(p, b.id, l, { x: 11, y: 8.5, angle: N, going: 0.25, width: 1.1 })
  const open = (l: ID, kind: 'door' | 'window', x: number, y: number, angle: number, width: number, height = 2.05, sill = 0) => addOpening(p, b.id, l, { kind, x, y, angle, width, height, sill })
  open(g.id, 'door', 12, 0, 0, 2.4, 2.4)
  for (const [i, l] of [g.id, f1.id, f2.id].entries()) {
    for (let k = 0; k < 8; k++) { const x = 1.5 + k * 3; if (!(i === 0 && x > 9.5 && x < 14.5)) open(l, 'window', x, 0, 0, 2.5, 2.2, 0.35) }
    for (const y of [2, 5.8]) for (const x of [0, 24]) open(l, 'window', x, y, N, 2.6, 2.2, 0.35)
    for (const x of [2.5, 7.5, 22.2]) open(l, 'window', x, 13, 0, 1.8, 1.4, 0.95)
    for (const x of [0, 24]) open(l, 'window', x, 10.5, N, 1.8, 1.4, 0.95)
    for (const x of [2.5, 7.5, 11.7, 15.2, 18.7, 22.2]) open(l, 'door', x, 8, 0, x === 11.7 ? 1.2 : 0.9)
  }
  for (const [l, x] of [[g.id, 9], [g.id, 15]] as const) open(l, 'door', x, 4, N, 1.8, 2.2)
  open(f2.id, 'door', 16, 4, N, 1.8, 2.2)
  const at = (l: ID, x: number, y: number, h: number, angle: number): Placed => ({ buildingId: b.id, levelId: l, x, y, h, angle })
  const main = addBoard(p, at(g.id, 17, 10.6, 1.5, E), { name: 'Main panel', kind: 'distribution-board', phases: 3, ways: 18, mainType: 'mccb', mainRating: 200, spd: true })
  const dbs = ([[g, 'DB-G'], [f1, 'DB-1'], [f2, 'DB-2']] as const).map(([l, name]) => {
    const c = addCircuit(p, main.id, 'submain', { name: `Sub-main ${name}`, ocpd: { type: 'BS88-2', curve: 'B', rating: 100, ka: 80 }, csa: 25, cpc: 16, ib: 58 })
    const d = addBoard(p, at(l.id, 20.5, l === g ? 11.6 : 10.6, 1.5, W), { name, kind: 'distribution-board', phases: 3, ways: 12, fedBy: c.id, mainRating: 100, spd: true })
    connect(p, c.id, { t: 'b', id: main.id }, { t: 'b', id: d.id }, 'feed')
    return d
  })
  const put = (l: ID, kind: string, x: number, y: number, h: number, a: number, label?: string) => placeAuto(p, kind, at(l, x, y, h, a), label ? { label } : {})
  const poly = (x0: number, y0: number, x1: number, y1: number): Vec2[] => box(x0, y0, x1, y1)
  const ceil = 3
  for (const [l, rs] of plan) {
    for (const [x0, y0, x1, y1, t, name] of rs) {
      const w = x1 - x0, d = y1 - y0
      const n = t === 'stairs' || t === 'wc' || t === 'plant' || t === 'store' ? 1 : Math.max(1, Math.round(w / 3))
      const m = t === 'stairs' || t === 'wc' || t === 'plant' || t === 'store' ? 1 : Math.max(1, Math.round(d / 3))
      addGrid(p, b.id, l, poly(x0, y0, x1, y1), t === 'plant' || t === 'store' ? 'batten' : t === 'wc' || t === 'dining' ? 'downlight' : 'panel-light', w >= d ? m : n, w >= d ? n : m)
      put(l, t === 'wc' || t === 'corridor' || t === 'hall' ? 'pir' : 'switch1', ...(t === 'wc' || t === 'corridor' || t === 'hall' ? ([x0 + w / 2, y0 + d / 2 + 0.6, ceil, 0] as const) : ([(x0 + x1) / 2 + 0.9, y0 < 8 ? 8 : 8, 1.2, y0 < 8 ? S : N] as const)))
      void name
    }
    for (const x of [3, 9.5, 14, 21]) put(l, 'emergency-light', x, 6.8, ceil, 0)
    put(l, 'exit-sign', 11.7, 7.95, 2.3, S)
    put(l, 'call-point', 10.6, 8, 1.4, S)
    for (const x of [4.5, 12, 19.5]) put(l, 'smoke', x, 4, ceil, 0)
    put(l, 'sounder', 13.2, 8, 2.4, S)
    for (const x of [1.2, 4, 7.2, 16.4, 19.2, 22.6]) put(l, 'socket2', x, 8, 0.45, S)
    for (const x of [1, 4.2, 6, 9.2]) put(l, 'socket2', x, 13, 0.45, S)
    put(l, 'hand-dryer', 13.5, 11.2, 1.2, E)
    put(l, 'wap', 8, 3, ceil, 0)
    put(l, 'wap', 18, 3, ceil, 0)
  }
  for (const l of [f1.id, f2.id]) {
    for (const x of l === f1.id ? [3, 7, 11, 15, 19, 22.4] : [3, 7, 11, 14.4]) for (const y of [2.4, 5.4]) put(l, 'socket-floor', x, y, 0, 0)
    for (const x of [5, 19]) put(l, 'air-con', x, 0.1, 2.6, N, 'Air conditioning')
  }
  put(g.id, 'fire-panel', 9, 1.4, 1.5, E, 'Fire alarm panel')
  put(g.id, 'data', 0.05, 4, 0.45, E)
  put(f1.id, 'data-cabinet', 17.6, 12.4, 0, 0, 'Server cabinet')
  put(f1.id, 'water-heater', 5, 11.4, 1.1, E, 'Hot water boiler')
  put(f1.id, 'socket2', 5, 9.6, 1.1, E)
  put(g.id, 'socket2', 24, 3, 1.1, W)
  put(g.id, 'socket2', 24, 5, 1.1, W)
  put(g.id, 'cctv', 11, 0, 2.8, S)
  put(g.id, 'cctv', 23.8, 0, 2.8, S)
  // out of doors: a car park with chargers, and lights along it
  const gr = ensureGrounds(p), gr0 = gr.levels[0]
  addGround(p, 'paving', box(-3, -4.5, 27, 0), { name: 'Forecourt' })
  addGround(p, 'lawn', box(-9, 14, 33, 22), { name: 'Back lawn' })
  addGround(p, 'lawn', box(-9, -4.5, -3, 14), { name: 'Side lawn' })
  const park = addRoad(p, 'parking', [v(-3, -15), v(27, -15), v(27, -4.5), v(-3, -4.5)]); park.name = 'Car park'
  const road = addRoad(p, 'road', [v(-24, -19), v(48, -19)]); road.name = 'Quay Street'; road.width = 6.5
  const G = (x: number, y: number, h = 0.6): Placed => ({ buildingId: gr.id, levelId: gr0.id, x, y, h, angle: 0 })
  const out = new Set<ID>()
  for (const [x, y] of [[-4, -15.6], [6, -15.6], [18, -15.6], [28, -15.6]] as const) out.add(placeAuto(p, 'lamp-post', G(x, y)).pointId)
  for (const x of [4, 7, 17, 20]) out.add(placeAuto(p, 'ev-post', G(x, -5.2, 1)).pointId)
  dig(p, out, 'duct')
  // what is on the register, with its dates
  const asset = (pl: Placed, type: string, o: Partial<Asset>) => addAssetOfType(p, pl, type, o)
  asset(at(g.id, 18.6, 12.6, 0, 0), 'ahu', { name: 'Air handling unit', make: 'Example Air', model: 'AH-40', serial: 'AH40-20817', installed: '2021-05-14', lastService: day(-172), nextDue: day(11), condition: 'good' })
  // everything on it that is kept a record of: the boards, the alarm panel, the plant, the emergency lights, the chargers and the lamps
  keepRegister(p)
  for (const x of p.boards) putOnRegister(p, { boardId: x.id })
  for (const x of p.points) if (/^(fire-panel|emergency-light|exit-sign|data-cabinet|water-heater|air-con|ev-post|lamp-post)$/.test(x.kind) && !p.assets.some((a) => a.pointId === x.id)) putOnRegister(p, { pointId: x.id })
  const rec = (name: RegExp, o: Partial<Asset> | ((a: Asset, i: number) => Partial<Asset>)) => { let i = 0; for (const x of p.assets) if (name.test(`${x.name} / ${x.kind}`)) Object.assign(x, typeof o === 'function' ? o(x, i++) : o) }
  const no = (s: string, i: number, by = 7) => `${s}-${String(20417 + i * by).padStart(5, '0')}`
  rec(/distribution-board/, (a, i) => ({ make: 'Oakfield', model: /Main/.test(a.name) ? 'Panel board 250 A' : 'Type B 12-way', serial: no('PB', i, 31), installed: '2021-04-20', lastService: day(-190), nextDue: day(175) }))
  rec(/fire-panel/, { name: 'Fire alarm panel', make: 'Calder', model: 'FP8 eight zone', serial: 'FP8-55120', installed: '2021-06-02', lastService: day(-158), nextDue: day(24), condition: 'good', notes: 'The key is at reception.' })
  rec(/emergency-pack/, (_, i) => ({ make: 'Calder', model: 'EL3 three hour', serial: no('EL3', i), installed: '2021-05-18', lastService: day(-140), nextDue: day(225) }))
  rec(/ev-post/, (_, i) => ({ make: 'Oakfield', model: 'EV22 twin', serial: no('EV22', i, 3), installed: '2023-09-12', lastService: day(-96), nextDue: day(269) }))
  rec(/lighting-column/, (_, i) => ({ make: 'Oakfield', model: 'LC6 LED', serial: no('LC6', i, 5), installed: '2021-07-01', lastService: day(-190), nextDue: day(540) }))
  rec(/boiler/, { make: 'Calder', model: 'HW30', serial: 'HW30-1184', installed: '2022-02-08', lastService: day(-60), nextDue: day(305) })
  rec(/comms-rack/, { make: 'Oakfield', model: 'CR42', serial: 'CR42-0093', installed: '2021-06-10', lastService: day(-190), nextDue: day(175) })
  rec(/ahu|air-con|heat-pump/, (_, i) => ({ make: 'Calder', model: i ? 'AC5 wall unit' : 'AH40', serial: no(i ? 'AC5' : 'AH40', i, 11), installed: i ? '2022-05-09' : '2021-05-14', lastService: day(i ? -74 : -172), nextDue: day(i ? 291 : 11) }))
  const passed = (days: number, ir: number): PatRecord => ({ date: day(days), cls: 'I', visual: true, earthOhm: 0.06, irMOhm: ir, by: 'Robin Shaw', result: 'pass', note: '' })
  rec(/^Air handling unit/, { pat: [passed(-172, 210), passed(-537, 230), passed(-902, 240)] })
  rec(/fire-panel/, { pat: [passed(-158, 280), passed(-523, 299)] })
  for (const c of calcAll(p).values()) void c
  return p
}
