import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PersonId } from './state'
import type { Task } from './tasks'

/** A world that only writes down what is asked of it: the real one has tests of its own. */
const world = vi.hoisted(() => {
  const asked: string[] = []
  return { asked, busy: [] as (string | undefined)[], wrong: undefined as string | undefined, gone: undefined as Error | undefined, slow: undefined as Promise<void> | undefined }
})
vi.mock('./Bar', () => ({ default: () => null }))
vi.mock('./tasks', () => ({
  TASKS: [
    { id: 'boss/days', who: 'boss', part: 'Requests', name: 'Offer other days', say: '', run: async () => {} },
    { id: 'boss/films', who: 'boss', part: 'Films', name: 'Play a film', say: '' },
    { id: 'customer/day', who: 'customer', part: 'Requests', name: 'Choose one of the days', say: '', after: 'boss/days', run: async () => {} },
    { id: 'customer/stop', who: 'customer', part: 'Account', name: 'Stop paying', say: '' },
  ] satisfies Task[],
}))
vi.mock('./world', async () => {
  const { useTry } = await import('./state')
  const does = async (what: string, on?: PersonId | 'themselves') => {
    world.asked.push(what)
    world.busy.push(useTry.getState().busy)
    await world.slow
    if (world.wrong) throw new Error(world.wrong)
    if (on) useTry.setState({ on: on === 'themselves' ? undefined : on })
  }
  return {
    beSomebody: (who: PersonId) => does(`be ${who}`, who),
    takeMeTo: (task: string) => does(`go to ${task}`, task.split('/')[0] as PersonId),
    startAgain: () => does('start again'),
    stopTrying: () => does('stop', 'themselves'),
    lookAtTasks: () => {},
    triedBefore: async () => {},
    checkAll: async (told: (t: { id: string }, how?: string) => void) => {
      await does('check')
      told({ id: 'boss/days' })
      if (world.gone) throw world.gone
      told({ id: 'customer/day' }, 'No day has been chosen.')
    },
  }
})

const { useTelling } = await import('../features/feedback')
const { useStore } = await import('../model/store')
const { pretendSmall, readSome } = await import('../platform/small')
const { useTour } = await import('../tour/state')
const { say, useTry } = await import('./state')
const { TASKS } = await import('./tasks')
const { again, be, checkThem, firstFor, inOneMessage, nextFor, sendWrote, stop, stopChecking, takeMe, useHere, worked, wrote } = await import('./ways')
const task = (id: string) => TASKS.find((t) => t.id === id)!

beforeEach(() => {
  world.asked.length = world.busy.length = 0
  world.wrong = world.gone = world.slow = undefined
})
afterEach(() => {
  vi.restoreAllMocks()
  useTry.setState({ on: undefined, busy: undefined, list: false, done: {} })
  useHere.setState({ at: undefined, wrong: undefined, checking: false, enough: false, coming: false, been: false, came: {} })
  useTelling.setState({ up: false, trouble: undefined, draft: undefined })
  useTour.setState({ on: false })
  useStore.setState(useStore.getInitialState(), true)
  pretendSmall(false)
})

describe('being somebody made up, and themselves again', () => {
  it('puts the page away before anything is changed, and has it back only once it is done', async () => {
    useTry.setState({ list: true })
    await be('customer')
    await again()
    await stop()
    expect(world.asked).toEqual(['be customer', 'start again', 'stop'])
    expect(world.busy).toEqual(['Getting it ready…', 'Getting it ready…', 'Back to your own account…'])
    expect(useTry.getState()).toMatchObject({ on: undefined, busy: undefined, list: false })
  })

  it('does one thing at a time: a second press while somebody is being got ready does nothing', async () => {
    let ready = () => {}
    world.slow = new Promise((done) => (ready = done))
    const first = be('customer')
    await be('boss')
    ready()
    await first
    expect(world.asked).toEqual(['be customer'])
    expect(useTry.getState().on).toBe('customer')
  })

  it('goes from page to page as the same person without putting the page away', async () => {
    await takeMe(task('customer/day'))
    await takeMe(task('customer/stop'))
    expect(world.busy).toEqual(['Getting it ready…', undefined])
    expect(useHere.getState().at).toBe('customer/stop')
  })

  it('says why, where it could not be done, and leaves them with a page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    world.wrong = 'Your builds are still being saved to your account. Try again in a moment.'
    await be('customer')
    expect(useHere.getState()).toMatchObject({ wrong: world.wrong, coming: false, been: false })
    expect(useTry.getState()).toMatchObject({ on: undefined, busy: undefined })
    // the next time it can be, and only the first of those is said to take a while
    world.wrong = undefined
    await be('customer')
    expect(useHere.getState().been).toBe(true)
  })

  it('has nothing to do with a demo that is on: there is room for one made-up world', async () => {
    useTour.setState({ on: true })
    await be('customer')
    expect(world.asked).toEqual([])
    expect(useHere.getState().wrong).toBe('Leave the demo first.')
  })

  it('gives them back what they were writing as themselves, which nobody made up is shown or can send', async () => {
    const draft = { kind: 'idea', words: 'A bigger button', place: 'Home', pics: [] } as const
    useTelling.setState({ up: false, draft: { ...draft, pics: [] } })
    await be('customer')
    // the world has nothing over the pages for whoever comes in
    useTelling.setState(useTelling.getInitialState(), true)
    await be('boss')
    useTelling.setState({ up: true, draft: { ...draft, words: 'Written as Alex', pics: [] } })
    await stop()
    expect(useTelling.getState()).toMatchObject({ up: false, draft })
  })

  it('has the page that they went in from to come back to, where a phone throws all of it away while they are somebody else', async () => {
    pretendSmall(true)
    const on = (screen: 'try' | 'jobs') => useStore.setState((s) => ({ ready: true, ui: { ...s.ui, screen } }))
    const left = () => readSome<{ ui: { screen: string } }>('eproject-looks').place?.ui.screen
    on('try')
    await be('boss')
    expect(left()).toBe('try')
    // where somebody made up has been since is nowhere to come back to
    on('jobs')
    await be('customer')
    expect(left()).toBe('try')
  })
})

