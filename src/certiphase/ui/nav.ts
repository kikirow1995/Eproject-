// Getting about: which page is showing, what is open over it, and the Back of the phone or the browser,
// which closes whatever is open first and then goes back through the pages.

import { createContext, type ReactNode, useContext } from 'react'
import { create } from 'zustand'
import { Away } from '../data/backend'
import type { Day, ID } from '../model/types'

export type Page =
  | 'home' | 'calendar' | 'jobs' | 'job' | 'archive' | 'documents' | 'clients' | 'client' | 'team' | 'access' | 'ai' | 'feedback' | 'tasks' | 'materials' | 'person' | 'times' | 'leave' | 'bonus' | 'bills' | 'costs' | 'papers' | 'board' | 'kit' | 'certs' | 'reports' | 'settings' | 'training' | 'me' | 'more' | 'alerts'
export interface Place {
  page: Page
  id?: ID
  tab?: string
  day?: Day
}
interface Nav {
  at: Place
  sheets: { key: number; node: ReactNode }[]
  toasts: { key: number; words: string; bad?: boolean; press?: { name: string; act: () => void } }[]
}
export const useNav = create<Nav>(() => ({ at: { page: 'home' }, sheets: [], toasts: [] }))
const { setState, getState } = useNav

const KEY = 'cp'
let places: Place[] = [{ page: 'home' }]
let now = 0
let count = 0
/** Something has been opened on the front page, so there is one more step for Back to take before it leaves. */
let step = false
/** On the way out: the steps back are ours, and not somebody pressing Back. */
let going = false
/** What lies over the page without being a sheet, as the chat with the AI does on a phone, and how each is put away. */
const lying: (() => void)[] = []
/** How many things Back has to close before it goes to another page. */
const over = () => getState().sheets.length + lying.length
/** Inside somebody else's page the arrow is that page's, not ours. */
const framed = () => window.top !== window.self
const mark = (n: number, over = false) => framed() || history.pushState({ [KEY]: n, ...(over ? { over: 1 } : {}) }, '')

export function go(page: Page, more: Omit<Place, 'page'> = {}): void {
  const to = { page, ...more }
  if (JSON.stringify(to) === JSON.stringify(getState().at)) return
  places = [...places.slice(0, now + 1), to]
  now++
  mark(now)
  setState({ at: to, sheets: [] })
}
/** The same page, showing something else of it: Back does not stop at each one. */
export function turn(more: Partial<Place>): void {
  const to = { ...getState().at, ...more }
  places[now] = to
  setState({ at: to })
}
export const canGoBack = () => now > 0
export function back(): void {
  if (now === 0) return go('home')
  if (framed()) {
    now--
    setState({ at: places[now], sheets: [] })
  } else history.back()
}

/** Where it was left to look at something in the rest of the app, to come back to. */
let left: Place | undefined

/** Come in on this page, the next time the section is opened. */
export const arriveAt = (to: Place): void => void (left = to)

/** The list that a page is one of, which Back goes to if there is nothing before it. */
const LIST: Partial<Record<Page, Page>> = { job: 'jobs', client: 'clients', person: 'team' }

