import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { polyArea, rectPoly as rect, v } from '../geom/geom'
import { buildDemo } from './demo'
import { addGround, along, groundAt, groundFloor, groundHeight, groundPieces, groundSize, heightIn, heightWords, isArea, isLine, lowOf, removeGround, slopes, stepsIn } from './ground'
import { addRoom, newProject } from './ops'
import { ensureGrounds } from './site'
import { migrate } from './store'
import type { Building, Project } from './types'

const job = () => newProject('Garden')
const rectPoly = (x0: number, y0: number, x1: number, y1: number) => rect(v(x0, y0), v(x1, y1))
const area = (ps: { patches: { x: number; y: number }[][][] }[]) =>
  ps.reduce((a, piece) => a + piece.patches.reduce((b, reg) => b + Math.abs(polyArea(reg[0])) - reg.slice(1).reduce((c, h) => c + Math.abs(polyArea(h)), 0), 0), 0)

describe('the garden', () => {
  it('lays each kind at its usual height, and names them in turn', () => {
    const p = job()
    const lawn = addGround(p, 'lawn', rectPoly(0, 0, 10, 8))
    const deck = addGround(p, 'decking', rectPoly(0, 0, 3, 3))
    const pond = addGround(p, 'pond', rectPoly(6, 5, 8, 7))
    const deck2 = addGround(p, 'decking', rectPoly(4, 0, 6, 2), { level: 0.6 })
    expect(lawn.level).toBe(0)
    expect(deck.level).toBe(0.3)
    expect(pond.level).toBeLessThan(0)
    expect(deck2.level).toBe(0.6)
    expect([lawn.name, deck.name, deck2.name]).toEqual(['Lawn', 'Decking', 'Decking 2'])
    removeGround(p, deck2.id)
    expect(p.ground).toHaveLength(3)
  })

  it('takes the height of whatever was laid last at a place', () => {
    const p = job()
    addGround(p, 'lawn', rectPoly(0, 0, 10, 8))
    addGround(p, 'decking', rectPoly(0, 0, 3, 3))
    addGround(p, 'pond', rectPoly(6, 5, 8, 7), { level: -0.3 })
    expect(groundHeight(p, v(5, 4))).toBe(0)
    expect(groundHeight(p, v(1, 1))).toBe(0.3)
    expect(groundHeight(p, v(7, 6))).toBe(-0.3)
    expect(groundAt(p, v(1, 1))?.g.kind).toBe('decking')
    // off everything that has been laid, the ground is where it always was
    expect(groundHeight(p, v(50, 50))).toBe(0)
    expect(groundAt(p, v(50, 50))).toBeUndefined()
  })

  it('slopes a bank from one height to another, whichever way it is turned', () => {
    const p = job()
    const bank = addGround(p, 'lawn', rectPoly(0, 0, 10, 4), { level: 0, to: 1.2, dir: 2 })
    expect(slopes(bank)).toBe(true)
    expect(lowOf(bank)).toBe(0)
    // dir 2 climbs down the drawing
    expect(heightIn(bank, v(5, 0))).toBeCloseTo(0)
    expect(heightIn(bank, v(5, 2))).toBeCloseTo(0.6)
    expect(heightIn(bank, v(5, 4))).toBeCloseTo(1.2)
    bank.dir = 0
    expect(heightIn(bank, v(5, 0))).toBeCloseTo(1.2)
    expect(heightIn(bank, v(5, 4))).toBeCloseTo(0)
    bank.dir = 1
    expect(heightIn(bank, v(0, 2))).toBeCloseTo(0)
    expect(heightIn(bank, v(10, 2))).toBeCloseTo(1.2)
    expect(along(bank, v(2.5, 1))).toBeCloseTo(0.25)
    bank.dir = 3
    expect(heightIn(bank, v(0, 2))).toBeCloseTo(1.2)
    expect(along(bank, v(2.5, 1))).toBeCloseTo(0.75)
    // a slope that goes nowhere is level
    bank.to = bank.level
    expect(slopes(bank)).toBe(false)
    expect(heightIn(bank, v(3, 3))).toBe(0)
  })

  it('goes down as well as up', () => {
    const p = job()
    const dip = addGround(p, 'lawn', rectPoly(0, 0, 6, 6), { level: 0, to: -0.9, dir: 1 })
    expect(heightIn(dip, v(3, 3))).toBeCloseTo(-0.45)
    expect(lowOf(dip)).toBe(-0.9)
    expect(groundFloor(p)).toBeLessThan(-0.9)
  })

  it('makes a flight of steps of risers of about 170 mm', () => {
    const p = job()
    const st = addGround(p, 'steps', rectPoly(0, 0, 1.2, 1.5), { level: 0, to: 0.9, dir: 2 })
    expect(stepsIn(st)).toBe(5)
    // each tread is level, and the top one is at the height the flight climbs to
    expect(heightIn(st, v(0.6, 0.05))).toBeCloseTo(0.18)
    expect(heightIn(st, v(0.6, 0.25))).toBeCloseTo(0.18)
    expect(heightIn(st, v(0.6, 0.35))).toBeCloseTo(0.36)
    expect(heightIn(st, v(0.6, 1.45))).toBeCloseTo(0.9)
    const { pieces } = groundPieces(p)
    const treads = pieces.filter((x) => x.g.id === st.id)
    expect(treads).toHaveLength(5)
    expect(treads.map((t) => +t.tread!.toFixed(2))).toEqual([0.18, 0.36, 0.54, 0.72, 0.9])
    expect(area(treads)).toBeCloseTo(1.2 * 1.5, 3)
    // steps drawn without a second height are given a climb, so that they are steps
    const plain = addGround(p, 'steps', rectPoly(5, 0, 6, 1))
    expect(slopes(plain)).toBe(true)
    // a very tall flight is still a sensible number of steps
    const tall = addGround(p, 'steps', rectPoly(8, 0, 9, 9), { level: 0, to: 60 })
    expect(stepsIn(tall)).toBe(200)
  })

  it('cuts what is underneath out of each surface, and the house out of all of them', () => {
    const p = job()
    addRoom(p, p.buildings[0].id, p.buildings[0].levels[0].id, rectPoly(0, 0, 4, 3), 'kitchen')
    const lawn = addGround(p, 'lawn', rectPoly(-2, -2, 10, 8))
    const patio = addGround(p, 'patio', rectPoly(0, 3, 4, 6))
    const { pieces, open } = groundPieces(p)
    const of = (id: string) => pieces.filter((x) => x.g.id === id)
    expect(area(of(patio.id))).toBeCloseTo(12, 1)
    // 12 × 10 of lawn, less the patio, less the house
    expect(area(of(lawn.id))).toBeCloseTo(120 - 12 - 12, 1)
    // the open ground runs right out, with a hole where the garden has been laid — and carries on under the house
    const outer = open.find((reg) => reg.length === 2)!
    expect(Math.abs(polyArea(outer[1]))).toBeCloseTo(120, 1)
    const under = open.filter((reg) => reg !== outer)
    expect(under).toHaveLength(1)
    expect(Math.abs(polyArea(under[0][0]))).toBeCloseTo(12, 1)
  })

  it('puts right a shape that was drawn across itself, however far off everything else is', () => {
    const p = job()
    addRoom(p, p.buildings[0].id, p.buildings[0].levels[0].id, rectPoly(50, 50, 54, 53), 'kitchen')
    const lawn = addGround(p, 'lawn', [v(0, 0), v(4, 4), v(4, 0), v(0, 4)])
    const { patches } = groundPieces(p).pieces.find((x) => x.g.id === lawn.id)!
    expect(patches).toHaveLength(2)
    expect(area([{ patches }])).toBeCloseTo(8, 6)
  })

  it('has nothing to show when nothing has been laid', () => {
    const p = job()
    expect(groundPieces(p)).toEqual({ pieces: [], open: [] })
    expect(groundFloor(p)).toBeCloseTo(-0.4)
  })

  it('treats fences, hedges and walls as lines with a height of their own', () => {
    const p = job()
    addGround(p, 'lawn', rectPoly(0, 0, 10, 8))
    const fence = addGround(p, 'fence', [v(0, 0), v(10, 0), v(10, 8)])
    expect(isLine(fence)).toBe(true)
    expect(isArea(fence)).toBe(false)
    expect(fence.level).toBe(1.8)
    expect(groundSize(fence)).toBeCloseTo(18)
    // how tall a fence stands is not how high the ground is
    expect(lowOf(fence)).toBe(0)
    expect(groundHeight(p, v(5, 0.01))).toBe(0)
    expect(groundPieces(p).pieces.every((x) => !isLine(x.g))).toBe(true)
  })

  it('measures a surface and says its height in words', () => {
    const p = job()
    expect(groundSize(addGround(p, 'patio', rectPoly(0, 0, 4, 3)))).toBeCloseTo(12)
    expect(heightWords(0)).toBe('level with the ground')
    expect(heightWords(0.3)).toBe('300 mm up')
    expect(heightWords(-0.15)).toBe('150 mm down')
    expect(heightWords(1.2)).toBe('1.2 m up')
  })

  it('keeps the garden with the job, on its own drawing', () => {
    const p = job()
    const g = ensureGrounds(p)
    expect(g.grounds).toBe(true)
    expect(ensureGrounds(p).id).toBe(g.id)
    addGround(p, 'lawn', rectPoly(0, 0, 5, 5))
    const back = JSON.parse(JSON.stringify(p))
    expect(back.ground).toHaveLength(1)
    expect(groundHeight(back, v(1, 1))).toBe(0)
  })
})

