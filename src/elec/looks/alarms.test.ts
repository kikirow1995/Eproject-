import { freeze } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../../geom/geom'
import { addAttic } from '../../model/attic'
import { copyFloor } from '../../model/copying'
import { addAsset, addBoard, addCircuit, addLevel, addOpening, addPoint, addRoom, addStair, newProject } from '../../model/ops'
import type { Circuit, Level, Point, Project, RoomType } from '../../model/types'
import { alarmLooks } from './alarms'
import type { LookKind } from './table'

const N = Math.PI / 2
const DOOR = { kind: 'door', width: 0.8, height: 2, sill: 0 } as const
const WINDOW = { kind: 'window', width: 1.2, height: 1.2, sill: 0.9 } as const

/** Two floors with everything that they ought to have, on a lighting circuit: a hall down the left-hand side with a lounge and a kitchen off it, and over them a landing, a bedroom and a bathroom. */
function house(premises: Project['premises'] = 'domestic') {
  const p = newProject('t')
  p.premises = premises
  const b = p.buildings[0]
  const g = b.levels[0]
  const f = addLevel(p, b.id)!
  const work = premises !== 'domestic'
  const room = (l: Level, x: number, y: number, w: number, d: number, type: RoomType, name: string) => addRoom(p, b.id, l.id, rectPoly(v(x, y), v(x + w, y + d)), type, name)!
  const rooms = {
    hall: room(g, 0, 0, 2, 6, 'hall', 'Hall'),
    lounge: room(g, 2, 0, 4, 3, work ? 'office' : 'living', work ? 'Front office' : 'Lounge'),
    kitchen: room(g, 2, 3, 4, 3, 'kitchen', 'Kitchen'),
    landing: room(f, 0, 0, 2, 6, 'landing', 'Landing'),
    bed: room(f, 2, 0, 4, 3, work ? 'office' : 'bedroom', work ? 'Back office' : 'Bedroom'),
    bath: room(f, 2, 3, 4, 3, 'bathroom', 'Bathroom'),
  }
  for (const l of [g, f]) for (const y of [1.5, 4.5]) addOpening(p, b.id, l.id, { ...WINDOW, x: 6, y, angle: N })
  const front = addOpening(p, b.id, g.id, { ...DOOR, x: 1, y: 0, angle: 0 })!
  const cu = addBoard(p, { buildingId: b.id, levelId: g.id, x: 0, y: 5, h: 1.8, angle: 0 })
  const c = addCircuit(p, cu.id, 'lighting')
  const put = (kind: string, l: Level, x: number, y: number, more: Partial<Point> = {}, h = 2.4) => addPoint(p, kind, { buildingId: b.id, levelId: l.id, x, y, h, angle: x === 6 ? Math.PI : 0 }, c.id, undefined, more)
  for (const l of [g, f]) for (const [x, y] of [[1, 3], [4, 1.5], [4, 4.5]]) put('light', l, x, y)
  const alarm = { hall: put('smoke', g, 1, 1.5), kitchen: put('heat', g, 3, 4.5), lounge: put('smoke', g, 3, 1.5), landing: put('smoke', f, 1, 1.5) }
  const fans = [put('extractor', g, 6, 5.5, {}, 2.1), put('extractor', f, 6, 5.5, {}, 2.1)]
  const drop = (...gone: Point[]) => void (p.points = p.points.filter((x) => !gone.includes(x)))
  return { p, b, g, f, c, cu, room, put, drop, front, alarm, fans, ...rooms }
}
/** As the app has a job once it is saved. */
const saved = (p: Project) => freeze(structuredClone(p), true)
const says = (p: Project, ...kinds: LookKind[]) => alarmLooks(saved(p)).filter((x) => !kinds.length || kinds.includes(x.kind))
const texts = (p: Project, ...kinds: LookKind[]) => says(p, ...kinds).map((x) => x.text)

it('has nothing to say of a house that has them all, of a new job, or of one that nobody has begun to wire', () => {
  expect(says(house().p)).toEqual([])
  expect(says(newProject('t'))).toEqual([])
  const { p } = house()
  p.points = []
  p.circuits = []
  expect(says(p)).toEqual([])
})

