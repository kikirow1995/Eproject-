import { describe, expect, it } from 'vitest'
import { holds } from '../model/checked'
import { dateOdd, oddBoard, oddReadings, readingMark, slack, supplyOdd, type Line, type Lined } from './odd'

/** A ring and a radial with nothing out of place on either. */
const RING: Line = { ring: true, te: true, live: 2.5, cpc: 1.5, dev: { bs: 'BS EN 61009', type: 'B', rating: 32, ka: 6 }, rcd: { type: 'A', idn: 30, rating: 32 }, rcdBtn: true, r1: 0.45, rn: 0.46, r2: 0.75, r1r2: 0.3, irV: 500, irLL: 999, irLE: 999, zs: 0.52, maxZs: 1.37, maxT: 0.4, rcdMs: 24, zdb: 0.2, ipf: 1.2, home: true, dc: false }
const RADIAL: Line = { ring: false, te: true, live: 1.5, cpc: 1, dev: { bs: '60898', type: 'B', rating: 6, ka: 6 }, r1r2: 0.9, irV: 500, irLL: 200, irLE: 999, zs: 1.1, maxZs: 7.28, maxT: 0.4, zdb: 0.2, ipf: 1.2, dc: false }
const ring = (x: Partial<Line> = {}) => oddReadings({ ...RING, ...x })
const radial = (x: Partial<Line> = {}) => oddReadings({ ...RADIAL, ...x })
const codes = (l: { code: string; level: string }[]) => l.map((o) => `${o.code} ${o.level}`)
const rcd = (x: Partial<NonNullable<Line['rcd']>>) => ({ rcd: { ...RING.rcd!, ...x } })
const dev = (x: Partial<NonNullable<Line['dev']>>) => ({ dev: { ...RING.dev!, ...x } })

