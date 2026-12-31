// The two builds that everybody can have: a house to look round and try things on, and a small site. They were put together for that
// (demo.ts), and are finished here as the others are. In the house one thing is wrong on purpose, for somebody to find.

import { addMonths } from '../../certs/due'
import { v } from '../../geom/geom'
import { day } from '../../tour/firm'
import { placeAuto } from '../auto'
import { buildSiteDemo } from '../demo'
import { addGround } from '../ground'
import { addCircuit, addPoint, setCircuitKind, uid } from '../ops'
import { defaultShare } from '../share'
import { addRoad } from '../site'
import type { Building, ID, Leg, Placed, Project } from '../types'
import { CHARGER, EMERGENCY } from './answers'
import { carter } from './carter'
import { asOnShelf, AT_HOME, backToPanel, bySpells, comesIn, daysSince, explained, finder, furnish, garageDoor, issued, knownLoads, logged, noted, ON_THE_LOOP, photographed, picsOf, plated, plugsTested, priced, pricesOf, registered, settled, tested, thatDay, untested, workday, workdays, type Spell } from './finish'
import { BOTTOM, FITTED, LEFT, LIVED_IN, MILL, RIGHT } from './furniture'
import { HANDS } from './hands'
import { powerOff } from './house'
import type { Made } from './index'
import { byWayOf, type Corner, FACE } from './laid'
import { orchardHouse, roundTheGarden } from './orchard'

// ───────────────────────── the house ─────────────────────────

