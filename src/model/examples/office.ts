// Harbour House: three floors of offices with a café, a car park and four chargers. It was all there already: Carter Electrical look
// after it, and have just been right through it. With it come the other places that the same people have (places.ts).

import { rectPoly, v } from '../../geom/geom'
import { defaultRoof } from '../../geom/roof'
import { addMonths } from '../../certs/due'
import { FORM } from '../../certs/forms'
import { parseNumber } from '../../certs/numbering'
import { patRows } from '../../certs/patRows'
import { askKey, chkKey, dateText, remKey, tblKey } from '../../certs/schema'
import { R20 } from '../../elec/bs7671'
import { cableLength } from '../../elec/routes'
import { ROBIN } from '../../tour/firm'
import { addTest, readOff, removeTest } from '../assets'
import { addGround } from '../ground'
import { addBoard, addCircuit, addLevel, addOpening, addPoint, addRoom, addStair, closeRing, connect, newProject, uid } from '../ops'
import { defaultShare } from '../share'
import { addAssetOfType, addRoad, ensureGrounds } from '../site'
import { say, SUPPLY_BOXES } from '../supply'
import type { Asset, Board, Certificate, Circuit, ID, Level, Placed, Project, RoomType, Settings, Trade } from '../types'
import { CHARGER, EMERGENCY } from './answers'
import { carter } from './carter'
import { comesIn, explained, finder, furnish, issued, knownLoads, logged, noted, ON_THE_LOOP, photographed, picsOf, plated, plugsTested, priced, pricesOf, registered, settled, tested, thatDay, workday, workdays } from './finish'
import { BOTTOM, LEFT, OFFICES, RIGHT, type Stands, TOP } from './furniture'
import { HANDS } from './hands'
import type { Made } from './index'
import { byWayOf, type Corner } from './laid'
import { HARBOUR, otherPlaces } from './places'

const box = (x0: number, y0: number, x1: number, y1: number) => rectPoly(v(x0, y0), v(x1, y1))

// ───────────────────────── the building ─────────────────────────

type Room = readonly [x0: number, y0: number, x1: number, y1: number, type: RoomType, name: string]
/** What is along the front of each floor, and along the back of it. The way through is between the two. */
const FLOORS: { front: Room[]; back: Room[] }[] = [
  {
    front: [[0, 0, 9, 8, 'hall', 'Reception'], [9, 0, 15, 8, 'corridor', 'Entrance lobby'], [15, 0, 24, 8, 'dining', 'Café']],
    back: [[0, 8, 5, 13, 'office', 'Meeting room 1'], [5, 8, 10, 13, 'office', 'Meeting room 2'], [10, 8, 13.5, 13, 'stairs', 'Stairs'], [13.5, 8, 17, 13, 'wc', 'Toilets'], [17, 8, 20.5, 13, 'plant', 'Plant room'], [20.5, 8, 24, 13, 'store', 'Stores']],
  },
  {
    front: [[0, 0, 24, 8, 'office', 'Open-plan office']],
    back: [[0, 8, 5, 13, 'office', 'Meeting room 3'], [5, 8, 10, 13, 'kitchen', 'Kitchen'], [10, 8, 13.5, 13, 'stairs', 'Stairs'], [13.5, 8, 17, 13, 'wc', 'Toilets'], [17, 8, 20.5, 13, 'plant', 'Comms room'], [20.5, 8, 24, 13, 'office', 'Print room']],
  },
  {
    front: [[0, 0, 16, 8, 'office', 'Sales'], [16, 0, 24, 8, 'office', 'Boardroom']],
    back: [[0, 8, 5, 13, 'office', 'Office 1'], [5, 8, 10, 13, 'office', 'Office 2'], [10, 8, 13.5, 13, 'stairs', 'Stairs'], [13.5, 8, 17, 13, 'wc', 'Toilets'], [17, 8, 20.5, 13, 'plant', 'Riser'], [20.5, 8, 24, 13, 'office', 'Office 3']],
  },
]

/** Its walls, its stairs, and its doors and windows. */
function built(): { p: Project; floors: Level[] } {
  const p = newProject('Harbour House')
  Object.assign(p, { premises: 'commercial', ref: 'J-2307', client: { ...HARBOUR }, siteAddress: 'Harbour House, Quay Street, Westbury', sitePostcode: HARBOUR.postcode, notes: 'Offices, with a café on the ground floor. Keys and the alarm key are at reception.', example: 'work' } satisfies Partial<Project>)
  // a supply of this size has more behind it than a house has
  Object.assign(p.supply, { phases: 3, fuseRating: 200, fuseBs: 'BS 88-2', ...comesIn(0.11, 3), tailsCsa: 95, earthCsa: 50, bondCsa: 25, how: 'Measurement' } satisfies Partial<Project['supply']>)
  say(p.supply, ...SUPPLY_BOXES)
  const [b] = p.buildings
  Object.assign(b, { name: 'Harbour House', code: 'HH', finish: 'render', roof: defaultRoof('flat') })
  const floors = [b.levels[0], addLevel(p, b.id, 'First floor')!, addLevel(p, b.id, 'Second floor')!]
  const open = (l: Level, kind: 'door' | 'window', x: number, y: number, angle: number, width: number, height = 2.05, sill = 0) => addOpening(p, b.id, l.id, { kind, x, y, angle, width, height, sill })
  const across = Math.PI / 2
  floors.forEach((l, i) => {
    Object.assign(l, { height: 3, elevation: i * 3.4 })
    for (const [x0, y0, x1, y1, type, name] of [...FLOORS[i].front, ...FLOORS[i].back]) addRoom(p, b.id, l.id, box(x0, y0, x1, y1), type, name)
    // up to a landing at the back wall, and back beside itself, so that there is a landing at the door as well
    if (i < 2) addStair(p, b.id, l.id, { x: 11, y: 9.5, angle: across, going: 0.25, width: 1.1, steps: 20, turns: [{ after: 9, dir: 'left', steps: 1 }, { after: 0, dir: 'left', steps: 0 }] })
    // a window every three metres along the front, but for where the way in is
    for (let x = 1.5; x < 24; x += 3) if (i || x < 9.5 || x > 14.5) open(l, 'window', x, 0, 0, 2.5, 2.2, 0.35)
    for (const y of [2, 5.8]) for (const x of [0, 24]) open(l, 'window', x, y, across, 2.6, 2.2, 0.35)
    for (const x of [2.5, 7.5, 22.2]) open(l, 'window', x, 13, 0, 1.8, 1.4, 0.95)
    for (const x of [0, 24]) open(l, 'window', x, 10.5, across, 1.8, 1.4, 0.95)
    // the door to the stairs opens the way that people go when they have to get out: on to the stairs, and at the bottom of them off again. So does the one at the front
    for (const x of [2.5, 7.5, 11.7, 15.2, 18.7, 22.2]) Object.assign(open(l, 'door', x, 8, 0, x === 11.7 ? 1 : 0.9)!, x === 11.7 && !i ? { swing: 'other' } : {})
  })
  Object.assign(open(floors[0], 'door', 12, 0, 0, 2.4, 2.4)!, { swing: 'other' })
  for (const x of [9, 15]) open(floors[0], 'door', x, 4, across, 1.8, 2.2)
  open(floors[2], 'door', 16, 4, across, 1.8, 2.2)
  return { p, floors }
}

