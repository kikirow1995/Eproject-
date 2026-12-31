// Orchard Rise: eight houses for Rowan Homes on a new road, with street lights from a pillar of their own. Each is the example
// house without its garage and its garden. Every plot is finished, tested, certified and handed over.

import { rectPoly, v } from '../../geom/geom'
import { defaultRoof } from '../../geom/roof'
import { placeAuto } from '../auto'
import { copyBuilding } from '../copying'
import { addGround } from '../ground'
import { addBoard, connect, removeBuilding, removeCircuit } from '../ops'
import { defaultShare } from '../share'
import { addRoad, ensureGrounds, nextAssetCode, setBuildKind, typeCode } from '../site'
import type { Building, Circuit, ID, NodeRef, Party, Placed, Project } from '../types'
import { carter } from './carter'
import { AT_HOME, bySpells, comesIn, daysSince, explained, finder, furnish, issued, knownLoads, logged, noted, photographed, picsOf, plated, priced, pricesOf, registered, settled, tested, untested, workdays, type Spell } from './finish'
import { FITTED, LEFT, LIVED_IN, RIGHT } from './furniture'
import type { Made } from './index'
import { byWayOf, type Corner } from './laid'
import { orchardHouse } from './orchard'

const ROWAN: Party = { name: 'Rowan Homes', address: 'Orchard Rise\nWestbury', postcode: 'BA13 4XY', phone: '01632 960 260', email: 'rowan@rowanhomes.example' }

/** What the walls of each are, plot by plot. */
const WALLS = ['brick', 'render', 'brick', 'stone', 'render', 'brick', 'timber', 'brick'] as const
/** The loop impedance where the supply of each comes in, for each has one of its own: the main turns in off the lane, and the further along it, the more of it there is. That of the job is the one at the pillar. */
const INTAKES = [0.16, 0.17, 0.17, 0.19, 0.2, 0.19, 0.22, 0.21]
const PILLAR = 0.15
/** By how many in a hundred a ring in each is longer than it is drawn, or shorter: no two are ever run quite alike. */
const LONGER = [0, 2, -3, 1, -1, 3, -2, 2]
/** How far it is from one house to the next along the road. */
const APART = 14.5

/** The house as it is on every plot: nothing of a house on its own is with it, and nothing of anybody's in it yet. */
function onePlot(): Project {
  const p = orchardHouse()
  for (const c of p.circuits.filter((x) => /^(Garage|EV|Garden)/.test(x.name))) removeCircuit(p, c.id)
  removeBuilding(p, p.buildings.find((b) => b.name === 'Garage')!.id)
  untested(p)
  setBuildKind(p, 'site')
  Object.assign(p, { name: 'Orchard Rise', ref: 'J-2314', client: { ...ROWAN }, siteAddress: 'Orchard Rise, Westbury', sitePostcode: ROWAN.postcode, occupier: '', notes: 'Eight plots and the road. Keys and the pillar key are in the site office.', example: 'site', ground: [], observations: [] } satisfies Partial<Project>)
  // the boiler goes with the house. The rest that was on the register belonged to whoever lived there
  p.assets = p.assets.filter((a) => a.kind === 'boiler')
  const [one] = p.buildings
  Object.assign(one, { name: 'Plot 1', code: 'P1' })
  const charger = placeAuto(p, 'ev', { buildingId: one.id, levelId: one.levels[0].id, x: 9, y: 1.1, h: 1.2, angle: LEFT }, { label: 'EV charge point' })
  p.circuits.find((c) => c.id === charger.circuitId)!.rcdType = 'B'
  furnish(p, one.id, one.levels[0].id, FITTED.ground)
  furnish(p, one.id, one.levels[1].id, FITTED.first)
  return p
}

