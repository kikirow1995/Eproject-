// The other eleven places of the people at Harbour House: shops, a café, stores and workshops, each with its last report and the day
// that the next is due. Nothing is drawn of any of them. Each was tested, though, so what its report says of its circuits hangs together.

import { addMonths } from '../../certs/due'
import { addBoard, addCircuit, newProject, uid } from '../ops'
import { say, SUPPLY_BOXES } from '../supply'
import type { Circuit, Party, Project, Settings } from '../types'
import { comesIn, issued, tested, workday } from './finish'
import { LEFT } from './furniture'

export const HARBOUR: Party = { name: 'Harbour House Ltd', address: 'Harbour House, Quay Street\nWestbury', postcode: 'BA13 4YZ', phone: '01632 960 270', email: 'erin@harbour.example' }

/** A circuit of one of them: what it is wired as, what it is called, how long it is in metres, how many things are on it, and what it takes where that is known. */
type Run = [template: string, name: string, length: number, points: number, ib?: number]

const SHOP: Run[] = [
  ['lights', 'Lights, shop floor', 34, 14, 2.4],
  ['lights', 'Lights, stock room and toilet', 22, 5, 0.9],
  ['lights', 'Window and sign', 16, 6, 1.2],
  ['ring', 'Sockets, shop floor', 52, 9],
  ['ring', 'Sockets, stock room', 36, 6],
  ['radial20', 'Shutter', 9, 1, 6],
  ['immersion', 'Water heater', 14, 1],
]
const CAFE: Run[] = [
  ['lights', 'Lights, tables', 26, 11, 1.6],
  ['lights', 'Lights, kitchen', 18, 6, 0.9],
  ['ring', 'Sockets, tables', 44, 7],
  ['ring', 'Sockets, kitchen', 30, 8],
  ['radial20', 'Fridges', 16, 3, 8],
  ['radial20', 'Dishwasher', 12, 1, 13],
  ['radial20', 'Coffee machine', 11, 1, 12],
  ['motor', 'Extractor fan', 13, 1],
]
const STORES: Run[] = [
  ['lights', 'High lights, north', 48, 8, 2.6],
  ['lights', 'High lights, south', 52, 8, 2.6],
  ['lights', 'Lights, office and toilet', 21, 4, 0.8],
  ['ring', 'Sockets, walls', 68, 10],
  ['ring', 'Sockets, office', 32, 6],
  ['radial20', 'Roller shutter', 15, 1, 8],
  ['motor', 'Heaters', 24, 2],
]
export const WORKSHOP: Run[] = [
  ['lights', 'Lights, workshop', 40, 10, 2.2],
  ['lights', 'Lights, office', 17, 3, 0.6],
  ['ring', 'Sockets, benches', 58, 10],
  ['ring', 'Sockets, office', 28, 4],
  ['motor', 'Compressor', 16, 1],
  ['radial20', 'Roller shutter', 13, 1, 8],
]
const ROOMS: Run[] = [
  ['lights', 'Lights, rooms 1 and 2', 33, 12, 1.8],
  ['lights', 'Lights, hall and toilets', 24, 7, 0.9],
  ['ring', 'Sockets, room 1', 41, 8],
  ['ring', 'Sockets, room 2', 43, 8],
  ['radial20', 'Projectors', 19, 2, 4],
  ['immersion', 'Water heater', 11, 1],
]

/** The room that the board of each is in: the first of these that it has a circuit for. */
const BOARD_IN = ['stock room', 'kitchen', 'office', 'hall']
const boardIn = (has: readonly Run[]) => BOARD_IN.find((room) => has.some(([, name]) => name.includes(room)))!.replace(/^./, (x) => x.toUpperCase())

