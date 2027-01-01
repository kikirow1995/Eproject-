import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { bbox, levelWalls, pointInPoly, roomForItem } from '../geom/geom'
import { useAccount } from '../account/state'
import { bodyOf, isClear, stoodOn } from '../model/landing'
import { libOf, loadShelf, onRegister, shelfNow } from '../model/library'
import { newProject } from '../model/ops'
import { footprint, looksAlong } from '../model/stand'
import { useStore } from '../model/store'
import type { Asset, Project } from '../model/types'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { describeFloor, describeJob, describeOutside, describeRegister } from './describe'
import { readPlan } from './plan'
import { refsOf } from './refs'
import { pickedOut } from './say'
import { layOut, onShelf, thingNamed } from './things'
import { runTool } from './tools'
import { roomNamed } from './where'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../features/camera', async (real) => ({ ...(await real<typeof import('../features/camera')>()), pictureOf: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))

const now = () => useStore.getState().project!
const ground = (p = now()) => p.buildings.find((b) => !b.grounds)!.levels[0]
const room = (name: string, p = now()) => roomNamed(ground(p), name)!
const inRoom = (name: string, p = now()) => p.assets.filter((a) => roomForItem(ground(p), a)?.id === room(name, p).id)
const called = (name: string, p = now()) => p.assets.filter((a) => a.name.startsWith(name))
const looks = (a: Asset) => ((f) => (Math.abs(f.x) > Math.abs(f.y) ? (f.x > 0 ? 'right' : 'left') : f.y > 0 ? 'bottom' : 'top'))(looksAlong(a))
/** What is in something else, or in a doorway, or before a board. */
const inTheWay = (p = now()) =>
  p.assets.filter((a) => a.lib && !isClear(p, bodyOf(p, a), a, new Set([a.id, ...stoodOn(p, a.id).map((x) => x.id), ...p.assets.filter((x) => stoodOn(p, x.id).some((y) => y.id === a.id)).map((x) => x.id)]))).map((a) => a.name)
const inAWall = (p = now()) => p.assets.filter((a) => a.lib && a.h < 1 && levelWalls(ground(p)).some((w) => footprint(a).some((q) => Math.abs((w.b.x - w.a.x) * (q.y - w.a.y) - (w.b.y - w.a.y) * (q.x - w.a.x)) / Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) < w.thickness / 2 - 0.004 && (q.x - w.a.x) * (w.b.x - w.a.x) + (q.y - w.a.y) * (w.b.y - w.a.y) > 0 && (q.x - w.b.x) * (w.a.x - w.b.x) + (q.y - w.b.y) * (w.a.y - w.b.y) > 0))).map((a) => a.name)

const HOUSE = {
  name: 'Ground floor',
  rooms: [
    { name: 'Lounge', box: [0, 0, 4.4, 5] }, { name: 'Kitchen', box: [4.5, 0, 4, 3.6] }, { name: 'Hall', box: [4.5, 3.7, 1.9, 3.9] }, { name: 'Bedroom', box: [0, 5.1, 4.4, 3.6] }, { name: 'Bathroom', box: [6.5, 3.7, 2, 2.4] }, { name: 'Office', type: 'office', box: [6.5, 6.2, 2.8, 2.9] },
  ],
  doors: [
    { between: ['Hall', 'outside'], wall: 'bottom', width: 0.95 }, { between: ['Hall', 'Kitchen'] }, { between: ['Hall', 'Lounge'] }, { between: ['Hall', 'Bedroom'] }, { between: ['Hall', 'Bathroom'] }, { between: ['Hall', 'Office'] },
  ],
  windows: [{ room: 'Lounge', wall: 'top' }, { room: 'Kitchen', wall: 'top' }, { room: 'Bedroom', wall: 'left' }, { room: 'Bathroom', wall: 'right', width: 0.6 }, { room: 'Office', wall: 'right' }],
}
const build = (floor: object, more: object = {}) => runTool('build', { wiring: 'none', buildings: [{ name: 'House', floors: [floor] }], ...more })
/** The house as it is, with these put in. */
const put = (assets: object[], more: object = {}) => build({ name: 'Ground floor', assets, ...more })
const change = async (a: Asset, x: object) => runTool('change', { changes: [{ id: refsOf(now())('asset', a.id), ...x }] })

beforeEach(() => {
  vi.stubGlobal('window', { setTimeout: () => 0 })
  useAccount.setState({ me: undefined })
  useStore.setState({ project: newProject('New'), own: null, past: [], future: [], index: [] })
})

