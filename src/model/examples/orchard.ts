// The house that four of the builds start from: the example house (demo.ts), with what somebody who lives in it, or who tests it, would
// look for there and not find. It is put right here and not in the example itself, because a great deal else is measured against that one.

import { buildDemo } from '../demo'
import { rewireLighting } from '../lighting'
import { addPoint } from '../ops'
import { putOnRegister } from '../site'
import type { Cable, ID, Leg, Placed, Point, Project } from '../types'
import { asOnShelf, comesIn, finder } from './finish'
import { BOTTOM, LEFT, RIGHT, TOP } from './furniture'
import { byWayOf, type Corner, FACE, inOrder } from './laid'

/**
 * The example house, put right. `asFitted`: two of its sockets are still where they were first put, too near the sink and behind the bed: in the
 * build that is part way through they are the two that have to be moved.
 */
export function orchardHouse(asFitted = false): Project {
  const p = buildDemo()
  const [house] = p.buildings
  const [ground, first] = house.levels
  const { point, circuit } = finder(p)
  const put = (circuitId: ID, kind: string, label: string, x: number, y: number, h: number, angle: number) => addPoint(p, kind, { buildingId: house.id, levelId: ground.id, x, y, h, angle }, circuitId, undefined, { label })
  const move = (label: string, to: Partial<Placed>) => Object.assign(point(label), to)

  // ── the alarms: one in the room that people sit in, as well as on the ways out of the house, and one for the fumes of the boiler, across the room from it and over the height of the door
  const alarms = circuit('Smoke & heat alarms').id
  for (const x of [put(alarms, 'smoke', 'Living room smoke alarm', 3.4, 2, 2.4, 0), put(alarms, 'co', 'Boiler CO alarm', 6.3, 6.5, 2.15, LEFT)]) putOnRegister(p, { pointId: x.id })
  inOrder(p, alarms, ['Hall smoke alarm', 'Living room smoke alarm', 'Kitchen heat alarm', 'Boiler CO alarm', 'Landing smoke alarm'])

  // ── the sockets: one behind the television, one for whatever stands on the worktop beyond the cooker, and a fused spur for a hood over it. The ring goes round the house once, without going back on itself
  const sockets = circuit('Sockets — ground floor').id
  put(sockets, 'socket2', 'TV socket', 4.5, 2.6, 0.45, RIGHT)
  put(sockets, 'socket2', 'Kitchen worktop 3', 4.7, 4, 1.1, TOP)
  put(sockets, 'fcu', 'Cooker hood spur', 3.2, 4, 1.1, TOP)
  put(sockets, 'cooker-hood', 'Cooker hood', 4.02, 4, 1.7, TOP)
  const front = ['Utility socket', 'Study socket 1', 'Study socket 2', 'Hall socket', 'TV socket', 'Living socket 1', 'Living socket 2', 'Living socket 3']
  const back = ['Dining socket', 'Kitchen worktop 1', 'Kitchen worktop 2', 'Kitchen worktop 3', 'Kitchen socket']
  inOrder(p, sockets, [...front, ...back], [['Utility socket', 'Boiler FCU (spur)'], ['Kitchen worktop 2', 'Cooker hood spur'], ['Cooker hood spur', 'Cooker hood']], true)
  // the washing machine is beside the socket that it is plugged into, and not across the room from it. Whoever tested it in the example has never been here
  const washer = p.assets.find((a) => a.name === 'Washing machine')!
  Object.assign(washer, { x: 8.6, y: 4.6, angle: RIGHT - Math.PI / 2, circuitId: sockets, pat: [] })
  asOnShelf(washer, 'washing-machine')
  const compressor = p.assets.find((a) => a.name === 'Air compressor')!
  asOnShelf(compressor, 'compressor-small')
  compressor.model = '50 L 1.5 kW'
  // beside the beds, and not behind them
  move('Bed 1 socket 3', { y: 0.36 })
  move('Bed 3 socket 1', { y: 1.05 })
  if (!asFitted) {
    move('Kitchen worktop 2', { x: 2.8 })
    move('Bed 2 socket 1', { y: 6.3 })
  }

  // ── the bathroom: its fan is on the wall to the garden, and not on the one to the next bedroom
  move('Bathroom fan', { x: 4.2, y: 7, h: 2.3, angle: BOTTOM })
  rewireLighting(p, circuit('Lights — first floor').id)

  Object.assign(p.supply, comesIn(0.18))
  p.boards[0].make = 'Oakfield 14-way metal'
  p.boards[1].make = 'Oakfield 4-way metal'

  // ── its doors: those of the rooms open into them, and the one at the back opens inwards. None of them opens over a switch, or into the way of another
  const other = 'other' as const
  for (const [level, x, y, how] of [
    [ground, 6.3, 1.2, { swing: other }],
    [ground, 6.3, 3.2, { hinge: other }],
    [ground, 6.3, 5.6, { hinge: other }],
    [ground, 7.9, 7, { hinge: other, swing: other }],
    [first, 3.5, 3.2, { swing: other }],
    [first, 2.6, 3.7, { hinge: other }],
    [first, 5, 4.2, { hinge: other }],
    [first, 6.3, 1.8, { swing: other }],
    [first, 6.3, 3.8, { swing: other }],
  ] as const)
    Object.assign(level.openings.find((o) => o.kind === 'door' && o.x === x && o.y === y)!, how)
  return p
}

/**
 * The cables to the lights in the garden, laid where they can be found again: through the wall behind the switch, out beside the patio, along the
 * far edge of it, and round the edge of the lawn to the border, `bed` down the garden. The lights at the front, if there are any, are fed round the
 * side of the house and along the front of it. As the app would lay them they would go straight across the lawn, and under the house.
 */
export function roundTheGarden(p: Project, bed: number): void {
  const { point, circuit } = finder(p)
  const lit = circuit('Garden lights').id
  const [back, near, far, flowers] = ['Garden lights switch', 'Lawn lamp post 1', 'Lawn lamp post 2', 'Flower bed light'].map(point)
  const front = p.points.find((x) => x.label === 'Path light')
  flowers.y = bed
  const out = new Set(p.points.filter((x) => x.circuitId === lit && x !== back).map((x) => x.id))
  const outdoors = p.cables.filter((k) => out.has(k.b.id))
  const lay = (from: Point, to: Point, corners: Corner[], through?: Leg) => {
    // the one that comes to it now is the one that it has: it does the same work from wherever it starts
    const k = outdoors.find((x) => x.b.id === to.id)!
    k.a = { t: 'p', id: from.id }
    byWayOf(p, k, corners, through && { from: through })
  }
  lay(back, near, [[back.x, back.y + FACE], [back.x, 7.45], [8.75, 7.45], [8.75, near.y]], { in: 'direct', levelId: back.levelId, h: back.h })
  lay(near, far, [])
  lay(far, flowers, [[0.35, far.y], [0.35, bed]])
  if (front) lay(near, front, [[9.45, near.y], [9.45, -0.45], [front.x, -0.45]])
  for (const k of outdoors) Object.assign(k, { outside: 'buried', outsideAt: 0.6 } satisfies Partial<Cable>)
}
