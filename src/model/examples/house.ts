// 8 Orchard Road, Pat Lowe's house: rewired from end to end, with a board in the garage, a car charger, and lights in the garden.
// Finished and paid for, as Pat has it (`home`), or in the middle of the job, as the electrician has it (`trade`).

import { addMonths } from '../../certs/due'
import { chkKey } from '../../certs/schema'
import { rectPoly, v } from '../../geom/geom'
import { day, PAT } from '../../tour/firm'
import { addGround } from '../ground'
import { rewireLighting } from '../lighting'
import { addPoint, uid } from '../ops'
import { defaultShare } from '../share'
import { groundsPlace } from '../site'
import type { ID, NoteOn, Project, Settings, Trade } from '../types'
import { CHARGER, ONE_TESTER, SOUND_METER } from './answers'
import { carter } from './carter'
import { AT_HOME, begun, daysSince, explained, finder, furnish, garageDoor, issued, knownLoads, logged, noted, photographed, picsOf, plated, plugsTested, priced, pricesOf, registered, settled, tested, tracedFrom, untested, workday, workdayIn, workdays, type Day, type PicFile } from './finish'
import { BOTTOM, FITTED, LIVED_IN } from './furniture'
import { HANDS } from './hands'
import type { Made } from './index'
import { orchardHouse, roundTheGarden } from './orchard'

const box = (x0: number, y0: number, x1: number, y1: number) => rectPoly(v(x0, y0), v(x1, y1))

/** The example house, stood on a street: its garage turned to face the road, with a drive, a path to the door, and a garden at the front and the back. `partWay`: it is still being wired. */
function onTheStreet(partWay: boolean): Project {
  const p = orchardHouse(partWay)
  Object.assign(p, { name: '8 Orchard Road', client: { ...PAT }, siteAddress: PAT.address, sitePostcode: PAT.postcode, observations: [] } satisfies Partial<Project>)
  const [house, garage] = p.buildings
  Object.assign(garage, { rotation: 180, origin: v(16.1, 6.5) })
  p.ground = []
  for (const [kind, shape, name] of [
    ['patio', box(0, 7, 9, 10), 'Patio'],
    ['lawn', box(0, 10, 17.3, 17), 'Back lawn'],
    ['gravel', box(9, 0.2, 12.5, 10), 'Side path'],
    ['lawn', box(12.5, 6.5, 17.3, 10), 'Lawn behind the garage'],
    ['gravel', box(16.1, 0.5, 17.3, 6.5), 'Path beside the garage'],
    ['bed', box(0, 17, 17.3, 18), 'Back border'],
    ['lawn', box(-1, -6.2, 4.8, -0.5), 'Front lawn'],
    ['lawn', box(6.6, -6.2, 11.8, -0.5), 'Front lawn, right'],
    ['bed', box(-1, -0.5, 4.8, 0), 'Front border'],
    ['bed', box(6.6, -0.5, 9, 0), 'Front border, right'],
    ['paving', box(4.9, -7, 6.5, 0), 'Front path'],
    ['paving', box(12, -7, 16.6, 0.5), 'Drive'],
    ['paving', box(-1, -8.8, 17.3, -7), 'Pavement'],
    ['fence', [v(0, 7), v(0, 18), v(17.3, 18), v(17.3, 0.5)], undefined],
    ['hedge', [v(-1, -6.5), v(4.6, -6.5)], undefined],
    ['hedge', [v(6.8, -6.5), v(11.7, -6.5)], undefined],
  ] as const)
    addGround(p, kind, [...shape], name ? { name } : {})
  // the way through to the living room is an opening here, and has no door. It stops short of the stairs, or they would have a post in it
  Object.assign(house.levels[0].openings.find((o) => o.x === 4.5 && o.y === 0.5)!, { kind: 'gap', height: 2.1, width: 0.84 })
  garageDoor(garage)
  const { point, circuit } = finder(p)
  // three low lights up the front path, with the lights in the garden
  const lit = circuit('Garden lights')
  const ids = [-1.6, -3.7, -5.8].map((y) => addPoint(p, 'bollard-light', groundsPlace(p, v(4.55, y), 0.3), lit.id, undefined, { label: 'Path light' }).id)
  const back = point('Garden lights switch').id
  p.switching.find((g) => g.switches.includes(back))?.lights.push(...ids)
  rewireLighting(p, lit.id)
  roundTheGarden(p, 17.4)
  // the garage is further round than it was, so its sockets are in a cable a size up, or the volts at the far one would be too low
  Object.assign(circuit('Garage sockets'), { csa: 4, cpc: 1.5 })
  untested(p)
  knownLoads(p, AT_HOME)
  // the plans that it was traced from, under the drawing
  if (partWay) house.levels.forEach((level, i) => tracedFrom(level, i ? 'plan-first' : 'plan-ground', { x: 5.179, y: 3.423 }, 112, `8 Orchard Road, ${level.name.toLowerCase()}.pdf`))
  return settled(p)
}