describe('a change to a building in a garden', () => {
  const p = migrate(buildDemo())
  const at = p.buildings.findIndex((b) => !b.grounds && b.levels.length > 1)
  /** Whether the garden has to be laid again after it: whoever has laid it goes by whether the answer is the one it was laid from. */
  const again = (change: (b: Building, d: Project) => void) => {
    const before = groundPieces(p)
    return groundPieces(produce(p, (d) => change(d.buildings[at], d))) !== before
  }

  it('leaves it as it was laid where nothing more or less is cut out of it', () => {
    expect(again((b) => void (b.levels[0].rooms[0].name = 'Another'))).toBe(false)
    expect(again((b) => void (b.levels[0].openings[0].width += 0.1))).toBe(false)
    expect(again((b) => void (b.levels[1].rooms[0].poly[0].x -= 0.1))).toBe(false)
    expect(again((b) => void (b.finish = 'stone'))).toBe(false)
    expect(again((_, d) => void (d.points[0].x += 0.1))).toBe(false)
  })

  it('has it laid again where the house, a wall on its ground floor or the ground itself has moved', () => {
    expect(again((b) => void (b.levels[0].rooms[0].poly[0].x -= 0.1))).toBe(true)
    expect(again((b) => void b.levels[0].rooms.pop())).toBe(true)
    expect(again((b) => void (b.levels[0].rooms[0].open = !b.levels[0].rooms[0].open))).toBe(true)
    expect(again((b) => void (b.origin.x += 1))).toBe(true)
    expect(again((b) => void (b.rotation += 5))).toBe(true)
    expect(again((_, d) => void (d.ground![0].level += 0.1))).toBe(true)
    expect(again((_, d) => void (d.buildings = d.buildings.filter((b) => b.grounds)))).toBe(true)
  })

  it('is seen however often it is asked about, in a job that is still being put together', () => {
    const own: Project = structuredClone(p)
    const before = JSON.stringify(groundPieces(own))
    expect(JSON.stringify(groundPieces(own))).toBe(before)
    own.buildings[at].origin.y += 1
    expect(JSON.stringify(groundPieces(own))).not.toBe(before)
  })
})
