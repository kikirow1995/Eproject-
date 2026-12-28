import { describe, expect, it } from 'vitest'
import { OCPD_TYPE } from '../elec/bs7671'
import { BOARD_SIZE, boardSaid } from '../tour/aBoard'
import { alreadyOn, asSeen, closerLooks, limits, putOn, tidyRead, usualCable, wiringLetter, type BoardRead } from './boardPhoto'
import { usualRows } from './usual'
import { BOARD_FIELDS, type BoardSched, type Row } from './schema'

// @ts-expect-error it is for the server, and has no types
const agent = (await import('../../supabase/board/agent.mjs')) as Record<string, unknown>

const PHOTOS = [BOARD_SIZE]
const read = (change?: (x: ReturnType<typeof boardSaid> & { circuits: Record<string, unknown>[]; board: Record<string, unknown> }) => void): BoardRead => {
  const x = boardSaid() as Parameters<NonNullable<typeof change>>[0]
  change?.(x)
  return tidyRead(x, PHOTOS)!
}
const one = (c: Record<string, unknown>) => read((x) => void (x.circuits = [{ ...x.circuits[0], ...c }])).lines[0]
const put = (data: Record<string, unknown>, r: BoardRead, more: Partial<Parameters<typeof putOn>[1]> = {}) => putOn(data, { called: 'DB1', lines: r.lines.map((l) => l.row), board: r.board, over: false, ...more })

describe('what was read off a board', () => {
  it('comes out as lines of a schedule, spare ways and all', () => {
    const r = read()
    expect(r.lines).toHaveLength(12)
    expect(r.lines[1].row).toMatchObject({ no: '2', desc: 'Shower', bs: 'BS EN 61009', type: 'B', rating: '40', ka: '6', live: '10', cpc: '', rcdBs: 'BS EN 61009', rcdType: 'A', rcdIdn: '30', rcdRating: '40', r1: 'N/A', afdd: 'N/A' })
    expect(r.lines[11]).toMatchObject({ spare: true, row: { no: '12', desc: 'Spare' } })
    // nothing that has to be measured, and nothing said of a circuit that could be a ring
    expect(r.lines[2].row.r1).toBeUndefined()
    for (const l of r.lines) for (const k of ['zs', 'r1r2', 'irLE', 'rcdMs', 'pol']) expect(l.row[k]).toBeUndefined()
  })
  it('has the board and its main switch in the boxes they go in', () => {
    const r = read()
    expect(r.board).toEqual({ name: 'DB1', phases: '1', rcdBs: 'N/A', rcdType: 'N/A', rcdRating: 'N/A', rcdIdn: 'N/A', spdType: 'T2' })
    expect(r.main).toEqual({ mainBs: 'BS EN 60947-3', mainPoles: '2', mainRating: '100', mainRcdType: 'N/A', mainIdn: 'N/A', mainDelay: 'N/A' })
    const rcd = read((x) => void (x.board.main = { kind: 'rcd', standard: 'BS EN 61008-1', rating: 80, poles: 2, ma: 100, rcd_type: 'AC' }))
    expect(rcd.board).toMatchObject({ rcdBs: 'BS EN 61008', rcdType: 'AC', rcdRating: '80', rcdIdn: '100' })
    expect(rcd.main).toMatchObject({ mainBs: 'BS EN 61008', mainRcdType: 'AC', mainIdn: '100' })
    expect(rcd.main.mainDelay).toBeUndefined()
  })
  it('says which boxes are in doubt, and why', () => {
    const r = read()
    expect(r.lines[9].doubt).toEqual({ rating: 'glare across the number' })
    expect(r.lines[8].doubt.rating).toContain('the chart says 20 A')
    expect(one({ unsure: [{ what: 'poles', why: 'half of it is out of the photo' }] }).doubt).toEqual({ '': 'half of it is out of the photo' })
  })
  it('knows where on the photo each of them is', () => {
    const [device, chart] = read().lines[0].seen
    expect(device).toMatchObject({ photo: 0 })
    for (const s of [device, chart]) expect(s.x >= 0 && s.y >= 0 && s.x + s.w <= 1 && s.y + s.h <= 1).toBe(true)
    expect(one({ seen: [{ photo: 4, left: 0, top: 0, right: 9, bottom: 9 }, { photo: 1, left: 500, top: 500, right: 400, bottom: 600 }] }).seen).toEqual([])
  })
  it('takes older boards, ones behind an RCD, and ones on three phases', () => {
    expect(one({ device: 'BS3036', standard: null, curve: null, rating: 30, ka: null, rcd: { where: 'none', type: null, ma: null, rating: null, standard: null } }).row).toMatchObject({ bs: 'BS 3036', type: '', rating: '30', ka: '', rcdBs: 'N/A', rcdMs: 'N/A', rcdBtn: 'N/A' })
    expect(one({ device: 'MCB', rcd: { where: 'board', type: 'AC', ma: 30, rating: 63, standard: 'BS EN 61008-1' } }).row).toMatchObject({ bs: 'BS EN 60898', rcdBs: 'BS EN 61008', rcdType: 'AC', rcdIdn: '30', rcdRating: '63' })
    expect(one({ device: 'BS88-2', curve: null }).row.type).toBe('gG')
    expect(['4 L2', '4L2', '4/L2', '4-l2'].map((no) => one({ no }).row.no)).toEqual(['4 L2', '4 L2', '4 L2', '4 L2'])
    // whether there is an RCD could not be told: nothing is said
    expect(one({ rcd: null }).row).toMatchObject({ rcdBs: '', rcdIdn: '' })
  })
  it('leaves out what makes no sense, and is nothing where there is no board', () => {
    expect(one({ rating: 'thirty', ka: -6, live: null, points: 'x' }).row).toMatchObject({ rating: '', ka: '', live: '', points: '' })
    expect(tidyRead({ circuits: [] }, PHOTOS)).toBeUndefined()
    expect(tidyRead('nonsense', PHOTOS)).toBeUndefined()
    expect(tidyRead({ circuits: [{ use: 'circuit' }] }, PHOTOS)).toBeUndefined()
  })
  it('knows every device and box that Claude can name', () => {
    for (const d of agent.DEVICES as string[]) if (d !== 'other') expect(OCPD_TYPE[d as 'MCB'], d).toBeDefined()
    expect(one({ device: 'other', standard: 'BS 646', curve: null }).row.bs).toBe('BS 646')
    for (const what of agent.IN_DOUBT as string[]) expect(Object.keys(one({ unsure: [{ what, why: 'x' }] }).doubt)).toHaveLength(1)
    const spd = BOARD_FIELDS.find((f) => f.id === 'spdType')!.options!
    for (const s of agent.SURGE as string[]) expect(spd).toContain(s)
    // what is asked of it goes by the names used here
    const asked = (agent.TOOL as { input_schema: { properties: { circuits: { items: { required: string[] } }; board: { required: string[] } } } }).input_schema.properties
    expect(Object.keys((boardSaid().circuits as object[])[0]).sort()).toEqual([...asked.circuits.items.required].sort())
    expect(Object.keys(boardSaid().board as object).sort()).toEqual([...asked.board.required].sort())
    expect(agent.MODEL).toEqual({ id: 'claude-opus-5-6', effort: 'xhigh' })
  })
})