const EXTENT = 'Full rewire of the house and the garage: a new consumer unit, a board in the garage, every circuit, the smoke and heat alarms, a car charger, and the lights in the garden and up the front path.'
const INTRO = 'Rewire the house and the garage, with a new consumer unit, linked alarms, a car charger, and lights in the garden and up the front path. Test it all, and certify it.'

/** Both ways, it begins the same. */
const FIRST_FIX: Day[] = [
  [2, 'Floors up in the hall and on the landing. The old wiring isolated and taken out room by room, with one circuit left on for the fridge.', [60]],
  [2, 'The old board is off. A temporary supply for the kettle and the tools.', [100, 4]],
  [3, 'Boxes cut in upstairs. The first-floor ring is run under the floor.', [100, 18]],
  [2, 'Lights and alarms upstairs, and the shower cable down to the utility room.', [100, 34]],
  [2, 'Boxes cut in downstairs. The ring and the lights are run.', [100, 52]],
  [3, 'The kitchen: cooker circuit, worktop sockets and downlights. Trench dug to the garage, 600 mm deep.', [100, 72]],
  [2, 'Armoured cable laid to the garage and down the garden, with tape over it, and the trench filled in.', [100, 86], 'Half a day lost to the rain.'],
]
/** The sixth of them is the day that the trench was open and the kitchen walls were cut. */
const TRENCH = 5

export function orchardRoad({ finished }: { finished: boolean }): Made {
  const p = onTheStreet(!finished)
  const { settings, trade } = carter(finished ? { cert: 2, quote: 21, invoice: 11 } : { cert: 39, quote: 23, invoice: 12 })
  Object.assign(p, { ref: finished ? 'J-2291' : 'J-2319', notes: 'The whole house and the garage, with a charger on the drive.', example: finished ? 'home' : 'trade' } satisfies Partial<Project>)
  const [house, garage] = p.buildings
  const grounds = p.buildings.find((b) => b.grounds)!
  furnish(p, house.id, house.levels[0].id, [...FITTED.ground, ...LIVED_IN.ground])
  furnish(p, house.id, house.levels[1].id, [...FITTED.first, ...LIVED_IN.first])
  furnish(p, garage.id, garage.levels[0].id, LIVED_IN.garage)
  furnish(p, grounds.id, grounds.levels[0].id, LIVED_IN.garden)
  if (finished) handedOver(p, settings, trade)
  else halfWay(p, settings, trade)
  return { p, pics: picsOf(p) }
}

/** What is Pat's own, and was there before: how old each is, and when it was last looked at. */
function pats(p: Project, on: string) {
  plated(p, (a) => (a.kind === 'boiler' ? { installed: day(-1530), last: day(-58) } : { installed: day(-790) }), (a) => /^(boiler|appliance|machine)$/.test(a.kind ?? ''))
  plugsTested(p, on)
}