/** 14 Orchard Close. A new consumer unit, a charger and lights in the garden went in, and then all of it was tested: one socket in the garage reads higher than it should. */
export function orchardClose(): Made {
  const built = orchardHouse()
  Object.assign(built, { example: 'house', observations: [], notes: 'An example. Look round it, try things on it, and see if you can find the socket that is not right.' } satisfies Partial<Project>)
  Object.assign(built.supply, comesIn(0.21))
  roundTheGarden(built, 15.2)
  // from the drive, between the house and the garage, and along the front of the house
  addGround(built, 'gravel', [v(4.9, -1.2), v(12.5, -1.2), v(12.5, 7.4), v(9, 7.4), v(9, 0), v(4.9, 0)], { name: 'Path to the front door' })
  untested(built)
  knownLoads(built, AT_HOME)
  garageDoor(built.buildings[1])
  const p = settled(built)
  const [house, garage] = p.buildings
  const grounds = p.buildings.find((b) => b.grounds)!
  furnish(p, house.id, house.levels[0].id, [...FITTED.ground, ...LIVED_IN.ground])
  furnish(p, house.id, house.levels[1].id, [...FITTED.first, ...LIVED_IN.first])
  furnish(p, garage.id, garage.levels[0].id, LIVED_IN.garage)
  furnish(p, grounds.id, grounds.levels[0].id, LIVED_IN.garden)

  const { settings, trade } = carter({ cert: 40, quote: 27, invoice: 17 })
  const { point, circuit, board } = finder(p)
  const END = 12
  const on = workday(END)
  const bench = point('Workbench socket')
  const cracked = point('Bed 2 socket 2')
  logged(
    p,
    'alteration',
    END,
    [
      [2, 'The old consumer unit isolated, and what it feeds traced. The way to the garage and round the lawn marked out.', [100]],
      [2, 'Trench dug beside the patio and round the lawn, 600 mm deep, and the cables laid in it.', [100, 45]],
      [2, 'The cable is through to the garage and up to the charger. Trenches filled in.', [100, 85], 'Rain until eleven.'],
      [2, 'New consumer unit in, and a board in the garage. The lights in the garden stood and wired.', [100, 100, 60]],
      [2, 'The charger is on the garage wall. The old wiring looked over for the report: a cracked socket in bedroom 2 changed for a new one.', [100, 100, 100]],
      [1, 'Every circuit tested, and the smoke and heat alarms, and everything that plugs in. The workbench socket in the garage reads higher than it should: written up, to be put right.', [100, 100, 100, 100, 100]],
    ],
    on,
  )
  tested(p, on, undefined, bench.id)
  // what was found: one put right the day before, and the other still to be. Over half an ohm in a joint is a hundred watts of heat with a heater plugged in, so it is more than something to look into
  const found = { where: '', created: thatDay(on) }
  p.observations = [
    { ...found, id: uid(), code: 'C1', text: 'The front of the socket was cracked, so live parts could be touched. Changed for a new one.', on: { t: 'point', id: cracked.id }, item: '5.25', resolved: true },
    { ...found, id: uid(), code: 'C2', text: 'The readings at the workbench socket are about 0.6 ohm higher than they should be. That is a loose connection, there or at the socket before it, which would get hot with a heavy load on it.', on: { t: 'point', id: bench.id }, item: '5.21', resolved: false, from: `f:${bench.circuitId}` },
  ]
  registered(p, /^(smoke|heat|co|ev)$/)
  const older = /^(boiler|appliance|machine|alarm)$/
  const theirs = /^(appliance|machine)$/
  plated(p, (a) => ({ installed: older.test(a.kind ?? '') ? day(-1720) : on, last: theirs.test(a.kind ?? '') ? day(-1720) : a.kind === 'boiler' ? day(-318) : on }))
  plated(p, (a) => ({ installed: on, model: /garage/i.test(a.name) ? '4-way metal board' : '14-way metal board' }), (a) => !!a.boardId)
  plugsTested(p, on)

  trade.prices = pricesOf(p)
  priced(p, trade, {
    intro: 'A new consumer unit, a board and a car charger in the garage, and lights in the garden. Then a test of the whole house, with a report.',
    lines: [
      ['New consumer unit, with surge protection, and a board in the garage', 1180],
      ['Car charger on the garage wall', 940],
      ['Lights in the garden, with the cable in the ground', 620],
      ['Test of every circuit and of the alarms, with a certificate and a report', 260],
    ],
    sent: 40,
    yes: 36,
    invoiced: END - 1,
    paid: true,
  })
  // a new consumer unit is a new start for every circuit on it, so the certificate covers the old ones as well as the new
  const wiring = issued(p, settings, 'eic', on, { workType: 'Addition and alteration to an existing installation', extent: 'A new consumer unit with every circuit of the house on it, the cable to the garage with a board there, a car charger, and the lights in the garden.', existingComments: 'Sound, but for the workbench socket in the garage: see the report on the whole house.', nextInspection: '10 years' })
  const report = issued(p, settings, 'eicr', on, {
    reason: 'So that everything in the house has been tested, along with what is new.',
    // the old wiring was looked over on the day before it was all tested
    inspDateFrom: workdays(END, 2)[0],
    inspDateTo: on,
    wiringAge: '12',
    alterations: 'Yes',
    alterationsAge: 'Under 1 year',
    recordsAvailable: 'No',
    lastInspection: 'N/A',
    extent: 'The whole of the house, the garage and the garden. At least one point on every final circuit was opened to look at its connections.',
    agreedLimitations: 'Cables in the walls, under the floors and over the ceilings were not seen, as nothing was to be taken up or opened for it.',
    agreedWith: 'Mr A. Sample',
    operationalLimitations: 'None',
    generalCondition: 'Good, but for one socket in the garage that reads higher than it should. A socket in bedroom 2 with a cracked front was changed for a new one while we were there.',
    overall: 'UNSATISFACTORY',
    nextInspectionDate: addMonths(on, 120),
    nextReason: 'A home that its owners live in, once the socket has been put right',
  })
  issued(
    p,
    settings,
    'fire-domestic-service',
    on,
    {
      visitDate: on,
      visitType: 'Annual',
      fireGrade: 'D1',
      fireCategoryDom: 'LD2',
      extent: 'Five mains alarms, linked by cable: smoke in the hall, in the living room and on the landing, heat in the kitchen, and carbon monoxide in the utility room by the boiler.',
      overall: 'SATISFACTORY',
      workDone: 'Each one dusted, and tried with its button and with smoke or heat, on the mains and with the mains off.',
      defects: 'None',
      related: `The report on the wiring, ${report.number}`,
      nextVisit: addMonths(on, 12),
    },
    // the batteries are sealed in, and none of them has gone off for nothing
    { got: HANDS.sample, none: ['10', '13'] },
  )
  issued(
    p,
    settings,
    'ev',
    on,
    { ...CHARGER, evLocation: 'On the side of the garage, by its door', evMode: 'Mode 3 — tethered', evLoadHow: 'Clamp on the meter tails, set to 100 A', evDnoDate: workday(34), evDnoRef: 'EV-26-51907', evCert: wiring.number },
    { got: HANDS.sample },
  )
  noted(p, [
    { ago: END, kind: 'note', client: true, on: { t: 'board', id: board('Consumer unit').id }, text: 'What each switch feeds is written under the lid. If one keeps dropping, leave it off and ring us.' },
    { ago: END, kind: 'note', client: true, on: { t: 'circuit', id: circuit('Garden lights').id }, text: 'The cable to the garden lights is 600 mm down, along the edge of the patio and the lawn. Ask before you dig there.' },
    { ago: END + 1, kind: 'snag', done: true, on: { t: 'point', id: cracked.id }, text: 'The front of this one was cracked. A new one is on.' },
    { ago: END, kind: 'note', on: { t: 'point', id: bench.id }, text: 'Reads about 0.6 ohm more than the cable to it should. A loose connection, by the look of it.' },
  ])
  photographed(p, [
    ['living-room', { t: 'room', id: finder(p).room('Living room').id }, 'The living room, from the hall', END],
    ['board-close', { t: 'board', id: board('Consumer unit').id }, 'The new consumer unit, finished and labelled', END],
    ['trench', { t: 'circuit', id: circuit('Garden lights').id }, 'The cable to the garden, with tape over it, before the trench was filled in', daysSince(p, 1)],
  ])
  powerOff(p, END, { t: 'board', id: board('Consumer unit').id }, 'board-close')
  const at = { on: { t: 'point' as const, id: bench.id }, name: bench.label }
  explained(p, 'Finding what is wrong in the garage', END, [
    { file: 'step-bench', view: 'walk', ...at, marks: [{ t: 'ring', x: 0.518, y: 0.489, r: 0.05 }], words: 'This is the last socket on the garage circuit, over the workbench. It reads about 0.6 ohm more than the cable to it should.' },
    { file: 'step-finder', view: 'plan', ...at, marks: [{ t: 'ring', x: 0.587, y: 0.208, r: 0.035 }, { t: 'arrow', x: 0.54, y: 0.45, x2: 0.643, y2: 0.45 }], words: 'The two before it read as they should. So it is the cable between socket 2 and this one, or the connections at either end of it. Turn the circuit off, and look at both.' },
  ])
  p.share = { ...defaultShare(), dayLog: true }
  return { p, pics: picsOf(p) }
}