// ───────────────────────── its wiring ─────────────────────────

/** How many lights there are along so many metres of a room: one in a small one that nobody works in, and more of them where they are small themselves. */
const lit = (type: RoomType, m: number) => (type === 'plant' || type === 'store' ? 1 : Math.max(1, Math.round(m / (type === 'wc' ? 1.7 : 3))))
/** A place on a storey, how high up, and which way it looks. The last is what is there, where it is not the same as the rest. */
type Spot = readonly [x: number, y: number, h: number, angle: number, kind?: string]

/** Three floors, each fed from a board of its own by a cable from the main panel, with the alarm and what is out of doors on the panel itself. */
function wired(p: Project, floors: Level[]) {
  const [b] = p.buildings
  const at = (l: Level, x: number, y: number, h: number, angle: number): Placed => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  const main = addBoard(p, at(floors[0], 17, 10.6, 1.5, LEFT), { name: 'Main panel', kind: 'distribution-board', phases: 3, ways: 18, mainType: 'mccb', mainBs: 'BS EN 60947-2', mainRating: 200, spd: true, spdType: 'T1+T2', make: 'Oakfield panel board, 250 A' })
  const boards = floors.map((l, i) => {
    const name = `DB-${i || 'G'}`
    const feed = addCircuit(p, main.id, 'submain', { name: `Sub-main ${name}`, ocpd: { type: 'BS88-2', curve: 'B', rating: 100, ka: 80 }, csa: 25, cpc: 16, ib: 58 })
    const board = addBoard(p, at(l, 20.5, i ? 10.6 : 11.6, 1.5, RIGHT), { name, kind: 'distribution-board', phases: 3, ways: 12, fedBy: feed.id, mainRating: 100, spd: true, make: 'Oakfield 12-way, three-phase' })
    connect(p, feed.id, { t: 'b', id: main.id }, { t: 'b', id: board.id }, 'feed')
    return board
  })
  const circuit = (on: Board, template: string, name: string, more: Partial<Circuit> = {}) => addCircuit(p, on.id, template, { name, ...more }).id
  const put = (on: ID | undefined, l: Level, kind: string, x: number, y: number, h: number, angle: number, more: { label?: string; notes?: string } = {}) => addPoint(p, kind, at(l, x, y, h, angle), on, undefined, more)

  /** The lights of a room, row by row and back again as a ceiling grid is wired, those of them that `mine` says; and what turns them on. */
  const lights = (on: ID, l: Level, [x0, y0, x1, y1, type]: Room, mine: (x: number) => boolean = () => true, [x, y, h, angle]: Spot = [(x0 + x1) / 2 + 0.9, 8, 1.2, TOP]) => {
    const kind = type === 'plant' || type === 'store' ? 'batten' : type === 'wc' || type === 'dining' ? 'downlight' : 'panel-light'
    const [cols, rows] = [lit(type, x1 - x0), lit(type, y1 - y0)]
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < cols; i++) {
        const x = x0 + (((r % 2 ? cols - 1 - i : i) + 0.5) * (x1 - x0)) / cols
        if (mine(x)) put(on, l, kind, x, y0 + ((r + 0.5) * (y1 - y0)) / rows, 3, 0)
      }
    // nobody has to find a switch in the toilets, or on the way in
    if (/^(wc|corridor|hall)$/.test(type)) put(on, l, 'pir', (x0 + x1) / 2, (y0 + y1) / 2 + 0.6, 3, 0)
    else put(on, l, 'switch1', x, y, h, angle)
  }
  const ring = (on: ID, l: Level, spots: readonly Spot[], every = 'socket2') => {
    for (const [x, y, h, angle, kind = every] of spots) put(on, l, kind, x, y, h, angle)
    closeRing(p, on)
  }
  const along = (xs: readonly number[], y: number, angle: number): Spot[] => xs.map((x) => [x, y, 0.45, angle])
  /** Boxes in the floor under the desks, out along one row and home along the other. */
  const underDesks = (xs: readonly number[]): Spot[] => [...xs.map((x): Spot => [x, 2.4, 0, 0]), ...[...xs].reverse().map((x): Spot => [x, 5.4, 0, 0])]

  floors.forEach((l, i) => {
    const [db, { front, back }] = [boards[i], FLOORS[i]]
    const behind = circuit(db, 'lights', i ? 'Lights, back rooms' : 'Lights, meeting and back rooms')
    const [west, east] = [['Lights, reception and lobby', 'Lights, café'], ['Lights, open plan west', 'Lights, open plan east'], ['Lights, sales', 'Lights, boardroom']][i].map((name) => circuit(db, 'lights', name))
    // beside the doors that people come in by, which are those to the stairs, and the wide ones to the café and the boardroom
    const byTheStairs = (x: number): Spot => [x, 8, 1.2, BOTTOM]
    if (i === 1) {
      lights(west, l, front[0], (x) => x < 12, byTheStairs(12.7))
      lights(east, l, front[0], (x) => x > 12, byTheStairs(13))
    } else {
      for (const r of front.slice(0, -1)) lights(west, l, r, undefined, byTheStairs(12.7))
      lights(east, l, front.at(-1)!, undefined, [front.at(-1)![0], 5.3, 1.2, LEFT])
    }
    // from the board along the back. There is no ceiling where the stairs go up, so what lights them is over the landing by the door and on the wall beside the lower flight, and no cable crosses there
    for (const r of [...back].reverse()) {
      if (r[4] === 'stairs') {
        for (const [kind, x] of [['emergency-light', 12.3], ['panel-light', 11.5]] as const) put(behind, l, kind, x, 8.8, 3, 0)
        put(behind, l, 'bulkhead', 10, 10.2, 2.75, LEFT)
        put(behind, l, 'pir', 10.3, 8.8, 3, 0)
      } else lights(behind, l, r)
      if (r[4] === 'wc') put(behind, l, 'emergency-light', 15.25, 9.2, 3, 0)
      if (r[4] === 'plant') put(behind, l, 'emergency-light', 19.6, 10, 3, 0)
    }
    // the toilets have no window, and people cook in the kitchen
    for (const x of i === 1 ? [15.25, 9.4] : [15.25]) {
      put(behind, l, 'extractor', x, 13, 2.5, BOTTOM)
      put(behind, l, 'fan-isolator', x < 10 ? 8.8 : 16.2, 13, 2.4, BOTTOM)
    }
    // the rest of the lights that stay on when the power fails: along the ways out, by the front door and out of doors where people come out, and never only one in a big room
    for (const x of [3, 9.5, 14, 21]) put(x < 15 ? west : east, l, 'emergency-light', x, 6.8, 3, 0)
    if (i !== 1) put(east, l, 'emergency-light', i ? 18.7 : 18, 2.2, 3, 0)
    if (!i) for (const [x, y] of [[6, 2.2], [12, 1.1]]) put(west, l, 'emergency-light', x, y, 3, 0)
    if (i) put(west, l, 'exit-sign', 11.7, 8, 2.3, BOTTOM)
    else {
      put(west, l, 'exit-sign', 12, 0, 2.65, TOP)
      put(west, l, 'emergency-light', 12, -0.2, 2.65, 0)
      put(behind, l, 'exit-sign', 11.7, 8, 2.3, TOP)
    }
    // the sockets on the walls, between the windows and the doors and behind the screens. The boxes in the floor are on rings of their own, but for the two under the counter of the café
    if (i) ring(circuit(db, 'ring', 'Sockets, front'), l, along([1.2, 4, 6.4, 16.4, 19.6, 23.2], 8, BOTTOM))
    else {
      ring(circuit(db, 'ring', 'Sockets, reception and lobby'), l, along([1.2, 4, 6.4], 8, BOTTOM))
      // the stores are on the way to the café, and would make the other ring too long for its cable
      ring(circuit(db, 'ring', 'Sockets, café and stores'), l, [...along([23.5], 13, BOTTOM), [24, 3.9, 0.45, RIGHT], [24, 7.5, 0.45, RIGHT], [22.2, 6.9, 0, 0, 'socket-floor'], [20, 6.9, 0, 0, 'socket-floor'], [19.6, 8, 1.1, BOTTOM], [16.4, 8, 1.1, BOTTOM]])
    }
    const screen = (x: number): Spot => [x, 10.5, 1.2, RIGHT]
    ring(circuit(db, 'ring', i ? 'Sockets, back rooms' : 'Sockets, meeting rooms'), l, [
      ...(i ? along([23.5, 20.9], 13, BOTTOM) : [screen(10)]),
      ...along([9.2, 6], 13, BOTTOM).map((x): Spot => (i === 1 ? [x[0], 13, 1.1, BOTTOM] : x)),
      ...(i < 2 ? [screen(5)] : []),
      ...along([4.2, 1], 13, BOTTOM),
      ...(i === 1 ? ([[5, 9.2, 1.1, LEFT]] as Spot[]) : []),
    ])
    if (i) {
      const xs = i === 1 ? [3, 7, 11, 15, 19, 22.4] : [3, 7, 11, 14.4]
      ring(circuit(db, 'ring', 'Floor sockets, west'), l, underDesks(xs.slice(0, xs.length / 2)), 'socket-floor')
      ring(circuit(db, 'ring', 'Floor sockets, east'), l, underDesks(xs.slice(xs.length / 2)), 'socket-floor')
    }
    // whatever is wired in has something beside it to turn it off by. The phases are those that leave the three of them about the same
    const dryer = circuit(db, 'radial20', 'Hand dryer', { ib: 8, phase: 'L2' })
    put(dryer, l, 'fcu', 13.5, 10.75, 1.4, LEFT, { label: 'Hand dryer spur' })
    put(dryer, l, 'hand-dryer', 13.5, 11.2, 1.2, LEFT, { label: 'Hand dryer' })
    if (!i) put(circuit(db, 'radial20', 'Coffee machine', { ib: 16, phase: 'L3' }), l, 'isolator', 17.4, 8, 1.2, BOTTOM, { label: 'Coffee machine isolator' })
    if (i)
      for (const [x, side, phase] of [[5, 'west', 'L3'], [19, 'east', 'L2']] as const) {
        const own = circuit(db, 'motor', `Air conditioning, ${side}`, { phase })
        // on the wall between two windows
        put(own, l, 'isolator', x === 5 ? 6 : 18, 0, 2.2, TOP, { label: `Air conditioning isolator, ${side}` })
        put(own, l, 'air-con', x, 0, 2.78, TOP, { label: `Air conditioning, ${side}` })
      }
    if (i === 1) {
      put(circuit(db, 'radial20', 'Server cabinet', { ib: 10, phase: 'L2' }), l, 'data-cabinet', 18, 13, 1.8, BOTTOM, { label: 'Server cabinet', notes: 'The data outlets, the wireless access points and the cameras are fed from here, over their data cables.' })
      const sink = circuit(db, 'immersion', 'Hot water boiler', { phase: 'L3' })
      put(sink, l, 'dp-switch', 6.14, 13, 1.1, BOTTOM, { label: 'Hot water boiler switch' })
      put(sink, l, 'water-heater', 6.9, 13, 0.5, BOTTOM, { label: 'Hot water boiler' })
    }
    for (const x of [8, 18]) put(undefined, l, 'wap', x, 3, 3, 0)
    for (const x of [4.3, 16.7]) put(undefined, l, 'data', x, 8, i || x < 15 ? 0.45 : 1.1, BOTTOM)
  })

  // the fire alarm has a circuit of its own, in cable that lasts in a fire, and no RCD that could put it off
  const fire = circuit(main, 'smoke', 'Fire alarm', { cable: 'fp', csa: 1.5, cpc: 1.5, method: 'C', rcd: false, ocpd: { type: 'MCB', curve: 'B', rating: 6, ka: 10 }, notes: ON_THE_LOOP })
  put(fire, floors[0], 'fire-panel', 9, 1.4, 1.5, LEFT, { label: 'Fire alarm panel' })
  floors.forEach((l, i) => {
    // between the lights, and never in one
    put(fire, l, 'smoke', 6, 4, 3, 0)
    put(fire, l, 'smoke', 12, 4, 3, 0)
    if (!i) put(fire, l, 'call-point', 13.6, 0, 1.4, TOP)
    put(fire, l, 'smoke', 18, 4, 3, 0)
    // where the boards are, and the computers
    if (i < 2) put(fire, l, 'smoke', 18.4, 9.6, 3, 0)
    put(fire, l, 'sounder', 13.2, 8, 2.4, BOTTOM)
    put(fire, l, 'smoke', 12.9, 8.9, 3, 0)
    put(fire, l, 'call-point', 10.6, 8, 1.4, BOTTOM)
  })
  put(undefined, floors[0], 'data', 0.05, 4, 0.45, LEFT)
  for (const x of [11, 23.8]) put(undefined, floors[0], 'cctv', x, 0, 2.8, BOTTOM)
  // the plant that keeps the air moving is beside the main panel. It is for somebody else to service
  const plant = circuit(main, 'motor', 'Air handling unit', { phase: '3P' })
  put(plant, floors[0], 'isolator', 17, 12, 1.4, LEFT, { label: 'Air handling unit isolator' })
  addAssetOfType(p, at(floors[0], 18.6, 12.6, 0, 0), 'ahu', { name: 'Air handling unit', circuitId: plant })
  return main
}