describe('a home with none', () => {
  it('is told of the floors with no smoke alarm in one line, and of the kitchen', () => {
    const { p, b, f, alarm, kitchen, drop } = house()
    drop(alarm.hall, alarm.landing, alarm.kitchen)
    // the one in the lounge does not do for the hall, but there is one on that floor
    expect(says(p)).toMatchObject([
      { key: `fs:${b.id}`, level: 'warn', title: b.name, text: 'No smoke alarm is drawn on First floor. A home needs one in the hall or landing of every floor.', reg: 'BS 5839-6', target: { t: 'level', id: f.id }, mark: { of: [f.id] } },
      { key: `fh:${b.id}`, level: 'warn', text: 'No heat alarm is drawn in Kitchen. A home needs one in the kitchen, linked to the others.', target: { t: 'room', id: kitchen.id } },
    ])
    drop(alarm.lounge)
    expect(texts(p, 'fs')).toEqual(['No smoke alarm is drawn on Ground floor and First floor. A home needs one in the hall or landing of every floor.'])
    expect(says(p, 'fv')).toMatchObject([{ level: 'info', text: 'No smoke alarm is drawn in Lounge. One is asked for in the main living room as well (LD2).' }])
  })

  it('is not a building that nobody lives in, or the garage of one', () => {
    const work = house('commercial')
    work.drop(...Object.values(work.alarm))
    expect(says(work.p, 'fs', 'fh', 'fv')).toEqual([])
    const { p, b, alarm, drop } = house()
    drop(...Object.values(alarm))
    for (const l of b.levels) for (const r of l.rooms) if (r.type !== 'hall') r.type = 'garage'
    expect(says(p, 'fs', 'fh', 'fv')).toEqual([])
  })

  it('goes by the attic once somebody lives in it', () => {
    const { p, b, room } = house()
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    const attic = addAttic(b)!
    const loft = room(attic, 0, 1.5, 6, 3, 'loft', 'Loft')
    expect(says(p, 'fs')).toEqual([])
    loft.type = 'bedroom'
    room(attic, 0, 0, 1, 1, 'landing', 'Top landing')
    expect(texts(p, 'fs')).toEqual([expect.stringMatching(/^No smoke alarm is drawn on /)])
  })

  it('goes by the stairs where they come straight up into a bedroom, with no landing to it', () => {
    const { p, b, f, room, put } = house()
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    const attic = addAttic(b)!
    const loft = room(attic, 0, 1.5, 6, 3, 'bedroom', 'Loft bedroom')
    // nobody has said yet how it is got to
    expect(says(p, 'fs')).toEqual([])
    addStair(p, b.id, f.id, { x: 1, y: 5.5, angle: -N })
    expect(says(p, 'fs')).toMatchObject([{ key: `fs:${b.id}`, target: { t: 'level', id: attic.id }, mark: { of: [attic.id] }, text: expect.stringMatching(/^No smoke alarm is drawn on Attic\. /) }])
    // boxes are kept in it, and nobody is
    loft.type = 'loft'
    expect(says(p, 'fs')).toEqual([])
    loft.type = 'bedroom'
    put('smoke', attic, 3, 3, {}, 2.2)
    expect(says(p, 'fs')).toEqual([])
  })
})

describe('what burns something', () => {
  it('has a carbon monoxide alarm by it: one line for the home', () => {
    const { p, b, g, put } = house()
    const x = addPoint(p, 'boiler', { buildingId: b.id, levelId: g.id, x: 2, y: 5, h: 1.4, angle: 0 })
    addAsset(p, { buildingId: b.id, levelId: g.id, x: 5.5, y: 1.5, h: 0, angle: 0 }, 'Log stove', 'other', { kind: 'boiler' })
    expect(says(p)).toMatchObject([{ key: `rc:${b.id}`, level: 'info', text: 'No carbon monoxide alarm is drawn by the boiler in Kitchen and the log stove in Lounge. One is wanted by anything that burns gas, oil or wood.', reg: 'Approved Document J', target: { t: 'point', id: x.id } }])
    put('co', g, 2.5, 5.5)
    expect(texts(p)).toEqual(['No carbon monoxide alarm is drawn by the log stove in Lounge. One is wanted by anything that burns gas, oil or wood.'])
    p.assets[0].name = 'Electric stove'
    expect(says(p)).toEqual([])
  })
})

