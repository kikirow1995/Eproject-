import { freeze } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../../geom/geom'
import { addAttic } from '../../model/attic'
import { copyFloor } from '../../model/copying'
import { buildDemo } from '../../model/demo'
import { addLevel, addOpening, addPoint, addRoom, addStair, addWall, newProject } from '../../model/ops'
import type { Opening, Project, Stair } from '../../model/types'
import { roomLooks } from './rooms'
import type { LookKind } from './table'

const N = Math.PI / 2
const DOOR = { kind: 'door', width: 0.8, height: 2, sill: 0 } as const
const WINDOW = { kind: 'window', width: 1.2, height: 1.2, sill: 0.9 } as const

/**
 * Two floors: a hall 1.6 m wide down the left-hand side with the front door at the top of it and the stairs going up it, and a
 * lounge and a kitchen beside it. Over them a landing, a bedroom and a bathroom.
 */
function house(stairs: Partial<Stair> = {}, premises: Project['premises'] = 'domestic') {
  const p = newProject('t')
  p.premises = premises
  const b = p.buildings[0]
  const g = b.levels[0]
  const f = addLevel(p, b.id)!
  const hall = addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(1.6, 6)), 'hall', 'Hall')!
  const lounge = addRoom(p, b.id, g.id, rectPoly(v(1.6, 0), v(6, 3)), 'living', 'Lounge')!
  const kitchen = addRoom(p, b.id, g.id, rectPoly(v(1.6, 3), v(6, 6)), 'kitchen', 'Kitchen')!
  const landing = addRoom(p, b.id, f.id, rectPoly(v(0, 0), v(1.6, 6)), 'landing', 'Landing')!
  const bed = addRoom(p, b.id, f.id, rectPoly(v(1.6, 0), v(6, 3)), 'bedroom', 'Bedroom')!
  const bath = addRoom(p, b.id, f.id, rectPoly(v(1.6, 3), v(6, 6)), 'bathroom', 'Bathroom')!
  const door = (l: { id: string }, x: number, y: number, more: Partial<Opening> = {}) => addOpening(p, b.id, l.id, { ...DOOR, x, y, angle: N, ...more })!
  const front = door(g, 0.8, 0, { angle: 0 })
  // these open into the lounge, the kitchen, the bedroom and the bathroom
  for (const [l, y] of [[g, 1.5], [g, 5.4], [f, 1], [f, 4.5]] as const) door(l, 1.6, y, { swing: 'other' })
  for (const [l, y] of [[g, 1.5], [g, 4.5], [f, 1.5], [f, 4.5]] as const) addOpening(p, b.id, l.id, { ...WINDOW, x: 6, y, angle: N })
  // up the left-hand wall, towards the front door: it arrives at about 2.6 m from there
  const st = addStair(p, b.id, g.id, { x: 0.56, y: 5.5, angle: -N, ...stairs })!
  const at = (l: { id: string }, x: number, y: number, h = 2.4) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle: 0 })
  return { p, b, g, f, hall, lounge, kitchen, landing, bed, bath, front, st, door, at }
}
/** As the app has a job once it is saved. */
const saved = (p: Project) => freeze(structuredClone(p), true)
const says = (p: Project, ...kinds: LookKind[]) => roomLooks(saved(p)).filter((x) => !kinds.length || kinds.includes(x.kind))
const texts = (p: Project, ...kinds: LookKind[]) => says(p, ...kinds).map((x) => x.text)
/** The job as it is once the button on a line has been pressed. */
const pressed = (p: Project, kind: LookKind) => {
  const d = structuredClone(p)
  says(p, kind)[0].fix!.do(d)
  return d
}

describe('a house with nothing amiss', () => {
  it('has nothing said of it, at any height and at work as well', () => {
    expect(says(house().p)).toEqual([])
    for (const premises of ['domestic', 'commercial'] as const)
      for (const height of [2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 3]) {
        const { p, g, f, st } = house({}, premises)
        g.height = height
        f.elevation = height + 0.3
        // by itself, so that a longer flight meets nothing at the top of it
        st.y = 5.9
        expect(texts(p, 'st', 'hr', 'sg', 'tn'), `${premises} ${height}`).toEqual([])
      }
  })

  it('and nor has a job with nothing in it, or one with only the walls of it drawn', () => {
    expect(says(newProject('t'))).toEqual([])
    const p = newProject('t')
    const l = p.buildings[0].levels[0]
    for (const [a, b] of [[v(0, 0), v(6, 0)], [v(6, 0), v(6, 5)], [v(6, 5), v(0, 5)], [v(0, 5), v(0, 0)], [v(3, 0), v(3, 5)]]) addWall(p, p.buildings[0].id, l.id, a, b)
    expect(says(p)).toEqual([])
  })
})