/** The front gardens, the drives and the back gardens, either side of the road. */
function gardens(p: Project) {
  for (let k = 0; k < WALLS.length / 2; k++)
    for (const side of [1, -1]) {
      const [x0, south] = [k * APART, side > 0]
      const box = (x1: number, y1: number, x2: number, y2: number) => rectPoly(v(x1, Math.min(side * y1, side * y2)), v(x2, Math.max(side * y1, side * y2)))
      const door = x0 + (south ? 5.75 : 3.25)
      const drive = x0 + (south ? 9.7 : -4.2)
      const [left, right] = south ? [x0 - 0.8, x0 + 13.7] : [x0 - 4.6, x0 + 9.9]
      addGround(p, 'lawn', box(south ? x0 - 0.6 : x0, 4.75, door - 0.75, 9.6), { name: 'Front lawn, left' })
      addGround(p, 'lawn', box(door + 0.75, 4.75, x0 + (south ? 9.2 : 9.6), 9.6), { name: 'Front lawn, right' })
      addGround(p, 'paving', box(door - 0.6, 4.7, door + 0.6, 10), { name: 'Path' })
      addGround(p, 'paving', box(drive, 4.7, drive + 3.5, 15), { name: 'Drive' })
      addGround(p, 'patio', box(x0, 17, x0 + 9, 19.4), { name: 'Patio' })
      addGround(p, 'lawn', box(left + 0.2, 19.4, right - 0.3, 27), { name: 'Back lawn' })
      const [near, far] = south ? [left, right] : [right, left]
      addGround(p, 'fence', [v(far, side * 15), v(far, side * 27.2), v(near, side * 27.2), v(near, side * 16)])
    }
}

/** The road with its footpaths, and its lights off a pillar: one cable along the north side of it, and one along the south. */
function street(p: Project) {
  const grounds = ensureGrounds(p)
  const at = (x: number, y: number, h = 0.6): Placed => ({ buildingId: grounds.id, levelId: grounds.levels[0].id, x, y, h, angle: 0 })
  for (const [kind, from, to, name, width] of [
    ['road', v(-18, 0), v(66, 0), 'Orchard Rise', 5.5],
    ['road', v(60, -11), v(60, 11), 'Turning head', 5.5],
    ['path', v(-18, -3.75), v(57.2, -3.75), 'North footpath', 1.9],
    ['path', v(-18, 3.75), v(57.2, 3.75), 'South footpath', 1.9],
  ] as const)
    Object.assign(addRoad(p, kind, [from, to]), { name, width })
  const pillar = addBoard(p, at(-12, -6.2, 1), { name: 'Feeder pillar FP1', kind: 'feeder-pillar', ways: 8, fedBy: 'origin', mainRating: 100, spd: true, make: 'Oakfield steel pillar' })
  const posts = ([[-8, 5.2], [6.5, -5.2], [21, 5.2], [35.5, -5.2], [50, 5.2], [63.6, -5.2]] as const).map(([x, y], i) => placeAuto(p, 'lamp-post', at(x, y), { label: `Lamp post ${i + 1}` }).pointId)
  const lights = p.circuits.find((c) => c.boardId === pillar.id)!
  Object.assign(lights, { name: 'Street lighting', cable: 'swa90', method: 'D1', csa: 10, cpc: 10 })
  // as they come they would be joined one to the next, and the cable would go over the road and back between every two of them
  p.cables = p.cables.filter((k) => k.circuitId !== lights.id)
  const [start, one, two, three, four, five, six]: NodeRef[] = [{ t: 'b', id: pillar.id }, ...posts.map((id): NodeRef => ({ t: 'p', id: id! }))]
  for (const [a, b, corner] of [[start, two, [-12, -5.2]], [two, four], [four, six], [start, one, [-12, 5.2]], [one, three], [three, five]] as [NodeRef, NodeRef, Corner?][]) {
    const k = connect(p, lights.id, a, b)!
    Object.assign(k, { outside: 'duct', outsideAt: 0.6 })
    byWayOf(p, k, corner ? [corner] : [])
  }
}