describe('a fan', () => {
  it('is wanted where it is wet or steamy, once there are lights, and more so where there is no window', () => {
    const { p, b, g, f, fans, bath, drop } = house()
    drop(...fans)
    expect(says(p)).toMatchObject([{ key: `rf:${b.id}`, level: 'info', text: 'No extractor fan is drawn in Kitchen and Bathroom. A new kitchen or bathroom needs one.', reg: 'Approved Document F' }])
    f.openings = f.openings.filter((o) => o.y < 3)
    expect(says(p)).toMatchObject([{ level: 'warn', text: 'No extractor fan is drawn in Kitchen and Bathroom, and Bathroom has no window either. A new kitchen or bathroom needs one.', target: { t: 'room', id: bath.id } }])
    addAsset(p, { buildingId: b.id, levelId: g.id, x: 4, y: 5.8, h: 1.6, angle: 0 }, 'Cooker hood, chimney', 'other')
    expect(texts(p)).toEqual(['No extractor fan is drawn in Bathroom, and it has no window either. A new kitchen or bathroom needs one.'])
    p.points = p.points.filter((x) => x.kind !== 'light')
    expect(says(p, 'rf')).toEqual([])
  })

  it('is not asked for in a WC with a window', () => {
    const { p, bath, fans, drop, f } = house()
    bath.type = 'wc'
    drop(fans[1])
    expect(says(p)).toEqual([])
    f.openings = f.openings.filter((o) => o.y < 3)
    expect(says(p)).toMatchObject([{ kind: 'rf', level: 'warn' }])
  })
})

describe('an alarm that would not do its job', () => {
  it('goes off with the cooking or the steam', () => {
    const { p, alarm, put, f, bath } = house()
    alarm.kitchen.kind = 'smoke'
    const x = put('smoke', f, 3, 4.5)
    // what is wanted in the kitchen is said by that, and not again
    expect(says(p)).toMatchObject([
      { key: `fk:${alarm.kitchen.id}`, level: 'warn', text: 'A smoke alarm in Kitchen goes off with the cooking. A heat alarm is usual here.', where: 'Kitchen · Ground floor' },
      { key: `fk:${x.id}`, text: 'A smoke alarm in Bathroom goes off with the steam. Outside the door is usual.', mark: { of: [bath.id] } },
    ])
    x.kind = 'heat'
    alarm.kitchen.kind = 'heat'
    expect(says(p)).toEqual([])
  })

  it('is up against a wall or a light', () => {
    const { p, alarm } = house()
    const x = alarm.hall
    // the wall is 220 mm thick, and this goes from the face of it
    x.x = 0.3
    expect(says(p)).toMatchObject([{ key: `fw:${x.id}`, level: 'warn', text: 'This is about 190 mm from the wall. A smoke alarm on a ceiling goes 300 mm or more from any wall.', reg: 'BS 5839-6', measured: true }])
    x.x = 0.42
    expect(says(p)).toEqual([])
    Object.assign(x, { x: 1.2, y: 2.9 })
    const lamp = p.points.find((q) => q.kind === 'light')!
    expect(says(p)).toMatchObject([{ key: `fl:${x.id}`, level: 'warn', text: 'This is right beside the ceiling light. An alarm goes 300 mm or more from a light.', mark: { of: [lamp.id] } }])
    x.x = 1.35
    expect(says(p)).toEqual([])
  })

  it('goes by other figures at work, and by what there is room for', () => {
    const { p, b, g, alarm, room } = house('commercial')
    alarm.hall.x = 0.42
    expect(says(p, 'fw')).toMatchObject([{ text: 'This is about 310 mm from the wall. A detector on a ceiling goes 500 mm or more from any wall.', reg: 'BS 5839-1' }])
    alarm.hall.x = 0.62
    expect(says(p, 'fw')).toEqual([])
    // a light that is let into the ceiling keeps no smoke off what is beside it, and there is no room for anything else in it
    const panel = addPoint(p, 'panel-light', { buildingId: b.id, levelId: g.id, x: alarm.hall.x + 0.25, y: alarm.hall.y + 0.2, h: 2.4, angle: 0 })
    expect(says(p, 'fl')).toMatchObject([{ key: `fl:${alarm.hall.id}`, level: 'warn', text: 'This is drawn in the LED panel. A detector goes on the ceiling beside it.', mark: { of: [panel.id] } }])
    panel.x += 0.15
    expect(says(p, 'fl')).toEqual([])
    // in a cupboard there is nowhere better
    room(g, 6, 0, 0.9, 0.9, 'cupboard', 'Cupboard')
    addPoint(p, 'smoke', { buildingId: b.id, levelId: g.id, x: 6.45, y: 0.45, h: 2.4, angle: 0 })
    expect(says(p, 'fw')).toEqual([])
  })

  it('leaves part of a big room too far from any', () => {
    const { p, alarm, lounge, b } = house()
    lounge.poly = rectPoly(v(2, -12), v(6, 3))
    expect(says(p, 'fc')).toMatchObject([{ key: `fc:${lounge.id}`, level: 'warn', title: 'Lounge', text: expect.stringMatching(/^Part of this room is about 1[34]\.\d m from the nearest smoke detector\. 7\.5 m is the most under a flat ceiling\.$/), measured: true, target: { t: 'room', id: lounge.id, at: { buildingId: b.id, levelId: b.levels[0].id, h: 0 } } }])
    alarm.lounge.y = -4.5
    expect(says(p, 'fc')).toEqual([])
    alarm.lounge.kind = 'heat'
    expect(texts(p, 'fc')).toEqual([expect.stringMatching(/ from the nearest heat detector\. 5\.3 m is the most/)])
  })

  it('is on a circuit with other things than lights', () => {
    const { p, c, put, g } = house()
    put('socket2', g, 6, 1, { label: 'TV' }, 0.45)
    put('cooker-hood', g, 6, 5, {}, 1.6)
    expect(says(p)).toMatchObject([{ key: `fa:${c.id}`, level: 'warn', title: `1. ${c.name}`, target: { t: 'circuit', id: c.id }, circuitId: c.id, text: 'The alarms are on this circuit with TV and Cooker hood. Mains alarms go on a circuit of their own, or on a lighting circuit that is in use every day.', reg: 'BS 5839-6' }])
    // what somebody has read or written on the circuit has nothing to do with it
    const was = saved(p)
    const again = freeze({ ...was, circuits: was.circuits.map((x): Circuit => ({ ...x, notes: 'Done on Tuesday' })) }, true)
    expect(alarmLooks(again)).toBe(alarmLooks(was))
  })
})