describe('the figures of one circuit', () => {
  it('have nothing to say for themselves where nothing is out of place, or nothing is known', () => {
    expect(ring()).toEqual([])
    expect(radial()).toEqual([])
    expect(oddReadings({})).toEqual([])
    expect(oddReadings({ dev: { bs: '', type: '' }, rcd: undefined })).toEqual([])
    // each of them has words, a box and something to go by
    for (const o of [...ring({ ...dev({ type: 'A' }), rcdMs: 2, irV: 400 }), ...radial({ zs: 0, live: 1, cpc: 1.5 })]) expect([o.text.length > 20 && o.text.endsWith('.'), !!o.col, !!o.mark, /wrong|must|!/i.test(o.text)]).toEqual([true, true, true, false])
  })

  it('dev-type: a letter that only an RCD can have, or that nothing has', () => {
    const say = (x: Partial<Line>) => ring(x).filter((o) => o.code === 'dev-type')
    expect(say(dev({ type: 'A' }))[0]).toMatchObject({ level: 'warn', col: 'type', text: 'The breaker is down as type A. That is a type of RCD: a breaker or an RCBO is type B, C or D. The maximum Zs beside it, 1.37 Ω, is that of a type B.', fix: { label: 'Make it type B', to: { type: 'B' } } })
    expect(say({ ...dev({ type: 'A' }), ...rcd({ type: 'B' }), maxZs: undefined })[0]).toMatchObject({ text: expect.stringContaining('The RCD is down as type B, so the two may have been swapped.'), fix: { to: { type: 'B', rcdType: 'A' } } })
    // said once: nothing about the RCD's own letter, or the maximum Zs, until that is settled
    expect(codes(ring({ ...dev({ type: 'A' }), ...rcd({ type: 'B' }), maxZs: 1667 }))).toEqual(['dev-type warn'])
    expect(say(dev({ type: 'E' }))[0].text).toBe('“E” is not a type of breaker. They are B, C and D.')
    expect(say(dev({ bs: 'BS 3871', type: 'B' }))[0].text).toBe('A breaker to BS 3871 is type 1, 2, 3 or 4, not B.')
    for (const x of [dev({ type: 'C' }), dev({ type: 'type B' }), dev({ type: '' }), dev({ type: 'N/A' }), dev({ bs: 'BS 3871', type: '2' }), dev({ bs: 'BS 88-3', type: 'gG' }), dev({ bs: '3036', type: '' })]) expect(say(x)).toEqual([])
  })

  it('rcd-type, rcd-ac and rcd-b: what the RCD is', () => {
    const say = (x: Partial<Line>) => codes(ring(x).filter((o) => o.col === 'rcdType'))
    expect(say(rcd({ type: '' }))).toEqual(['rcd-type warn'])
    expect(ring(rcd({ type: 'C' }))[0].text).toBe('“C” is not a type of RCD. They are AC, A, F and B.')
    expect(say(rcd({ type: 'AC' }))).toEqual(['rcd-ac info'])
    expect(say(rcd({ type: 'B' }))).toEqual(['rcd-b info'])
    for (const t of ['A', 'F', 'a', 'Type A', 'A S', 'LIM']) expect(say(rcd({ type: t })), t).toEqual([])
    // a charger can need one, and where nobody knows what is on it nothing is said
    expect(say({ ...rcd({ type: 'B' }), dc: true })).toEqual([])
    expect(say({ ...rcd({ type: 'B' }), dc: undefined })).toEqual([])
    // the board's own is looked at once, at the board
    expect(say(rcd({ type: 'AC', shared: true }))).toEqual([])
    expect(say(rcd({ type: '', shared: true }))).toEqual([])
  })

  it('rcd-idn and rcd-rating: the size of it', () => {
    expect(ring(rcd({ idn: 40 }))[0]).toMatchObject({ code: 'rcd-idn', col: 'rcdIdn', text: '40 mA is not a usual size of RCD. They are 10, 30, 100, 300 and 500 mA.' })
    expect([10, 30, 100, 300, 500].flatMap((idn) => ring({ ...rcd({ idn }), maxZs: 1.37 }))).toEqual([])
    expect(ring(rcd({ rating: 40 }))[0]).toMatchObject({ code: 'rcd-rating', level: 'warn', col: 'rcdRating', text: 'The RCBO is down as 32 A in one column and 40 A in the other. One device has one rating.' })
    // an RCD of 63 A over a breaker of 32 A is two devices
    expect(ring({ ...dev({ bs: '60898' }), ...rcd({ rating: 63 }) })).toEqual([])
    expect(ring(rcd({ rating: undefined }))).toEqual([])
  })

  it('max-zs: a maximum that is not that of the device beside it', () => {
    const say = (x: Partial<Line>) => ring(x).filter((o) => o.code === 'max-zs')
    expect(say({ maxZs: 2.87 })[0]).toMatchObject({ level: 'warn', col: 'maxZs', reg: '411.4.4', text: 'The maximum Zs is down as 2.87 Ω. For a B32 it is 1.37 Ω.' })
    expect(say({ ...dev({ bs: '3036', type: '', rating: 30 }), maxZs: 3.9 })[0].text).toBe('The maximum Zs is down as 3.9 Ω. For a 30 A fuse to BS 3036 it is 1.04 Ω, or 2.51 Ω where it has 5 s.')
    // in full, four fifths of it, as it was before 2015, and what the RCD allows
    for (const maxZs of [1.37, 1.09, 1.1, 1.44, 1.15, 1667, 1333]) expect(say({ maxZs }), String(maxZs)).toEqual([])
    for (const x of [{ ...dev({ type: 'D' }), maxZs: 0.68 }, { ...dev({ type: '' }), maxZs: 9 }, { ...dev({ bs: 'BS EN 60947-2' }), maxZs: 9 }, { ...dev({ bs: '' }), maxZs: 9 }, { maxZs: undefined }]) expect(say(x)).toEqual([])
  })

  it('tt-time: how long a circuit has on an electrode', () => {
    expect(ring({ tt: true, maxZs: 1667, maxT: 5 })[0]).toMatchObject({ code: 'tt-time', reg: '411.3.2.4', fix: { to: { maxT: '1' } } })
    expect(ring({ tt: true, maxZs: 1667 })[0]).toMatchObject({ code: 'tt-time', level: 'info', col: 'maxT', reg: 'Table 41.1', fix: { label: 'Make it 0.2 s', to: { maxT: '0.2' } } })
    expect(ring({ tt: true, maxZs: 1667, maxT: 5 })[0].fix).toMatchObject({ to: { maxT: '1' } })
    expect(ring({ tt: true, maxZs: 1667, maxT: 0.2 })).toEqual([])
    expect(radial({ tt: true })).toEqual([])
  })

  it('ka: more fault current than the device is marked for', () => {
    expect(ring({ ipf: 7.2 })[0]).toMatchObject({ code: 'ka', level: 'info', col: 'ka', reg: '434.5.1', text: 'The fault current at the board is 7.2 kA, and this device is marked for 6 kA. In a consumer unit to BS EN 61439-3 that is allowed up to 16 kA behind the supplier’s fuse.' })
    expect(codes(ring({ ipf: 7.2, home: false }))).toEqual(['ka warn'])
    // nobody has said what the place is
    expect(codes(ring({ ipf: 7.2, home: undefined }))).toEqual(['ka info'])
    expect(codes(ring({ ipf: 17 }))).toEqual(['ka warn'])
    expect(ring({ ipf: 6 })).toEqual([])
    expect(ring({ ipf: 7.2, dev: { ...RING.dev!, ka: undefined } })).toEqual([])
  })

  it('cpc-big, cable and ring-dev: its cable, and what is over it', () => {
    expect(radial({ live: 1.5, cpc: 2.5 })[0]).toMatchObject({ code: 'cpc-big', col: 'cpc', text: 'The earth is 2.5 mm² and the live conductors are 1.5 mm². Check they are not swapped.', fix: { to: { live: '2.5', cpc: '1.5' } } })
    expect(radial({ live: 4, cpc: 4 })).toEqual([])
    const b32 = { dev: { bs: '60898', type: 'B', rating: 32, ka: 6 }, maxZs: 1.37 }
    expect(radial(b32)[0]).toMatchObject({ code: 'cable', col: 'live', reg: '433.1.1', text: '1.5 mm² twin and earth carries 20 A at the very best, and it is behind a 32 A device.' })
    expect(radial({ ...b32, ring: undefined, live: 2.5, cpc: 1.5, r1r2: 0.3 })[0].text).toBe('2.5 mm² behind a 32 A device: if this is a ring, r1, rn and r2 are missing. If it is not, the cable is too small.')
    expect(radial({ ...b32, live: 4, cpc: 1.5, r1r2: 0.3, zs: 0.5 })).toEqual([])
    // singles in conduit, or armoured, carry something else: only what is known is held to it
    expect(radial({ ...b32, te: false })).toEqual([])
    expect(ring({ live: 1.5, cpc: 1, r1: 0.75, rn: 0.75, r2: 1.12, r1r2: 0.47 })[0]).toMatchObject({ code: 'cable', reg: '433.1.204', text: 'A ring in 1.5 mm². It needs at least 2.5 mm².' })
    expect(ring({ ...dev({ rating: 20 }), ...rcd({ rating: 20 }), maxZs: 2.19 })[0]).toMatchObject({ code: 'ring-dev', col: 'rating', reg: '433.1.204', text: 'A ring behind a 20 A device. It should be 30 A or 32 A.' })
    expect(ring({ dev: { bs: '3036', type: '', rating: 30 }, ...rcd({ rating: undefined }), maxZs: 1.04 })).toEqual([])
  })

  it('the ring: its ends, how long it is, and what it gives at a point', () => {
    expect(ring({ rn: 0.9 })[0]).toMatchObject({ code: 'ring-differ', col: 'rn' })
    expect(ring({ r2: 1.4, r1r2: 0.46 })[0]).toMatchObject({ code: 'ring-ratio', col: 'r2' })
    expect(ring({ r1: 7.6, rn: 7.6, r2: 12.4, r1r2: 5 }).find((o) => o.code === 'ring-long')).toMatchObject({ level: 'warn', col: 'r1', text: 'r1 of 7.6 Ω is about 1026 m of 2.5 mm² cable. Check where the point goes.' })
    expect(ring({ r1: 0.03, rn: 0.03, r2: 0.05, r1r2: 0.02 })[0]).toMatchObject({ code: 'ring-short', level: 'info', text: 'r1 of 0.03 Ω is only about 4 m of cable. Check where the point goes.' })
    expect(ring({ r1r2: 0.1 })[0]).toMatchObject({ code: 'ring-quarter', level: 'warn', col: 'r1r2', text: expect.stringContaining('well under a quarter of r1 and r2 together (0.3 Ω)') })
    expect(ring({ r1r2: 0.95, zs: 1.15 })[0].text).toContain('A long spur would do it, or a break in the ring.')
    // with an open end there is nothing to compare: that is said where readings are judged
    expect(ring({ rn: 2000 })).toEqual([])
    // and none of it is for a circuit that is not one
    expect(radial({ r1: 7.6, rn: 0.1, r2: 3 })).toEqual([])
  })

  it('the earth loop: what the board, the circuit and Zs say of each other', () => {
    expect(radial({ zs: 0.1 })[0]).toMatchObject({ code: 'zs-under', level: 'warn', col: 'zs', text: 'Zs 0.1 Ω is less than the 0.2 Ω at the board. One of them is probably mistyped, unless there is another way to earth.' })
    expect(radial({ zs: 5.2 })[0]).toMatchObject({ code: 'zs-over', level: 'warn', text: 'Zs 5.2 Ω is well above Zdb and R1+R2 together (0.2 + 0.9 = 1.1 Ω). Check all three.' })
    expect(radial({ zs: 0.6 })[0]).toMatchObject({ code: 'zs-less', level: 'info' })
    // an electrode does not read the same from one hour to the next, and is known by its size where nobody has said that it is TT
    expect(radial({ zdb: 38.1, r1r2: 0.4, zs: 34.9 })).toEqual([])
    expect(radial({ zdb: 38.1, r1r2: 0.4, zs: 21 })[0]).toMatchObject({ code: 'zs-under' })
    expect([slack(0.2), slack(2), slack(2, true), slack(40)].map((x) => Number(x.toFixed(3)))).toEqual([0.02, 0.1, 0.3, 6])
    for (const x of [{ zs: 1.3 }, { zs: 0.95 }, { zs: undefined }, { zdb: undefined, zs: 5 }, { r1r2: undefined, zs: 5 }, { zs: 2000 }]) expect(radial(x)).toEqual([])
    expect(radial({ zs: 0 })[0]).toMatchObject({ code: 'zero', level: 'warn', col: 'zs', text: 'Zs is down as 0. Every cable reads something.' })
    expect(radial({ r1r2: 0 }).map((o) => o.code)).toContain('zero')
    // however many of them there are, it is one thing to say of the circuit
    expect(radial({ r1r2: 0, zs: 0 }).filter((o) => o.code === 'zero')).toMatchObject([{ col: 'r1r2', text: 'R1+R2 and Zs are down as 0. Every cable reads something.', mark: { of: ['r1r2', 'zs'] } }])
    expect(radial({ r2only: 1.4 })[0]).toMatchObject({ code: 'r2-over', col: 'r2only', text: 'R2 by itself (1.4 Ω) cannot be more than R1+R2 (0.9 Ω).' })
    expect(radial({ r2only: 0.55 })).toEqual([])
  })

  it('r1r2-long and r1r2-low: how far that would be', () => {
    expect(radial({ r1r2: 9, zs: undefined })[0]).toMatchObject({ code: 'r1r2-long', level: 'warn', text: 'R1+R2 of 9 Ω is about 298 m of this cable. Check where the point goes: 0.9 Ω would be 30 m.' })
    expect(radial({ r1r2: 0.05, drawn: 0.62, zs: undefined })[0]).toMatchObject({ code: 'r1r2-low', level: 'info', measured: true })
    expect(radial({ drawn: 1.1 })).toEqual([])
    expect(radial({ r1r2: 0.05, zs: undefined })).toEqual([])
    // the length of a ring is told from its ends
    expect(ring({ drawn: 3 })).toEqual([])
  })

  it('insulation: low, far apart, or tested at something that is not a setting', () => {
    expect(radial({ irLE: 1.4 })[0]).toMatchObject({ code: 'irLE', level: 'warn', col: 'irLE', reg: '643.3.2', text: 'Insulation of 1.4 MΩ live to earth is over the 1 MΩ limit, but low for a sound circuit. Find out why.' })
    // two of them that read the same are not the same line twice
    expect(new Set(radial({ irLL: 1.4, irLE: 1.4 }).map((o) => o.text)).size).toBe(2)
    expect(radial({ irLL: 200, irLE: 5 })[0]).toMatchObject({ code: 'ir-apart', level: 'info', col: 'irLE', text: 'Insulation reads 200 MΩ between live conductors and 5 MΩ to earth. Look for damp or a nicked cable to earth.' })
    expect(radial({ irLL: 5, irLE: 999 })[0].text).toContain('Something may still be plugged in or switched on.')
    expect(radial({ irV: 400 })[0]).toMatchObject({ code: 'ir-volts', col: 'irV', text: '400 V is not a setting that insulation is tested at. It is 500 V as a rule, or 250 V.' })
    // under the limit is judged where readings are, and so is not said again
    for (const x of [{ irLE: 0.5 }, { irLL: 150, irLE: 999 }, { irLL: 20, irLE: 40 }, { irV: 250 }, { irV: 1000 }, { irLL: undefined, irLE: 3 }]) expect(radial(x)).toEqual([])
  })

  it('what trips it: its time, and its buttons', () => {
    expect(codes(ring({ rcdBtn: false }))).toEqual(['rcd-btn fail'])
    expect(ring({ rcdBtn: undefined })[0]).toMatchObject({ code: 'rcd-btn', level: 'info', text: 'The RCD has a time of 24 ms, but its test button is not ticked. Press it, and tick it.' })
    expect(ring({ rcdBtn: undefined, ...rcd({ shared: true }) })).toEqual([])
    expect(ring({ rcdBtn: undefined, rcdMs: undefined })).toEqual([])
    expect(codes(ring({ afddBtn: false }))).toEqual(['afdd-btn fail'])
    expect(ring({ afddBtn: true })).toEqual([])
    expect(radial({ rcdMs: 25 })[0]).toMatchObject({ code: 'rcd-none', level: 'warn', col: 'rcdMs', text: 'There is an RCD time of 25 ms, but no RCD is given for the circuit.' })
    expect(ring({ rcdMs: 2 })[0]).toMatchObject({ code: 'rcd-quick', level: 'warn', text: 'The RCD is down as tripping in 2 ms. That is quicker than one can: test it again.' })
    expect(ring({ rcdMs: 0 })[0].code).toBe('rcd-quick')
    expect(ring({ rcdMs: 270 })[0]).toMatchObject({ code: 'rcd-slow', level: 'info' })
    expect(ring({ rcdMs: 60, ...rcd({ delayed: true }) })[0]).toMatchObject({ code: 'rcd-s', level: 'warn' })
    // over its limit is judged where readings are
    for (const x of [{ rcdMs: 320 }, { rcdMs: 240 }, { rcdMs: 19 }, { rcdMs: 300, ...rcd({ delayed: true }) }]) expect(ring(x)).toEqual([])
  })

  it('go by the same figures on a job and on its certificate, so that a tick on either stands on both', () => {
    // the job has the whole name of the standard, and a certificate whatever was written there
    const [job, cert] = [{ zs: 1.6, dev: { bs: 'BS EN 60898', type: 'B', rating: 32, ka: 6 } }, { zs: 1.6, maxZs: 1.37, dev: { bs: '60898', type: 'b', rating: 32 } }]
    expect(readingMark('zs', job)).toEqual(readingMark('zs', cert))
    expect(holds(readingMark('zs', job), readingMark('zs', { ...cert, zs: 1.68 }))).toBe(true)
    expect(holds(readingMark('zs', job), readingMark('zs', { ...cert, zs: 2.4 }))).toBe(false)
    expect(holds(readingMark('zs', job), readingMark('zs', { ...cert, dev: { ...cert.dev, type: 'C' } }))).toBe(false)
    expect([readingMark('irLE', { irLE: 0.4 }), readingMark('rcd-ms', { rcdMs: 340 }), readingMark('polarity', {}), readingMark('zs-open', { zs: 2000 })]).toEqual([{ n: [0.4] }, { n: [340] }, {}, {}])
  })
})