// ───────────────────────── as Pat has it ─────────────────────────

function handedOver(p: Project, settings: Settings, trade: Trade) {
  const { point, circuit, board, room } = finder(p)
  const [house] = p.buildings
  const END = 21
  const on = workday(END)
  logged(
    p,
    'install',
    END,
    [
      ...FIRST_FIX,
      [2, 'The garage: its board, sockets and lights, and the cable for the charger. First fix is done.', [100, 100]],
      [2, 'Second fix upstairs: sockets, switches and lights on.', [100, 100, 45]],
      [2, 'Second fix downstairs. The cooker and the shower are connected.', [100, 100, 80]],
      [2, 'Lights up the front path and in the garden. The charger is on the garage wall.', [100, 100, 100, 30]],
      [2, 'New consumer unit in and labelled. Water and gas bonded.', [100, 100, 100, 100, 20]],
      [2, 'Every circuit tested, and the alarms and the charger tried. Everything that plugs in tested as well. The certificates are written, and gone through with Pat.', [100, 100, 100, 100, 100, 100]],
    ],
    on,
  )
  tested(p, on)
  registered(p, /^(smoke|heat|co|ev|bollard-light)$/)
  pats(p, on)
  plated(p, (a) => ({ installed: on, ...(a.kind === 'distribution-board' ? { model: /garage/i.test(a.name) ? '4-way metal board' : '14-way metal board' } : {}) }), (a) => !a.make || !!a.pointId || !!a.boardId)
  // what Pat has asked for since: a socket and a light behind the sofa, shown where they are to go
  p.wishes = ([['socket2', 3.3, 0.45], ['wall-light', 1.3, 1.8]] as const).map(([kind, x, h]) => ({ id: uid(), kind, buildingId: house.id, levelId: house.levels[0].id, x, y: 4, h, angle: BOTTOM }))
  trade.prices = pricesOf(p)
  priced(p, trade, { intro: INTRO, sent: 74, yes: 70, invoiced: END - 1, paid: true })
  priced(p, trade, { title: 'Socket and wall light in the living room', intro: 'A double socket and a wall light on the back wall of the living room, where you showed us.', shows: true, sent: 3 })
  const wiring = issued(p, settings, 'eic', on, { workType: 'New installation', extent: `${EXTENT} None of the old wiring is left.`, nextInspection: '10 years' })
  issued(
    p,
    settings,
    'fire-domestic',
    on,
    {
      workIs: 'New',
      fireGrade: 'D1',
      fireCategoryDom: 'LD2',
      extent: 'Five mains alarms, linked by cable: smoke in the hall, in the living room and on the landing, heat in the kitchen, and carbon monoxide in the utility room by the boiler.',
      // they are on a circuit of their own, which in most homes they are not
      [chkKey('commissioning', '12')]: '✓',
      spl: '88',
      instSound: SOUND_METER,
      related: 'The maker’s instructions for each alarm',
      workCert: wiring.number,
      nextVisit: addMonths(on, 12),
    },
    { got: HANDS.pat },
  )
  issued(p, settings, 'ev', on, { ...CHARGER, evLocation: 'On the garage wall, beside the drive', evMode: 'Mode 3 — tethered', evLoadHow: 'Clamp on the meter tails, set to 100 A', evDnoDate: workday(66), evDnoRef: 'EV-26-48213', evCert: wiring.number }, { got: HANDS.pat })
  noted(p, [
    { ago: END, kind: 'note', client: true, on: { t: 'board', id: board('Consumer unit').id }, text: 'What each switch feeds is written under the lid. If one keeps dropping, leave it off and ring us.' },
    { ago: END, kind: 'note', client: true, on: { t: 'point', id: point('Hall smoke alarm').id }, text: 'All five alarms go off together. Press the button on any one of them once a month.' },
    { ago: END, kind: 'note', client: true, on: { t: 'circuit', id: circuit('Garden lights').id }, text: 'The cable to the garden lights is 600 mm down, along the edge of the patio and the lawn. Ask before you dig there.' },
    { ago: 9, kind: 'snag', done: true, client: true, on: { t: 'point', id: point('Landing light').id }, text: 'The landing light kept flickering. A connection in it was loose: made good, and tested again.' },
    { ago: 40, kind: 'waiting', who: 'Gas engineer', done: true, on: { t: 'room', id: room('Utility').id }, text: 'The boiler flue has to be moved before the board can go up under it.' },
    { ago: 47, kind: 'note', on: { t: 'room', id: room('Hall').id }, text: 'The joists over the hall run front to back: cables go between them, and only cross them at the ends.' },
  ])
  photographed(p, [
    ['house-front', { t: 'job' }, 'The front, with the new light over the door', END],
    ['living-room', { t: 'room', id: room('Living room').id }, 'The living room from the hall, with its new switch', END],
    ['board-orchard', { t: 'board', id: board('Consumer unit').id }, 'The new consumer unit, finished and labelled', END],
    ['trench', { t: 'circuit', id: circuit('Garage sub-main').id }, 'The cable to the garage, with tape over it, before the trench was filled in', daysSince(p, TRENCH)],
    ['landing-light', { t: 'point', id: point('Landing light').id }, 'The landing light, as Pat sent it to us', 10],
  ])
  const lid = { t: 'board' as NoteOn, id: board('Consumer unit').id }
  powerOff(p, END, lid, 'board-orchard')
  p.share = { ...defaultShare(), dayLog: true }
}