describe('ways in', () => {
  it('names the rooms with none, once there is a door on that floor', () => {
    const { p, b, g } = house()
    const store = addRoom(p, b.id, g.id, rectPoly(v(6, 0), v(8, 3)), 'store', 'Store')!
    addRoom(p, b.id, g.id, rectPoly(v(6, 3), v(8, 6)), 'garage', 'Garage')
    addRoom(p, b.id, g.id, rectPoly(v(8, 0), v(9, 3)), 'other', 'Lift shaft')
    expect(says(p)).toMatchObject([{ key: `rd:${g.id}`, level: 'warn', title: 'Ground floor', text: 'No door or way in is drawn to Store and Garage.', target: { t: 'room', id: store.id } }])
    g.openings = []
    expect(says(p, 'rd')).toEqual([])
  })

  it('counts the stairs as one: a landing is come up to', () => {
    const { p, f, st, g } = house()
    // the doors of the landing are to the two rooms: take them away, and it still has the stairs
    f.openings = f.openings.filter((o) => o.kind === 'window')
    addOpening(p, p.buildings[0].id, f.id, { ...DOOR, x: 3, y: 3, angle: 0 })
    expect(texts(p, 'rd')).toEqual([])
    g.stairs = []
    expect(texts(p, 'rd')).toEqual(['No door or way in is drawn to Landing.'])
    expect(st.name).toBe('Stairs')
  })

  it('a floor that no stairs go to is one line for the building', () => {
    const { p, b, g, f } = house()
    g.stairs = []
    expect(says(p)).toMatchObject([{ key: `lv:${b.id}`, level: 'info', text: 'No stairs are drawn up to First floor.', target: { t: 'level', id: f.id } }])
    // nobody has begun on the inside of it
    f.openings = f.openings.filter((o) => o.kind === 'window')
    expect(says(p, 'lv')).toEqual([])
  })

  it('an attic is one once somebody lives in it, and a loft with a hatch is not', () => {
    const { p, b } = house()
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    const attic = addAttic(b)!
    expect(says(p, 'lv')).toEqual([])
    addRoom(p, b.id, attic.id, rectPoly(v(1.5, 1.5), v(4.5, 4.5)), 'bedroom', 'Loft room')
    expect(says(p, 'lv')).toMatchObject([{ key: `lv:${b.id}`, text: `No stairs are drawn up to ${attic.name}.`, target: { t: 'level', id: attic.id } }])
  })
})