/** The car park with its lights and its chargers, the forecourt, the grass, and the street. */
function outside(p: Project, main: Board) {
  const grounds = ensureGrounds(p)
  addGround(p, 'paving', box(-3, -4.5, 27, 0), { name: 'Forecourt' })
  addGround(p, 'lawn', box(-9, 14, 33, 22), { name: 'Back lawn' })
  addGround(p, 'lawn', box(-9, -4.5, -3, 14), { name: 'Side lawn' })
  addRoad(p, 'parking', [v(-3, -15), v(27, -15), v(27, -4.5), v(-3, -4.5)]).name = 'Car park'
  Object.assign(addRoad(p, 'road', [v(-24, -19), v(48, -19)]), { name: 'Quay Street', width: 6.5 })
  const at = (x: number, y: number, h = 0.6): Placed => ({ buildingId: grounds.id, levelId: grounds.levels[0].id, x, y, h, angle: 0 })
  const lamps = addCircuit(p, main.id, 'street', { name: 'Car park lights', method: 'D1' }).id
  const out = new Set([28, 18, 6, -4].map((x, i) => addPoint(p, 'lamp-post', at(x, -15.6), lamps, undefined, { label: `Car park light ${i + 1}` }).id))
  ;[4, 7, 17, 20].forEach((x, i) => {
    const own = addCircuit(p, main.id, 'ev', { name: `EV charger ${i + 1}`, rcdType: 'B', method: 'D1' }).id
    out.add(addPoint(p, 'ev-post', at(x, -5.2, 1), own, undefined, { label: `EV charger ${i + 1}` }).id)
  })
  // in ducts all the way: under the floor from the main panel to the front, along the edge of the forecourt, and round the end of the car park to its lights
  const [first] = out
  const front: Corner = [main.x, -4.8]
  for (const k of p.cables) {
    if (!out.has(k.b.id)) continue
    const { x } = p.points.find((q) => q.id === k.b.id)!
    byWayOf(p, k, k.a.t === 'p' ? [] : k.b.id === first ? [front, [27.5, -4.8], [27.5, -15.6]] : x === main.x ? [front] : [front, [x, -4.8]])
    Object.assign(k, { outside: 'duct', outsideAt: 0.6 })
  }
}

