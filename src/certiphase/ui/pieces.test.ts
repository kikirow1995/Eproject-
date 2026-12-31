import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchPieces, piece } from './pieces'

afterEach(() => vi.unstubAllGlobals())

describe('parts that are fetched once the section is up', () => {
  it('are fetched once, however often they are wanted', async () => {
    const load = vi.fn(() => Promise.resolve('here'))
    const x = piece(load)
    expect(x.has()).toBeUndefined()
    await Promise.all([x.get(), x.get()])
    await x.get()
    expect(x.has()).toBe('here')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('are tried twice before they are given up, and again the next time they are opened', async () => {
    let signal = false
    const load = vi.fn(() => (signal ? Promise.resolve('here') : Promise.reject(new Error('Failed to fetch dynamically imported module'))))
    const x = piece(load, false, 1)
    await expect(x.get()).rejects.toThrow('Failed to fetch')
    expect(load).toHaveBeenCalledTimes(2)
    signal = true
    expect(await x.get()).toBe('here')
  })

  it('are fetched quietly in the order they are named, and the creator’s for nobody else', async () => {
    const got: string[] = []
    const one = (name: string, boss = false) => piece(() => Promise.resolve(got.push(name)), boss)
    const some = [one('jobs'), one('reports', true), one('leave')]
    await fetchPieces(false, some)
    expect(got).toEqual(['jobs', 'leave'])
    await fetchPieces(true, some)
    expect(got).toEqual(['jobs', 'leave', 'reports'])
  })

  it('are left alone with no signal once one of them could not be had, and gone on with when it is back', async () => {
    const got: string[] = []
    let signal = false
    const one = (name: string) => piece(() => (signal ? Promise.resolve(got.push(name)) : Promise.reject(new Error('Load failed'))), false, 1)
    const asked = vi.fn(() => Promise.resolve(1))
    const some = [one('jobs'), piece(asked)]
    vi.stubGlobal('navigator', { onLine: false })
    await fetchPieces(true, some)
    expect(asked).not.toHaveBeenCalled()
    vi.stubGlobal('navigator', { onLine: true })
    // one that is wrong for another reason does not hold up the rest
    await fetchPieces(true, some)
    expect(asked).toHaveBeenCalledTimes(1)
    signal = true
    await fetchPieces(true, some)
    expect(got).toEqual(['jobs'])
  })
})