describe('what is worked out from it', () => {
  it('is what the app has for a circuit that is drawn', () => {
    for (const how of ['rcbo', 'rcd', 'fuse'] as const)
      for (const r of usualRows([{ id: 'ring', name: 'Sockets (ring)' }, { id: 'lights', name: 'Lights' }, { id: 'shower', name: 'Shower' }, { id: 'cooker', name: 'Cooker' }], how, 0, false)) expect({ how, desc: r.desc, ...limits(r, false) }).toEqual({ how, desc: r.desc, maxT: r.maxT, maxZs: r.maxZs })
  })
  it('goes by the RCD on a TT supply, and is left alone where the device is not known', () => {
    expect(limits({ desc: 'Lights', bs: 'BS EN 61009', type: 'B', rating: '6', rcdBs: 'BS EN 61009', rcdIdn: '30' }, true)).toEqual({ maxT: '0.2', maxZs: '1667' })
    expect(limits({ desc: 'Lights', bs: 'BS EN 60898', type: '', rating: '6' }, false)).toEqual({ maxT: '', maxZs: '' })
    expect(limits({ desc: 'Lights', bs: '', type: 'B', rating: '6' }, false)).toEqual({ maxT: '', maxZs: '' })
  })
  it('has the letters a schedule has for cables', () => {
    expect(['T&E', '6242Y', 'SWA XLPE', 'pvc/swa', 'MICC', 'steel conduit', 'PVC trunking', 'a', 'string'].map(wiringLetter)).toEqual(['A', 'A', 'G', 'F', 'H', 'B', 'E', 'A', undefined])
  })
  it('offers the usual cable only where it is clear what the circuit is', () => {
    expect(usualCable({ desc: 'Kitchen sockets', rating: '32' })).toMatchObject({ live: '2.5', cpc: '1.5', wiring: 'A' })
    expect(usualCable({ desc: 'Upstairs lights', rating: '6' })).toMatchObject({ live: '1.5', cpc: '1' })
    expect(usualCable({ desc: 'Lathe', rating: '20' })).toEqual({})
    expect(usualCable({ desc: 'Shower', rating: '63' })).toEqual({})
  })
})