// ───────────────────────── looked after ─────────────────────────

/** Where the fire extinguishers hang, floor by floor, but for the one in the lobby that is by the café (furniture.ts). One for wood and paper and one for what is electrical are together by the way out, and there is another of the second sort where the boards and the computers are. */
const HUNG: { foam: Stands[]; co2: Stands[] }[] = [0, 1, 2].map((i) => ({
  foam: [['fire-extinguisher', 10.3, 7.85, BOTTOM], ...(i ? ([['fire-extinguisher', 3.4, 7.85, BOTTOM]] as Stands[]) : [])],
  co2: [['fire-extinguisher', 10, 7.85, BOTTOM], ...(i < 2 ? ([['fire-extinguisher', 20, 8.15, TOP]] as Stands[]) : [])],
}))
/** Each of them on the register for what it is. Until now it was only something on a wall. */
function toPutOutFires(p: Project, installed: string): void {
  p.assets
    .filter((a) => a.lib === 'fire-extinguisher')
    .forEach((a, i) => {
      const gas = HUNG.some(({ co2 }) => co2.some(([, x, y]) => a.x === x && a.y === y))
      delete a.plain
      Object.assign(a, {
        kind: 'fire-extinguisher',
        category: 'fire',
        name: gas ? 'CO2 extinguisher' : 'Foam extinguisher',
        make: 'Oakfield',
        model: gas ? 'CO2, 2 kg' : 'Foam, 6 L',
        serial: `FX-${51200 + i * 13}`,
        installed,
        lastService: installed,
        nextDue: addMonths(installed, 12),
        condition: 'good',
      } satisfies Partial<Asset>)
    })
}