/** What each is called, where it is, how many years its report holds good for, in how many days from now that is up, and what is in it. `more` is how much longer its runs are than those written above. */
const PLACES: [name: string, address: string, postcode: string, years: number, due: number, has: Run[], more?: number][] = [
  ['Shop, 12 High Street', '12 High Street\nWestbury', 'BA13 3YY', 5, 19, SHOP],
  ['Quay Café', '1 Quay Street\nWestbury', 'BA13 4YZ', 5, 236, CAFE],
  ['Warehouse, Low Farm Road', 'Unit 4, Low Farm Road\nWestbury', 'BA13 4ZZ', 3, 402, STORES, 1.1],
  ['Shop, 3 Market Place', '3 Market Place\nWestbury', 'BA13 3ZY', 5, 655, SHOP, 1.08],
  ['Station Road depot', '9 Station Road\nWestbury', 'BA13 3XX', 3, 731, STORES, 0.86],
  ['Shop, 27 Church Street', '27 Church Street\nWestbury', 'BA13 3XY', 5, 884, SHOP, 0.9],
  ['Mill Lane workshop', 'Unit 2, Mill Lane\nWestbury', 'BA13 4YY', 3, 960, WORKSHOP],
  ['Shop, 8 Orchard Parade', '8 Orchard Parade\nWestbury', 'BA13 4XX', 5, 1102, SHOP, 1.04],
  ['Garden centre, Low Farm', 'Low Farm\nWestbury', 'BA13 4ZX', 5, 1263, [...SHOP, ['radial20', 'Glasshouse pumps', 38, 2, 5]], 1.12],
  ['Shop, 40 High Street', '40 High Street\nWestbury', 'BA13 3YX', 5, 1410, SHOP, 0.84],
  ['Training rooms, Station Road', '15 Station Road\nWestbury', 'BA13 3XW', 5, 1588, ROOMS],
]

/** What every report on a place of business says that has nothing wrong with it. */
export const NOTHING_WRONG = {
  inspDateTo: 'N/A',
  alterations: 'Not apparent',
  extent: 'The whole of the building. At least one point on every final circuit was opened to look at its connections.',
  agreedLimitations: 'Cables in the walls and over the ceilings were not seen, as nothing was to be opened up while the building was in use.',
  operationalLimitations: 'None',
  generalCondition: 'Good. The board and the wiring are clean, labelled and looked after.',
  overall: 'SATISFACTORY',
  nextReason: 'Well kept',
}

/** The report on a place that nothing is drawn of. `i`: which of them it is, as no two read alike. */
export function reported(p: Project, settings: Settings, on: string, has: readonly Run[], says: Record<string, unknown>, i: number, more = 1): void {
  issued(p, settings, 'eicr', on, { inspDateFrom: on, ...NOTHING_WRONG, ...says }, { from: asItWas(p, has, more, i, on), stands: { [BOARD]: `${boardIn(has)}, Ground floor` } })
}

/** A job for each, there for its certificate and nothing else. */
export function otherPlaces(settings: Settings): Project[] {
  return PLACES.map(([name, address, postcode, years, due, has, more = 1], i) => {
    const p = newProject(name)
    Object.assign(p, { premises: 'commercial', only: 'certs', client: { ...HARBOUR }, siteAddress: address, sitePostcode: postcode, example: 'work' } satisfies Partial<Project>)
    const lasts = Math.round(years * 365.25)
    const on = workday(lasts - due)
    const says = {
      occupier: HARBOUR.name,
      reason: 'The last report had run out.',
      wiringAge: String(6 + ((i * 5) % 14)),
      recordsAvailable: 'Yes',
      // up a few days before, whatever day of the week that was
      lastInspection: workday(2 * lasts - due + 5),
      agreedWith: 'Erin Cole',
      nextInspectionDate: addMonths(on, 12 * years),
      ...(years < 5 ? { nextReason: 'Hard use' } : {}),
    }
    reported(p, settings, on, has, says, i, more)
    return p
  })
}

const BOARD = 'Distribution board'
/** What was there to be tested: its supply, its board and its circuits, by their lengths. */
function asItWas(place: Project, has: readonly Run[], more: number, i: number, on: string): Project {
  const p = structuredClone(place)
  delete p.only
  const { id: buildingId, levels } = p.buildings[0]
  Object.assign(p.supply, { ...comesIn((14 + (i % 4) * 3) / 100), how: 'Measurement' })
  say(p.supply, ...SUPPLY_BOXES)
  const board = addBoard(p, { buildingId, levelId: levels[0].id, x: 1, y: 0, h: 1.6, angle: LEFT }, { name: BOARD, ways: 12, fedBy: 'origin', mainRating: 100, spd: true, make: 'Oakfield 12-way metal' })
  const wired = has.map(([template, name, length, , ib]) => addCircuit(p, board.id, template, { name, lengthOverride: Math.round(length * more), ...(ib ? { ib } : {}) } satisfies Partial<Circuit>))
  tested(p, on)
  wired.forEach((c, k) => {
    // no two of them trip in just the same time
    if (c.test.rcdMs) c.test.rcdMs = 19 + ((i * 3 + k * 5) % 14)
    // there to be counted, and nothing else: where they are is not known
    for (let n = has[k][3]; n; n--) p.points.push({ id: uid(), kind: c.kind === 'lighting' ? 'batten' : 'socket2', label: '', notes: '', test: {}, circuitId: c.id, buildingId, levelId: levels[0].id, x: 0, y: 0, h: 0, angle: 0 })
  })
  return p
}