describe('a building that is not a home', () => {
  it('has a call point at each way out, once it has any of the alarm', () => {
    const { p, b, g, front, put } = house('commercial')
    expect(says(p, 'fo')).toEqual([])
    put('fire-panel', g, 0, 4, {}, 1.5)
    expect(says(p, 'fo')).toMatchObject([{ key: `fo:${b.id}`, level: 'info', text: 'No call point is drawn within 3 m of the door out of Hall. There is one at each way out as a rule.', reg: 'BS 5839-1', target: { t: 'opening', id: front.id } }])
    const back = addOpening(p, b.id, g.id, { ...DOOR, x: 4, y: 6, angle: 0 })!
    expect(says(p, 'fo')).toMatchObject([{ text: 'No call point is drawn within 3 m of 2 of the ways out: Hall and Kitchen. There is one at each way out as a rule.', mark: { of: [front.id, back.id] } }])
    put('call-point', g, 0, 1, {}, 1.4)
    put('call-point', g, 3, 6, {}, 1.4)
    expect(says(p, 'fo')).toEqual([])
  })

  it('may want emergency lighting, unless it is a store or has some', () => {
    const { p, b, g, put } = house('commercial')
    expect(says(p, 'me')).toMatchObject([{ key: `me:${b.id}`, level: 'info', text: 'No emergency lighting is drawn in this building. Whether it is needed is for the fire risk assessment to say.' }])
    put('exit-sign', g, 1, 0.5, {}, 2.2)
    expect(says(p, 'me')).toEqual([])
    const shed = house('commercial')
    for (const l of shed.b.levels) for (const r of l.rooms) r.type = 'store'
    expect(says(shed.p, 'me')).toEqual([])
  })
})

describe('downlights', () => {
  it('under a loft are one line for the home, and those under a floor are none', () => {
    const { p, b, g, f, put } = house()
    put('downlight', g, 3, 2)
    expect(says(p)).toEqual([])
    const [x, y] = [put('downlight', f, 3, 2), put('downlight', f, 3, 5)]
    expect(says(p)).toMatchObject([{ key: `dl:${b.id}`, level: 'info', text: '2 downlights are in a ceiling with the roof over it. Insulation laid on them can overheat them: use ones made for it, or covers.', target: { t: 'point', id: x.id }, mark: { of: [x.id, y.id] } }])
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    expect(texts(p)).toEqual([expect.stringMatching(/^2 downlights are in a ceiling with the loft over it\./)])
    const attic = addAttic(b)!
    addRoom(p, b.id, attic.id, rectPoly(v(0, 1.5), v(6, 4.5)), 'bedroom', 'Loft room')
    expect(says(p, 'dl')).toEqual([])
  })
})

it('says the same of a building that is turned, and nothing twice of one with a storey copied', () => {
  const h = house()
  h.drop(h.alarm.landing, ...h.fans)
  h.alarm.kitchen.kind = 'smoke'
  h.alarm.hall.x = 0.3
  const was = says(h.p)
  expect(was.length).toBeGreaterThan(3)
  Object.assign(h.b, { origin: v(12, -7), rotation: 30 })
  expect(JSON.stringify(says(h.p))).toBe(JSON.stringify(was))
  copyFloor(h.p, h.b.id, h.g.id, { wiring: 'new' })
  const keys = says(h.p).map((x) => x.key)
  expect(new Set(keys).size).toBe(keys.length)
})
