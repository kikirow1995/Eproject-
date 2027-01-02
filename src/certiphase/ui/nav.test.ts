import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** As much of a browser's history as is used here. `left`: Back has gone out of the section altogether. */
function browser() {
  const states: unknown[] = ['the app around it', null]
  let at = 1
  const heard = new Set<(e: unknown) => void>()
  const history = {
    get state() {
      return states[at]
    },
    get left() {
      return at === 0
    },
    pushState: (s: unknown) => void states.splice(++at, Infinity, s),
    replaceState: (s: unknown) => void (states[at] = s),
    go(n: number) {
      at += n
      setTimeout(() => heard.forEach((f) => f({ state: states[at] })))
    },
    back: () => history.go(-1),
  }
  const own = { addEventListener: (_: string, f: (e: unknown) => void) => heard.add(f), removeEventListener: (_: string, f: (e: unknown) => void) => heard.delete(f) }
  const w = { ...own } as Record<string, unknown>
  Object.assign(w, { top: w, self: w })
  vi.stubGlobal('window', w)
  vi.stubGlobal('history', history)
  vi.stubGlobal('addEventListener', own.addEventListener)
  vi.stubGlobal('removeEventListener', own.removeEventListener)
  return history
}

describe('Back, on a phone', () => {
  let history: ReturnType<typeof browser>
  let nav: typeof import('./nav')
  let stop: () => void
  beforeEach(async () => {
    vi.useFakeTimers()
    vi.resetModules()
    history = browser()
    nav = await import('./nav')
    stop = nav.startNav('sam')
    await vi.advanceTimersByTimeAsync(200)
  })
  afterEach(() => {
    stop()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const back = async () => {
    history.back()
    await vi.advanceTimersByTimeAsync(20)
  }
  const now = () => [nav.useNav.getState().at.page, nav.useNav.getState().sheets.length, history.left]
  /** A form with something typed in it, which asks before it goes. */
  const halfDone = () => {
    nav.open('a form')
    const { key } = nav.useNav.getState().sheets.at(-1)!
    nav.asksFirst(key, () => nav.open('Discard changes?'))
  }

  for (const page of ['home', 'jobs'] as const) {
    it(`closes what is open and stays on the page, on ${page}`, async () => {
      if (page !== 'home') nav.go(page)
      nav.open('something to look at')
      await back()
      expect(now()).toEqual([page, 0, false])
    })
    it(`asks before a form that is half filled in goes, on ${page}`, async () => {
      if (page !== 'home') nav.go(page)
      halfDone()
      await back()
      expect(now()).toEqual([page, 2, false])
      // and Back again is no to that: the form is still there
      await back()
      expect(now()).toEqual([page, 1, false])
      await back()
      expect(now()).toEqual([page, 2, false])
    })
  }
  it('goes back through the pages, and then out', async () => {
    nav.go('jobs')
    nav.go('job', { id: 'j' })
    await back()
    expect(now()).toEqual(['jobs', 0, false])
    await back()
    expect(now()).toEqual(['home', 0, false])
    await back()
    expect(now()).toEqual(['home', 0, true])
  })
  it('is out at once from the front page, after something there has been closed with its own button', async () => {
    nav.open('something to look at')
    nav.close()
    await back()
    expect(now()).toEqual(['home', 0, true])
  })

  for (const page of ['home', 'jobs'] as const)
    it(`puts away what lies over the page, once nothing is open on top of it, on ${page}`, async () => {
      if (page !== 'home') nav.go(page)
      let off = () => {}
      const away = vi.fn(() => off())
      off = nav.lies(away)
      nav.open('something on top of it')
      await back()
      expect([now(), away.mock.calls.length]).toEqual([[page, 0, false], 0])
      await back()
      expect([now(), away.mock.calls.length]).toEqual([[page, 0, false], 1])
      // and with that gone Back is for the page again
      await back()
      expect(now()).toEqual(['home', 0, page === 'home'])
      // put away twice over, it takes nothing else with it
      const other = nav.lies(vi.fn())
      off()
      other()
    })
  it('has what lay over the page before the section was opened to put away first', async () => {
    stop()
    const away = vi.fn()
    // what is drawn inside is there a moment before the section itself has begun
    const off = nav.lies(away)
    stop = nav.startNav('sam')
    await vi.advanceTimersByTimeAsync(200)
    await back()
    expect([now(), away.mock.calls.length]).toEqual([['home', 0, false], 1])
    off()
    await back()
    expect(now()).toEqual(['home', 0, true])
  })

  it('asks about something half filled in before it goes over to EProject, and goes once it has been let go', async () => {
    const [gone, wait] = [vi.fn(), () => vi.advanceTimersByTimeAsync(700)]
    nav.go('jobs')
    nav.open('something to look at')
    halfDone()
    void nav.leaveFor(gone, true)
    await wait()
    expect([gone.mock.calls.length, now()]).toEqual([0, ['jobs', 3, false]])
    // they would rather go on with it
    nav.close()
    await wait()
    expect([gone.mock.calls.length, now()]).toEqual([0, ['jobs', 2, false]])
    void nav.leaveFor(gone, true)
    await wait()
    nav.close()
    nav.close()
    await wait()
    expect([gone.mock.calls.length, now()[1]]).toEqual([1, 0])
  })
  it('goes at once with nothing half filled in, whatever is open', async () => {
    const gone = vi.fn()
    nav.open('something to look at')
    void nav.leaveFor(gone)
    await vi.advanceTimersByTimeAsync(700)
    expect([gone.mock.calls.length, now()[1]]).toEqual([1, 0])
  })

  const saidOf = (e: unknown) => {
    nav.oops(e)
    const { words, press } = nav.useNav.getState().toasts.at(-1)!
    return [words, press?.name]
  }
  it('offers to reload only for a part of the app that could not be had', () => {
    for (const e of ['Failed to fetch dynamically imported module: https://app.example/assets/Jobs-1.js', 'error loading dynamically imported module', 'Importing a module script failed.', "'text/html' is not a valid JavaScript MIME type."]) expect(saidOf(new TypeError(e))).toEqual([nav.OLD, 'Reload'])
    // with a reply half typed, that would lose it
    for (const e of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) expect(saidOf(new TypeError(e))).toEqual(['There is no connection just now. Try again when you have signal.', undefined])
    expect(saidOf(new Error('That job number is already in use. Choose another.'))).toEqual(['That job number is already in use. Choose another.', undefined])
  })
})
