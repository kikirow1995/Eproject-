import { describe, expect, it } from 'vitest'
import { maxZs as mostZs } from '../elec/bs7671'
import { asItWas, boxAt, breakerBy, deviceBy, deviceOf, fixedWords, lettersRight, limits, putRight, slips, slipWords, wayWords } from './device'
import { boards, type BoardSched, type Row } from './schema'

/** A circuit as another app has it on its certificate: the letter of the RCD in both boxes. */
const row = (x: Partial<Row> = {}): Row => ({ no: '1', desc: 'Sockets', bs: '61009', type: 'A', rating: '20', maxZs: '1667', rcdBs: '61009', rcdType: 'A', rcdIdn: '30', ...x }) as Row
const board = (circuits: Row[], f: Row = { name: 'Garage' }): BoardSched => ({ id: 'b', f, circuits })
const said = (data: Record<string, unknown>) => boards(data).map((b) => b.circuits.map((r) => `${r.type}/${r.rcdType}`))

describe('what a device is, by the standard beside it', () => {
  it('is known however long or short the number is written', () => {
    expect(['BS EN 60898', '60898', '60898-1', 'BS EN 61009-1', '61009', 'BS EN 60947-2', '3036', 'BS 3036', 'BS 1361', '1362', 'BS 3871'].map(deviceBy)).toEqual(['MCB', 'MCB', 'MCB', 'RCBO', 'RCBO', 'MCCB', 'BS3036', 'BS3036', 'BS1361', 'BS1362', 'BS3871'])
    expect(['BS 88-2', 'BS88-2', '88-2', 'BS 88', 'BS EN 60269-2'].map(deviceBy)).toEqual(Array(5).fill('BS88-2'))
    expect(['BS 88-3', 'BS88-3', '88.3', 'BS 88 3'].map(deviceBy)).toEqual(Array(4).fill('BS88-3'))
    expect(['', undefined, 'N/A', '61008', 'BS 5486', '1988'].map(deviceBy)).toEqual(Array(6).fill(undefined))
    // and where somebody has written what it is
    expect(['RCBO', 'mcb', 'MCCB', 'MCB 60898', 'RCD'].map(deviceBy)).toEqual(['RCBO', 'MCB', 'MCCB', 'MCB', undefined])
  })

  it('trips by a letter where it has a breaker in it', () => {
    expect(['60898', '61009', 'BS EN 62606', '61008', '3036', 'BS 3871', ''].map(breakerBy)).toEqual(['MCB', 'RCBO', 'RCBO', undefined, undefined, undefined, undefined])
    // and is only taken for a device that can be looked up where it is one
    expect(deviceOf(row())).toBeUndefined()
    expect(deviceOf(row({ type: 'b' }))).toMatchObject({ type: 'RCBO', curve: 'B', rating: 20 })
    expect(limits(row({ type: 'B', maxZs: '' }), false)).toEqual({ maxT: '0.4', maxZs: '2.19' })
  })
})