describe('the furniture, before it has come', () => {
  it('is said to be missing, and all else is built', async () => {
    expect(shelfNow().size).toBe(0)
    const p = newProject('t')
    const { plan, wrong } = readPlan({ wiring: 'none', buildings: [{ floors: [{ ...HOUSE, furnish: 'all', assets: [{ type: 'sofa', room: 'Lounge' }, { type: 'boiler', room: 'Kitchen' }, { type: 'combi boiler', name: 'Old one', room: 'Kitchen' }, { type: 'appliance', name: 'Kettle', room: 'Kitchen' }] }] }] }, onShelf(p))
    expect(wrong).toEqual([])
    const made = buildPlan(p, plan)
    // equipment has its own types, and an appliance that is not on the shelf yet goes in as one
    expect(p.assets.map((a) => [a.kind, a.name])).toEqual([['boiler', 'Boiler'], ['boiler', 'Old one'], ['appliance', 'Kettle']])
    const laid = await layOut(p, made.wants!)
    expect(laid.n).toBe(0)
    expect(laid.look).toEqual([expect.stringMatching(/^sofa and what is usual in each room were not put in: .*no signal\. Ask again/)])
    const id = refsOf(p)('asset', p.assets[0].id)
    expect(applyChanges(p, [{ id, set: { type: 'sofa' } }]).wrong.join()).toContain('no type of equipment called "sofa", and the furniture has not come yet')
  })
})