describe('the lines of one board side by side', () => {
  const line = (no: string, r1r2: number, zs: number, more: Partial<Lined> = {}): Lined => ({ no, x: { r1r2, zs }, ...more })
  it('zdb-apart: once for the board, in place of once a circuit', () => {
    const lines = [line('1', 0.4, 43.5), line('2', 0.9, 44), line('3', 0.2, 43.3), line('4', 0.6, 43.7), line('5', 1, 1.2)]
    const { odd, better } = oddBoard(lines, 21.4)
    expect(odd).toMatchObject([{ code: 'zdb-apart', level: 'warn', col: 'zdb', text: 'On 4 circuits Zs less R1+R2 comes to 43.1 Ω, and Zdb is down as 21.4 Ω. One or the other is out.' }])
    expect([...better.keys()]).toEqual([0, 1, 2, 3])
    expect([...better.get(0)!]).toEqual(['zs-over', 'zs-less', 'zs-under'])
    expect(oddBoard(lines, 43.2).odd).toEqual([])
    expect(oddBoard(lines, undefined).odd).toEqual([])
    // two circuits are not enough to say that it is the board
    expect(oddBoard(lines.slice(0, 2), 21.4).odd).toEqual([])
  })
  it('copied: four or more with the same two readings', () => {
    const same = ['3', '4', '5', '6'].map((no) => line(no, 0.4, 0.75, { id: `c${no}` }))
    expect(oddBoard(same, undefined).odd).toMatchObject([{ code: 'copied', level: 'info', col: 'zs', text: 'Circuits 3, 4, 5 and 6 all have the same R1+R2 and the same Zs (0.4 and 0.75 Ω). Check that each was tested.', mark: { of: ['c3', 'c4', 'c5', 'c6'] }, lines: [0, 1, 2, 3] }])
    expect(oddBoard(same.slice(1), undefined).odd).toEqual([])
    expect(oddBoard([...same.slice(1), line('9', 0.4, 0.76)], undefined).odd).toEqual([])
  })
  it('twice: a number that two of them have, unless there is nothing on one', () => {
    expect(oddBoard([line('7', 0.4, 0.6), line('7', 0.5, 0.7)], undefined).odd).toMatchObject([{ code: 'twice', level: 'info', col: 'no', text: '2 circuits are down as number 7.' }])
    expect(oddBoard([line('7', 0.4, 0.6), { no: '7', x: {}, spare: true }], undefined).odd).toEqual([])
    expect(oddBoard([line('7 L1', 0.4, 0.6), line('7 L2', 0.5, 0.7), line('', 1, 2), line('', 3, 4)], undefined).odd).toEqual([])
  })
})

