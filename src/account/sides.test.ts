import { describe, expect, it, vi } from 'vitest'

// Everything there is goes inside the wrapper that has the two sides of the app along the top. A name of it that is used
// for something else as well — the switch between builds and certificates once had it — says how that is to look on every
// page of whoever has both: the bar over the 3D view ran off the edge of a folded phone, and only for the creator.
describe('what the whole app is wrapped in', () => {
  const css = import.meta.glob('../**/*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  it('is styled in one place and nowhere else', () => {
    const uses = Object.entries(css).filter(([, text]) => /\.(sides|side-bar|side-page)(?![\w-])/.test(text.replace(/\/\*[\s\S]*?\*\//g, '')))
    expect(uses.map(([f]) => f)).toEqual(['./team.css'])
  })
})

// Somebody who has never had anything to do with Certiphase is not to read of it, and the sign-in page is the one place where nobody has said who they are yet.
describe('what is said of Certiphase before anybody has signed in', () => {
  const load = async (kept: Record<string, string>, address = '/') => {
    vi.resetModules()
    const store = (all: Record<string, string>) => ({ getItem: (k: string) => all[k] ?? null, setItem: (k: string, v: string) => void (all[k] = v), removeItem: (k: string) => void delete all[k] })
    vi.stubGlobal('localStorage', store(kept))
    vi.stubGlobal('sessionStorage', store({}))
    vi.stubGlobal('location', { hash: address.includes('#') ? address.slice(address.indexOf('#')) : '', pathname: '/', search: '' })
    vi.stubGlobal('history', { state: null, replaceState: () => void Object.assign(location, { hash: '' }) })
    vi.stubGlobal('addEventListener', () => {})
    return import('./side')
  }
  it('is nothing, on a device that nobody who has it has used', async () => {
    const s = await load({})
    expect([s.teamHere(), s.askedByName(), s.useSide.getState()]).toEqual([false, false, { side: 'eproject', door: 'eproject' }])
    // EProject being gone to says nothing of it either
    s.setSide('eproject')
    expect(s.teamHere()).toBe(false)
    vi.unstubAllGlobals()
  })
  it('is the way in to it, once somebody who has it has signed in there, whichever of the two they used last', async () => {
    const kept: Record<string, string> = {}
    const s = await load(kept)
    s.teamWasHere()
    expect(s.teamHere()).toBe(true)
    expect((await load(kept)).teamHere()).toBe(true)
    // as it was on a device from before this was written down
    expect((await load({ 'certiphase-side': 'certiphase' })).teamHere()).toBe(true)
    vi.unstubAllGlobals()
  })
  it('is the way in to it where it was asked for by its own address, until the page is loaded again', async () => {
    const s = await load({}, '/#certiphase')
    expect([s.teamHere(), s.askedByName(), s.useSide.getState().door]).toEqual([true, true, 'certiphase'])
    s.watchAddress()
    expect(location.hash).toBe('')
    vi.unstubAllGlobals()
  })
  it('is no fault where nothing can be kept', async () => {
    vi.resetModules()
    const no = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') } }
    for (const k of ['localStorage', 'sessionStorage']) vi.stubGlobal(k, no)
    vi.stubGlobal('location', { hash: '', pathname: '/', search: '' })
    const s = await import('./side')
    s.teamWasHere()
    expect(s.teamHere()).toBe(false)
    vi.unstubAllGlobals()
  })
})
