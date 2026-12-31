import { describe, expect, it } from 'vitest'
import { checkedList, figures, holds, settleTicks, standing, tickOff, untick } from './checked'
import type { Checked } from './types'

const job = (): { checked?: Record<string, Checked> } => ({})
const zs = (v: string, of = ['B32']) => ({ key: 't:c1:zs', title: '3. Sockets', text: `Zs ${v} Ω is above the maximum of 1.37 Ω.`, mark: { n: [Number(v)], of } })

describe('looked at, and right as it is', () => {
  it('is kept with who, when and why, and the words it had', () => {
    const p = job()
    tickOff(p, zs('1.60'), ' Sam Carter ', ' The maker’s instructions allow it ')
    const x = p.checked!['t:c1:zs']
    expect(x).toMatchObject({ by: 'Sam Carter', why: 'The maker’s instructions allow it', title: '3. Sockets', text: 'Zs 1.60 Ω is above the maximum of 1.37 Ω.', mark: { n: [1.6], of: ['B32'] } })
    expect(Date.parse(x.at)).not.toBeNaN()
    // nobody is guessed at, and no reason is made up
    tickOff(p, zs('1.60'))
    expect(Object.keys(p.checked!['t:c1:zs']).sort()).toEqual(['at', 'mark', 'text', 'title'])
  })

  it('stands while the thing is as it was, and is asked about again once it is not', () => {
    const p = job()
    expect(standing(p, zs('1.60'))).toBe('open')
    tickOff(p, zs('1.60'))
    expect([zs('1.60'), zs('1.55'), zs('1.75')].map((x) => standing(p, x))).toEqual(['checked', 'checked', 'checked'])
    expect(standing(p, zs('2.40'))).toBe('changed')
    // the same reading behind another device is another question
    expect(standing(p, zs('1.60', ['C32']))).toBe('changed')
    // whatever it is called now, and however the app comes to word it
    expect(standing(p, { ...zs('1.60'), text: 'Something else altogether, 99 A.' })).toBe('checked')
    // somebody has to say so again before it stands again
    tickOff(p, zs('2.40'), 'Alex Reed')
    expect(standing(p, zs('2.40'))).toBe('checked')
    expect(standing(p, zs('1.60'))).toBe('changed')
  })

  it('holds while nothing new has joined the things it was about', () => {
    const was = { of: ['lounge', 'hall'] }
    expect(holds(was, { of: ['hall', 'lounge'] })).toBe(true)
    expect(holds(was, { of: ['hall'] })).toBe(true)
    expect(holds(was, { of: ['hall', 'lounge', 'bed 1'] })).toBe(false)
    // with nothing to go by, it holds
    expect(holds(undefined, {})).toBe(true)
    expect(holds({}, {})).toBe(true)
    // small figures are held to what the last of them could be, not to a tenth of nearly nothing
    expect(holds({ n: [0.2] }, { n: [0.24] })).toBe(true)
    expect(holds({ n: [0.2] }, { n: [0.3] })).toBe(false)
    expect(holds({ n: [Infinity] }, { n: [Infinity] })).toBe(true)
    expect(holds({ n: [2, 3] }, { n: [2] })).toBe(false)
  })

  it('goes by the figures in the words where the rule gives none, and not by every number in them', () => {
    expect(figures('Bed 2 switch: Zs 1.60 Ω is above the maximum of 1.37 Ω, Table 54.7, 30 mA, 2.5 mm² and 163 A.')).toEqual([1.6, 1.37, 30, 2.5, 163])
    expect(figures('5 years, circuit 12, number 4')).toEqual([])
    const p = job()
    const f = (a: string, room: string) => ({ key: 'b:b1:demand', title: 'House board', text: `${room} and the rest come to about ${a} A behind a 100 A switch.` })
    tickOff(p, f('163', 'Bed 1'))
    expect(standing(p, f('163', 'Bed 4'))).toBe('checked')
    expect(standing(p, f('202', 'Bed 1'))).toBe('changed')
  })

  it('can be looked at again, and leaves nothing behind', () => {
    const p = job()
    tickOff(p, zs('1.60'))
    tickOff(p, { key: 'q:x:ze:empty', title: 'EICR', text: 'Ze is empty.', mark: {} })
    p.checked!['t:c1:zs'].at = '2027-03-01T10:00:00.000Z'
    p.checked!['q:x:ze:empty'].at = '2027-03-02T10:00:00.000Z'
    expect(checkedList(p).map((x) => x.key)).toEqual(['q:x:ze:empty', 't:c1:zs'])
    untick(p, 't:c1:zs')
    expect(standing(p, zs('1.60'))).toBe('open')
    untick(p, 'q:x:ze:empty')
    expect(p).toEqual({})
    untick(p, 'never there')
    expect(p).toEqual({})
  })

  it('goes with a circuit that is no longer there, and with nothing else', () => {
    const p = { ...job(), circuits: [{ id: 'c1' }] }
    for (const key of ['t:c1:zs', 't:c2:zs', 't:c2:ka', 'b:b1:demand']) tickOff(p, { ...zs('1.60'), key })
    settleTicks(p)
    expect(Object.keys(p.checked!)).toEqual(['t:c1:zs', 'b:b1:demand'])
    // with nothing left there is nothing kept
    const gone = { ...job(), circuits: [] }
    tickOff(gone, zs('1.60'))
    settleTicks(gone)
    expect(gone).toEqual({ circuits: [] })
    settleTicks(gone)
    expect(gone).toEqual({ circuits: [] })
  })
})
