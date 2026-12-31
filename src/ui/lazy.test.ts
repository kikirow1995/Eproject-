import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The pages are remembered for as long as the app is open: each test has an app of its own. */
let lazy: typeof import('./lazy')
beforeEach(async () => {
  vi.resetModules()
  lazy = await import('./lazy')
})
const page = () => null

describe('fetching the pages before they are opened', () => {
  it('fetches what is for whoever is there, one after another', async () => {
    const asked: string[] = []
    const part = (name: string, wanted?: () => boolean) => lazy.soon(() => (asked.push(name), Promise.resolve(page)), undefined, wanted)
    part('plan')
    part('people', () => false)
    part('tests')
    await lazy.fetchTheRest()
    expect(asked).toEqual(['plan', 'tests'])
  })

  it('leaves what comes up over a page until the pages are there, whichever was spoken of first', async () => {
    const asked: string[] = []
    const as = (name: string) => () => (asked.push(name), Promise.resolve(page))
    lazy.sheet(as('booking'))
    lazy.sheet(as('money'), () => false)
    lazy.soon(as('plan'))
    lazy.sheet(as('new job'))
    lazy.soon(as('tests'))
    await lazy.fetchTheRest()
    expect(asked).toEqual(['plan', 'tests', 'booking', 'new job'])
  })

  it('begins with what nearly all of them want, whenever that was spoken of, and a sheet does not come up before that is here', async () => {
    const asked: string[] = []
    let come = () => {}
    const work = new Promise<void>((done) => (come = done))
    lazy.soon(() => (asked.push('plan'), Promise.resolve(page)))
    lazy.fetchFirst(() => (asked.push('the work'), work), () => false)
    const all = lazy.fetchTheRest()
    const up = vi.fn()
    const sheet = lazy.withFirst(Promise.resolve('sheet')).then(up)
    await new Promise((r) => setTimeout(r, 20))
    expect(up).not.toHaveBeenCalled()
    come()
    await sheet
    expect(up).toHaveBeenCalledWith('sheet')
    await all
    expect([...new Set(asked)]).toEqual(['the work', 'plan'])
  })

  it('tries twice for a part that something waits for, and says what to do where it will not come', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined)
    const load = vi.fn(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')))
    await expect(lazy.fetched(load)).rejects.toThrow(lazy.NOT_DOWNLOADED)
    expect(load).toHaveBeenCalledTimes(2)
    await expect(lazy.fetched(() => Promise.resolve('here'))).resolves.toBe('here')
  })

  it('looks again once somebody has signed in, and asks for nothing twice', async () => {
    const asked: string[] = []
    let who: string | undefined
    const part = (name: string, wanted?: () => boolean) => lazy.soon(() => (asked.push(name), Promise.resolve(page)), undefined, wanted)
    part('plan')
    part('people', () => who === 'creator')
    // at the sign-in page nobody is known yet
    await lazy.fetchTheRest()
    expect(asked).toEqual(['plan'])
    who = 'creator'
    await lazy.fetchTheRest()
    expect(asked).toEqual(['plan', 'people'])
  })

  it('does so too when they come in while it is still at it', async () => {
    const asked: string[] = []
    let who: string | undefined
    const part = (name: string, wanted?: () => boolean) => lazy.soon(() => (asked.push(name), Promise.resolve(page)), undefined, wanted)
    part('people', () => who === 'creator')
    part('plan')
    const first = lazy.fetchTheRest()
    who = 'creator'
    void lazy.fetchTheRest()
    await first
    expect(asked).toEqual(['plan', 'people'])
  })
})

describe('a sheet that has been asked for and is not here yet', () => {
  /** What is on the page is worked out without a page: each part that is put up says what it does while it is up, and `gone` is it being taken away. */
  let up: (() => void)[] = []
  let keys: ((e: { key: string; stopPropagation: () => void }) => void)[] = []
  const press = (key: string) => [...keys].forEach((fn) => fn({ key, stopPropagation: () => undefined }))
  const gone = () => up.splice(0).forEach((fn) => fn())
  beforeEach(async () => {
    vi.resetModules()
    vi.doMock('react', async (real) => ({ ...(await real<typeof import('react')>()), useState: (x: unknown) => [typeof x === 'function' ? (x as () => unknown)() : x, () => undefined], useEffect: (fn: () => void | (() => void)) => void up.push(fn() ?? (() => undefined)) }))
    vi.stubGlobal('window', { addEventListener: (_: string, fn: (typeof keys)[number]) => void keys.push(fn), removeEventListener: (_: string, fn: (typeof keys)[number]) => void (keys = keys.filter((x) => x !== fn)) })
    lazy = await import('./lazy')
  })
  afterEach(() => {
    ;[up, keys] = [[], []]
    vi.doUnmock('react')
    vi.unstubAllGlobals()
  })
  /** Put it on the page, and everything in it. */
  const put = (what: ReactElement | null) => {
    while (what) what = (what.type as (props: unknown) => ReactElement | null)(what.props)
  }
  const never = () => new Promise<never>(() => undefined)

  it('counts as being up, so that nothing which only offers itself comes up in front of it', async () => {
    const { dialogOpen } = await import('./kit')
    const { createElement } = await import('react')
    const Money = lazy.sheet<{ onClose: () => void }>(never)
    expect(dialogOpen()).toBe(false)
    put(createElement(Money, { onClose: () => undefined }))
    expect(dialogOpen()).toBe(true)
    gone()
    expect(dialogOpen()).toBe(false)
  })

  it('is put off by Escape, and by going back, as the sheet itself would be', async () => {
    const { createElement } = await import('react')
    const shut: string[] = []
    put(createElement(lazy.sheet<{ onClose: () => void }>(never), { onClose: () => shut.push('money') }))
    press('a')
    expect(shut).toEqual([])
    press('Escape')
    expect(shut).toEqual(['money'])
    gone()
    press('Escape')
    expect(shut).toEqual(['money'])
    // one that is not told how to shut has it said where it is spoken of
    put(createElement(lazy.sheet(never, undefined, () => shut.push('menu')), {}))
    press('Escape')
    expect(shut).toEqual(['money', 'menu'])
  })
})
