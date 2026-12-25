import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guarded, onStorageProblem, type KV } from './storage'

/** A device that can be told to refuse what it is given. */
function device() {
  const kept = new Map<string, unknown>()
  const d = {
    kept,
    full: false,
    tries: 0,
    kv: {
      kind: 'test',
      get: async (k: string) => kept.get(k) as never,
      set: async (k: string, v: unknown) => d.kv.setMany([[k, v]]),
      setMany: async (es: [string, unknown][]) => {
        d.tries++
        if (d.full) throw new Error('full')
        for (const [k, v] of es) kept.set(k, v)
      },
      del: async (k: string) => void kept.delete(k),
      keys: async (prefix: string) => [...kept.keys()].filter((k) => k.startsWith(prefix)),
      all: async (prefix: string) => new Map([...kept].filter(([k]) => k.startsWith(prefix))) as never,
    } as KV,
  }
  return d
}

describe('saving to the device', () => {
  let said: string[]
  beforeEach(() => {
    vi.useFakeTimers()
    said = []
    onStorageProblem(
      () => said.push('problem'),
      () => said.push('back'),
    )
  })
  afterEach(() => void vi.useRealTimers())

  it('keeps what the device refuses, and goes on trying until it is taken, with nothing else changed', async () => {
    const d = device()
    const kv = guarded(d.kv)
    d.full = true
    await kv.setMany([
      ['project:a', 1],
      ['meta:a', ['a']],
    ])
    expect(said).toEqual(['problem'])
    expect(d.kept.size).toBe(0)
    // the page carries on as if it had been
    expect(await kv.get('project:a')).toBe(1)
    expect(await kv.keys('project:')).toEqual(['project:a'])
    await vi.advanceTimersByTimeAsync(4100)
    expect(d.tries).toBe(2)
    d.full = false
    await vi.advanceTimersByTimeAsync(8100)
    expect(d.kept.get('project:a')).toBe(1)
    expect(d.kept.get('meta:a')).toEqual(['a'])
    expect(said).toEqual(['problem', 'problem', 'back'])
    // and then leaves it alone
    const n = d.tries
    await vi.advanceTimersByTimeAsync(200_000)
    expect(d.tries).toBe(n)
  })

  it('writes the newest of what was held, not every version of it', async () => {
    const d = device()
    const kv = guarded(d.kv)
    d.full = true
    await kv.set('project:a', 1)
    await kv.set('project:a', 2)
    d.full = false
    await vi.advanceTimersByTimeAsync(4100)
    expect(d.kept.get('project:a')).toBe(2)
  })

  it('lists what is held and leaves out what has been deleted, whether or not the device knows of it yet', async () => {
    const d = device()
    const kv = guarded(d.kv)
    await kv.setMany([
      ['meta:a', 1],
      ['meta:b', 2],
      ['project:a', 'x'],
    ])
    d.full = true
    await kv.set('meta:c', 3)
    await kv.set('meta:a', 4)
    await kv.del('meta:b')
    expect([...(await kv.all('meta:'))].sort()).toEqual([
      ['meta:a', 4],
      ['meta:c', 3],
    ])
  })

  it('does not bring back what has been deleted since', async () => {
    const d = device()
    const kv = guarded(d.kv)
    d.full = true
    await kv.set('project:a', 1)
    await kv.del('project:a')
    d.full = false
    await vi.advanceTimersByTimeAsync(10_000)
    expect(d.kept.has('project:a')).toBe(false)
    expect(await kv.get('project:a')).toBeUndefined()
  })

  it('makes room by deleting before it writes, and keeps what will fit when one thing will not', async () => {
    const kept = new Map<string, unknown>([['project:old', 'x'.repeat(80)]])
    const size = () => [...kept.values()].join('').length
    const kv = guarded({
      kind: 'test',
      get: async (k) => kept.get(k) as never,
      set: async () => {},
      setMany: async (es) => {
        const was = new Map(kept)
        for (const [k, v] of es) kept.set(k, v)
        if (size() <= 100) return
        kept.clear()
        for (const [k, v] of was) kept.set(k, v)
        throw new Error('full')
      },
      del: async (k) => void kept.delete(k),
      keys: async () => [...kept.keys()],
      all: async () => new Map(kept) as never,
    })
    await kv.set('project:new', 'y'.repeat(60))
    expect(said).toEqual(['problem'])
    await kv.del('project:old')
    await vi.advanceTimersByTimeAsync(4100)
    expect([...kept.keys()]).toEqual(['project:new'])
    expect(kv.held!()).toBe(false)

    await kv.setMany([
      ['project:huge', 'z'.repeat(200)],
      ['meta:huge', 'h'],
    ])
    await kv.set('settings', 's')
    await vi.advanceTimersByTimeAsync(8100)
    // a build never goes in without its line in the list, or the other way about
    expect([...kept.keys()]).toEqual(['project:new', 'settings'])
    expect(kv.held!()).toBe(true)
  })

  it('says straight away when there is no room for a picture, and does not hold on to it', async () => {
    const d = device()
    const kv = guarded(d.kv)
    d.full = true
    await expect(kv.put!('photo:a', 'big')).rejects.toThrow()
    d.full = false
    await vi.advanceTimersByTimeAsync(20_000)
    expect(d.kept.size).toBe(0)
    await kv.put!('photo:a', 'big')
    expect(d.kept.get('photo:a')).toBe('big')
  })

  it('touches nothing once told the device cannot be read', async () => {
    const d = device()
    d.kept.set('project:old', 'x')
    const kv = guarded(d.kv)
    kv.giveUp!()
    await kv.set('project:a', 1)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(d.tries).toBe(0)
    expect(d.kept.get('project:old')).toBe('x')
    expect(await kv.get('project:a')).toBe(1)
  })
})