// ───────────────────────── the site ─────────────────────────

/** Each of its three buildings, stage by stage, and then what is out of doors: the order in which a job lists them. */
const SPELLS: Spell[] = [
  ...([['Unit A', [[0, 1], [1, 4], [5, 3], [8, 1], [11, 1], [13, 1]]], ['Unit B', [[3, 1], [4, 3], [7, 2], [9, 1], [11, 1], [13, 1]]], ['the gatehouse', [[5, 1], [6, 1], [8, 1], [9, 1], [12, 1], [13, 1]]]] as [string, [number, number][]][]).flatMap(([where, days]) =>
    days.map(([from, long], k): Spell => [from, long, ['Set-up', 'First fix', 'Second fix', 'Board and bonding', 'Testing', 'Snags and labels'][k], where]),
  ),
  [0, 4, 'Trench dug for the pillar, and ducts laid across the yard road'],
  [3, 3, 'The pillar mounted and its cable pulled through, and the cable to the gatehouse laid in its trench'],
  [6, 4, 'Lamp posts, chargers and the gate stood and wired'],
  [12, 2, 'Everything outside tested'],
]
const LONG = 14

/** The example site, with what somebody who works there would look for and not find, and with its cables where they can be found again. It is measured against as it was, so it is put right here, as the house is in orchard.ts. */
function theYard(): Project {
  const p = buildSiteDemo()
  const [unitA, unitB, gatehouse] = p.buildings
  const { circuit, board, point } = finder(p)
  const at = (b: Building, x: number, y: number, h: number, angle = 0): Placed => ({ buildingId: b.id, levelId: b.levels[0].id, x, y, h, angle })

  // a light in the room that the supply comes in at, and lights that stay on when the power fails: by the ways out and outside them, within two metres of each call point and extinguisher, by the boards, and by the fire alarm panel
  placeAuto(p, 'batten', at(unitA, 11, 6, 3.2))
  placeAuto(p, 'switch1', at(unitA, 11.8, 8, 1.2, BOTTOM))
  const [inA, inB] = [circuit('Lighting').id, circuit('Lighting 2').id]
  for (const [on, b, x, y, h = 3.2] of [[inA, unitA, 5.8, 7.2], [inA, unitA, 10, 1], [inA, unitA, 11, 7.2], [inA, unitA, 11, 8.21, 2.4], [inA, unitA, 6.6, 8.21, 2.5], [inB, unitB, 6.2, 7.2], [inB, unitB, 1.2, 4], [inB, unitB, 7.1, 8.21, 2.5]] as const) addPoint(p, 'emergency-light', at(b, x, y, h), on)
  for (const [on, b, x] of [[inA, unitA, 4.5], [inB, unitB, 5]] as const) addPoint(p, 'exit-sign', at(b, x, 8, 3, BOTTOM), on)

  // the switch in the gatehouse is on the side of the door that opens
  Object.assign(gatehouse.levels[0].openings.find((o) => o.kind === 'door')!, { hinge: 'other' })
  // two sockets there want no ring of 32 A, on a board that has no more than that behind it
  const few = circuit('Sockets 3')
  setCircuitKind(p, few.id, 'radial')
  few.ocpd.rating = 20
  p.cables = p.cables.filter((k) => k.circuitId !== few.id || k.b.t === 'p')
  for (const c of p.circuits) if (c.kind === 'ev') c.rcdType = 'B'
  // the lane is a public one and has its name; this is the way in from it
  p.roads!.find((r) => r.name === 'Mill Lane access road')!.name = 'Access road'
  // and from the yard road on to the shutter of the other unit
  addRoad(p, 'parking', [v(17.75, 8), v(29, 8), v(29, 14.9), v(17.75, 14.9)]).name = 'Yard of Unit B'
  // the panel of the fire alarm was on the register, and nothing fed it. It has a supply of its own, in cable that lasts in a fire, and no RCD that could put it off; and what is on its loop is drawn as well
  p.assets = p.assets.filter((a) => a.kind !== 'fire-panel')
  const alarm = addCircuit(p, board('Main switchboard').id, 'smoke', { name: 'Fire alarm', cable: 'fp', csa: 1.5, cpc: 1.5, method: 'C', rcd: false, ocpd: { type: 'MCB', curve: 'B', rating: 6, ka: 10 }, phase: 'L3', notes: ON_THE_LOOP })
  addPoint(p, 'fire-panel', at(unitA, 9, 0.9, 1.5, LEFT), alarm.id, undefined, { label: 'Fire alarm panel' })
  alarm.color = '#f43f5e'
  for (const [kind, x, y, h, angle] of [['smoke', 12, 2.8, 3.2, 0], ['smoke', 10, 5, 3.2, 0], ['call-point', 10.2, 8, 1.4, BOTTOM], ['sounder', 9, 4.8, 2.6, RIGHT], ['heat', 6.8, 4, 3.2, 0], ['call-point', 6.7, 8, 1.4, BOTTOM], ['heat', 2.2, 4, 3.2, 0]] as const) addPoint(p, kind, at(unitA, x, y, h, angle), alarm.id)
  backToPanel(p, alarm.id)
  // what the rest on the register is plugged in to
  for (const [name, from] of [['Compressor', 'Sockets'], ['Pillar drill', 'Sockets'], ['Extract fan unit', 'Sockets 2'], ['Gate and barrier controller', 'Sockets 3']]) p.assets.find((a) => a.name === name)!.circuitId = circuit(from).id
  for (const [name, like] of [['Compressor', 'compressor-large'], ['Pillar drill', 'pillar-drill']]) asOnShelf(p.assets.find((a) => a.name === name)!, like)
  // what is on one phase only is shared out between the three
  circuit('Industrial socket').phase = 'L2'
  // the gatehouse was on a phase of its own on the main switchboard, and is fed from the pillar now, which has the one
  circuit('Gatehouse').phase = 'L1'
  // these go through the wall and on in the ground, where a cable carries the least: two in ducts, and the one to the gatehouse laid in its trench
  for (const [name, method] of [['Feeder pillar FP1', 'D1'], ['Unit B', 'D1'], ['Gatehouse', 'D2']] as const) circuit(name).method = method
  // it is a breaker that the main switchboard is turned off by, and not a switch
  board('Main switchboard').mainBs = 'BS EN 60947-2'
  for (const [name, make] of [['Main switchboard', 'Oakfield panel board, 250 A'], ['Feeder pillar FP1', 'Oakfield steel pillar'], ['DB-B', 'Oakfield 12-way, three-phase'], ['DB-GH', 'Oakfield 6-way metal']]) board(name).make = make

  // ── the cables: out through the wall behind the main switchboard, and from the pillar along the edges of the car park and the yard road. As they come they would go straight, under the cars and the gatehouse
  const through = (b: Building): Leg => ({ in: 'direct', levelId: b.levels[0].id, h: 1.5 })
  const lay = (from: ID, to: ID, corners: Corner[], how?: { from?: Leg; to?: Leg }) => byWayOf(p, p.cables.find((k) => k.a.id === from && k.b.id === to)!, corners, how)
  const [main, pillar] = [board('Main switchboard').id, board('Feeder pillar FP1').id]
  lay(main, pillar, [[13 + FACE, 6], [14, 6]], { from: through(unitA) })
  lay(main, board('DB-B').id, [[13 + FACE, 6], [19 - FACE, 6]], { from: through(unitA), to: through(unitB) })
  const alongThePark = (x: number): Corner[] => [[13.1, 9.2], [13.1, 9.8], [x, 9.8]]
  lay(pillar, board('DB-GH').id, [...alongThePark(-9.4), [-9.4, 14.5], [-9 - FACE, 14.5]], { to: through(gatehouse) })
  for (const [from, to, corners] of [
    [pillar, 'EXT-LC-001', [[13.1, 9.2], [13.1, 15.4]]],
    [pillar, 'EXT-GT-001', [...alongThePark(-5.6), [-5.6, 16.6]]],
    [pillar, 'EXT-EV-001', alongThePark(2)],
    [pillar, 'EXT-EV-002', alongThePark(5)],
    // round the gatehouse, by way of the draw pit at the gate
    ['EXT-LC-003', 'EXT-LC-004', [[-5.4, 15.4], [-5.4, 17], [-11, 17]]],
    ['EXT-LC-003', 'EXT-BL-001', [[-4, 13.6]]],
    ['EXT-LC-003', 'EXT-BL-002', [[-4.8, 15.4]]],
    ['EXT-LC-004', 'EXT-SGN-001', [[-12.5, 15.4]]],
  ] as [string, string, Corner[]][])
    lay(from === pillar ? pillar : point(from).id, point(to).id, corners)
  return p
}