// ───────────────────────── how it went ─────────────────────────

/** How many days each stage of a plot takes, in the order that they come, with the next plot begun every so many. */
const TAKES = [['Set-up', 1], ['First fix', 5], ['Second fix', 4], ['Board and bonding', 2], ['Testing', 1], ['Snags, certificate and keys', 1]] as const
const EVERY = 4
/** What belongs to no plot. */
const OUTSIDE: Spell[] = [
  [0, 10, 'Ducts down both sides of the road'],
  [21, 7, 'The pillar in, and cable pulled through to the posts'],
  [30, 9, 'Lamp posts stood and wired'],
  [42, 4, 'Street lights tested, and handed over'],
]
const LONG = 46
/** What was done on each of the last days, which are all of the one stage. */
const LAST = ['The posts numbered, and a chart put in the door of the pillar.', 'The street lights tested, post by post.', 'Every post looked at after dark: each came on by itself.', 'The certificate for the street lights written, and all of it handed over.']
const HELD = { 6: 'Waiting for the kerbs before the last duct can go in.', 17: 'The plasterers were still in plot 2 until noon.', 33: 'Too windy to stand any posts after lunch.' }

/** The day of the job on which a stage of a plot is begun. */
const begins = (plot: number, stage: number) => plot * EVERY + TAKES.slice(0, stage).reduce((n, [, long]) => n + long, 0)
const testedOn = (plot: number) => begins(plot, 4)
/** All of plot 1's stages, then all of plot 2's, and so on, with what is outside last: the order in which a job lists them. */
const SPELLS: Spell[] = [...WALLS.flatMap((_, plot) => TAKES.map(([what, long], k): Spell => [begins(plot, k), long, what, `plot ${plot + 1}`])), ...OUTSIDE]
/** Two for each plot that there is wiring to do in, and two for the rest. */
const people = (going: readonly Spell[]) => Math.min(6, 2 + 2 * going.filter(([, , what]) => / fix$/.test(what)).length)

export function orchardRise(): Made {
  const p = onePlot()
  const [one] = p.buildings
  const ids = [one.id, ...WALLS.slice(1).map(() => copyBuilding(p, one.id, { wiring: 'new', mirror: false }))]
  const homes = ids.map((id) => p.buildings.find((b) => b.id === id)!)
  homes.forEach((b, i) => {
    const south = i % 2 === 0
    const x0 = Math.floor(i / 2) * APART
    Object.assign(b, { name: `Plot ${i + 1}`, code: `P${i + 1}`, finish: WALLS[i], roof: defaultRoof(i === 3 || i === 4 ? 'hip' : 'gable'), rotation: south ? 0 : 180, origin: south ? v(x0, 10) : v(x0 + 9, -10) } satisfies Partial<Building>)
    p.boards.find((x) => x.buildingId === b.id)!.name = `Plot ${i + 1} consumer unit`
  })
  // plot 1 is the show home
  furnish(p, one.id, one.levels[0].id, [...LIVED_IN.ground, ['washing-machine', 8.6, 4.6, RIGHT]])
  furnish(p, one.id, one.levels[1].id, LIVED_IN.first)
  gardens(p)
  street(p)
  // in plot 3 the socket that came behind the living room door has been moved under the window, as they asked
  const moved = p.points.find((x) => x.buildingId === homes[2].id && x.label === 'Living socket 1')!
  moved.x = 2.6
  registered(p, /^(smoke|heat|co|ev|lamp-post)$/)
  // what is wired in is on the circuits of its own house: the boiler on the sockets downstairs, and the oven and the hob on the one for the cooker
  for (const a of p.assets) {
    const on = a.kind === 'boiler' ? 'Sockets — ground floor' : a.lib === 'oven' || a.lib === 'hob-induction' ? 'Cooker' : undefined
    if (on) a.circuitId = p.circuits.find((c) => c.name === on && p.boards.some((x) => x.id === c.boardId && x.buildingId === a.buildingId))?.id
  }
  // each numbered for the plot it is in
  for (const a of p.assets) a.tag = ''
  for (const a of p.assets) a.tag = nextAssetCode(p, a.buildingId, typeCode(a), a.id)
  knownLoads(p, AT_HOME)
  const made = settled(p)
  handedOver(made)
  return { p: made, pics: picsOf(made) }
}