describe('doors and windows', () => {
  it('are in a wall, clear of one another, and no higher than the ceiling', () => {
    const { p, b, g } = house()
    const x = addOpening(p, b.id, g.id, { ...WINDOW, x: 4, y: 0.5, angle: 0 })!
    expect(says(p)).toMatchObject([{ key: `ow:${x.id}`, level: 'warn', text: 'This window is not in a wall.', target: { t: 'opening', id: x.id } }])
    x.y = 0
    expect(says(p)).toEqual([])
    const y = addOpening(p, b.id, g.id, { ...WINDOW, x: 5, y: 0, angle: 0 })!
    expect(says(p)).toMatchObject([{ key: `oo:${x.id}:${y.id}`, level: 'warn', text: 'This window and another window overlap in the same wall.' }])
    Object.assign(y, { x: 4, sill: 2.15, height: 0.2 })
    expect(says(p)).toEqual([])
    y.height = 0.6
    expect(says(p)).toMatchObject([{ key: `ot:${y.id}`, text: 'The top of this window is at 2.75 m, and the ceiling is at 2.40 m.' }])
  })

  it('are one line for a floor that has been made lower than most of them', () => {
    const { p, g } = house()
    g.height = 2.05
    const windows = g.openings.filter((o) => o.kind === 'window').length
    expect(windows).toBeLessThan(4)
    expect(says(p, 'ot').map((x) => x.key)).toEqual(g.openings.filter((o) => o.kind === 'window').map((o) => `ot:${o.id}`))
    g.height = 1.9
    expect(says(p, 'ot')).toMatchObject([
      { key: `ot:${g.id}`, level: 'warn', title: 'Ground floor', target: { t: 'opening', id: g.openings[0].id }, text: `The tops of ${g.openings.length} doors and windows on this floor are higher than the ceiling, which is at 1.90 m.`, mark: { of: g.openings.map((o) => o.id) } },
    ])
  })

  it('that are smaller than anybody could use are to be looked at, but for a cupboard', () => {
    const { p, b, g, kitchen } = house()
    const x = addOpening(p, b.id, g.id, { ...DOOR, x: 4, y: 3, angle: 0, width: 0.35, height: 1.5 })!
    expect(says(p)).toMatchObject([{ key: `sz:${x.id}`, level: 'warn', text: 'This door is 350 mm wide and 1.50 m high. Check the size.' }])
    kitchen.type = 'cupboard'
    expect(says(p, 'sz')).toEqual([])
    g.height = 1.8
    expect(says(p, 'sz')).toMatchObject([{ key: `sz:${g.id}`, text: 'This storey is 1.80 m from floor to ceiling. Check the height.' }])
  })

  it('upstairs, a door to the outside needs something there to step on to', () => {
    const { p, b, f, door } = house()
    const x = door(f, 0, 1)
    expect(says(p)).toMatchObject([{ key: `dd:${x.id}`, level: 'warn', text: 'This door opens to the outside with nothing to step on to. It needs a balcony, steps or a guard.', reg: 'Approved Document K' }])
    addRoom(p, b.id, f.id, rectPoly(v(-1.5, 0), v(0, 2)), 'outdoor', 'Balcony')
    expect(says(p)).toEqual([])
  })

  it('from a garage into a home has a note about the door that goes there', () => {
    const { p, b, g } = house()
    addRoom(p, b.id, g.id, rectPoly(v(6, 0), v(9, 6)), 'garage', 'Garage')
    const x = addOpening(p, b.id, g.id, { ...DOOR, x: 6, y: 3.5, angle: N })!
    expect(says(p)).toMatchObject([{ key: `gd:${x.id}`, level: 'info', reg: 'Approved Document B', text: expect.stringMatching(/^The door between Kitchen and Garage has to be a fire door that closes by itself/) }])
    x.kind = 'gap'
    expect(says(p, 'gd')).toMatchObject([{ level: 'warn', title: 'Archway between Kitchen and Garage', text: expect.stringMatching(/^There is no door between Kitchen and Garage\./) }])
    // it is still told which one it is once the names of the rooms have been rubbed out
    const bare = structuredClone(p)
    for (const r of bare.buildings[0].levels[0].rooms) r.name = ''
    expect(says(bare, 'gd')).toMatchObject([{ title: expect.stringMatching(/^Archway between (Kitchen and Garage|Garage and Kitchen)$/), text: expect.stringMatching(/^There is no door between Kitchen and Garage\./) }])
    // not of a building that nobody lives in
    const work = house({}, 'commercial')
    work.bed.type = 'office'
    addRoom(work.p, work.b.id, work.g.id, rectPoly(v(6, 0), v(9, 6)), 'garage', 'Garage')
    addOpening(work.p, work.b.id, work.g.id, { ...DOOR, x: 6, y: 3.5, angle: N })
    expect(says(work.p, 'gd')).toEqual([])
  })

  it('of glass that comes down low are one line for the building, and another for upstairs', () => {
    const { p, b, g, f } = house()
    for (const o of g.openings) if (o.kind === 'window') o.sill = 0.4
    for (const o of f.openings.filter((x) => x.kind === 'window').slice(0, 1)) o.sill = 0.4
    expect(says(p)).toMatchObject([
      { key: `gl:${b.id}`, level: 'info', text: '2 windows come lower than 800 mm from the floor. The glass down there has to be safety glass.' },
      { key: `mw:${b.id}`, level: 'info', text: expect.stringMatching(/^.+ starts lower than 800 mm from the floor\. It needs a guard, or a catch and safety glass, so that nobody can fall out\.$/) },
    ])
    f.rooms.find((r) => r.type === 'bedroom')!.name = ' '
    expect(texts(p, 'mw')).toEqual(['Bedroom window starts lower than 800 mm from the floor. It needs a guard, or a catch and safety glass, so that nobody can fall out.'])
    // one that comes right down is a door in all but name
    for (const o of [...g.openings, ...f.openings]) if (o.kind === 'window') o.sill = 0
    expect(says(p, 'gl', 'mw')).toEqual([])
  })
})