describe('a letter in the wrong one of two boxes', () => {
  it('is known, and so is what should be there', () => {
    const right = (x: Partial<Row>) => lettersRight(row(x))
    // nothing beside it to tell by: it is the usual one
    expect(right({})).toEqual({ to: { type: 'B' }, by: 'usual' })
    // the two the wrong way round
    expect(right({ rcdType: 'B' })).toEqual({ to: { type: 'B', rcdType: 'A' }, by: 'swapped' })
    expect(right({ rcdType: 'C' })).toEqual({ to: { type: 'C', rcdType: 'A' }, by: 'swapped' })
    // what is in the wrong box is the RCD's, where nothing is said of that
    expect(right({ rcdType: '' })).toEqual({ to: { type: 'B', rcdType: 'A' }, by: 'usual' })
    // the maximum Zs beside it belongs to one letter only, printed in full or as four fifths of it
    expect(right({ maxZs: '2.19' })).toEqual({ to: { type: 'B' }, by: 'zs' })
    expect(right({ maxZs: '1.09' })).toEqual({ to: { type: 'C' }, by: 'zs' })
    expect(right({ bs: 'BS EN 61009-1', maxZs: '0.87' })).toEqual({ to: { type: 'C' }, by: 'zs' })
    expect(right({ bs: 'BS EN 60898', type: 'AC', rcdType: 'N/A' })).toEqual({ to: { type: 'B' }, by: 'usual' })
    expect(right({ bs: 'BS EN 60898', type: 'Type A', rcdType: '' })).toEqual({ to: { type: 'B' }, by: 'usual' })
  })

  it('goes by the maximum Zs, from whichever table that was taken and however it is written', () => {
    const wrong: string[] = []
    // today's table, the one before 2015 and the one for 240 V, and four fifths of each
    for (const table of [1, 1 / 0.95, 240 / (230 * 0.95)])
      for (const cold of [1, 0.8])
        for (const curve of ['B', 'C', 'D'] as const)
          for (const rating of [6, 10, 16, 20, 25, 32, 40, 50, 63])
            for (const places of [2, 1]) {
              const maxZs = (mostZs({ type: 'RCBO', curve, rating, ka: 6 }, 0.4)! * table * cold).toFixed(places)
              if (lettersRight(row({ rating: String(rating), maxZs }))?.to.type !== curve) wrong.push(`${curve}${rating} ${maxZs}`)
            }
    expect(wrong).toEqual([])
    const by = (x: Partial<Row>) => ((m) => `${m?.to.type} ${m?.by}`)(lettersRight(row(x)))
    expect([{ rating: '32A', maxZs: '0.68Ω' }, { rating: '32 A', maxZs: '.68' }, { rating: '32', maxZs: '<0,68' }, { rating: '6', maxZs: '4' }].map(by)).toEqual(Array(4).fill('C zs'))
    // what an RCD allows says nothing about the breaker
    expect(['1667', '1,667', 'N/A', '', '99'].map((maxZs) => by({ rating: '6', maxZs }))).toEqual(Array(5).fill('B usual'))
  })

  it('is seen on an RCBO that is only known by the standard of its RCD, or by its name', () => {
    expect(lettersRight(row({ bs: '', maxZs: '1.09' }))).toEqual({ to: { type: 'C' }, by: 'zs' })
    expect(lettersRight(row({ bs: 'N/A' }))).toEqual({ to: { type: 'B' }, by: 'usual' })
    // the only letter that there is for its RCD goes to its RCD
    expect(lettersRight(row({ bs: 'RCBO', rcdBs: 'N/A', rcdType: 'N/A' }))).toEqual({ to: { type: 'B', rcdType: 'A' }, by: 'usual' })
  })

  it('is not seen where there is none, and nothing is made up for an empty box', () => {
    const none = [{ type: 'B' }, { type: 'C', rcdType: 'B' }, { type: '' }, { type: 'N/A' }, { bs: '61008', type: 'AC' }, { bs: '3036' }, { bs: '', rcdBs: '' }, { bs: '', rcdBs: '61008' }, { bs: 'BS 3871', type: '2' }]
    expect(none.map((x) => lettersRight(row(x)))).toEqual(Array(none.length).fill(undefined))
  })
})