describe('what there is to try, and how it has gone', () => {
  it('counts what worked, and not what they wrote about something that did not', () => {
    say('boss/days', true)
    say('boss/films', 'There was no sound.')
    expect(worked('boss', useTry.getState().done)).toBe(1)
    expect(worked('customer', useTry.getState().done)).toBe(0)
    say('boss/days')
    expect(useTry.getState().done).toEqual({ 'boss/films': 'There was no sound.' })
  })

  it('knows what there is to do next as somebody else, once a thing has been done', () => {
    expect(nextFor(task('boss/days')).map((t) => t.id)).toEqual(['customer/day'])
    expect(nextFor(task('customer/day'))).toEqual([])
  })

  it('says what has to come first for as long as that is so, and never of something that has gone through', () => {
    const t = task('customer/day')
    expect(firstFor(t, {})?.id).toBe('boss/days')
    // one that was written about has not gone through
    expect(firstFor(t, { 'boss/days': 'It did not open.', 'customer/day': 'Nor did this.' })?.id).toBe('boss/days')
    expect(firstFor(t, { 'boss/days': true })).toBeUndefined()
    // it was done without the one before it being ticked
    expect(firstFor(t, { 'customer/day': true })).toBeUndefined()
    expect(firstFor(task('boss/films'), {})).toBeUndefined()
  })

  it('goes through them all without touching their own ticks, and keeps what came of each beside it', async () => {
    say('customer/day', true)
    useHere.setState({ came: { 'boss/films': true } })
    await checkThem()
    expect(world.busy).toEqual(['Checking them all…'])
    expect(useHere.getState()).toMatchObject({ checking: false, came: { 'boss/days': true, 'customer/day': 'No day has been chosen.' } })
    expect(useHere.getState().came).not.toHaveProperty('boss/films')
    expect(useTry.getState().done).toEqual({ 'customer/day': true })
  })

  it('stops after the one that it is at when they have waited long enough, and keeps what came of those before', async () => {
    const off = useHere.subscribe((s, was) => s.came !== was.came && Object.keys(s.came).length === 1 && stopChecking())
    await checkThem()
    off()
    expect(useHere.getState()).toMatchObject({ checking: false, wrong: undefined, came: { 'boss/days': true } })
    expect(useHere.getState().came).not.toHaveProperty('customer/day')
    // and the next time it goes through them all again
    await checkThem()
    expect(Object.keys(useHere.getState().came)).toEqual(['boss/days', 'customer/day'])
  })

  it('says that none of them was tried where the made-up builds cannot be fetched, and how far it got where it was stopped later', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    world.wrong = 'Failed to fetch dynamically imported module: /assets/house.js'
    await checkThem()
    expect(useHere.getState()).toMatchObject({ checking: false, came: {}, wrong: 'None of the 2 was tried. The made-up builds could not be fetched just now. Check the connection and try again.' })
    world.wrong = undefined
    world.gone = new TypeError('Failed to fetch')
    await checkThem()
    expect(useHere.getState()).toMatchObject({ checking: false, came: { 'boss/days': true }, wrong: 'It stopped after 1 of the 2. The made-up builds could not be fetched just now. Check the connection and try again.' })
    // and as somebody, on whatever page they are
    world.wrong = 'Failed to fetch dynamically imported module: /assets/house.js'
    await be('customer')
    expect(useHere.getState().wrong).toBe('It could not be fetched just now. Check the connection and try again.')
  })
})

describe('sending what does not work as feedback', () => {
  it('has all of it in one message, with who they were and what they were doing', () => {
    say('boss/films', 'There was no sound.')
    say('customer/stop', 'It says nothing afterwards.')
    say('customer/day', true)
    expect(inOneMessage(wrote(useTry.getState().done))).toBe('Found while trying the app out, as people who are made up:\n\nAlex Carter (The creator, as you are), “Play a film”: There was no sound.\n\nDee Walsh (A customer who pays), “Stop paying”: It says nothing afterwards.')
  })

  it('puts it on the sheet to be read first, under anything of theirs that was there and not sent', () => {
    say('boss/films', 'There was no sound.')
    useTelling.setState({ draft: { kind: 'idea', words: 'A bigger button', place: 'Home', pics: [] } })
    sendWrote()
    const { up, draft } = useTelling.getState()
    expect(up).toBe(true)
    expect(draft?.words).toMatch(/^A bigger button\n\nFound while trying[\s\S]*There was no sound\.$/)
    // pressed again, it is there once
    useTelling.setState({ up: false })
    sendWrote()
    expect(useTelling.getState().draft?.words.match(/There was no sound/g)).toHaveLength(1)
  })

  it('takes it off the list once it has really been sent, and not when the sheet is only put away', () => {
    say('boss/films', 'There was no sound.')
    sendWrote()
    useTelling.setState({ up: false })
    expect(useTry.getState().done).toEqual({ 'boss/films': 'There was no sound.' })
    sendWrote()
    // put right while the sheet was up: that has not been sent
    say('customer/stop', 'It says nothing afterwards.')
    useTelling.setState({ up: false, draft: undefined })
    expect(useTry.getState().done).toEqual({ 'customer/stop': 'It says nothing afterwards.' })
  })
})