describe('a door by the stairs', () => {
  it('over them is said, and is made to open the other way with one press', () => {
    const { p, door, g, st } = house()
    const x = door(g, 1.6, 4.5)
    expect(says(p, 'ds')).toMatchObject([{ key: `ds:${x.id}`, level: 'warn', title: 'Door between Hall and Kitchen', text: 'This door opens over the stairs. 400 mm has to be left clear, so it would be better opening the other way.', reg: 'Approved Document K', mark: { of: [st.id] }, fix: { label: 'Open it the other way' } }])
    expect(says(pressed(p, 'ds'), 'ds')).toEqual([])
    x.style = 'sliding'
    expect(says(p, 'ds')).toEqual([])
  })

  it('across the first step or the last is said, and one at the side of them is not', () => {
    const { p, door, g, f, st } = house()
    // a back door at the foot of them: it is not made to open out into the garden for it
    const x = door(g, 0.6, 6, { angle: 0, swing: 'other' })
    st.y = 5
    expect(says(p, 'ds')).toMatchObject([{ text: 'This door opens across the foot of the stairs, less than 400 mm from the first step. 400 mm has to be left clear.' }])
    expect(says(p, 'ds')[0].fix).toBeUndefined()
    delete x.swing
    expect(says(p, 'ds')).toEqual([])
    st.y = 5.5
    const y = door(f, 1.6, 2.2, { hinge: 'other' })
    expect(says(p, 'ds')).toMatchObject([{ key: `ds:${y.id}`, text: 'This door opens across the top of the stairs, less than 400 mm from the last step. 400 mm has to be left clear, so it would be better opening the other way.' }])
    y.y = 0.7
    expect(says(p, 'ds')).toEqual([])
  })

  it('is told the same however the house was drawn on its plan', () => {
    // the first step is 200 mm from the wall that the door is in, and only the half of the door by its hinges is in front of it
    const { p, b, g } = house({ x: 0.56, y: 5.7 })
    addRoom(p, b.id, g.id, rectPoly(v(0, 6), v(3, 9)), 'utility', 'Utility')
    const x = addOpening(p, b.id, g.id, { ...DOOR, width: 0.83, x: 1.24, y: 5.9, angle: 0 })!
    expect(says(p, 'ds').map((y) => y.key)).toContain(`ds:${x.id}`)
    for (const by of [17, 30, 45, 60, 90, 135, 217]) {
      const [c, s] = [Math.cos((by * N) / 90), Math.sin((by * N) / 90)]
      const d = structuredClone(p)
      const turn = (q: { x: number; y: number; angle?: number }) => {
        Object.assign(q, { x: q.x * c - q.y * s, y: q.x * s + q.y * c })
        if (q.angle !== undefined) q.angle += (by * N) / 90
      }
      for (const l of d.buildings[0].levels) {
        for (const r of l.rooms) r.poly.forEach(turn)
        for (const w of l.walls) [w.a, w.b].forEach(turn)
        ;[...l.openings, ...l.stairs].forEach(turn)
      }
      expect(says(d, 'ds').map((y) => y.key), `${by} degrees`).toEqual(says(p, 'ds').map((y) => y.key))
    }
  })
  it('that opens in under them is a cupboard', () => {
    const { p, b, g, door } = house()
    addRoom(p, b.id, g.id, rectPoly(v(0, 2.7), v(1.05, 3.9)), 'cupboard', 'Cupboard')
    door(g, 1.05, 3.3, { width: 0.7 })
    expect(says(p, 'ds')).toEqual([])
  })
})

