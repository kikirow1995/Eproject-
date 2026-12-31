// What the rest of the app needs to know of the demos. The demos themselves — their scripts, the bar and the list
// of them — are only fetched when they are opened.

import type { ComponentType } from 'react'
import { useEffect } from 'react'
import { create } from 'zustand'
import { DEMO_ID } from '../model/demoid'
import { isAside, useStore } from '../model/store'
import { dialogOpen } from '../ui/kit'
import type { As, PageKey, ShowId } from './step'

interface TourState {
  /** A demo is on the screen, and which. */
  on: boolean
  show: ShowId
  /** The list of demos is open. */
  menu: boolean
  /** What the person is here as. While a demo is on, whoever is signed in is somebody made up. */
  role?: As
  /** Goes up each time that the pages are to come up afresh, with nothing typed and nothing open on them. */
  pages: number
  /** The page it was opened from, for a part that is about it. */
  page?: PageKey
  /** Asking what to do with what the demo has built, on the way out, or at the end of it. */
  leaving: boolean
  /** The step got to another time, to carry on from. */
  last?: { show: ShowId; step: number }
  /** The ones watched to the end. */
  seen: ShowId[]
  step: number
  playing: boolean
  /** The step's change is still being made. */
  busy: boolean
  /** Getting to a later step: what is on the page meanwhile is not worth watching. */
  setting: boolean
  /** What is being pointed at, as a CSS selector. */
  ring?: string
  speed: number
  /** Read out what is said. */
  voice: boolean
  /** How long this step stays up, for the bar that counts it down; 0 when nothing is counting. */
  countdown: number
  /** Bumped each time a countdown starts, so the bar starts again. */
  tick: number
  /** The panel of the selected item is folded to its heading: the step is not about what is in it. */
  folds: boolean
}

export const useTour = create<TourState>(() => ({ on: false, show: 'job', menu: false, pages: 0, leaving: false, seen: [], step: 0, playing: false, busy: false, setting: false, speed: 1, voice: false, countdown: 0, tick: 0, folds: false }))

/**
 * On a phone the panel of the selected item lies over the plan, so while the demo is on it stays folded to its
 * heading unless the step is about what is in it.
 */
export const useTourFolds = () => useTour((t) => t.on && t.folds)

/** The demo, once it has been fetched. */
let Demo: ComponentType | undefined

async function fetchDemo() {
  const [view, play] = await Promise.all([import('./Tour'), import('./tour')])
  Demo = view.Tour
  return play
}

async function withDemo(fn: (play: typeof import('./tour')) => Promise<void>) {
  const say = setTimeout(() => useStore.getState().toast('Opening the demo…'), 500)
  try {
    await fn(await fetchDemo())
  } catch (e) {
    console.error(e)
    useStore.getState().toast('The demo could not be opened. Check the connection and try again.')
  } finally {
    clearTimeout(say)
  }
}

/** Open the list of demos — from anywhere, whether or not one is running. */
export const openTourMenu = () => withDemo((play) => play.showMenu())
/** The same, offered to somebody who has not asked for it. If they have begun on something by the time it is here, or `busy` says that they have pressed something and it is on its way, it keeps for the next time they are at Home. */
export async function offerDemos(busy: () => boolean): Promise<void> {
  const play = await fetchDemo().catch(() => undefined)
  const { ui, settings } = useStore.getState()
  if (play && !busy() && ui.screen === 'home' && !ui.explorer && !settings.welcomed && !dialogOpen()) await play.showMenu()
}
/** Straight into one of them. */
export const openTour = (show: ShowId) => withDemo((play) => play.startTour(show))

/** Where the demo goes on the screen. */
export function TourHost() {
  const up = useTour((s) => s.on || s.menu)
  // a house that an earlier version was part-way through building when the app was closed
  const old = useStore((s) => s.ready && !isAside() && s.index.some((m) => m.id === DEMO_ID))
  useEffect(() => {
    if (old) void import('./house').then((h) => h.settleOld()).catch(console.error)
  }, [old])
  return up && Demo ? <Demo /> : null
}