describe('furniture and appliances by their names', () => {
  beforeAll(async () => {
    await loadShelf()
  })
  beforeEach(async () => {
    await build(HOUSE)
    useStore.setState({ past: [], future: [] })
  })

  it('are what somebody would mean by them', () => {
    const p = now()
    const is = (said: string, where?: string) => thingNamed(p, said, where ? { r: room(where), b: p.buildings[0] } : {}).t?.id
    expect(is('sofa', 'Lounge')).toMatch(/^sofa-/)
    expect(is('Sofas')).toMatch(/^sofa-/)
    expect(is('three-seat sofa')).toBe('sofa-3')
    expect(is('kettle')).toBe('kettle')
    expect(is('tv-55')).toBe('tv-55')
    expect(is('double bed')).toMatch(/^bed-(double|king)/)
    expect([is('fridge freezer'), is('american fridge freezer'), is('freezer', 'Kitchen')]).toEqual(['fridge-freezer', 'fridge-freezer-american', 'freezer-under'])
    // by the other names that they have, and where
    expect([is('couch', 'Lounge'), is('telly', 'Lounge'), is('loo', 'Bathroom'), is('sink', 'Bathroom'), is('sink', 'Kitchen'), is('cupboard', 'Bedroom')]).toEqual(['sofa-3', 'tv-55', 'wc', 'basin-pedestal', 'sink-unit', 'wardrobe-2'])
    expect([is('2 seater sofa'), is('3-seater sofa', 'Lounge'), is('cupboards', 'Kitchen'), is('shoe cupboard', 'Bedroom')]).toEqual(['sofa-2', 'sofa-3', 'kitchen-base-600', 'shoe-cupboard'])
    // a table that has chairs is not a chair
    expect(is('garden chair')).toBe('deck-chair')
    expect(is('garden table and chairs')).toBe('garden-table-chairs')
    expect(is('office chair')).toMatch(/^office-chair/)
    // a chair in an office is an office chair, and there are others
    const chair = thingNamed(p, 'chair', { r: room('Office'), b: p.buildings[0] })
    expect(chair.t?.name).toMatch(/^Office chair/)
    expect(chair.or.length).toBeGreaterThan(1)
    expect(thingNamed(p, 'flux capacitor')).toEqual({ or: [], near: [] })
    expect(thingNamed(p, 'hovering sofa').near[0]).toMatch(/sofa/i)
  })

  it('go by the words that people have, where the library has others or has something else by the same one', () => {
    const p = now()
    const got = (said: string, w: { where?: string; out?: true } = {}) => thingNamed(p, said, w.where ? { r: room(w.where), b: p.buildings[0] } : { out: w.out })
    const is = (said: string, w?: { where?: string; out?: true }) => got(said, w).t?.name
    expect(['couch', 'leather settee', 'bath tub', 'bathtub', 'log burner'].map((w) => is(w))).toEqual(['Sofa, two seats', 'Chesterfield sofa, three seats', 'Bath, 1700, taps on the left', 'Bath, 1700, taps on the left', 'Wood-burning stove'])
    expect(['painting', 'clothes horse', 'ironing board', 'bookshelf', 'american fridge'].map((w) => is(w))).toEqual(['Picture, small', 'Clothes airer', 'Iron on its board', 'Bookcase, tall', 'Fridge-freezer, American'])
    // one for massage is a couch, and a bin is not one for clinical waste because that has a pedal
    expect([is('treatment couch'), is('massage couch'), is('pedal bin'), is('kitchen bin'), is('bedside cabinet')]).toEqual(['Treatment couch', 'Treatment couch, powered', 'Bin with a swing lid', 'Bin with a swing lid', 'Bedside table, two drawers'])
    expect([is('washer'), is('glass washer'), is('dryer'), is('hair dryer'), is('tumble dryer')]).toEqual(['Washing machine', 'Glass washer', 'Tumble dryer, vented', 'Hair dryer', 'Tumble dryer, vented'])
    // the one for wood is only where there are tools, though its id is "router"
    const garage = { ...room('Office'), type: 'garage' as const }
    expect([is('router'), is('router', { where: 'Office' }), is('wood router'), thingNamed(p, 'router', { r: garage }).t?.name]).toEqual(['Broadband router', 'Broadband router', 'Plunge router', 'Plunge router'])
    // written as one word or as two
    expect([is('doormat'), is('dart board'), is('sandpit'), is('work bench')]).toEqual(['Door mat', 'Dartboard', 'Sand pit', 'Workbench'])
    // it is said that it was not called that
    expect([got('couch').sure, got('doormat').sure]).toEqual([false, true])
  })

  it('are certain only where one is called that, and what has the word in its name and is something else is not put in for it', async () => {
    const p = now()
    const got = (said: string, where?: string) => thingNamed(p, said, where ? { r: room(where), b: p.buildings[0] } : {})
    for (const w of ['sofa', 'filing cabinets', 'large picture']) expect(got(w).sure, w).toBe(true)
    // nor by the words that one is only looked for by: a letterbox is no fire in the wall
    for (const w of ['horse box', 'chair', 'heater', 'xbox', 'alarm clock', 'aquarium', 'juice extractor', 'larder', 'letterbox', 'loudspeaker', 'pendant light']) expect(got(w), w).toMatchObject({ t: { name: expect.any(String) }, sure: false })
    for (const w of ['mattress', 'air mattress', 'carpet', 'door']) expect([got(w).t, got(w).near.length > 0], w).toEqual([undefined, true])
    const r = await put([{ type: 'mattress', room: 'Bedroom' }, { type: 'extractor', room: 'Kitchen' }, { type: 'horse box', room: 'Lounge' }])
    expect(now().assets.map((a) => a.name)).toEqual(['Vaulting box'])
    expect(r.text).toContain('There is nothing called "mattress" in the library, so none was put in. The nearest are Air mattress pump')
    expect(r.text).toMatch(/nothing called "extractor" .* As an item it is extractor\./)
    expect(r.text).toContain('"horse box" was taken to be Vaulting box, the nearest there is: say so.')
  })

  it('are not put in for what is an item, where they only go with one or have one', async () => {
    const r = await put([{ type: 'pendant', room: 'Kitchen' }, { type: 'spotlights', room: 'Kitchen', count: 4 }, { type: 'motor', room: 'Office' }, { type: 'emergency light', room: 'Hall' }, { type: 'outside light', outside: true, at: [-3, 3] }, { type: 'larder', room: 'Kitchen' }, { type: 'appliance', name: 'Pendant', room: 'Hall' }])
    expect(now().assets.map((a) => [a.name, a.kind])).toEqual([['Pendant', 'appliance'], ['Fridge, tall', 'appliance']])
    for (const [said, item] of [['pendant', 'light'], ['spotlights', 'downlight'], ['motor', 'motor'], ['emergency light', 'emergency-light'], ['outside light', 'outside-light']]) expect(r.text).toMatch(new RegExp(`There is nothing called "${said}" in the library, so none was put in\\..* As an item it is ${item}\\.`))
    expect(r.text).toContain('"larder" was taken to be Fridge, tall, the nearest there is: say so.')
    // and nothing is made into one of them either
    const id = refsOf(now())('asset', called('Pendant')[0].id)
    expect((await runTool('change', { changes: [{ id, set: { type: 'pendant' } }] })).text).toContain('nothing in the library is: the nearest are Care alarm')
    expect(called('Pendant')).toHaveLength(1)
  })

  it('are found whatever was said of how one is to look, and are of the sort that goes in the room', () => {
    const p = now()
    const is = (said: string, where?: string) => thingNamed(p, said, where ? { r: room(where), b: p.buildings[0] } : {}).t?.name
    expect([is('blue armchair'), is('black office chair'), is('a white wardrobe', 'Bedroom'), is('a big telly', 'Lounge')]).toEqual(['Armchair', 'Office chair', 'Wardrobe, two doors', 'TV, 55 inch'])
    // a word that is part of what it is called is not left out
    expect(is('white board')).toMatch(/^Whiteboard/)
    expect(is('large picture')).toBe('Picture, large')
    expect([is('glass table', 'Kitchen'), is('glass table', 'Lounge'), is('boardroom table', 'Office'), is('loo for the disabled', 'Bathroom')]).toEqual(['Dining table, glass', 'Coffee table, glass', 'Boardroom table for twelve', 'Toilet, accessible, with rails'])
  })

  it('are what goes out of doors, out of doors', async () => {
    const p = now()
    const is = (said: string) => thingNamed(p, said, { out: true }).t?.name
    expect([is('bench'), is('table'), is('chair'), is('heater')]).toEqual(['Garden bench', 'Garden table with four chairs', 'Deck chair', 'Patio heater, standing'])
    const r = await put([{ type: 'bench', outside: true, at: [-3, 3] }])
    expect(r.wrong).toBeFalsy()
    expect(called('Garden bench')).toHaveLength(1)
  })

  it('are put in where one of them goes, with a number, in one step of undo', async () => {
    const r = await put([{ type: 'kettle', room: 'Kitchen' }, { type: 'Kitchen base unit, 1000 mm', room: 'Kitchen', wall: 'right' }, { type: 'sofa', room: 'Lounge' }, { type: 'coffee table', room: 'Lounge' }, { type: 'TV unit', room: 'Lounge' }, { type: 'dining table', room: 'Kitchen' }, { type: 'dining chair', room: 'Kitchen', count: 4 }])
    expect(r.wrong).toBeFalsy()
    expect(r.did).toBe('Built 9 pieces of furniture and 1 for the register')
    // asked for before what it is stood on, and on that all the same
    const [kettle, unit] = [called('Kettle')[0], called('Kitchen base')[0]]
    expect(stoodOn(now(), unit.id)).toContain(kettle)
    expect(kettle).toMatchObject({ category: 'appliance', tag: 'B01-APP-001' })
    expect(looks(unit)).toBe('left')
    const [sofa, tv, low] = [called('Sofa')[0], called('TV unit')[0], called('Coffee table')[0]]
    expect(looksAlong(sofa).x * looksAlong(tv).x + looksAlong(sofa).y * looksAlong(tv).y).toBeLessThan(-0.9)
    expect(Math.hypot(sofa.x - low.x, sofa.y - low.y)).toBeLessThan(1.3)
    const table = called('Dining table')[0]
    expect(called('Dining chair')).toHaveLength(4)
    for (const c of called('Dining chair')) expect(looksAlong(c).x * (table.x - c.x) + looksAlong(c).y * (table.y - c.y)).toBeGreaterThan(0.3)
    expect(inTheWay()).toEqual([])
    expect(inAWall()).toEqual([])
    expect(r.text).toMatch(/Put in: .*Lounge: .*Sofa.* SOF-001/)
    expect(new Set(now().assets.map((a) => a.tag)).size).toBe(now().assets.length)
    expect(useStore.getState().past).toHaveLength(1)
    await runTool('undo', {})
    expect(now().assets).toEqual([])
  })

  it('go against the wall, along it, and look the way that is said', async () => {
    await put([{ type: 'wardrobe', room: 'Bedroom', wall: 'bottom' }, { type: 'chest of drawers', room: 'Bedroom', wall: 'top', along: 1.2 }, { type: 'armchair', room: 'Lounge', towards: 'left' }, { type: 'armchair', name: 'Reading chair', room: 'Lounge', at: [2.2, 2.6], towards: 'top' }, { type: 'picture', room: 'Lounge', wall: 'left', h: 1.4 }])
    const [robe, chest, a, b, pic] = [called('Wardrobe')[0], called('Chest of')[0], called('Armchair')[0], called('Reading chair')[0], called('Picture')[0]]
    expect([looks(robe), looks(chest), looks(a), looks(b), looks(pic)]).toEqual(['top', 'bottom', 'left', 'top', 'right'])
    expect(Math.abs(chest.x - 1.2)).toBeLessThan(0.3)
    expect([b.x, b.y]).toEqual([2.2, 2.6])
    expect(pic.h).toBe(1.4)
    for (const x of [robe, chest]) expect(inRoom('Bedroom')).toContain(x)
    expect(inTheWay()).toEqual([])
    expect(inAWall()).toEqual([])
  })

  it('go a mirror over a basin, a lamp by the bed, curtains at the window and a chair at the desk', async () => {
    const r = await put([{ type: 'Basin, wall hung', room: 'Bathroom', wall: 'left' }, { type: 'mirror', room: 'Bathroom' }, { type: 'double bed', room: 'Bedroom' }, { type: 'bedside table', room: 'Bedroom', count: 2 }, { type: 'bedside lamp', room: 'Bedroom', count: 2 }, { type: 'curtains', room: 'Bedroom' }, { type: 'desk', room: 'Office' }, { type: 'chair', room: 'Office' }, { type: 'laptop', room: 'Office' }])
    const [basin, mirror] = [called('Basin')[0], inRoom('Bathroom').find((a) => /mirror/i.test(a.name))!]
    expect(Math.abs(basin.y - mirror.y)).toBeLessThan(0.02)
    expect(mirror.h).toBeGreaterThan(basin.h + basin.ht)
    const [bed, sides, lamps] = [called('Bed,')[0], called('Bedside table'), called('Bedside lamp')]
    expect(sides).toHaveLength(2)
    for (const s of sides) expect(stoodOn(now(), s.id).map((x) => x.name)).toEqual(['Bedside lamp'])
    expect(lamps).toHaveLength(2)
    expect(Math.hypot(sides[0].x - sides[1].x, sides[0].y - sides[1].y)).toBeGreaterThan(bed.w)
    const o = ground().openings.find((x) => x.kind === 'window' && x.x < 0.3 && x.y > 5)!
    expect(called('Curtains')).toHaveLength(1)
    expect(Math.hypot(called('Curtains')[0].x - o.x, called('Curtains')[0].y - o.y)).toBeLessThan(0.4)
    const [desk, chair] = [called('Desk')[0], called('Office chair')[0]]
    expect(Math.hypot(desk.x - chair.x, desk.y - chair.y)).toBeLessThan(1)
    expect(stoodOn(now(), desk.id).map((x) => x.name)).toContain('Laptop')
    // what it took a word for is said, where there was more than one it could have been
    expect(r.text).toMatch(/"chair" was taken to be Office chair/)
    expect(inTheWay()).toEqual([])
  })

  it('leave each other their places, in whatever order they were asked for', async () => {
    await build(HOUSE)
    await put([{ type: 'wardrobe', room: 'Bedroom' }, { type: 'chest of drawers', room: 'Bedroom' }, { type: 'bedside table', count: 2, room: 'Bedroom' }, { type: 'double bed', room: 'Bedroom' }])
    const [bed] = called('Bed, double')
    // one at each side of the bed, though the wardrobe was said first
    for (const a of called('Bedside table')) expect(Math.hypot(a.x - bed.x, a.y - bed.y), a.tag).toBeLessThan(1.6)
    expect(called('Bedside table')).toHaveLength(2)
    await put([{ type: 'worktop', room: 'Kitchen', wall: 'right' }])
    await put([{ type: 'induction hob', room: 'Kitchen' }, { type: 'kettle', room: 'Kitchen' }, { type: 'toaster', room: 'Kitchen' }])
    const [top, hob, kettle, toaster] = ['Worktop', 'Induction hob', 'Kettle', 'Toaster'].map((n) => called(n)[0])
    // nothing on the hob, though that is no higher than the glass of it
    expect([hob, kettle, toaster].map((a) => a.h)).toEqual([top.h + top.ht, top.h + top.ht, top.h + top.ht].map((h) => expect.closeTo(h, 2)))
    expect([kettle, toaster].filter((a) => Math.hypot(a.x - hob.x, a.y - hob.y) < (hob.w + a.w) / 2 - 0.02)).toEqual([])
    expect(inTheWay()).toEqual([])
    // and with the worktop taken out they are not left in the air
    await change(top, { delete: true })
    expect(called('Worktop')).toEqual([])
    expect([hob, kettle, toaster].map((a) => now().assets.find((x) => x.id === a.id)!.h)).toEqual([0, 0, 0])
  })

  it('come as many as there is room for, in a row, and it says how many', async () => {
    const r = await put([{ type: 'filing cabinet', room: 'Office', count: 3 }, { type: 'wardrobe', room: 'Hall', count: 30 }])
    const files = called('Filing cabinet')
    expect(files).toHaveLength(3)
    // edge to edge
    const [along, out] = [(a: Asset) => Math.cos(files[0].angle) * (a.x - files[0].x) + Math.sin(files[0].angle) * (a.y - files[0].y), (a: Asset) => -Math.sin(files[0].angle) * (a.x - files[0].x) + Math.cos(files[0].angle) * (a.y - files[0].y)]
    expect(files.map(out).every((q) => Math.abs(q) < 0.01)).toBe(true)
    expect(Math.max(...files.map(along)) - Math.min(...files.map(along))).toBeCloseTo(files[0].w * 2, 2)
    const n = called('Wardrobe').length
    expect(n).toBeLessThan(30)
    expect(r.text).toMatch(n ? new RegExp(`Only ${n} of the 30`) : /no room for any of them/)
    expect(inTheWay()).toEqual([])
  })

  it('stand in rows in a hall, with their backs to the door or looking at the board', async () => {
    useStore.setState({ project: newProject('Hall') })
    await runTool('build', { wiring: 'none', buildings: [{ name: 'Village hall', floors: [{ name: 'Ground floor', height: 4, rooms: [{ name: 'Main hall', type: 'commercial', box: [0, 0, 9, 12] }], doors: [{ between: ['Main hall', 'outside'], wall: 'bottom', width: 1.6 }], assets: [{ type: 'whiteboard', room: 'Main hall', wall: 'left' }, { type: 'stacking chair', room: 'Main hall', count: 60 }] }] }] })
    const chairs = now().assets.filter((a) => /chair/i.test(a.name))
    expect(chairs).toHaveLength(60)
    expect(new Set(chairs.map(looks))).toEqual(new Set(['left']))
    expect(new Set(chairs.map((a) => a.tag)).size).toBe(60)
    expect(inTheWay()).toEqual([])
  })

  it('can be another size and another colour, as far as they are to be had so', async () => {
    const r = await put([{ type: 'dining table', name: 'Oak table', room: 'Kitchen', size: [1.4, 0.8], colours: ['#8a5a3c'] }, { type: 'kettle', room: 'Kitchen', size: [1, 1, 1], colours: ['red'] }])
    const table = called('Oak table')[0]
    expect(table).toMatchObject({ w: 1.4, d: 0.8 })
    expect(table.tints?.[0]).toBe('#8a5a3c')
    const own = libOf(now(), table.lib)!.spec as { tints: { tone: string }[] }
    expect(table.tints?.slice(1)).toEqual(own.tints.slice(1).map((x) => x.tone))
    expect(called('Kettle')[0].w).toBeLessThan(0.3)
    expect(r.text).toMatch(/Kettle is .* and comes in no other size/)
    expect(r.text).toMatch(/Kettle: a colour is given like #8a5a3c/)
  })

  it('are kept as they were said, and what there is none of is not put in as something else', async () => {
    const r = await put([{ type: 'appliance', name: 'Fridge freezer', make: 'Acme', serial: 'X1', room: 'Kitchen' }, { type: 'flux capacitor', room: 'Kitchen' }, { type: 'sofa', room: 'Ballroom' }, { type: 'sofa' }, { type: 'boiler', room: 'Kitchen' }])
    const fridge = called('Fridge-freezer')[0]
    expect(fridge).toMatchObject({ make: 'Acme', serial: 'X1', category: 'appliance' })
    expect(fridge.lib).toMatch(/fridge/)
    expect(called('flux')).toMatchObject([{ kind: 'other' }])
    expect(r.text).toMatch(/no type of equipment called "flux capacitor"/)
    expect(r.text).toMatch(/no room called "Ballroom"/)
    expect(r.text).toMatch(/say which room it is for/)
    expect(called('Sofa')).toEqual([])
    expect(called('Boiler')[0].lib).toBeUndefined()
  })

  it('go in the garden where it is said', async () => {
    await put([{ type: 'garden bench', room: 'garden', at: [3, 12], towards: 'bottom', count: 2 }])
    const [a, b] = now().assets
    const yard = now().buildings.find((x) => x.grounds)!
    expect([a.buildingId, b.buildingId]).toEqual([yard.id, yard.id])
    expect([looks(a), Math.abs(b.x - a.x) > a.w]).toEqual(['bottom', true])
    expect(a.tag).toMatch(/^EXT-/)
    expect(describeOutside(now())).toContain('FURNITURE AND APPLIANCES 2 × Garden bench')
    await runTool('undo', {})
    expect(now().buildings.some((x) => x.grounds)).toBe(false)
  })
})

describe('a house that is furnished', () => {
  beforeAll(async () => {
    await loadShelf()
  })

  it('in one go with the building of it: nothing in a doorway, before a board or in anything else', async () => {
    const r = await runTool('build', { wiring: 'wired', buildings: [{ name: 'House', floors: [{ ...HOUSE, usual: 'all', furnish: 'all', boards: [{ name: 'Consumer unit', room: 'Hall', wall: 'left', along: 3.2 }] }] }] })
    expect(r.wrong).toBeFalsy()
    expect(r.did).toMatch(/^Built 6 rooms, \d+ items, \d+ pieces of furniture, \d+ for the register and \d+ circuits$/)
    expect(r.text).toMatch(/Furnished 6 rooms with what is usual: \d+ pieces of furniture and \d+ appliances/)
    expect(r.pics).toHaveLength(1)
    const p = now()
    for (const name of ['Lounge', 'Kitchen', 'Hall', 'Bedroom', 'Bathroom', 'Office']) expect(inRoom(name).length, name).toBeGreaterThan(1)
    expect(inTheWay()).toEqual([])
    expect(inAWall()).toEqual([])
    // half a metre before the board is clear all the way across it
    const board = p.boards[0]
    for (const a of p.assets.filter((x) => x.h < 1.5)) for (const out of [0.3, 0.5]) for (const k of [-0.25, 0, 0.25]) expect(pointInPoly({ x: board.x + Math.cos(board.angle) * out - Math.sin(board.angle) * k, y: board.y + Math.sin(board.angle) * out + Math.cos(board.angle) * k }, footprint(a)), a.name).toBe(false)
    // and all of it with the building is one step
    expect(useStore.getState().past).toHaveLength(1)
    await runTool('undo', {})
    expect([now().assets.length, ground().rooms.length]).toEqual([0, 0])
  }, 30000)

  it('afterwards, a room by its name or a floor, and asked for again nothing goes in twice', async () => {
    await build(HOUSE)
    const one = await build({ name: 'Ground floor', furnish: ['Lounge', 'Pantry'] })
    expect(one.did).toMatch(/^Built \d+ pieces of furniture/)
    expect(one.text).toContain('no room called "Pantry"')
    expect(now().assets.every((a) => roomForItem(ground(), a)?.name === 'Lounge')).toBe(true)
    const n = now().assets.length
    expect(n).toBeGreaterThan(5)
    const again = await build({ name: 'Ground floor', furnish: 'Lounge' })
    expect(again.text).toMatch(/Nothing was put in Lounge/)
    expect(now().assets).toHaveLength(n)
    // what was asked for by name is counted with what is usual, and the rest goes round it
    await build({ name: 'Ground floor', furnish: 'all', assets: [{ type: 'desk', room: 'Office', wall: 'left' }, { type: 'dining table', room: 'Kitchen' }] })
    expect(called('Desk').filter((a) => !/lamp/i.test(a.name))).toHaveLength(1)
    expect(called('Office chair')).toHaveLength(1)
    expect(called('Dining table')).toHaveLength(1)
    expect(called('Dining chair').length).toBeGreaterThan(1)
    expect(inTheWay()).toEqual([])
  }, 30000)
})

describe('furniture that is there already', () => {
  beforeAll(async () => {
    await loadShelf()
  })
  beforeEach(async () => {
    await build(HOUSE)
    await put([{ type: 'desk', room: 'Office', wall: 'left' }, { type: 'laptop', room: 'Office' }, { type: 'office chair', room: 'Office' }, { type: 'sofa-3', room: 'Lounge', wall: 'left' }, { type: 'boiler', room: 'Kitchen', wall: 'right' }])
    useStore.setState({ past: [], future: [] })
  })

  it('is moved to a wall, to another room or round where it is, with what stands on it and the chair that is at it', async () => {
    const desk = () => called('Desk')[0]
    const laptop = () => called('Laptop')[0]
    expect(looks(desk())).toBe('right')
    await change(desk(), { move: { wall: 'bottom' } })
    expect(looks(desk())).toBe('top')
    expect(stoodOn(now(), desk().id)).toContain(laptop())
    await change(desk(), { move: { room: 'Bedroom', wall: 'top' } })
    expect(inRoom('Bedroom').map((a) => a.name).sort()).toEqual([desk().name, 'Laptop', 'Office chair'].sort())
    expect(inRoom('Office')).toEqual([])
    expect(looks(called('Office chair')[0])).toBe('top')
    expect(looks(desk())).toBe('bottom')
    expect(stoodOn(now(), desk().id)).toContain(laptop())
    const sofa = () => called('Sofa')[0]
    await change(sofa(), { move: { at: [2.2, 2.5] } })
    const was = sofa()
    expect(Math.hypot(was.x - 2.2, was.y - 2.5)).toBeLessThan(0.3)
    await change(sofa(), { move: { towards: 'top' } })
    expect(looks(sofa())).toBe('top')
    expect(Math.hypot(sofa().x - was.x, sofa().y - was.y)).toBeLessThan(0.3)
    expect(inTheWay()).toEqual([])
    // there is no room for it in there, and it says so and leaves it
    const r = await change(sofa(), { move: { room: 'Bathroom', wall: 'left' } })
    expect(r.wrong).toBe(true)
    expect(r.text).toMatch(/no room for it on the left wall of Bathroom/)
    expect(inRoom('Lounge')).toContain(sofa())
  })

  it('takes another colour, size, name and number, and never one that something else has', async () => {
    const sofa = () => called('Big sofa')[0] ?? called('Sofa')[0]
    expect((await change(sofa(), { set: { colours: ['#336699'], name: 'Big sofa', number: 'SOF-9', notes: 'New covers' } })).text).toMatch(/numbered SOF-9, coloured, called Big sofa, noted/)
    expect(sofa()).toMatchObject({ name: 'Big sofa', tag: 'SOF-9', notes: 'New covers' })
    expect(sofa().tints?.[0]).toBe('#336699')
    const chair = called('Office chair')[0]
    const no = await change(chair, { set: { number: 'sof-009' } })
    expect(no.text).toMatch(/sof-009 is the number of Big sofa/)
    expect(called('Office chair')[0].tag).toBe(chair.tag)
    expect((await change(sofa(), { set: { size: [3, 1, 1] } })).text).toMatch(/comes in no other size/)
    const desk = called('Desk')[0]
    const by = desk.x - desk.d / 2
    expect((await change(desk, { set: { size: { w: 1.2, h: 0.9 } } })).text).toMatch(/1.2 wide, .* and 0.9 high/)
    expect(called('Desk')[0]).toMatchObject({ w: 1.2, ht: 0.9 })
    // its back is still against the wall, and what is on it is up on the top of it
    expect(called('Desk')[0].x - called('Desk')[0].d / 2).toBeCloseTo(by, 2)
    expect(stoodOn(now(), desk.id).map((a) => a.name)).toEqual(['Laptop'])
  })

  it('is made into something else by name, and equipment into furniture and back', async () => {
    const chair = called('Office chair')[0]
    expect((await change(chair, { set: { type: 'armchair' } })).text).toMatch(/now Armchair/)
    const arm = now().assets.find((a) => a.id === chair.id)!
    expect(arm.name).toMatch(/^Armchair/)
    expect(arm.tag).toMatch(/ARM-001$/)
    expect(arm.w).toBeGreaterThan(chair.w)
    const boiler = called('Boiler')[0]
    await change(boiler, { set: { type: 'kettle' } })
    expect(now().assets.find((a) => a.id === boiler.id)).toMatchObject({ category: 'appliance', lib: 'kettle', name: 'Kettle' })
    await change(boiler, { set: { type: 'combi boiler' } })
    const back = now().assets.find((a) => a.id === boiler.id)!
    expect(back).toMatchObject({ kind: 'boiler', name: 'Boiler' })
    expect([back.lib, back.plain, back.elec]).toEqual([undefined, undefined, undefined])
    expect((await change(arm, { set: { type: 'flux capacitor' } })).text).toMatch(/nothing in the library is/)
    await change(called('Desk')[0], { set: { type: 'sofa-2' } })
    expect(called('Laptop')[0].h).toBe(0)
  })

  it('is told apart from equipment, with its numbers, and found by them', async () => {
    const p = now()
    const floor = describeFloor(p, p.buildings[0], ground(p))
    expect(floor).toMatch(/a:\w+ ASSET Boiler \(Boiler\)/)
    expect(floor).toMatch(/FURNITURE AND APPLIANCES Sofa, three seats SOF-001 \(a:\w+ \[[\d.]+, [\d.]+\] looking right\)/)
    expect(describeJob(p, useStore.getState().settings)).toMatch(/REGISTER: 2 assets\nFURNITURE: 3 pieces/)
    const reg = describeRegister(p)
    expect(reg).toMatch(/Laptop.*never PAT tested/)
    expect(reg).toMatch(/FURNITURE, .*: 3 pieces\n/)
    expect(reg).toMatch(/ {2}Office, Ground floor: .*Office chair.* OCH-001 \(a:\w+/)
    const sofa = called('Sofa')[0]
    expect(pickedOut(p, { t: 'asset', id: sofa.id })).toMatch(/Sofa, three seats B01-SOF-001, a piece of furniture, in Lounge/)
    expect((await runTool('find', { words: 'och 1' })).text).toMatch(/Office chair/)
    const got = await runTool('find', { words: 'bar stool' })
    expect(got.text).toMatch(/In the library, to put in with build under assets: Bar stool.* \([\d.]+ wide/)
    // a customer is told of nothing to put in
    useAccount.setState({ me: { role: 'customer' } as never })
    expect((await runTool('find', { words: 'bar stool' })).text).not.toContain('In the library')
  })

  it('is taken out, which is not off the register', async () => {
    const r = await change(called('Sofa')[0], { delete: true })
    expect(r.did).toMatch(/^Took out Sofa, three seats B01-SOF-001$/)
    expect((await change(called('Boiler')[0], { delete: true })).did).toBe('Took Boiler off the register')
    expect(now().assets.every((a) => onRegister(a) || a.plain)).toBe(true)
  })
})

describe('a big place', () => {
  beforeAll(async () => {
    await loadShelf()
  })
  it('is described in no more letters than are sent at once', async () => {
    const p: Project = newProject('Big')
    useStore.setState({ project: p })
    await runTool('build', { wiring: 'none', buildings: [{ name: 'Offices', floors: [{ name: 'Ground floor', rooms: Array.from({ length: 6 }, (_, i) => ({ name: `Office ${i + 1}`, type: 'office', box: [(i % 3) * 10.1, Math.floor(i / 3) * 9.1, 10, 9] })), doors: Array.from({ length: 6 }, (_, i) => ({ between: [`Office ${i + 1}`, 'outside'], wall: i < 3 ? 'top' : 'bottom' })), furnish: 'all' }] }] })
    const big = now()
    expect(big.assets.length).toBeGreaterThan(150)
    expect(describeFloor(big, big.buildings[0], ground(big)).length).toBeLessThan(16000)
    expect(bbox(ground(big).rooms[0].poly).maxX).toBeGreaterThan(9)
  }, 60000)
})
