import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Effort } from '../../supabase/functions/_shared/models'
import type { Standing } from '../account/state'
import type { Pays, Spend } from './spend'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
const rpc = vi.hoisted(() => vi.fn())
const whose = vi.hoisted(() => ({ n: 1 }))
vi.mock('../account/api', () => ({ db: { rpc }, whichAccount: () => whose.n, ask: vi.fn(), Refused: class extends Error {} }))
const device = new Map<string, unknown>()
vi.mock('../platform/kept', () => ({ kept: (k: string) => device.get(k), keep: (k: string, v: unknown) => void device.set(k, v), useKept: (k: string) => device.get(k) }))

const { lookAtSpend, spendNow, useSpend, worthShowing } = await import('./spend')
const { linesAt } = await import('./SpendChart')
const { openOf } = await import('./ask')
const { pounds2 } = await import('./text')
const { useAi } = await import('./state')
const { cardEnds, cardLeft, cardName } = await import('../account/card')
const { useAccount } = await import('../account/state')
const { useStore } = await import('../model/store')

const week = (p: number) => ({ d: '2026-12-28', p, me: p, others: 0, charged: 0 })
const pays = (x: Partial<Pays> = {}): Pays => ({ kind: 'pays', monday: '2026-12-28', days: [], weeks: [week(0)], who: [], owner: true, used: 0, limit: 1000, left: 0, card_on: true, why: null, agreed: false, paid: [], ...x })
const creator: Spend = { kind: 'creator', monday: '2026-12-28', days: [], weeks: [], who: [] }

describe('how it looks', () => {
  it('is called nothing that the chat has a look for: once both had been opened, the one would lie over the other', () => {
    const text = import.meta.glob(['./*.css', './*.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const named = (css: string) => new Set([...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(ai-[\w-]+)/g)].map((m) => m[1]))
    const mine = [...named(text['./spend.css'])]
    expect(mine.length).toBeGreaterThan(10)
    const others = Object.entries(text).filter(([f]) => !/^\.\/(spend\.css|SpendChart\.tsx|SpentCard\.tsx)$/.test(f))
    for (const c of mine) expect([c, others.filter(([, t]) => new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(t)).map(([f]) => f)]).toEqual([c, []])
  })
})

describe('a chart of what has been spent', () => {
  it('has a line at a round amount for no more than four of them, none of them under the tallest', () => {
    for (const most of [0, 1, 9.9, 10, 31, 99, 100, 250, 876, 998, 1000, 1999, 2500, 7001, 12345, 99999, 400000]) {
      const lines = linesAt(most)
      expect([most, lines.length >= 1 && lines.length <= 4, lines.at(-1)! >= most]).toEqual([most, true, true])
      const step = lines[0]
      expect(lines).toEqual(lines.map((_, i) => (i + 1) * step))
    }
    expect(linesAt(1000)).toEqual([500, 1000])
    expect(linesAt(1400)).toEqual([500, 1000, 1500])
  })
  it('is on the front page for the creator always, and for whoever pays once there is something to see', () => {
    expect(worthShowing(creator)).toBe(true)
    expect([undefined, null, { kind: 'ours', part: 0.4 } as Spend, pays()].map(worthShowing)).toEqual([false, false, false, false])
    expect([pays({ agreed: true }), pays({ used: 3 }), pays({ weeks: [week(4), week(0)] })].map(worthShowing)).toEqual([true, true, true])
  })
})

describe('amounts, and cards', () => {
  it('are said as they are on a bill', () => {
    expect([0, 1, 50, 998, 1000, 1250.4, 123456, -3].map(pounds2)).toEqual(['£0', '£0.01', '£0.50', '£9.98', '£10', '£12.50', '£1,234.56', '£0'])
    const card = { brand: 'visa', last4: '4242', month: 3, year: 2027 }
    expect([cardName(card), cardName({ ...card, brand: 'amex' }), cardName({ ...card, brand: 'one of their own' }), cardEnds(card)]).toEqual(['Visa ending 4242', 'American Express ending 4242', 'Card ending 4242', '03/27'])
    // a card is good until the end of its last month
    expect(['2027-01-01', '2027-02-28', '2027-03-31', '2027-04-01', '2028-01-01'].map((d) => cardLeft(card, new Date(`${d}T12:00:00`)))).toEqual([3, 2, 1, 0, 0])
  })
})

describe('which Claude somebody can have', () => {
  it('is as the server says it now, or as it said it before each could be locked by itself', () => {
    const open = { 'claude-opus-5-6': ['low'] as Effort[] }
    expect(openOf({ on: true, may: true, open })).toBe(open)
    expect(openOf({ on: true, may: true, open: null })).toBeNull()
    expect(openOf({ on: true, may: true, models: ['a', 'b'], efforts: ['low', 'medium'] })).toEqual({ a: ['low', 'medium'], b: ['low', 'medium'] })
    expect([openOf(undefined), openOf({ on: true, may: true })]).toEqual([undefined, undefined])
  })
})

describe('what has been taken', () => {
  const said: string[] = []
  const at = (d: number) => `2026-12-${String(d).padStart(2, '0')}T10:00:00Z`
  const look = (it: Spend | null) => {
    rpc.mockResolvedValueOnce({ data: it, error: null })
    return lookAtSpend()
  }
  beforeEach(() => {
    said.length = 0
    device.clear()
    whose.n = 1
    rpc.mockReset()
    useSpend.setState({ of: undefined, it: undefined, wrong: undefined, go: undefined })
    useAi.setState({ up: undefined } as never)
    useAccount.setState({ me: { id: 'sam' } as Standing })
    useStore.setState({ toast: (w: string) => void said.push(w) } as never)
  })
  it('is said once each time, and nothing of what was taken before this device knew of any', async () => {
    await look(pays({ paid: [{ at: at(20), pence: 1000 }] }))
    expect(said).toEqual([])
    await look(pays({ paid: [{ at: at(20), pence: 1000 }] }))
    await look(pays({ paid: [{ at: at(24), pence: 1000 }, { at: at(22), pence: 1000 }, { at: at(20), pence: 1000 }] }))
    await look(pays({ paid: [{ at: at(24), pence: 1000 }, { at: at(22), pence: 1000 }, { at: at(20), pence: 1000 }] }))
    expect(said).toEqual(['£20 of the AI has been used, so £20 has been taken from your card.'])
  })
  it('is said for the first of them as well', async () => {
    await look(pays())
    await look(pays({ paid: [{ at: at(20), pence: 1000 }] }))
    expect(said).toEqual(['£10 of the AI has been used, so £10 has been taken from your card.'])
  })
  it('is not said over the chat, which says it itself, nor again afterwards', async () => {
    await look(pays())
    useAi.setState({ up: 'open' })
    await look(pays({ paid: [{ at: at(20), pence: 1000 }] }))
    useAi.setState({ up: 'away' } as never)
    await look(pays({ paid: [{ at: at(20), pence: 1000 }] }))
    expect(said).toEqual([])
  })
  it('is not seen by the next to sign in, and stays as it was where it cannot be asked', async () => {
    await look(pays({ used: 400 }))
    expect(spendNow()).toMatchObject({ used: 400 })
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'No signal.' } })
    await lookAtSpend()
    expect([spendNow(), useSpend.getState().wrong]).toMatchObject([{ used: 400 }, true])
    whose.n = 2
    expect(spendNow()).toBeUndefined()
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'No signal.' } })
    await lookAtSpend()
    expect(useSpend.getState()).toMatchObject({ of: 2, it: undefined })
  })
})