describe('getting out of a bedroom', () => {
  it('through a room that a fire can start in, it has to have a window that somebody can climb out of', () => {
    const { p, kitchen, bed, f } = house()
    // the bedroom is downstairs, off the kitchen
    const g = p.buildings[0].levels[0]
    const room = addRoom(p, p.buildings[0].id, g.id, rectPoly(v(6, 3), v(9, 6)), 'bedroom', 'Annexe')!
    g.openings = g.openings.filter((o) => !(o.x === 6 && o.y === 4.5))
    addOpening(p, p.buildings[0].id, g.id, { ...DOOR, x: 6, y: 4.5, angle: N })
    expect(says(p)).toMatchObject([{ key: `ir:${room.id}`, level: 'warn', text: 'The only way out of Annexe is through Kitchen, and it has no window to get out of.', reg: 'Approved Document B', mark: { of: [kitchen.id] } }])
    const w = addOpening(p, p.buildings[0].id, g.id, { ...WINDOW, x: 9, y: 4.5, angle: N, sill: 1.5, height: 0.5 })!
    expect(texts(p)).toEqual(['The only way out of Annexe is through Kitchen, and its window is too small or too high up to get out of.'])
    Object.assign(w, WINDOW)
    expect(says(p)).toEqual([])
    // a window that looks into the kitchen gets nobody out
    Object.assign(w, { x: 6, y: 5.3, width: 0.6 })
    expect(texts(p)).toEqual(['The only way out of Annexe is through Kitchen, and it has no window to get out of.'])
    kitchen.type = 'hall'
    expect(texts(p)).toEqual(['Annexe has no window to the outside. A bedroom needs one to get out of in a fire, or a protected way out.'])
    kitchen.type = 'kitchen'
    Object.assign(w, WINDOW, { x: 9, y: 4.5 })
    f.openings = f.openings.filter((o) => o.kind !== 'window' || o.y > 3)
    expect(says(p)).toMatchObject([{ key: `rw:${bed.id}`, level: 'warn', text: 'Bedroom has no window. A bedroom needs one to get out of in a fire, or a protected way out.' }])
  })

  it('goes by the roof windows of an attic', () => {
    const { p, b, f } = house()
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    const attic = addAttic(b)!
    addStair(p, b.id, f.id, { x: 0.56, y: 5.5, angle: -N })
    const room = addRoom(p, b.id, attic.id, rectPoly(v(0, 1.5), v(6, 4.5)), 'bedroom', 'Loft room')!
    // with no window up there at all, nobody has begun on them
    expect(says(p, 'rw', 'ir')).toEqual([])
    attic.roofWindows = [{ id: 'w', kind: 'window', x: 5, y: 5, width: 0.8, height: 1 }]
    expect(says(p, 'rw')).toMatchObject([{ key: `rw:${room.id}` }])
    attic.roofWindows[0].y = 4
    expect(says(p, 'rw')).toEqual([])
    // somebody lives more than 4.5 m up
    expect(says(p, 'ps')).toMatchObject([{ key: `ps:${b.id}`, level: 'info', measured: true }])
  })
})