/** What is read on a ring, where it is so many in a hundred longer than it is drawn. */
function longer(p: Project, ring: Circuit, hundredths: number) {
  const more = (n?: number) => n && Math.round(n * (100 + hundredths)) / 100
  const { r1, rn, r2, r1r2 } = ring.test
  Object.assign(ring.test, { r1: more(r1), rn: more(rn), r2: more(r2), r1r2: more(r1r2) })
  for (const x of p.points) if (x.circuitId === ring.id && x.test.ringLN !== undefined) Object.assign(x.test, { ringLN: more(x.test.ringLN), ringLE: more(x.test.ringLE) })
}

function handedOver(p: Project) {
  const { settings, trade } = carter({ cert: 5, quote: 24, invoice: 13 })
  const { circuit, board } = finder(p)
  const END = 5
  const dates = workdays(END, LONG)
  const plots = p.buildings.filter((b) => !b.grounds)
  const plotOf = new Map(plots.map((b, i) => [b.id, i]))
  /** The day that whatever is in this building was tested, by the plot it is. What is outside was the last of all. */
  const when = (buildingId: ID) => dates[plotOf.has(buildingId) ? testedOn(plotOf.get(buildingId)!) : LONG - 1]
  const days = bySpells(LONG, SPELLS, people, HELD)
  LAST.forEach((words, i) => (days[LONG - LAST.length + i][1] = words))
  logged(p, 'install', END, days, dates[LONG - 1])
  const feeds = new Map(p.boards.map((b) => [b.id, b.buildingId]))
  // the supply that the job speaks of is the one at the pillar. That of each plot is on the board of the plot
  Object.assign(p.supply, comesIn(PILLAR))
  const intakes = plots.map((_, i) => comesIn(INTAKES[i]))
  for (const b of p.boards) {
    const own = intakes[plotOf.get(b.buildingId) ?? -1]
    if (own) Object.assign(b, { zdb: own.ze, ipf: own.pfc })
  }
  tested(p, dates[LONG - 1])
  for (const c of p.circuits) {
    c.test.date = when(feeds.get(c.boardId)!)
    if (c.test.r1 !== undefined) longer(p, c, LONGER[plotOf.get(feeds.get(c.boardId)!)!])
  }
  plated(p, (a) => ({ installed: when(a.buildingId), ...(a.kind === 'distribution-board' ? { model: '14-way metal board' } : {}) }))

  trade.prices = pricesOf(p)
  priced(p, trade, {
    intro: 'The electrics of eight new houses at Orchard Rise, and the lights along the road.',
    lines: [
      ['Plots 1 to 8: wiring, a consumer unit, sockets, switches and lights in each', 46400],
      ['Plots 1 to 8: linked alarms, and a car charger by the drive', 9120],
      ['Street lights: a feeder pillar, ducts and cable, and six posts', 11850],
      ['Testing, with a certificate for each plot and one for the street lights', 2480],
    ],
    // new homes are zero-rated
    vat: 0,
    sent: 120,
    yes: 112,
    parts: [
      { part: 'part', text: 'Plots 1 to 3, up to second fix, and the ducts', net: 18500, asked: 48 },
      { part: 'part', text: 'Plots 1 to 3 finished, plots 4 to 6 up to second fix, and the pillar', net: 24800, asked: 26 },
    ],
    invoiced: END - 1,
  })

  for (const [i, b] of plots.entries()) {
    const own = p.boards.filter((x) => x.buildingId === b.id).map((x) => x.id)
    issued(p, settings, 'eic', when(b.id), { ze: String(intakes[i].ze), ipf: String(intakes[i].pfc), siteAddress: `${b.name}, Orchard Rise\nWestbury\n${ROWAN.postcode}`, workType: 'New installation', extent: `All of plot ${i + 1}: its consumer unit and every circuit from it, its alarms, and the car charger.`, nextInspection: '10 years' }, { scope: p.circuits.filter((c) => own.includes(c.boardId)).map((c) => c.id) })
  }
  const lights = circuit('Street lighting')
  issued(p, settings, 'eic', dates[LONG - 1], {
    workType: 'New installation',
    premises: 'Other',
    premisesOther: 'Street lighting',
    extent: 'The street lights of Orchard Rise: the feeder pillar, the cable from it in ducts, and six posts.',
    nextInspection: '6 years',
    // a pillar like this has a fuse of its own, smaller than those of the houses
    supplyRating: '63',
    // there are no pipes out there to bond. Those in the houses are on the certificates of the houses
    ...{ bondWater: 'N/A', bondGas: 'N/A', bondMaterial: 'N/A', bondCsa: 'N/A', bondVerified: 'N/A' },
  }, { scope: [lights.id], stands: { 'Feeder pillar FP1': 'Site grounds: at the start of the road, behind the north footpath' } })

  const socket = p.points.find((x) => x.buildingId === plots[2].id && x.label === 'Living socket 1')!
  const moved = daysSince(p, 2 * EVERY + 9)
  noted(p, [
    { ago: END, kind: 'note', client: true, on: { t: 'circuit', id: lights.id }, text: 'Each post has a sensor of its own, so they come on one by one as it gets dark.' },
    { ago: END, kind: 'note', client: true, on: { t: 'building', id: plots[0].id }, text: 'Plot 1 is the show home. Its power is on, and its alarms are live: press the button on any of them to stop them.' },
    { ago: moved, kind: 'snag', done: true, client: true, on: { t: 'point', id: socket.id }, text: 'This socket was behind the door. It has been moved under the window, as you asked.' },
    { ago: daysSince(p, 6), kind: 'waiting', who: 'Groundworkers', done: true, on: { t: 'job' }, text: 'The kerbs by plot 7, before the last duct can go in.' },
    { ago: daysSince(p, 9), kind: 'note', on: { t: 'job' }, text: 'One duct crosses the road in front of the pillar, and one goes under the turning head to post 6. There is a stud in the kerb over each.' },
  ])
  photographed(p, [
    ['street', { t: 'job' }, 'The road from the west end, with every plot finished', END],
    ['board-plot', { t: 'board', id: board('Plot 1 consumer unit').id }, 'The consumer unit in plot 1. The others are the same.', daysSince(p, testedOn(0))],
    ['chase', { t: 'point', id: socket.id }, 'Plot 3: the wall cut to move the socket, before it was made good', moved],
    ['site-before', { t: 'job' }, 'The first morning, with the road and the plots marked out', daysSince(p, 0)],
  ])
  const on = { t: 'board' as const, id: board('Feeder pillar FP1').id }
  explained(
    p,
    'Turning the street lights off',
    END,
    [
      { file: 'step-pillar', view: '3d', on, name: 'Feeder pillar FP1', marks: [{ t: 'ring', x: 0.5, y: 0.507, r: 0.05 }], words: 'The lights are fed from this pillar, at the start of the road behind the north footpath. The key is in the site office.' },
      { file: 'board-pillar', view: 'photo', on, name: 'Feeder pillar FP1', marks: [{ t: 'ring', x: 0.44, y: 0.545, r: 0.04 }], words: 'Push this one down, and all six posts are off. Push it up again when the work is done.' },
    ],
    { client: true },
  )
  p.share = { ...defaultShare(), dayLog: true }
}