/** How the power is turned off, and on again: for whoever lives there. `lid` is the picture of their own board, because the address is on it. */
export function powerOff(p: Project, ago: number, on: { t: NoteOn; id: ID }, lid: PicFile): void {
  explained(
    p,
    'Turning the power off, and on again',
    ago,
    [
      { file: 'step-power', view: 'walk', on, name: 'Consumer unit', marks: [{ t: 'ring', x: 0.512, y: 0.432, r: 0.075 }], words: 'The consumer unit is in the utility room, on your left as you come in from the kitchen.' },
      { file: lid, view: 'photo', on, name: 'Consumer unit', marks: [{ t: 'ring', x: 0.198, y: 0.612, r: 0.055 }], words: 'This red one is the main switch. Push it down, and the house, the garage and the garden are all off.' },
      { file: lid, view: 'photo', on, name: 'Consumer unit', marks: [{ t: 'ring', x: 0.327, y: 0.618, r: 0.04 }, { t: 'arrow', x: 0.42, y: 0.44, x2: 0.35, y2: 0.56 }], words: 'To turn off one circuit, push down its own switch. If one has dropped by itself, push it right down first, and then up until it clicks.' },
    ],
    { client: true },
  )
}

// ───────────────────────── as the electrician has it ─────────────────────────

/** What has been put on and tested so far, on the last two days that were worked. The rest is run, or still to be done. */
const BEFORE = ['Sockets — ground floor', 'Sockets — first floor', 'Lights — first floor']
const YESTERDAY = ['Cooker', 'Lights — ground floor', 'Smoke & heat alarms']