describe('stairs', () => {
  it('that are steep are given deeper treads with one press, where there is room', () => {
    const { p, st } = house({ going: 0.2 })
    expect(says(p)).toMatchObject([{ key: `st:${st.id}`, level: 'warn', title: 'Stairs', text: 'These stairs are steep: each tread is 200 mm deep (220 mm at least) and they climb at 44° (42° at most).', reg: 'Approved Document K' }])
    expect(says(pressed(p, 'st'), 'st')).toEqual([])
    // with a wall in the way at the top of them, there is none
    Object.assign(st, { y: 3.1 })
    expect(says(p, 'st')[0].fix).toBeUndefined()
  })

  it('are not given deeper treads that would bring a door into their way, upstairs or down', () => {
    // on the landing, a little further off the last step than it has to be
    const { p, f, door } = house({ going: 0.2 })
    const x = door(f, 0.6, 2.4, { angle: 0, swing: 'other' })
    expect(says(p, 'st', 'ds').map((y) => y.kind)).toEqual(['st'])
    expect(says(p, 'st')[0].fix).toBeUndefined()
    // further off still, or a sliding one, and there is room
    for (const more of [{ y: 2.1 }, { y: 2.4, style: 'sliding' }] as const) expect(says(pressed((Object.assign(x, more), p), 'st'), 'st', 'ds')).toEqual([])
    // one that is in the way as it is is no reason to leave them steep
    delete x.style
    x.y = 2.7
    expect(says(p, 'st', 'ds').map((y) => y.kind).sort()).toEqual(['ds', 'st'])
    expect(says(p, 'st')[0].fix).toBeDefined()
  })

  it('go by other figures at work, and by the steps that somebody has set', () => {
    const { p, bed, st } = house({ going: 0.22 }, 'commercial')
    bed.type = 'office'
    expect(texts(p)).toEqual(['These stairs are steep: each tread is 220 mm deep (250 mm at least).'])
    Object.assign(st, { going: 0.25, steps: 10 })
    expect(texts(p, 'st')).toEqual(['These stairs are steep: each step is 270 mm high (190 mm at most).'])
    expect(says(p, 'st')[0].fix).toBeUndefined()
  })

  it('have to have an opening to come up through', () => {
    const { p, st } = house({ cut: 'none' })
    expect(says(p)).toMatchObject([{ key: `hr:${st.id}`, level: 'warn', text: 'There is no opening in the floor above for these stairs to come up through.', measured: true, fix: { label: 'Make the opening it needs' } }])
    expect(says(pressed(p, 'hr'))).toEqual([])
    st.cut = { from: 11 }
    expect(texts(p)).toEqual([expect.stringMatching(/^There is only [01]\.\d\d m of headroom over part of these stairs\. 2 m is wanted: make the opening above them longer\.$/)])
  })

  it('without their banister, or with a turn that does not fit, are said', () => {
    const { p, st } = house({ noBanister: true })
    expect(says(p)).toMatchObject([{ key: `sg:${st.id}`, level: 'info', text: 'The banister has been taken off these stairs. Where there is a drop of 600 mm or more at the side, something has to guard it.' }])
    delete st.noBanister
    st.turns = [{ after: 40, dir: 'left', steps: 1 }]
    expect(texts(p, 'tn')).toEqual(['The turn of these stairs does not fit, and is left out. Use fewer steps before a turn, or add steps.'])
  })

  it('want a light, and a switch at each end of them', () => {
    const { p, b, st, g, at } = house()
    addPoint(p, 'light', at(g, 4, 1.5))
    // nobody has begun on the electrics until something is wired
    expect(says(p)).toEqual([])
    p.points[0].circuitId = 'c'
    p.circuits = [{ id: 'c' } as Project['circuits'][number]]
    expect(says(p)).toMatchObject([
      { key: `rl:${g.id}`, level: 'info', text: 'No light is drawn in Kitchen.' },
      { key: `sl:${st.id}`, level: 'warn', text: 'No light is drawn at the top or the bottom of these stairs.' },
    ])
    const [lamp, sw] = [addPoint(p, 'light', at(g, 0.8, 1)), addPoint(p, 'switch1', at(g, 1.6, 0.7, 1.2))]
    p.switching = [{ id: 's', name: 'Hall', lights: [lamp.id], switches: [sw.id] } as NonNullable<Project['switching']>[number]]
    expect(says(p, 'sl', 's2')).toMatchObject([{ key: `s2:${st.id}`, level: 'info', text: 'The light over these stairs has one switch. One at the top and one at the bottom is usual.', mark: { of: ['s'] } }])
    sw.kind = 'pir'
    expect(says(p, 'sl', 's2')).toEqual([])
    expect(b.levels).toHaveLength(2)
  })
})

