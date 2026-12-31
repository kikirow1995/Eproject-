// What is pressed on the page that the app is tried out from, on the strip along the top and in the lists that go with it. The
// made-up world is only fetched by these, and whatever stops somebody on the way into it, or out of it, is kept to be said there.

import { create } from 'zustand'
import { useTelling, troubleLately, whatWentWrong } from '../features/feedback'
import { leavePlace } from '../model/store'
import { useTour } from '../tour/state'
import { twice } from '../ui/lazy'
import { somebody } from './people'
import { type PersonId, useTry } from './state'
import { type Task, TASKS } from './tasks'

interface Here {
  /** The task in hand: the one that they were last taken to. */
  at?: string
  /** Whoever they had been as they stopped: the page is long, and it opens there. */
  last?: PersonId
  /** Why something could not be done, to be said on whatever page they are on. */
  wrong?: string
  /** The made-up world is on its way to the device: the first press waits for it. `been`: they have been in it since the app was opened, and it is quick from then on. */
  coming?: boolean
  been?: boolean
  /** All of it is being gone through by itself. `enough`: it is to stop after the one that it is at. */
  checking?: boolean
  enough?: boolean
  /** What came of each the last time that was done, by the name of the task. It is kept apart from what they have ticked themselves. */
  came: Record<string, true | string>
}
export const useHere = create<Here>(() => ({ came: {} }))

/** What they are made with is fetched as it is wanted: without a signal there is nothing wrong with the app, nor with what was pressed. */
const NOT_FETCHED = 'It could not be fetched just now. Check the connection and try again.'
const why = (e: unknown): string => (/^(?:failed to fetch|fetch failed|load failed|networkerror|error loading dynamic|importing a module)/i.test(String((e as { message?: string } | null)?.message)) ? NOT_FETCHED : whatWentWrong(e))

/** The world, and the strip with it: nobody is in the one without the other over it. */
const world = (): Promise<typeof import('./world')> =>
  Promise.all([twice(() => import('./world')), twice(() => import('./Bar'))]).then(
    ([w]) => w,
    () => {
      throw new Error(NOT_FETCHED)
    },
  )

/** What they were writing to whoever runs the app, as themselves, and had not sent: it is put by until they are themselves again. */
let telling: ReturnType<typeof useTelling.getState> | undefined
let going = false
/**
 * One thing at a time: a second press while somebody is being got ready does not get another ready behind them. With `busy`, the
 * page is put away before anything is changed, so that what was half typed on it is saved where it belongs. Where the world could
 * not be fetched, the page is as it was.
 */
async function go(busy: string | undefined, fn: (w: typeof import('./world')) => Promise<void>): Promise<void> {
  if (going) return
  // a demo has a made-up world of its own, and there is room for one
  if (useTour.getState().on) return useHere.setState({ wrong: 'Leave the demo first.' })
  going = true
  useHere.setState({ coming: true })
  try {
    const w = await world()
    if (!useTry.getState().on) {
      telling = useTelling.getState()
      // a phone may throw the page away while they are somebody else, who is gone with it: they come back to where they went in from
      leavePlace()
    }
    useTry.setState({ list: false, ...(busy ? { busy } : {}) })
    await fn(w)
    useHere.setState({ been: true })
  } catch (e) {
    console.error(e)
    useHere.setState({ wrong: why(e) })
  } finally {
    going = false
    if (telling && !useTry.getState().on) {
      useTelling.setState({ ...telling, up: false }, true)
      telling = undefined
    }
    useHere.setState({ coming: false })
    useTry.setState({ busy: undefined })
  }
}

export const READY = 'Getting it ready…'
export const be = (who: PersonId) =>
  go(READY, async (w) => {
    useHere.setState({ at: undefined })
    await w.beSomebody(who)
  })
/** To where a task is done, as whoever it is for. As themselves it is only another page: what is on this one need not go. */
export const takeMe = (t: Task) =>
  go(useTry.getState().on === t.who ? undefined : READY, async (w) => {
    useHere.setState({ at: t.id })
    await w.takeMeTo(t.id)
  })