/** Mill Lane Business Park: two units and a gatehouse, with a road, a car park and lights between them. */
export function millLane(): Made {
  const built = theYard()
  // begun again, as a finished job. A supply of this size has more behind it than a house has, and thicker tails
  delete built.progress
  Object.assign(built, { example: 'plots', notes: 'An example of a site. Each building has its own code, boards and equipment. The roads, the lamp posts and the pillar belong to the site itself.' } satisfies Partial<Project>)
  Object.assign(built.supply, { fuseBs: 'BS 88-2', ...comesIn(0.11, 3), tailsCsa: 95, earthCsa: 50, bondCsa: 25 } satisfies Partial<Project['supply']>)
  knownLoads(built, { 'Sockets 3': 13 })
  const p = settled(built)
  const [a, b, gatehouse] = p.buildings
  furnish(p, a.id, a.levels[0].id, MILL.unitA)
  furnish(p, b.id, b.levels[0].id, MILL.unitB)
  furnish(p, gatehouse.id, gatehouse.levels[0].id, MILL.gatehouse)

  const { settings, trade } = carter({ cert: 44, quote: 28, invoice: 18 })
  const { circuit, board, point } = finder(p)
  const END = 9
  const on = workday(END)
  logged(p, 'install', END, bySpells(LONG, SPELLS, (going) => Math.min(4, 1 + going.length), { 2: 'Waiting for the covers of the draw pits. Due tomorrow.', 8: 'Two of the posts came a day late.' }), on)
  tested(p, on)
  registered(p, /^(emergency-light|exit-sign|fire-panel)$/)
  // the fire panel and the machines were there before
  const older = /^(fire-panel|machine)$/
  plated(p, (x) => ({ installed: older.test(x.kind ?? '') ? day(-1690) : on, last: older.test(x.kind ?? '') ? day(-121) : on, ...(x.name === 'Pillar drill' ? { model: '16 mm, floor standing' } : x.name === 'Extract fan unit' ? { model: 'Wall fan, 0.4 m' } : x.name === 'Main switchboard' ? { model: 'Panel board, 250 A' } : x.name === 'DB-B' ? { model: '12-way, three-phase' } : x.name === 'DB-GH' ? { model: '6-way metal board' } : {}) }))

  trade.prices = pricesOf(p)
  priced(p, trade, {
    intro: 'The electrics of the two units and the gatehouse, and the lights, the gate and the car chargers outside.',
    lines: [
      ['Unit A: main switchboard, lighting, sockets, and supplies for a machine and the fire alarm', 4850],
      ['Unit B: a board, lighting and sockets', 3240],
      ['Gatehouse: a board, a light, sockets and a heater', 980],
      ['Outside: a pillar, ducts and cable, six lamp posts, the gate, the sign and two chargers', 9400],
      ['Testing, with a certificate for all of it', 640],
    ],
    sent: 52,
    yes: 44,
    invoiced: END - 2,
    paid: true,
  })
  const wiring = issued(p, settings, 'eic', on, { workType: 'New installation', extent: 'The whole of the site: Unit A, Unit B and the gatehouse with their boards, the supply to the fire alarm panel, the feeder pillar, the lamp posts, the gate, the sign and two car chargers. All of the wiring is new.', nextInspection: '5 years' }, { stands: { 'Feeder pillar FP1': 'Site grounds: beside Unit A' } })
  issued(
    p,
    settings,
    'el-completion',
    on,
    { ...EMERGENCY, workIs: 'New', extent: 'Unit A and Unit B: by the ways out and outside them, by the boards, and by the fire alarm panel.', nextVisit: addMonths(on, 12), photometric: 'Authenticated spacing data', related: `The drawings, the maker’s spacing tables, the log book, and ${wiring.number} for the wiring` },
    // each of them is one storey of open rooms, with no toilets
    { none: ['D4b', 'D4e', 'D6c'] },
  )
  // one for each of the two chargers. Both are behind the fuse of the pillar, with the lights, the gate and the gatehouse
  for (const [charger, tag, where, ref] of [['EV charger', 'EXT-EV-001', 'nearer the gate', '51466'], ['EV charger 2', 'EXT-EV-002', 'nearer the pillar', '51467']])
    issued(
      p,
      settings,
      'ev',
      on,
      { ...CHARGER, evLocation: `In the car park in front of Unit A: the post ${where}`, evMode: 'Mode 3 — socket-outlet', evLoadHow: 'Clamp on the cable to the feeder pillar, set to 63 A. It turns both chargers down', evDnoDate: workday(38), evDnoRef: `EV-26-${ref}`, evCert: wiring.number },
      { scope: [circuit(charger).id], of: p.assets.find((x) => x.pointId === point(tag).id)!.id, got: HANDS.kit },
    )
  noted(p, [
    { ago: END, kind: 'note', client: true, on: { t: 'board', id: board('Feeder pillar FP1').id }, text: 'Everything outside is fed from this pillar. The key to it is in the gatehouse.' },
    { ago: END, kind: 'note', client: true, on: { t: 'circuit', id: circuit('Site lighting').id }, text: 'Each post has a sensor of its own, so they come on one by one as it gets dark.' },
    { ago: END, kind: 'note', client: true, on: { t: 'point', id: point('Fire alarm panel').id }, text: 'The alarm was here before, and your fire alarm company looks after it. Only the supply to its panel is new.' },
    { ago: daysSince(p, 9), kind: 'snag', done: true, on: { t: 'circuit', id: circuit('Gate').id }, text: 'The gate stopped half way. The limit switch was set too short.' },
    { ago: daysSince(p, 2), kind: 'waiting', who: 'Groundworkers', done: true, on: { t: 'job' }, text: 'Covers for the draw pits.' },
  ])
  photographed(p, [
    ['mill-yard', { t: 'job' }, 'The yard after dark, with every post lit', END],
    ['board-mill', { t: 'board', id: board('Feeder pillar FP1').id }, 'Inside the feeder pillar, finished and labelled', END],
    ['trench', { t: 'circuit', id: circuit('Gatehouse').id }, 'The cable to the gatehouse, with tape over it, before the trench was filled in', daysSince(p, 4)],
  ])
  const at = { on: { t: 'board' as const, id: board('Feeder pillar FP1').id }, name: 'Feeder pillar FP1' }
  explained(
    p,
    'Turning off what is outside',
    END,
    [
      { file: 'step-yard', view: '3d', ...at, marks: [{ t: 'ring', x: 0.5, y: 0.51, r: 0.06 }], words: 'The lights, the gate and the chargers are fed from this pillar, beside Unit A. The key is in the gatehouse.' },
      { file: 'board-mill', view: 'photo', ...at, marks: [{ t: 'ring', x: 0.304, y: 0.55, r: 0.055 }], words: 'Each has a switch of its own, with its name over it. This red one turns off all of them, and the gatehouse with them.' },
    ],
    { client: true },
  )
  p.share = { ...defaultShare(), dayLog: true }
  return { p, pics: picsOf(p) }
}