describe('the letters of a whole certificate', () => {
  const data = () => ({ boards: [board([row({ no: '1' }), row({ no: '2' }), row({ no: '3', desc: 'Spare', bs: '', type: '', rcdType: '' }), row({ no: '4', type: 'B' })]), board([row({ no: '1', rcdType: 'C' })], { name: 'House', ocpdBs: '60898', ocpdType: 'A', rcdType: '' })] })

  it('are put right in one press, and can be had as they were', () => {
    const d = data()
    const list = slips(d)
    expect(list.map((s) => [s.board, s.row, s.was, s.by])).toEqual([[0, 0, 'A', 'usual'], [0, 1, 'A', 'usual'], [1, undefined, 'A', 'usual'], [1, 0, 'A', 'swapped']])
    const after = { ...d, ...putRight(d, list) }
    expect(said(after)).toEqual([['B/A', 'B/A', '/', 'B/A'], ['C/A']])
    // the RCD at the head of a board is not in the breaker that feeds it
    expect(boards(after)[1].f).toMatchObject({ ocpdType: 'B', rcdType: '' })
    // nothing it was given has been written on
    expect(said(d)).toEqual([['A/A', 'A/A', '/', 'B/A'], ['A/C']])
    expect(slips(after)).toEqual([])
    const fixed = list.flatMap((s) => s.boxes)
    expect(fixed[0]).toEqual({ at: 'b0:r0:type', was: 'A', now: 'B' })
    expect({ ...after, ...asItWas(after, fixed) }).toEqual(d)
    // a box that has been changed by hand since is left as it is
    boards(after)[0].circuits[1].type = 'D'
    expect(said({ ...after, ...asItWas(after, fixed) })).toEqual([['A/A', 'D/A', '/', 'B/A'], ['A/C']])
    expect(boxAt(after, 'b0:r1:type')).toBe('D')
    expect(boxAt(after, 'b7:r1:type')).toBeUndefined()
  })

  it('are put right board by board, and on a form with boxes for the one circuit', () => {
    const d = data()
    expect(slips(d, 1).map((s) => s.board)).toEqual([1, 1])
    expect(said({ ...d, ...putRight(d, slips(d, 1)) })).toEqual([['A/A', 'A/A', '/', 'B/A'], ['C/A']])
    const minor = { devBs: 'BS EN 61009', devType: 'AC', devRating: '32', maxZs: '1.37', rcdType: '' }
    expect(putRight(minor, slips(minor))).toEqual({ devType: 'B', rcdType: 'AC' })
    expect(asItWas({ ...minor, devType: 'B', rcdType: 'AC' }, slips(minor).flatMap((s) => s.boxes))).toEqual({ devType: 'AC', rcdType: '' })
  })

  it('are said once, in plain words', () => {
    const d = data()
    const no = (s: { row?: number }) => String((s.row ?? 0) + 1)
    expect(slipWords(slips(d, 0), no)).toEqual({ text: '2 RCBOs are down as type A (circuits 1 and 2). That is a type of RCD: an RCBO is type B, C or D, most often B. It is on the front, before the amps.', press: 'Make them type B', sure: false })
    const one = { boards: [board([row({ no: '7', bs: '60898', type: 'AC', rcdType: 'C' })])] }
    expect(slipWords(slips(one), () => '7')).toEqual({ text: 'The breaker of circuit 7 is down as type AC. That is a type of RCD. The RCD beside it is down as type C, so the two look swapped.', press: 'Make it type C', sure: true })
    const zs = { boards: [board([row({ no: '1', maxZs: '2.19' }), row({ no: '2', maxZs: '1.09' })])] }
    expect(slipWords(slips(zs), no)).toMatchObject({ press: 'Put the letters right', sure: true })
    const both = { boards: [board([row({ no: '1', maxZs: '2.19' }), row({ no: '2', maxZs: '2.19' })])] }
    expect(slipWords(slips(both), no)).toEqual({ text: '2 RCBOs are down as type A (circuits 1 and 2). That is a type of RCD. By their maximum Zs they are type B.', press: 'Make them type B', sure: true })
    const several = { boards: [board([row({ no: '1', type: 'a', maxZs: '2.19' }), row({ no: '2', type: 'Type AC', maxZs: '1.09' }), row({ no: '3', desc: 'Spare', type: 'F', maxZs: '0.55' })])] }
    expect(slipWords(slips(several), no).text).toBe('3 RCBOs are down as type A, AC and F (circuits 1 to 3). Those are types of RCD. By their maximum Zs they are type B, C and D.')
    // and once they are right
    expect(fixedWords({ ...several, ...putRight(several, slips(several)) }, slips(several).flatMap((s) => s.boxes))).toBe('3 RCBOs are down as type B, C and D here. The original has A, AC and F, which are types of RCD.')
    expect([['1 L1', '1 L2', '1 L3', '2 L1', '2 L2'], ['3L2', '3L3', '4L1', '7L1'], ['1 L1', '2 L1', '3 L1']].map(wayWords)).toEqual(['1 L1 to 2 L2', '3L2 to 4L1 and 7L1', '1 L1, 2 L1 and 3 L1'])
    expect([['1', '2', '3', '4', '5', '6'], ['1', '2'], ['1', '3', '4', '5', '9'], ['5 L1', '5 L2'], ['7'], []].map(wayWords)).toEqual(['1 to 6', '1 and 2', '1, 3 to 5 and 9', '5 L1 and 5 L2', '7', ''])
  })
})