describe('putting it on a certificate', () => {
  const on = (x: { boards: BoardSched[]; id: string }) => x.boards.find((b) => b.id === x.id)!
  it('makes a new board where there is none', () => {
    const b = on(put({}, read()))
    expect([b.f.name, b.f.spdType, b.circuits.length]).toEqual(['DB1', 'T2', 12])
  })
  const mine = (): BoardSched => ({
    id: 'b1',
    f: { name: 'Main board', zdb: '0.2' },
    circuits: [
      { no: '1', desc: 'Oven', rating: '40', zs: '0.8', cid: 'c1' },
      { no: '2', desc: 'Spare' },
      { no: '20', desc: 'Outbuilding', rating: '16' },
    ],
  })
  it('fills in only what is empty, and keeps the readings and which circuit of the job each is', () => {
    const b = on(put({ boards: [mine()] }, read(), { to: 'b1' }))
    const by = (no: string) => b.circuits.find((r) => r.no === no) as Row
    expect(by('1')).toMatchObject({ desc: 'Oven', rating: '40', zs: '0.8', cid: 'c1', type: 'B', live: '6' })
    expect(by('2')).toMatchObject({ desc: 'Shower', rating: '40' })
    expect(b.circuits.map((r) => r.no)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '20'])
    expect(b.f).toMatchObject({ name: 'Main board', zdb: '0.2', spdType: 'T2' })
  })
  it('or goes by the photo, and still keeps what is not in it', () => {
    const b = on(put({ boards: [mine()] }, read(), { to: 'b1', over: true }))
    expect(b.circuits[0]).toMatchObject({ desc: 'Cooker', rating: '32', zs: '0.8', cid: 'c1' })
    expect(b.circuits.at(-1)).toEqual({ no: '20', desc: 'Outbuilding', rating: '16' })
    // what was not made out does not empty a box
    expect(b.f.name).toBe('DB1')
    expect(on(put({ boards: [{ ...mine(), circuits: [{ no: '1', desc: 'Oven', cpc: '2.5' }] }] }, read(), { to: 'b1', over: true })).circuits[0].cpc).toBe('2.5')
  })
  it('does not make a circuit spare because the photo has nothing there', () => {
    const was: BoardSched = { id: 'b1', f: {}, circuits: [{ no: '11', desc: 'Hot tub', rating: '32' }, { no: '12', desc: 'Not known' }] }
    const kept = on(put({ boards: [was] }, read(), { to: 'b1', over: true })).circuits
    expect(kept.find((r) => r.no === '11')).toMatchObject({ desc: 'Hot tub', rating: '32' })
    expect(kept.find((r) => r.no === '12')).toEqual({ no: '12', desc: 'Spare' })
  })
  it('keeps the phases of a way apart', () => {
    const r = read((x) => void (x.circuits = ['1 L1', '1 L2', '1 L3', '2'].map((no) => ({ ...x.circuits[0], no, name: `On ${no}` }))))
    const b = on(put({ boards: [{ id: 'b1', f: {}, circuits: [{ no: '1 L2', desc: 'Pump' }] }] }, r, { to: 'b1' }))
    expect(b.circuits.map((c) => [c.no, c.desc])).toEqual([['1 L1', 'On 1 L1'], ['1 L2', 'Pump'], ['1 L3', 'On 1 L3'], ['2', 'On 2']])
  })
  it('says whether there is anything there to be careful of', () => {
    const r = read()
    expect(alreadyOn(undefined, r.lines)).toBe(false)
    expect(alreadyOn({ id: 'b', f: {}, circuits: [{ no: '1', desc: 'Spare' }, { no: '40', desc: 'Lights' }] }, r.lines)).toBe(false)
    expect(alreadyOn(mine(), r.lines)).toBe(true)
  })
})

describe('a photo of a board', () => {
  const squares = (s: { w: number; h: number }) => Math.ceil(s.w / 28) * Math.ceil(s.h / 28)

  it.each([[4032, 3024], [3024, 4032], [2000, 1500], [8064, 6048], [1080, 2400], [640, 480], [12000, 1200]])('of %i by %i is no bigger than it is seen, and the same shape', (w, h) => {
    const s = asSeen(w, h)
    expect(Math.max(s.w, s.h)).toBeLessThanOrEqual(2576)
    expect(squares(s)).toBeLessThanOrEqual(4784)
    expect(Math.abs(s.w / s.h - w / h) / (w / h)).toBeLessThan(0.01)
    // and never made bigger than it was
    expect(s.w).toBeLessThanOrEqual(w)
  })

  it('is looked closer at where there is more in it than is seen of the whole', () => {
    expect(closerLooks(4032, 3024)).toHaveLength(4)
    expect(closerLooks(1600, 1200)).toEqual([])
  })

  it('has every part of it in one closer look or another, each going over into the next', () => {
    for (const [w, h] of [[4032, 3024], [3024, 4032], [6000, 2000], [2000, 6000]]) {
      const looks = closerLooks(w, h)
      for (let x = 0.01; x < 1; x += 0.07) for (let y = 0.01; y < 1; y += 0.07) expect(looks.some((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h), `${w}x${h} at ${x},${y}`).toBe(true)
      expect(looks.reduce((sum, c) => sum + c.w * c.h, 0)).toBeGreaterThan(1.05)
      for (const c of looks) expect(c.x >= 0 && c.y >= 0 && c.x + c.w <= 1.0001 && c.y + c.h <= 1.0001).toBe(true)
    }
  })
})