describe('the supply', () => {
  const say = (x: Partial<Parameters<typeof supplyOdd>[0]>) => supplyOdd({ earthing: 'TN-C-S (PME)', ...x })
  it('has nothing to say for itself where it is as it should be, or nothing is known', () => {
    expect(say({ ze: 0.2, ipf: 1.3, bondCsa: 10, earthCsa: 16, tails: 25, demand: 60, fuse: 100 })).toEqual([])
    expect(say({ earthing: 'TT', ze: 42, ra: 40, ipf: 1.2, bondCsa: 6 })).toEqual([])
    expect(say({ earthing: '', ze: 9, bondCsa: 4 })).toEqual([])
    expect(say({})).toEqual([])
  })
  it('ze-high, ze-low, ze-ra and ze-zero', () => {
    expect(say({ ze: 0.62 })).toMatchObject([{ code: 'ze-high', level: 'warn', field: 'ze', text: 'Ze 0.62 Ω is more than the 0.35 Ω that a TN-C-S (PME) supply should come to. Tell the distributor if it reads that again.' }])
    expect(say({ earthing: 'TN-S', ze: 0.62 })).toEqual([])
    expect(say({ earthing: 'TN-S', ze: 1.2 })[0].code).toBe('ze-high')
    expect(say({ earthing: 'TT', ze: 240 })).toMatchObject([{ code: 'ze-high', reg: '411.5.3' }])
    expect(say({ earthing: 'TT', ze: 0.3 })).toMatchObject([{ code: 'ze-low', level: 'warn' }])
    expect(say({ earthing: 'TT', ze: 90, ra: 20 })).toMatchObject([{ code: 'ze-ra', level: 'info' }])
    expect(say({ ze: 0 })).toMatchObject([{ code: 'ze-zero' }])
  })
  it('ipf: typed in amps, or the lower of the two', () => {
    expect(say({ ipf: 1600 })[0].text).toBe('Ipf is down as 1600 kA. That is more than most supplies can give: check it was not typed in amps.')
    expect(say({ ipf: 0.2, ze: 0.35 })[0].text).toBe('Ipf 0.2 kA is less than Ze by itself would let through (230 V ÷ 0.35 Ω is 0.66 kA). It is the higher of the two readings that goes down.')
    expect(say({ earthing: 'TT', ze: 40, ipf: 0.01 })[0].text).toContain('On a TT supply that is the fault to earth.')
    expect(say({ ipf: 0.6, ze: 0.35 })).toEqual([])
    expect(say({ ipf: 16 })).toEqual([])
  })
  it('earth, bond and demand', () => {
    expect(say({ tails: 25, earthCsa: 10 })).toMatchObject([{ code: 'earth', field: 'earthCsa', reg: '543.1.1' }])
    expect(say({ earthCsa: 10 })).toEqual([])
    expect(say({ bondCsa: 6 })).toMatchObject([{ code: 'bond', field: 'bondCsa', reg: '544.1.1', text: 'The main bonding is 6 mm². On a PME supply Table 54.8 asks for at least 10 mm².' }])
    expect(say({ earthing: 'TN-S', bondCsa: 6 })).toEqual([])
    expect(say({ demand: 120, fuse: 100 })).toMatchObject([{ code: 'demand', field: 'maxDemand', text: 'The maximum demand is down as 120 A, and the supply fuse is 100 A.' }])
    // no number is given for that one: it could not be looked up
    expect(say({ demand: 120, fuse: 100 })[0].reg).toBeUndefined()
  })
})