export function harbourHouse(): Made {
  const { p, floors } = built()
  outside(p, wired(p, floors))
  knownLoads(p)
  const [b] = p.buildings
  floors.forEach((l, i) => furnish(p, b.id, l.id, [...[OFFICES.ground, OFFICES.first, OFFICES.second][i], ...HUNG[i].foam, ...HUNG[i].co2]))
  // the coffee machine has a circuit of its own and an isolator beside it, so it is wired in
  const coffee = p.assets.find((a) => a.lib === 'espresso-2')
  if (coffee?.elec) Object.assign(coffee, { circuitId: p.circuits.find((c) => c.name === 'Coffee machine')!.id, elec: { ...coffee.elec, sort: 'fixed', plug: false } } satisfies Partial<Asset>)
  const made = settled(p)
  registered(made, /^(fire-panel|emergency-light|exit-sign|data-cabinet|water-heater|air-con|ev-post|lamp-post)$/)
  const { settings, trade } = carter({ cert: 14, quote: 25, invoice: 16 })
  inspected(made, settings, trade)
  const more = otherPlaces(settings)
  numberedByDay([made, ...more].flatMap((x) => x.certificates))
  return { p: made, pics: picsOf(made), more }
}

/** Numbers are given out as certificates are, and most of the reports on the other places are older than those on this one. Where one names another, it is by the number that it has in the end. */
function numberedByDay(certs: readonly Certificate[]): void {
  const parts = new Map(certs.map((c) => [c, parseNumber(c.number)!]))
  const counts = [...parts.values()].map((x) => x.n).sort((a, b) => a - b)
  const byDay = [...certs].sort((a, b) => a.issued!.localeCompare(b.issued!) || parts.get(a)!.n - parts.get(b)!.n)
  const now = new Map(byDay.map((c, i) => [c.number, `${parts.get(c)!.prefix}${String(counts[i]).padStart(parts.get(c)!.width, '0')}`]))
  for (const c of certs) {
    c.number = now.get(c.number)!
    c.data = JSON.parse(JSON.stringify(c.data).replace(/\b[A-Z]+-\d+\b/g, (n) => now.get(n) ?? n))
  }
}

/** What was read off whatever plugs in, but for the monitors on the desks, by what it is in the library: how long its lead is and what size, in metres and square millimetres, and what leaked, in milliamperes. */
const LEADS: Record<string, readonly [m: number, csa: number, leakMa: number]> = {
  'espresso-2': [2, 2.5, 0.31],
  'heated-display': [1.8, 1, 0.24],
  till: [1.8, 0.75, 0.12],
  'bottle-cooler-2': [1.8, 0.75, 0.16],
  'tv-wall-65': [1.5, 0.75, 0.03],
  photocopier: [2, 1, 0.42],
  'fridge-freezer': [1.8, 0.75, 0.14],
  dishwasher: [1.5, 1.5, 0.35],
  kettle: [0.9, 1.5, 0.18],
  'toaster-2': [0.9, 0.75, 0.15],
  microwave: [1, 1, 0.27],
  laptop: [1, 0.75, 0.02],
  'shredder-large': [1.8, 1, 0.19],
  'printer-laser': [1.8, 0.75, 0.22],
  'water-cooler-plumbed': [1.8, 1, 0.21],
}
/** What Robin tests them with. */
const TESTER = { instMake: 'Oakfield PAT 5', instMft: 'PT 30187' }

/** The last day of the five that it took. */
const END = 30

