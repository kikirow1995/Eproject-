import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Standing } from './state'

vi.mock('./config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
/** How they stand, as the server says it the next time that it is asked. */
let next: Standing | undefined
let asked = 0
vi.mock('./api', async () => {
  const { useAccount } = await import('./state')
  return {
    check: async () => {
      asked++
      const was = useAccount.getState().me
      const me = next && JSON.stringify(next) === JSON.stringify(was) ? was : next
      useAccount.setState({ me })
      return me
    },
  }
})
const looked = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('../ai/ask', () => ({ lookForAi: looked }))
const lookedThere = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('../ai/team/ask', () => ({ lookForTeamAi: lookedThere }))

const { news, watchStanding, EVERY } = await import('./watch')
const { useAccount } = await import('./state')
const { useStore } = await import('../model/store')

const robin: Standing = { id: 'robin', role: 'engineer', name: 'Robin', email: 'robin@example.com', phone: '', agreed: '2026-01-01', may: true, firm: null, membership: null, ours: true, ai: { eproject: false, certiphase: false, mark: 'a' } } as unknown as Standing
const on = (x: Partial<Standing['ai']>) => ({ ai: { ...robin.ai!, ...x } })

describe('what somebody is told of', () => {
  const words = (was: Standing, now: Standing) => news(was, now).map((x) => x.words)
  it('is the other app, as it comes and as it goes', () => {
    expect(words(robin, { ...robin, team: true })).toEqual(['You have been given Certiphase as well. Its button is at the top of the page.'])
    expect(words({ ...robin, team: true }, robin)).toEqual(['You no longer have Certiphase. Everything you have in EProject is as it was.'])
    // somebody who had only the one is not told of it as if they had just been given it
    const employee = { ...robin, role: 'employee', team: true } as Standing
    expect(words(employee, { ...robin, team: true })).toEqual(['You have been given EProject as well. Its button is at the top of the page.'])
    expect(words(robin, { ...robin })).toEqual([])
  })
  it('is the AI, on or off, and only where it was known before', () => {
    expect(news(robin, { ...robin, ...on({ eproject: true }) })).toEqual([{ words: 'The AI has been switched on for you.', ai: 'eproject' }])
    expect(words({ ...robin, ...on({ eproject: true }) }, robin)).toEqual(['The AI has been switched off for you.'])
    expect(words({ ...robin, ai: undefined }, { ...robin, ...on({ eproject: true }) })).toEqual([])
    // what it does for them is another thing, which is nothing to be told of
    expect(words(robin, { ...robin, ...on({ mark: 'b' }) })).toEqual([])
    // and nor is the other app’s, to somebody who has not got that
    expect(words(robin, { ...robin, ...on({ certiphase: true }) })).toEqual([])
  })
  it('is the AI in the company’s own side of it as well, and where it is only to somebody who has both', () => {
    const both = { ...robin, team: true }
    expect(news(both, { ...both, ...on({ certiphase: true }) })).toEqual([{ words: 'The AI has been switched on for you in Certiphase.', ai: 'certiphase' }])
    expect(words(both, { ...both, ...on({ eproject: true }) })).toEqual(['The AI has been switched on for you in EProject.'])
    expect(news(both, { ...both, ...on({ eproject: true, certiphase: true }) })).toEqual([{ words: 'The AI has been switched on for you.', ai: 'eproject' }])
    expect(words({ ...both, ...on({ eproject: true }) }, { ...both, ...on({ certiphase: true }) })).toEqual(['The AI has been switched on for you in Certiphase.', 'The AI has been switched off for you in EProject.'])
    const employee = { ...robin, role: 'employee', team: true } as Standing
    expect(news(employee, { ...employee, ...on({ certiphase: true }) })).toEqual([{ words: 'The AI has been switched on for you.', ai: 'certiphase' }])
    expect(words({ ...employee, ...on({ certiphase: true }) }, employee)).toEqual(['The AI has been switched off for you.'])
  })
})

describe('while the app is on the screen', () => {
  const said: string[] = []
  const doc = new EventTarget() as EventTarget & Record<string, unknown>
  const win = new EventTarget()
  let stop: () => void
  const pass = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms)
  }
  beforeEach(() => {
    vi.useFakeTimers()
    said.length = asked = 0
    looked.mockClear()
    lookedThere.mockClear()
    Object.assign(doc, { visibilityState: 'visible', activeElement: null, querySelector: () => null })
    vi.stubGlobal('document', doc)
    vi.stubGlobal('window', win)
    vi.stubGlobal('HTMLElement', class {})
    useStore.setState({ toast: (w: string) => void said.push(w), toastWith: (w: string) => void said.push(w) } as never)
    useAccount.setState({ me: robin, phase: 'in', offline: false })
    next = robin
    stop = watchStanding()
  })
  afterEach(() => {
    stop()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('asks every few seconds, and says what has changed once', async () => {
    await pass(EVERY * 2 + 10)
    expect([asked, said]).toEqual([2, []])
    next = { ...robin, team: true, ...on({ eproject: true, mark: 'b' }) }
    await pass(EVERY)
    expect(said).toEqual(['You have been given Certiphase as well. Its button is at the top of the page.', 'The AI has been switched on for you in EProject.'])
    // what it does for them is fetched afresh before they are told
    expect(looked).toHaveBeenCalledTimes(1)
    await pass(EVERY * 3)
    expect([asked, said.length, looked.mock.calls.length]).toEqual([6, 2, 1])
    next = { ...next, ...on({ eproject: true, mark: 'c' }) }
    await pass(EVERY)
    expect([said.length, looked.mock.calls.length]).toEqual([2, 2])
  })
  it('says so too where it was found some other way, as by anything that is being saved, or while it was still on its way', async () => {
    useAccount.setState({ me: { ...robin, team: true } })
    await pass(0)
    expect([asked, said]).toEqual([0, ['You have been given Certiphase as well. Its button is at the top of the page.']])
    // the next time that it is asked there is nothing new in it
    next = { ...robin, team: true }
    await pass(EVERY)
    expect([asked, said.length]).toEqual([1, 1])
    stop()
    stop = watchStanding(robin)
    await pass(0)
    expect(said).toHaveLength(2)
    // and nothing is said of it when somebody else has come in their place, or when they have gone
    useAccount.setState({ me: { ...robin, id: 'kim' } })
    useAccount.setState({ me: undefined })
    useAccount.setState({ me: robin })
    await pass(0)
    expect(said).toHaveLength(2)
  })
  it('asks at once when it is come back to, and not while it cannot be seen, nor for somebody made up', async () => {
    Object.assign(doc, { visibilityState: 'hidden' })
    await pass(EVERY * 4)
    expect(asked).toBe(0)
    Object.assign(doc, { visibilityState: 'visible' })
    doc.dispatchEvent(new Event('visibilitychange'))
    win.dispatchEvent(new Event('focus'))
    await pass(0)
    expect(asked).toBe(1)
    useAccount.setState({ me: { ...robin, madeUp: true } })
    await pass(EVERY * 2)
    expect(asked).toBe(1)
    stop()
    useAccount.setState({ me: robin })
    await pass(EVERY * 2)
    expect(asked).toBe(1)
  })
  it('waits with somebody who has only the one app until they have finished what they are typing', async () => {
    const employee = { ...robin, role: 'employee', team: true } as Standing
    stop()
    useAccount.setState({ me: employee })
    stop = watchStanding()
    next = { ...robin, team: true }
    Object.assign(doc, { querySelector: () => ({}) })
    await pass(EVERY * 2)
    expect(asked).toBe(0)
    Object.assign(doc, { querySelector: () => null })
    await pass(EVERY)
    expect(said).toEqual(['You have been given EProject as well. Its button is at the top of the page.'])
  })
  it('tells somebody who has only the company’s side of it there, and opens it for them', async () => {
    const employee = { ...robin, role: 'employee', team: true } as Standing
    stop()
    useAccount.setState({ me: employee })
    stop = watchStanding()
    next = { ...employee, ...on({ certiphase: true, mark: 'b' }) }
    await pass(EVERY)
    await vi.dynamicImportSettled()
    const { useNav } = await import('../certiphase/ui/nav')
    const { useTeamAi } = await import('../ai/team/state')
    const [told] = useNav.getState().toasts
    expect([told.words, said, looked.mock.calls.length, lookedThere.mock.calls.length]).toEqual(['The AI has been switched on for you', [], 0, 1])
    told.press!.act()
    await vi.dynamicImportSettled()
    expect(useTeamAi.getState().up).toBe('open')
  })
  it('leaves nothing in front of the chat once that has been opened, whichever way it was', async () => {
    const { useAi } = await import('../ai/state')
    const { useTeamAi } = await import('../ai/team/state')
    const { useNav } = await import('../certiphase/ui/nav')
    let n = 0
    const up1 = (text: string) => useStore.setState({ said: { text, id: ++n } })
    useStore.setState({ toast: up1, toastWith: up1 } as never)
    for (const [who, x, its, up] of [
      [{ ...robin, role: 'employee', team: true } as Standing, { certiphase: true }, useTeamAi, () => useNav.getState().toasts.length],
      [robin, { eproject: true }, useAi, () => (useStore.getState().said ? 1 : 0)],
    ] as const) {
      stop()
      useNav.setState({ toasts: [] })
      useStore.setState({ said: undefined })
      its.setState({ up: undefined })
      useAccount.setState({ me: who })
      stop = watchStanding()
      next = { ...who, ...on({ ...x, mark: 'b' }) }
      await pass(EVERY)
      await vi.dynamicImportSettled()
      expect(up()).toBe(1)
      its.setState({ up: 'open' })
      expect(up()).toBe(0)
      // and it is not listened to for ever: what is said afterwards stays where it is
      useStore.getState().toast('Something else')
      its.setState({ up: undefined })
      its.setState({ up: 'open' })
      expect(useStore.getState().said?.text).toBe('Something else')
    }
  })
  it('takes them off a page that they no longer have', async () => {
    stop()
    useAccount.setState({ me: { ...robin, team: true } })
    stop = watchStanding()
    useStore.getState().setUi({ screen: 'certiphase' })
    next = robin
    await pass(EVERY)
    expect(useStore.getState().ui.screen).toBe('home')
  })
})