describe('the rooms themselves', () => {
  it('one that sticks out over nothing is said, and one over a porch is not', () => {
    const { p, b, g, f, bed } = house()
    bed.poly = rectPoly(v(1.6, 0), v(8, 3))
    f.openings = f.openings.filter((o) => !(o.x === 6 && o.y < 3))
    addOpening(p, b.id, f.id, { ...WINDOW, x: 8, y: 1.5, angle: N })
    expect(says(p)).toMatchObject([{ key: `oh:${f.id}`, level: 'info', text: 'About 6 m² of Bedroom has no room under it to hold it up. Check what carries it.', measured: true }])
    // all of what sticks out is counted, however little of it that is
    bed.poly = rectPoly(v(1.6, 0), v(7.4, 3))
    expect(says(p, 'oh')).toMatchObject([{ text: expect.stringMatching(/^About 4 m² of Bedroom/) }])
    bed.poly = rectPoly(v(1.6, 0), v(8, 3))
    addRoom(p, b.id, g.id, rectPoly(v(6, 0), v(8, 3)), 'porch', 'Porch')
    g.openings.push({ ...DOOR, id: 'porch', x: 8, y: 0.6, angle: N })
    expect(says(p, 'oh')).toEqual([])
  })

  it('two drawn over each other are said, and one inside another is meant', () => {
    const { p, b, g, lounge, hall } = house()
    lounge.poly = rectPoly(v(1.1, 0), v(6, 3))
    expect(says(p, 'po')).toMatchObject([{ key: `po:${hall.id}:${lounge.id}`, level: 'info', text: 'Hall and Lounge are drawn over each other, by about 1.5 m².' }])
    lounge.poly = rectPoly(v(1.6, 0), v(6, 3))
    addRoom(p, b.id, g.id, rectPoly(v(2, 0.5), v(4, 2)), 'store', 'Booth')
    expect(says(p, 'po')).toEqual([])
    // two with a wall between them that runs from corner to corner only share the wall
    g.rooms = []
    addRoom(p, b.id, g.id, [v(0, 0), v(4, 0), v(0, 4)], 'office', 'One')
    addRoom(p, b.id, g.id, [v(4, 0), v(4, 4), v(0, 4)], 'office', 'Two')
    expect(says(p, 'po')).toEqual([])
  })

  it('a wall that stops a little short of the next is carried on to it with one press', () => {
    const { p, b, g } = house()
    addWall(p, b.id, g.id, v(3.5, 0), v(3.5, 2.55))
    expect(says(p, 'wg')).toMatchObject([{ key: `wg:${g.walls[0].id}`, level: 'info', text: 'A wall stops 400 mm short of the next one. That is too little to walk through, and it leaves the room open.', target: { t: 'wall', id: g.walls[0].id } }])
    const d = pressed(p, 'wg')
    expect(says(d, 'wg')).toEqual([])
    expect(d.buildings[0].levels[0].rooms.map((r) => r.name).sort()).toEqual(['Hall', 'Kitchen', 'Lounge', 'Space 1'])
    // that much can be walked through, and with less left the app takes it to be meant to reach
    for (const y of [2, 2.75]) {
      g.walls[0].b.y = y
      expect(says(p, 'wg'), `${y}`).toEqual([])
    }
  })

  it('is one line for a storey where there are more than three of them', () => {
    const { p, b, g } = house()
    const at = [2.4, 3.2, 4, 4.8]
    for (const x of at.slice(0, 3)) addWall(p, b.id, g.id, v(x, 0), v(x, 2.55))
    expect(says(p, 'wg').map((x) => x.key)).toEqual(g.walls.map((w) => `wg:${w.id}`))
    addWall(p, b.id, g.id, v(at[3], 0), v(at[3], 2.55))
    expect(says(p, 'wg')).toMatchObject([{ key: `wg:${g.id}`, text: '4 walls on this floor stop short of the next one, with too little left to walk through. That leaves the rooms open.', mark: { of: g.walls.map((w) => w.id) }, target: { t: 'wall', id: g.walls[0].id } }])
  })

  it('a roof window that there is no room for is said', () => {
    const { p, b } = house()
    b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
    const attic = addAttic(b)!
    attic.roofWindows = [{ id: 'w', kind: 'window', x: 3, y: 1.2, width: 0.8, height: 1 }]
    expect(says(p, 'rv')).toEqual([])
    attic.roofWindows = [{ id: 'd', kind: 'dormer', x: 3, y: 2.9, width: 1.6, height: 2.1 }]
    expect(says(p, 'rv')).toMatchObject([{ key: 'rv:d', level: 'warn', title: 'Dormer', target: { t: 'roofwin', id: 'd' }, text: 'The roof has no room for this dormer where it is, so it is left out. Move it along the slope, make it smaller, or make the roof steeper.' }])
  })
})

describe('what is looked at', () => {
  it('is the same with the building turned, and nothing is said twice when a storey is copied', () => {
    const h = house({ going: 0.2, noBanister: true, cut: 'none' })
    h.door(h.g, 1.6, 4.5)
    addRoom(h.p, h.b.id, h.g.id, rectPoly(v(6, 0), v(8, 3)), 'store', 'Store')
    const was = says(h.p)
    expect(was.length).toBeGreaterThan(4)
    Object.assign(h.b, { origin: v(12, -7), rotation: 30 })
    expect(JSON.stringify(says(h.p))).toBe(JSON.stringify(was))
    copyFloor(h.p, h.b.id, h.g.id, { wiring: 'none' })
    const keys = says(h.p).map((x) => x.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('in the house that everybody is shown, is nothing', () => {
    expect(says(buildDemo())).toEqual([])
  })
})