function inspected(p: Project, settings: Settings, trade: Trade) {
  const { point, circuit, board } = finder(p)
  const on = workday(END)
  const grounds = p.buildings.find((x) => x.grounds)!
  logged(
    p,
    'inspection',
    END,
    [
      [2, 'Round all three floors with Erin Cole. The main panel and the floor boards opened and looked at, one at a time. What plugs in on the ground floor tested, and the fire extinguishers serviced.', [60]],
      [2, 'The café, the ceilings and the car park looked at. The second floor off from seven until nine, for its dead tests. What plugs in on the first floor tested: the flex of the toaster is cut, so it was taken away. The emergency lights on the second floor left on their batteries from six until nine.', [100, 30]],
      [3, 'Dead tests on the first floor before anybody was in, then the ground floor. What plugs in on the second floor tested. The emergency lights on the first floor, from six until nine.', [100, 75], 'The café could not be off until two.'],
      [2, 'The last of the dead tests, on the chargers and the car park lights. Live tests on the ground floor and the first. The emergency lights on the ground floor, from six until nine.', [100, 100, 60]],
      [2, 'Live tests finished, and the fire alarm serviced. A blank was missing from DB-2: put in. The reports are written.', [100, 100, 100, 100]],
    ],
    on,
  )
  // it was all put in when the building was done up, five years before the report, but for what has been changed in the last year: the emergency lights, then the last of the chargers, and then the fire alarm
  const [DONE_UP, LIT, NEWEST, DRAWN, LIVE] = [END + 1827, END + 320, 300, END + 215, END + 178].map(workday)
  const [WIRED] = workdays(END + 178, 2)
  // what is somebody else's to service is due sooner
  const theirs = /^(ahu|other|comms-rack)$/
  plated(p, (a, i) => {
    const since = a.pointId === point('EV charger 4').id ? NEWEST : a.kind === 'emergency-pack' ? LIT : a.kind === 'fire-panel' ? LIVE : DONE_UP
    return {
      installed: since,
      last: a.elec || a.kind === 'emergency-pack' || a.kind === 'fire-panel' ? since : theirs.test(a.kind ?? '') ? workday(322 - (i % 5) * 9) : on,
      ...(a.name === 'Main panel' ? { model: 'Panel board, 250 A' } : a.kind === 'distribution-board' ? { model: '12-way, three-phase' } : a.name === 'Hot water boiler' ? { model: 'Under-sink, 10 L' } : a.kind === 'ahu' ? { model: a.pointId ? 'Wall unit, 3.5 kW' : 'Air handler, 1.2 m³ a second' } : a.kind === 'fire-panel' ? { model: 'FP1, one loop, 4 zones' } : {}),
      ...(a.kind === 'distribution-board' ? { months: 60 } : {}),
    }
  })
  toPutOutFires(p, DONE_UP)
  // what plugs in, a floor a day. One did not pass: it was taken away, and there is a new one in its place
  const rounds = workdays(END, 5)
  const floors = p.buildings[0].levels
  floors.forEach((l, i) => plugsTested(p, rounds[i] ?? on, (a) => a.levelId === l.id))
  const plugged = p.assets.filter((a) => a.elec && a.lib !== 'monitor')
  plugged.forEach((a, i) => {
    const [[m, csa, leakMa], { cls, fuse, plug, lead }] = [LEADS[a.lib!] ?? [1.8, 1, 0.1], a.elec!]
    a.elec = readOff(a.elec, { cls, ...(plug === false ? {} : { fuse }), lead: { ...lead, m, csa } })
    Object.assign(a.pat[0], { leakMa, label: String(2051 + i), with: `${TESTER.instMake} ${TESTER.instMft}` })
  })
  const toaster = p.assets.find((a) => a.lib === 'toaster-2')
  const pass = toaster?.pat[0]
  if (toaster && pass) {
    removeTest(toaster, 0)
    addTest(toaster, { date: pass.date, cls: pass.cls, visual: false, plug: true, lead: false, fuse: pass.fuse, with: pass.with, label: pass.label, did: 'Taken out of use', result: 'fail', by: ROBIN.name, note: 'The flex was cut near the plug.' })
  }

  // ── what was certified in the last year, each on the day that it was done
  const { erin, robin } = HANDS
  issued(p, settings, 'el-completion', LIT, {
    ...EMERGENCY,
    workIs: 'New',
    extent: 'New emergency lights and signs on all three floors, in place of the old ones: along the ways out, on the stairs, in the toilets and by the boards, and outside the front door.',
    nextVisit: addMonths(LIT, 12),
    photometric: 'Authenticated spacing data',
    related: 'The drawing of each floor, the maker’s spacing tables, and the log book',
  })
  const newest = circuit('EV charger 4')
  const itself = { scope: [newest.id] }
  tested(p, NEWEST, (c) => c === newest)
  const post = issued(p, settings, 'eic', NEWEST, { workType: 'Addition to an existing installation', extent: 'A fourth charging post in the car park, on a circuit of its own from the main panel.', existingComments: 'Sound, with room for it on the panel and on the supply.', nextInspection: '5 years' }, itself)
  issued(
    p,
    settings,
    'ev',
    NEWEST,
    { ...CHARGER, evLocation: 'In the car park, by the forecourt: the last of the four posts, nearest the café', evMode: 'Mode 3 — socket-outlet', evLoadHow: 'Clamps on the main tails, set to 200 A a phase', evDnoDate: workday(309), evDnoRef: 'EV-26-40386', evCert: post.number },
    { ...itself, of: p.assets.find((a) => a.pointId === point('EV charger 4').id)!.id, got: erin },
  )
  // the fire alarm: what it was to be, the wiring of it, and then the whole of it working
  const alarm = circuit('Fire alarm')
  const FIRE = { workIs: 'New', fireCategory: 'L4', zones: '4 / 1' }
  const drawn = issued(p, settings, 'fire-design', DRAWN, {
    ...FIRE,
    extent: 'A new fire alarm for the whole building, in place of the old one: a panel in the lobby, with one loop from it to the detectors, the call points and the sounders on all three floors.',
    premisesType: 'Offices',
    propertyAge: 'About 35 years',
    objectives: 'Protection of life: early warning for everyone in the building, so that the ways out are still clear when they use them.',
    areasProtected: 'The stairs, and the rooms that people go through to get to them, on all three floors. The café, the boardroom, the plant room and the comms room as well.',
    ...Object.fromEntries(['1', '2', '3', '7'].map((n) => [chkKey('limits', n), '✓'])),
    soakTest: 'Not necessary: no more than 50 automatic fire detectors',
    verification: 'No',
    related: 'The drawing of each floor, and the fire risk assessment of the building',
  })
  tested(p, WIRED, (c) => c === alarm)
  // nothing on it that is held in the hand, and no cable in a wall, so no RCD: it must not go off for nothing
  const supply = issued(p, settings, 'eic', WIRED, { workType: 'Addition to an existing installation', extent: 'A circuit of its own for the new fire alarm, from the main panel in the plant room to the fire alarm panel in the lobby, in fire-resistant cable.', existingComments: 'Sound, with a way to spare on the main panel.', nextInspection: '5 years' }, { scope: [alarm.id], none: ['6.0'] })
  // its loop is every cable of it but the one that brings the mains to the panel
  const loop = p.cables.filter((k) => k.circuitId === alarm.id && k.a.t !== 'b' && k.b.t !== 'b').reduce((n, k) => n + cableLength(p, k, alarm), 0)
  // the most that the tester reads: the one that the certificate for the supply has, on the same day
  const ir = String(alarm.test.irLE)
  const installed = issued(
    p,
    settings,
    'fire-install',
    WIRED,
    {
      ...FIRE,
      extent: 'All of the new fire alarm: the panel, the loop, and everything on it.',
      specification: `The design of ${dateText(DRAWN)}, ${drawn.number}, and its drawings`,
      [tblKey('cables')]: [
        { circuit: 'Loop 1', cable: 'Fire-resistant, 2 core, 1.5 mm²', ir, cont: ((loop * R20[1.5]) / 1000).toFixed(2), notes: 'One core, from end to end' },
        { circuit: 'Supply to the panel', cable: 'Fire-resistant, 2 core and earth, 1.5 mm²', ir, cont: String(alarm.test.r1r2), notes: `R1 + R2, as on ${supply.number}` },
      ],
      resultsTo: 'Alex Carter, who commissions it',
      drawingsTo: 'Alex Carter, with this certificate',
      related: `${supply.number}, for the circuit that feeds the panel`,
    },
    { by: robin },
  )
  const working = issued(p, settings, 'fire-commission', LIVE, {
    ...FIRE,
    extent: 'All of the new fire alarm.',
    [askKey('examined', '18')]: `Carter Electrical, with the design: ${drawn.number}`,
    spl: '66',
    battery: '7',
    standby: '24',
    outstanding: 'None',
    soakWeeks: 'N/A',
    falseAlarmCauses: 'Steam from the coffee machine in the café, and dust when there is building work.',
    related: `${drawn.number}, the design. ${installed.number}, the installation.`,
  })
  issued(p, settings, 'fire-accept', LIVE, { ...FIRE, extent: 'All of the new fire alarm.', outstanding: 'None', related: `${drawn.number}, ${installed.number} and ${working.number} for the alarm, and ${supply.number} for its supply` }, { got: erin })

  // ── and what was certified on this visit
  issued(
    p,
    settings,
    'extinguishers',
    rounds[0],
    { visitDate: rounds[0], extent: 'All of the fire extinguishers on the premises', overall: 'SATISFACTORY', defects: 'None', nextVisit: addMonths(rounds[0], 12) },
    {
      by: robin,
      got: erin,
      // foam is let off, looked at inside and filled again when it is five years old
      lines: (r) => ({ item: String(p.assets.filter((a) => a.kind === 'fire-extinguisher').findIndex((a) => a.id === r.rid) + 1), made: DONE_UP.slice(0, 4), result: 'Pass', next: addMonths(rounds[0], 12), ...(r.type === 'Foam' ? { fireClass: 'AB', codes: 'Extended service', notes: 'New seals' } : { fireClass: 'B', codes: 'Basic service', notes: 'Weighs what it should' }) }),
    },
  )
  const listed = patRows(p, FORM.pat, rounds[2]).filter((r) => !/^Monitor/.test(r.desc))
  if (listed.length)
    issued(
      p,
      settings,
      'pat',
      rounds[2],
      {
        usedIn: 'Office',
        visitDate: rounds[2],
        extent: `All that plugs in in the café, the kitchen, the meeting rooms, the comms room and the print room, and the copier and the water cooler in the offices. The ${p.assets.filter((a) => a.lib === 'monitor').length} monitors on the desks were tested on the same round and passed, and are listed one by one in the register.`,
        ...TESTER,
        instCal: workday(END + 74),
        instEarth: '20 to 200 mA',
        instIr: '500 V DC',
        [tblKey('items')]: listed,
        defects: 'The flex of the toaster was cut through to the wires. A new toaster has to be tested before anybody uses it.',
        comments: 'What is carried about, like the kettle, is due again in a year. The rest can go longer.',
        nextInterval: 'As listed for each item',
        nextVisit: listed.map((r) => r.next).filter(Boolean).sort()[0],
        nextBasis: 'What kind of equipment it is; How it came out this time',
      },
      { by: robin, got: erin, lines: (r) => ({ earth: r.earth || 'N/A', rcdMs: r.rcdMs || 'N/A', ...(r.result === 'Fail' ? { polarity: 'N/A', irV: 'N/A', ir: 'N/A', leak: 'N/A', works: 'N/A', next: 'N/A' } : {}) }) },
    )
  if (toaster && pass) {
    Object.assign(toaster, { installed: workday(END - 5), serial: toaster.serial.replace(/\d+$/, (n) => String(Number(n) + 9137)) })
    addTest(toaster, { ...pass, date: toaster.installed, label: String(2051 + plugged.length), note: 'A new one, in place of the one that did not pass.' }, 12)
  }
  // every circuit was tested, those of the last year again with the rest
  for (const c of [newest, alarm]) c.test = {}
  for (const x of p.points) if (x.circuitId === alarm.id || x.circuitId === newest.id) x.test = {}
  tested(p, on)
  // what was found is on the job for good, and is put right
  p.observations = [{ id: uid(), code: 'C1', text: 'A blank was missing from the front of DB-2, so live parts could be touched. A new one was put in the same day.', where: '', on: { t: 'board', id: board('DB-2').id }, created: thatDay(on), resolved: true }]

  trade.prices = pricesOf(p)
  priced(p, trade, {
    title: 'Test and inspection',
    intro: 'Inspect and test the whole building, the car park and its lights, and give you a report on each part. We will do each floor before anybody is in.',
    lines: [
      ['Inspection and test of all three floors, the café and the car park, with a report', 2280],
      ['Fire alarm: the six-monthly visit', 185],
      ['Emergency lights: the yearly test, for the full three hours', 240],
      ['Fire extinguishers: the yearly service', 95],
      ['Everything that plugs in tested, with a list', 145],
    ],
    sent: 60,
    yes: 55,
    invoiced: 27,
    paid: true,
  })
  // two more chargers, shown in the car park beside the ones that are there
  p.wishes = [23.2, 26].map((x) => ({ id: uid(), kind: 'ev-post', buildingId: grounds.id, levelId: grounds.levels[0].id, x, y: -5.2, h: 1, angle: 0 }))
  priced(p, trade, { title: 'Two more chargers in the car park', intro: 'Two more charging posts at the front, on a circuit each, where you showed us.', shows: true, sent: 4 })

  issued(p, settings, 'eicr:full', on, {
    occupier: p.client.name,
    reason: 'It is five years since the building was rewired.',
    inspDateFrom: rounds[0],
    inspDateTo: on,
    wiringAge: '5',
    alterations: 'Yes',
    alterationsAge: 'Under 1 year',
    recordsAvailable: 'Yes',
    lastInspection: DONE_UP,
    extent: 'All three floors, the café, the car park and its lights.',
    agreedLimitations: 'Cables in the walls and over the ceilings were looked at only where a cover or a tile was off.',
    // so nobody can say of all of them how they run and what guards them
    ...Object.fromEntries(['6.14.1', '6.14.2', '7.11.1', '7.11.2'].map((n) => [chkKey('inspFull', n), 'LIM'])),
    agreedWith: 'Erin Cole',
    operationalLimitations: 'None',
    generalCondition: 'Good. The boards and the wiring are clean, labelled and looked after. One blank was missing from DB-2, and was put in while we were there.',
    overall: 'SATISFACTORY',
    nextInspectionDate: addMonths(on, 60),
    nextReason: 'Offices, well kept',
    [remKey('inspFull', '4.12')]: 'Isolation at every board, 400 V at those on three phases, and “Fire alarm: do not switch off”',
    [askKey('inspFull', '6.21')]: 'The main panel and the three floor boards, at both ends of the cables between them',
    [askKey('inspFull', '5.21')]: 'Two points on every circuit, on all three floors',
    [askKey('inspFull', '8.1.2')]: 'Local',
    [askKey('inspFull', '8.2.2')]: 'Local',
    [askKey('inspFull', '9.6')]: 'All nine in the café, and two in the toilets on each floor',
  })
  issued(
    p,
    settings,
    'fire-service',
    on,
    {
      fireCategory: 'L4',
      zones: '4 / 1',
      systemDetails: `Addressable, and new on ${dateText(LIVE)}`,
      extent: 'All of the fire alarm: the ways out on all three floors, the café, the boardroom, and the rooms with the main panel and the computers.',
      visitDate: on,
      visitType: 'Six-monthly',
      visitCovers: 'Periodic inspection and test',
      [askKey('inspected', '1.20')]: 'None needed: there have been none',
      [askKey('tested', '2.18')]: '100%',
      [askKey('tested', '2.19')]: '50%',
      workDone: 'Every call point and half of the detectors tried, one floor at a time, and the sounders with them. The panel and its battery tested with the mains on and off. No parts were needed.',
      defects: 'None',
      generalCondition: 'Good. It is clean, and nothing has been changed since it was put in.',
      overall: 'SATISFACTORY',
      systemOperational: 'Yes',
      falseAlarms: '0',
      falseAlarmRate: '0',
      defectsReported: 'N/A',
      logEntered: 'Yes',
      nextVisit: addMonths(on, 6),
      related: `${working.number}, the commissioning, and the log book`,
    },
    { got: erin },
  )
  // a floor an evening, the top one first, so that there is always light on the other two
  const evening = new Map(floors.map((l, i) => [l.id, rounds[3 - i]]))
  issued(
    p,
    settings,
    'el-periodic',
    on,
    {
      ...EMERGENCY,
      extent: 'All of the emergency lights and signs on the three floors, and the one outside the front door.',
      autoTest: 'No',
      commissioned: dateText(LIT),
      systemMaker: 'Oakfield',
      systemMakerPhone: '01632 960 510',
      systemInstaller: 'Carter Electrical',
      systemInstallerPhone: settings.company.phone,
      modifiedSince: 'None',
      deviations: 'None',
      visitDate: rounds[3],
      testType: 'Annual full duration',
      overall: 'SATISFACTORY',
      systemOperational: 'Yes',
      defects: 'None',
      nextInterval: '1 year',
      nextVisit: addMonths(rounds[3], 12),
    },
    { got: erin, lines: (r) => ({ date: evening.get(p.points.find((x) => x.id === r.rid)!.levelId), test: 'Full duration', which: 'Annual', notes: 'Lit for the three hours' }) },
  )
  // and the short one that there is every month, the first since
  const SHORT = workday(4)
  issued(p, settings, 'el-monthly', SHORT, { ...EMERGENCY, elCount: String(p.assets.filter((a) => a.kind === 'emergency-pack').length), visitDate: SHORT, onBattery: '5', overall: 'SATISFACTORY', nextVisit: addMonths(SHORT, 1) }, { by: robin, lines: () => ({ minutes: '5' }) })
  // the register goes by the yearly one, or every light would be down as due the whole year round
  for (const a of p.assets) if (a.kind === 'emergency-pack') a.nextDue = addMonths(rounds[3], 12)

  noted(p, [
    { ago: END, kind: 'note', client: true, on: { t: 'board', id: board('Main panel').id }, text: 'If a whole floor is off, look here first: each floor has a switch of its own, with its name beside it.' },
    { ago: END, kind: 'note', client: true, on: { t: 'point', id: point('Fire alarm panel').id }, text: 'The key to the panel is at reception, in the top drawer. Turn it before you press anything.' },
    { ago: END, kind: 'snag', done: true, client: true, on: { t: 'board', id: board('DB-2').id }, text: 'A blank was missing from the front of it. A new one was put in the same day.' },
    { ago: 41, kind: 'waiting', who: 'Erin Cole', done: true, on: { t: 'job' }, text: 'When each floor can be off. Before nine, one floor a day, and the café after two.' },
    { ago: END, kind: 'note', on: { t: 'circuit', id: circuit('Server cabinet').id }, text: 'Not to be turned off without a word with their computer people first.' },
  ])
  photographed(p, [
    ['harbour-front', { t: 'job' }, 'The front, from across Quay Street', END],
    ['db-2', { t: 'board', id: board('DB-2').id }, 'DB-2 in the riser, with its cover back on', END],
    ['office-floor', { t: 'level', id: p.buildings[0].levels[1].id }, 'The first floor, before anybody was in', END],
    ['harbour-night', { t: 'circuit', id: circuit('Car park lights').id }, 'The car park with its lights on', END],
  ])
  explained(
    p,
    'Where each floor is turned off',
    END,
    [
      { file: 'step-panel', view: 'walk', on: { t: 'board', id: board('Main panel').id }, name: 'Main panel', marks: [{ t: 'ring', x: 0.492, y: 0.475, r: 0.08 }], words: 'The main panel is in the plant room, on the ground floor. Each floor has a switch of its own here: push it down, and that floor is off.' },
      { file: 'step-floor', view: 'walk', on: { t: 'board', id: board('DB-1').id }, name: 'DB-1', marks: [{ t: 'ring', x: 0.491, y: 0.476, r: 0.075 }], words: 'On the floor itself, each part has its own switch. This is the board for the first floor, in the comms room. The other two are straight above and below it.' },
    ],
    { client: true },
  )
  p.share = { ...defaultShare(), dayLog: true }
}