export const again = () => go(READY, (w) => w.startAgain())
export const stop = () =>
  go('Back to your own account…', async (w) => {
    useHere.setState({ at: undefined, last: useTry.getState().on })
    await w.stopTrying()
  })
/** What they had tried on another day, for the page as it is opened. */
export const before = () => void world().then((w) => w.triedBefore()).catch(() => undefined)
/** Tick whatever has gone through by now. */
export const look = () => void world().then((w) => w.lookAtTasks()).catch(() => undefined)

/** What there is that can be done without the page. */
export const BY_ITSELF: readonly Task[] = TASKS.filter((t) => t.run)
const ENOUGH = new Error('That is enough.')
/** Go through everything that can be done without the page, as each of them in turn. */
export const checkThem = () =>
  go('Checking them all…', async (w) => {
    useHere.setState({ checking: true, enough: false, came: {} })
    try {
      await w.checkAll((t, how) => {
        useHere.setState((s) => ({ came: { ...s.came, [t.id]: how ?? true } }))
        // nothing is broken off half way: it is left between one and the next, and all is put back as it is at the end
        if (useHere.getState().enough) throw ENOUGH
      })
    } catch (e) {
      if (e === ENOUGH) return
      // what stopped it is no fault of the one that it was at: how far it got is said with it
      const did = Object.keys(useHere.getState().came).length
      const far = did ? `It stopped after ${did} of the ${BY_ITSELF.length}.` : `None of the ${BY_ITSELF.length} was tried.`
      const said = why(e)
      throw new Error(`${far} ${said === NOT_FETCHED ? 'The made-up builds could not be fetched just now. Check the connection and try again.' : said}`)
    } finally {
      useHere.setState({ checking: false })
    }
  })
/** They have waited long enough for that. What came of those that it got to is kept. */
export const stopChecking = () => useHere.setState({ enough: true })

export const tasksOf = (who: PersonId): Task[] => TASKS.filter((t) => t.who === who)
export const taskCalled = (id?: string): Task | undefined => TASKS.find((t) => t.id === id)
/** How many of somebody's have worked. */
export const worked = (who: PersonId, done: Record<string, true | string>): number => tasksOf(who).filter((t) => done[t.id] === true).length
/** What has to be done before this can be, until it has been. Whatever has gone through waits for nothing any more. */
export const firstFor = (t: Task, done: Record<string, true | string>): Task | undefined => {
  const before = taskCalled(t.after)
  return before && done[t.id] !== true && done[before.id] !== true ? before : undefined
}
/** What there is to do once this has been done, as somebody else. */
export const nextFor = (t: Task): Task[] => TASKS.filter((x) => x.after === t.id && x.who !== t.who)

/** What does not work, as they wrote it down, with who they were at the time and what they were doing. */
export function wrote(done: Record<string, true | string>): { t: Task; words: string }[] {
  return TASKS.flatMap((t) => {
    const words = done[t.id]
    return typeof words === 'string' ? [{ t, words }] : []
  })
}
export const inOneMessage = (list: { t: Task; words: string }[]): string => ['Found while trying the app out, as people who are made up:', ...list.map(({ t, words }) => `${somebody(t.who).name} (${somebody(t.who).is}), “${t.name}”: ${words}`)].join('\n\n')

/** Put it on the sheet that anything wrong with the app is told on, to be read through and sent. Once it has gone it is on the Feedback page, and is taken off here. */
export function sendWrote(): void {
  const list = wrote(useTry.getState().done)
  if (!list.length) return
  const words = inOneMessage(list).slice(0, 4000)
  const { draft } = useTelling.getState()
  // something of theirs that was not sent yet is still there, above it
  const had = draft?.words.includes(words) ? draft.words : [draft?.words.trim(), words].filter(Boolean).join('\n\n').slice(0, 4000)
  useTelling.setState({ up: true, trouble: troubleLately(), draft: { kind: 'problem', place: 'Somewhere else', pics: [], ...draft, words: had } })
  const off = useTelling.subscribe((s) => {
    if (s.up) return
    off()
    // put away without being sent, it is still a draft
    if (s.draft) return
    useTry.setState((t) => ({ done: Object.fromEntries(Object.entries(t.done).filter(([id, how]) => !list.some((x) => x.t.id === id && x.words === how))) }))
  })
}
