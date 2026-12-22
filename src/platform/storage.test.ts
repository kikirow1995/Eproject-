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
      ['index', ['a']],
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
    expect(d.kept.get('index')).toEqual(['a'])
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