describe('the dates of an inspection', () => {
  const D = { from: '2026-05-01', to: '2026-05-02', home: true }
  it('next: not after this one, or a long way or a very short way off', () => {
    expect(dateOdd({ ...D, next: '2025-05-02' })).toMatchObject([{ code: 'next', level: 'warn', field: 'next', text: 'The next inspection is not after this one.' }])
    expect(dateOdd({ ...D, next: '2041-05-02' })[0]).toMatchObject({ level: 'info', text: expect.stringContaining('The next inspection is 15 years away. Ten years is the usual most for a home that its owner lives in') })
    expect(dateOdd({ ...D, home: false, next: '2034-05-02' })[0].text).toContain('Five years is the usual most here.')
    expect(dateOdd({ ...D, home: undefined, next: '2036-05-02' })).toEqual([])
    expect(dateOdd({ ...D, home: undefined, next: '2041-05-02' })[0].text).toContain('five for most other places.')
    expect(dateOdd({ ...D, next: '2026-06-02' })[0].text).toBe('The next inspection is less than three months away. Check the year.')
    expect(dateOdd({ ...D, next: '2031-05-02', most: 1 })[0].text).toBe('The next inspection is 5 years away. Twelve months is the usual most.')
    expect(dateOdd({ from: '2026-05-01', next: '2027-05-01', home: false, what: 'service', most: 0.5, least: 0 })[0].text).toBe('The next service is 12 months away. Six months is the usual most.')
    for (const next of ['2031-05-02', '2036-05-02', undefined]) expect(dateOdd({ ...D, next })).toEqual([])
    expect(dateOdd({ from: '2026-05-01', next: '2026-06-01', home: false, most: 0.2, least: 0 })).toEqual([])
    expect(dateOdd({ next: '2020-01-01', home: true })).toEqual([])
  })
  it('signed before the inspection, and one that went on for months', () => {
    expect(dateOdd({ ...D, signed: [{ who: 'Inspected by', at: '2026-04-30', field: 'sig:inspector' }, { who: 'Authorised by', at: '2026-05-03' }] })).toMatchObject([{ code: 'signed', level: 'warn', field: 'sig:inspector', text: 'Inspected by is dated before the inspection.' }])
    expect(dateOdd({ from: '2026-05-01', home: true, what: 'work', signed: [{ who: '“Installed by”', at: '2026-04-01' }] })[0].text).toBe('“Installed by” is dated before the work was finished.')
    expect(dateOdd({ from: '2026-01-01', to: '2026-05-02', home: true })).toMatchObject([{ code: 'long', level: 'info' }])
    expect(dateOdd({ from: '2026-04-20', to: '2026-05-02', home: true })).toEqual([])
  })
})
