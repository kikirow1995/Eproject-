// What somebody is told as they come back from the card company's page, and that the address is tidied behind them.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ask = vi.fn<(fn: string, body: Record<string, unknown>) => Promise<unknown>>()
const check = vi.fn<() => Promise<unknown>>()
const lookForAi = vi.fn<() => Promise<unknown>>()
const status = vi.fn<() => string>()
vi.mock('./api', () => ({
  ask: (fn: string, body: Record<string, unknown>) => ask(fn, body),
  check: () => check(),
  here: () => '/',
  db: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { status: status() } }) }) }) }) },
}))
vi.mock('./state', () => ({ pounds: (p: number) => `£${(p / 100).toFixed(2)}` }))
vi.mock('../ai/ask', () => ({ lookForAi: () => lookForAi() }))
const { backFromPaying } = await import('./paying')

const VISA = { brand: 'visa', last4: '4242', month: 4, year: 2030 }
let tidied: string[] = []
/** Come back with that on the end of the address. What takes some seconds is over at once. */
const back = async (search: string): Promise<string | undefined> => {
  tidied = []
  vi.stubGlobal('location', { search })
  vi.stubGlobal('history', { replaceState: (_: unknown, __: string, to: string) => void tidied.push(to) })
  const said = backFromPaying()
  await vi.runAllTimersAsync()
  return said
}
beforeEach(() => {
  vi.useFakeTimers()
  for (const f of [ask, check, lookForAi, status]) f.mockReset()
  ask.mockResolvedValue({})
  check.mockResolvedValue({ may: true, membership: { card: VISA } })
  lookForAi.mockResolvedValue({ may: true, why: null, pence: 500 })
})

describe('back from the card company', () => {
  it('has nothing to say to somebody who was not there', async () => {
    expect(await back('')).toBeUndefined()
    expect(await back('?job=12')).toBeUndefined()
    expect(tidied).toEqual([])
    expect(ask).not.toHaveBeenCalled()
  })
  it('says which card pays from now on, once the server has looked it up for itself', async () => {
    expect(await back('?card=1')).toBe('From now on, Visa ending 4242 pays.')
    expect(ask.mock.calls).toEqual([['billing', { do: 'look' }]])
    expect(tidied).toEqual(['/'])
  })
  it('says so where they turned round on that page', async () => {
    expect(await back('?card=0')).toBe('Your card has not been changed.')
    expect(await back('?ai=0')).toBe('Nothing has been paid, and no card has been added.')
    expect(await back('?paid=0')).toBe('Nothing has been paid.')
    expect(await back('?credit=0')).toBe('Nothing has been paid.')
    expect(ask).not.toHaveBeenCalled()
  })
  it('tells them why what was owed would not go through on the new one', async () => {
    ask.mockResolvedValue({ why: 'Your card was declined.' })
    expect(await back('?card=1')).toBe('Your card was declined.')
  })
  it('asks a few times, and then says that it will show later', async () => {
    ask.mockRejectedValue(new Error('no answer'))
    expect(await back('?card=1')).toMatch(/has not reached us yet/)
    expect(ask).toHaveBeenCalledTimes(4)
  })
  it('says that the AI is ready only where it is', async () => {
    expect(await back('?ai=1')).toBe('The AI is ready.')
    lookForAi.mockResolvedValue({ may: true, why: 'week' })
    expect(await back('?ai=1')).toBeUndefined()
  })
  it('finds a membership, a request and some credit that have been paid for', async () => {
    expect(await back('?paid=1')).toBe('Your membership is up to date. Thank you.')
    status.mockReturnValue('new')
    expect(await back('?request=7')).toBe('Your request has been sent.')
    status.mockReturnValue('draft')
    expect(await back('?request=7')).toBe('If you have paid, your request will show as sent in a minute.')
    expect(await back('?credit=1')).toBe('Your credit is in. You have £5.00 for the AI.')
    expect(ask.mock.calls.at(-1)).toEqual(['billing', { do: 'ai-credit' }])
  })
  it('looks again where they stand after the page for cards and receipts, and says nothing', async () => {
    expect(await back('?back=1')).toBeUndefined()
    expect(check).toHaveBeenCalledTimes(1)
    expect(tidied).toEqual(['/'])
  })
})