function halfWay(p: Project, settings: Settings, trade: Trade) {
  const { point, circuit, board, room } = finder(p)
  logged(
    p,
    'install',
    1,
    [
      ...FIRST_FIX,
      [2, 'First fix finished in the utility room. Second fix upstairs: sockets, switches and lights on.', [100, 90, 45, 10]],
      [2, 'The new consumer unit is up. Both rings and the lights upstairs are on, and tested.', [100, 94, 60, 50, 25]],
      [2, 'The cooker, the lights downstairs and the alarms are on, and tested. Everything that plugs in tested before it goes back on.', [100, 96, 74, 60, 50]],
    ],
    workdayIn(9),
  )
  const [before, yesterday] = workdays(1, 2)
  tested(p, before, (c) => BEFORE.includes(c.name))
  tested(p, yesterday, (c) => YESTERDAY.includes(c.name))
  // on the register as far as it has got: the charger and the garage's board are still in their boxes
  p.assets = p.assets.filter((a) => a.kind !== 'ev-point')
  registered(p, /^(smoke|heat|co)$/, (b) => b.name === 'Consumer unit')
  pats(p, yesterday)
  plated(p, (a) => (a.boardId ? { installed: before, model: '14-way metal board' } : { installed: yesterday }), (a) => !!a.boardId || a.kind === 'alarm')
  p.booked = { day: p.progress!.start!, days: 15 }
  p.extras = [
    { id: uid(), text: 'Grommets, 20 mm', qty: 20, at: 'used', day: before },
    { id: uid(), text: 'Glands for the armoured cable, 25 mm', qty: 4, at: 'ordered' },
    { id: uid(), text: 'Back plate for the charger', qty: 1, at: 'order' },
  ]
  trade.prices = pricesOf(p)
  priced(p, trade, { intro: INTRO, sent: 41, yes: 37, parts: [{ part: 'deposit', text: 'Deposit, before the work starts', net: 2400, asked: 36 }] })
  p.status = 'on'
  begun(p, settings, 'eic', { workType: 'New installation', extent: EXTENT, departures: 'None', nextInspection: '10 years', ...ONE_TESTER })
  const [sink, bed] = [point('Kitchen worktop 2'), point('Bed 2 socket 1')]
  noted(p, [
    { ago: 1, kind: 'todo', on: { t: 'circuit', id: circuit('Electric shower').id }, text: 'Connect the shower and its isolator, then test it.' },
    { ago: 1, kind: 'todo', due: workdayIn(3), on: { t: 'board', id: board('Garage CU').id }, text: 'Put the garage board up, and connect the cable from the house.' },
    { ago: 1, kind: 'snag', on: { t: 'point', id: point('Kitchen worktop 1').id }, text: 'The plate does not sit flat on the tiles. Pack it out.' },
    // left wrong on purpose, for the app to find: what to do about it is told in pictures below
    { ago: 1, kind: 'snag', on: { t: 'point', id: sink.id }, text: 'It was put in too near the sink. It has to be 300 mm clear, so it is to be moved.' },
    { ago: 1, kind: 'waiting', who: 'Plasterer', on: { t: 'room', id: room('Bedroom 2').id }, text: 'The wall by the window has to dry before its plates go on.' },
    { ago: 1, kind: 'note', client: true, on: { t: 'job' }, text: 'We are in the garage and the garden from now on. The power will be off in the house from 9 to 11 on the first morning.' },
  ])
  photographed(p, [
    ['board-orchard', { t: 'board', id: board('Consumer unit').id }, 'The new consumer unit, up and labelled', 2],
    ['trench', { t: 'circuit', id: circuit('Garage sub-main').id }, 'The cable to the garage, with tape over it, before the trench was filled in', daysSince(p, TRENCH)],
    ['chase', { t: 'point', id: point('Kitchen worktop 1').id }, 'The wall cut for the two worktop sockets, before it was made good', daysSince(p, TRENCH)],
  ])
  explained(p, 'Two sockets to move', 1, [
    { file: 'step-worktop', view: 'walk', on: { t: 'point', id: sink.id }, name: sink.label, marks: [{ t: 'ring', x: 0.499, y: 0.504, r: 0.045 }, { t: 'arrow', x: 0.55, y: 0.504, x2: 0.608, y2: 0.504 }], words: 'Move this one 200 mm to the right. It has to be 300 mm clear of the sink.' },
    { file: 'step-bedroom', view: 'walk', on: { t: 'point', id: bed.id }, name: bed.label, marks: [{ t: 'ring', x: 0.5, y: 0.683, r: 0.042 }, { t: 'arrow', x: 0.45, y: 0.66, x2: 0.335, y2: 0.66 }], words: 'Move this one to the left of the window. The side of the bed goes across here.' },
  ])
}
