// The business in the film for commercial customers: Harbour Group, with its offices, its shops and its stores, looked after by
// Carter Electrical. All of it is made up. Only in the films' copy of the app.
import { filmOffice } from '../model/film'
import { newProject } from '../model/ops'
import type { ID, Party, Project, Settings } from '../model/types'
import type { PaperKind } from '../model/papers'
import type { Role } from '../account/state'
import { certify, day, job, party, price, pricesFor } from './firm'
import type { Account } from './account'
import type { Row } from './server'

export const HARBOUR = party('Harbour Group', 'sites@harbour.example', '01632 960 270', 'Harbour House, Quay Street\nWestbury', 'BA13 4YZ')
/** Its places: what they are called, where they are, how many years ago they were last tested and how many it holds good for, how many days from now it runs out, and how big it is. */
const PLACES: [name: string, address: string, postcode: string, years: number, due: number, size: number][] = [
  ['Shop, 12 High Street', '12 High Street\nWestbury', 'BA13 3YY', 5, 19, 0.24],
  ['Quay Café', '1 Quay Street\nWestbury', 'BA13 4YZ', 5, 236, 0.17],
  ['Warehouse, Low Farm Road', 'Unit 4, Low Farm Road\nWestbury', 'BA13 4ZZ', 3, 402, 0.62],
  ['Shop, 3 Market Place', '3 Market Place\nWestbury', 'BA13 3ZY', 5, 655, 0.28],
  ['Station Road depot', '9 Station Road\nWestbury', 'BA13 3XX', 3, 731, 0.45],
  ['Shop, 27 Church Street', '27 Church Street\nWestbury', 'BA13 3XY', 5, 884, 0.21],
  ['Mill Lane workshop', 'Unit 2, Mill Lane\nWestbury', 'BA13 4YY', 3, 960, 0.38],
  ['Shop, 8 Orchard Parade', '8 Orchard Parade\nWestbury', 'BA13 4XX', 5, 1102, 0.26],
  ['Garden centre, Low Farm', 'Low Farm\nWestbury', 'BA13 4ZX', 5, 1263, 0.55],
  ['Shop, 40 High Street', '40 High Street\nWestbury', 'BA13 3YX', 5, 1410, 0.19],
  ['Training rooms, Station Road', '15 Station Road\nWestbury', 'BA13 3XW', 5, 1588, 0.33],
]
const back = (iso: string, n: number) => `${Number(iso.slice(0, 4)) - n}${iso.slice(4)}`.replace(/02-29$/, '02-28')

export function business(h: {
  settings: Settings
  made: Account
  kept: (p: Project, days: number) => Row
  copy: (p: Project, to: Party, days: number) => Row
  paper: (p: Project, title: string | undefined, kind: PaperKind, to: Party, days: number, x?: Row) => Row
  ask: (from: Row, about: Row | undefined, x: Row) => Row
  person: (id: ID, role: Role, p: Pick<Party, 'name' | 'email' | 'phone'>, x?: Row) => Row
  paying: (x: Row) => Row
  id: (n: number) => ID
  ago: (days: number) => string
  weekday: (days: number) => string
}): Account {
  const s = h.settings, t = s.trade!
  const them = h.person(h.id(41), 'customer', { ...HARBOUR, name: 'Erin Cole' }, { created_at: h.ago(900), agreed_at: h.ago(899) })
  const office = job('film-office' as ID, 'Harbour House', HARBOUR, { from: filmOffice() })
  const grounds = office.buildings.find((b) => b.grounds) ?? office.buildings.at(-1)!
  // two more chargers, shown in the car park beside the ones that are there
  office.wishes = [23.2, 26].map((x, i) => ({ id: `film-charger-${i}`, kind: 'ev-post', buildingId: grounds.id, levelId: grounds.levels[0].id, x, y: -5.2, h: 1, angle: 0 }))
  Object.assign(t.prices, Object.fromEntries(Object.entries(pricesFor(office)).filter(([k]) => !(k in t.prices))))
  price(office, t, { title: 'Two more chargers in the car park', intro: 'Two more charging posts at the front, on a circuit each, where you showed us.', shows: true, sent: 2 })
  const eicr = (p: Project, on: string, due: string, what: string, extent: string) =>
    certify(p, s, 'eicr', on, { reason: 'The last report was due', inspDateFrom: on, inspDateTo: on, extent, agreedLimitations: 'Computers and the server cabinet were left on.', generalCondition: 'Good. The boards and the wiring are clean, labelled and looked after.', overall: 'SATISFACTORY', nextInspectionDate: due, premisesDescription: what }, office)
  eicr(office, day(-190), day(-190 + 1826), 'Offices', 'All three floors, the car park and its lights')
  const rest = PLACES.map(([name, address, postcode, years, due, size], i) => {
    const p = job(`film-place-${i}` as ID, name, HARBOUR, { from: Object.assign(newProject(name), { premises: 'commercial' }), address, postcode })
    const next = day(due)
    eicr(p, back(next, years), next, name.split(',')[0], 'The whole of the building')
    // its drawing: as much of an office as it is big
    Object.assign(p, { buildings: office.buildings, boards: office.boards.slice(0, Math.max(1, Math.round(size * 5))), circuits: office.circuits.slice(0, Math.round(office.circuits.length * size)), points: office.points.slice(0, Math.round(office.points.length * size)), cables: [], assets: office.assets.slice(0, 3) })
    return p
  })
  const copies = [h.copy(office, HARBOUR, 2), ...rest.map((p, i) => h.copy(p, HARBOUR, 40 + i * 9))]
  return {
    ...h.made,
    me: them.id,
    tables: {
      ...h.made.tables,
      profiles: [...h.made.tables.profiles, them],
      memberships: [...h.made.tables.memberships, h.paying({ customer_id: them.id, monthly_pence: 1000 })],
      jobs: [office, ...rest].map((p, i) => h.kept(p, i)),
      copies,
      papers: [h.paper(office, 'Two more chargers in the car park', 'quote', HARBOUR, 2)],
      requests: [h.ask(them, copies[2], { kind: 'work', title: 'A socket behind the counter', details: 'For the new till.', place: 'Counter', status: 'accepted', day: h.weekday(5), answer: 'No problem. I will be there before you open.', answered_at: h.ago(1), created_at: h.ago(2) })],
    },
  }
}