const KEPT = 'cp-at'
/** The page that was showing when somebody loaded the app again, if it was the same person: they are put back on it. */
const before = ((): [ID, Place] | undefined => {
  try {
    const again = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload'
    return again ? (JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') ?? undefined) : undefined
  } catch {
    return undefined
  }
})()
let used = !before
const keep = (who?: ID) => {
  try {
    if (who) sessionStorage.setItem(KEPT, JSON.stringify([who, getState().at]))
    else sessionStorage.removeItem(KEPT)
  } catch {
    // only for coming back to
  }
}
/** Whether any of it is on the screen. */
let here = false
/** For what goes on behind the rest of the app too: a page can only be gone to while the section is there to show it. */
export const isHere = (): boolean => here
/** Put away all that is open, one after another, as Close would. Not all of it goes: something half filled in is asked about, and they may want to go on with it. */
async function allShut(): Promise<boolean> {
  for (let n = getState().sheets.length; n; n = getState().sheets.length) {
    leave()
    if (getState().sheets.length < n) continue
    // the question lies over it, and goes first whatever the answer is
    await new Promise<void>((done) => {
      const stop = useNav.subscribe((s) => {
        if (s.sheets.length > n) return
        stop()
        queueMicrotask(done)
      })
    })
    if (getState().sheets.length >= n) return false
  }
  return true
}
/** Leave the section for the rest of the app. `back`: what is there now is wanted again after. */
export async function leaveFor(there: () => unknown, back = false): Promise<void> {
  if (!(await allShut())) return
  left = back ? getState().at : undefined
  await unwind()
  try {
    await there()
  } finally {
    // it could not be gone to after all
    if (here) setState({ at: places[now] })
  }
}

/** Begin at the front page, or where it was left a moment ago, and listen for Back. What it gives back stops it. */
export function startNav(who: ID): () => void {
  const last = left ?? (!used && before![0] === who ? before![1] : undefined)
  const to = last?.page === 'home' ? undefined : last
  here = true
  going = step = false
  const list = to && LIST[to.page]
  places = [{ page: 'home' }, ...(list ? [{ page: list }] : []), ...(to ? [to] : [])]
  now = places.length - 1
  setState({ at: places[now], sheets: [], toasts: [] })
  // loaded again, the browser still has the number of a page from before on this one
  if (!framed()) history.replaceState({ ...history.state, [KEY]: 0, over: 0 }, '')
  keep(who)
  const stopKeeping = useNav.subscribe((s, was) => void (s.at !== was.at && keep(who)))
  // the app around it writes down a moment from now that it has come here, and this page has to be a step after that
  const soon = setTimeout(() => {
    left = undefined
    used = true
    for (let n = 1; n <= now; n++) mark(n)
    if (!now && !step && over()) mark(0, (step = true))
  }, 120)
  const onPop = (e: PopStateEvent) => {
    if (going) return
    const st = e.state as Record<string, number> | null
    const n = Number(st?.[KEY] ?? 0)
    const some = over()
    if (n < now && some) {
      // something is open over the page: that is what goes, and the page stays
      history.go(now - n)
      leave()
      return
    }
    const had = step
    step = n ? step : !!st?.over
    if (!n && !now) {
      if (!had || step) return
      // Back, on the front page: out, if there was nothing open to be closed first
      if (!some) return history.back()
      leave()
      if (over() && !step) mark(0, (step = true))
      return
    }
    if (!places[n] || n === now) return
    now = n
    setState({ at: places[n], sheets: [] })
  }
  addEventListener('popstate', onPop)
  return () => {
    here = false
    clearTimeout(soon)
    stopKeeping()
    keep()
    removeEventListener('popstate', onPop)
  }
}

/** Back to where the section was come into, so that the app around it finds its own pages where it left them. */
function unwind(): Promise<void> {
  const n = now + (step ? 1 : 0)
  if (!n || framed()) return Promise.resolve()
  going = true
  return new Promise((done) => {
    const out = () => {
      removeEventListener('popstate', out)
      clearTimeout(slow)
      places = [{ page: 'home' }]
      now = 0
      going = step = false
      done()
    }
    const slow = setTimeout(out, 500)
    addEventListener('popstate', out)
    history.go(-n)
  })
}

/** Open something over the page. */
export function open(node: ReactNode): void {
  if (!now && !step) mark(0, (step = true))
  // what was said about the thing before would lie over this on a phone. What went wrong stays until it has been read
  setState((s) => ({ sheets: [...s.sheets, { key: ++count, node }], toasts: s.toasts.filter((t) => t.bad) }))
}
/** Something lies over the page for as long as what comes back is not called: Back puts it away, once nothing is open on top of it. */
export function lies(away: () => void): () => void {
  lying.push(away)
  if (here && !now && !step) mark(0, (step = true))
  return () => void (lying.includes(away) && lying.splice(lying.indexOf(away), 1))
}
/** Close this one, whatever else is open. */
export const shutOne = (key: number): void => setState((s) => ({ sheets: s.sheets.filter((x) => x.key !== key) }))
/** Close whatever was opened last. */
export function close(): void {
  setState((s) => ({ sheets: s.sheets.slice(0, -1) }))
}

/** Which of the things that are open something is in. */
export const Opened = createContext(0)
/** Closes the one that it is used in. For what waits for an answer: that one may have been put away by then, and what is on top is the next thing, half filled in. */
export const useShut = (): (() => void) => {
  const key = useContext(Opened)
  return () => shutOne(key)
}
/** Tells the sheet it is used in that something is still on its way into it (1), or that it is there (-1): a photo being made smaller, a PDF being read. Saved in the meantime, it would be saved without. */
export const Held = createContext<(by: number) => void>(() => {})
const asking = new Map<number, () => void>()
/** What Back does to one of them in place of closing it, where that would lose what has been put in. What it gives back takes that off again. */
export function asksFirst(key: number, ask: () => void): () => void {
  asking.set(key, ask)
  return () => void asking.delete(key)
}
/** Back, with something open: the same as pressing Close on it. */
function leave(): void {
  const top = getState().sheets.at(-1)
  if (!top && lying.length) return lying.at(-1)!()
  const ask = asking.get(top?.key ?? 0)
  if (ask) ask()
  else close()
}

/** A few words at the bottom of the screen, with a way to take it back if there is one. */
export const say = (words: string, press?: { name: string; act: () => void }, bad = false): void => void saying(words, press, bad)
/** The same, and what is given back takes it away again. */
export function saying(words: string, press?: { name: string; act: () => void }, bad = false): () => void {
  const key = ++count
  setState((s) => ({ toasts: [...s.toasts.slice(-2), { key, words, press, bad }] }))
  setTimeout(() => hush(key), press ? 7000 : bad ? 6500 : 3200)
  return () => hush(key)
}
export const hush = (key: number) => setState((s) => ({ toasts: s.toasts.filter((t) => t.key !== key) }))
/** A part of the app that is only fetched when it is wanted could not be had. */
export const notFetched = (e: unknown): boolean => /dynamically imported module|module script failed|valid JavaScript MIME|ChunkLoadError/i.test(String(e))
/** Something else did not get through, in the words that each browser has for it. */
const cutOff = (e: unknown): boolean => /^(TypeError: )?(Failed to fetch|Load failed|NetworkError\b.*)$/i.test(String(e))
export const OLD = 'The connection was lost, or a newer version is available. Reload the page to continue.'
export const oops = (e: unknown) => (notFetched(e) ? say(OLD, { name: 'Reload', act: () => location.reload() }, true) : say(cutOff(e) ? new Away().message : e instanceof Error ? e.message : String(e), undefined, true))
