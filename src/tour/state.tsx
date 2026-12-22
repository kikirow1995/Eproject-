// What the rest of the app needs to know of the guided demo. The demo itself —
// its script, its bar and its list of sections — is only fetched when it is opened.

import type { ComponentType } from 'react'
import { create } from 'zustand'
import { useEffect } from 'react'
import { useStore } from '../model/store'
import { DEMO_ID } from './house'

interface TourState {
  /** The demo is on screen. */
  on: boolean
  /** The list of sections is open. */
  menu: boolean
  /** Asking what to do with the demo house on the way out. */
  leaving: boolean
  /** The app was closed part-way through and the demo house is still open: asking what to do with it. */
  back: boolean
  /** The step got to another time, to carry on from. */
  last?: number
  step: number
  playing: boolean
  /** The step's change is still being made. */
  busy: boolean
  /** What is being pointed at, as a CSS selector. */
  ring?: string
  speed: number
  /** How long this step stays up, for the bar that counts it down; 0 when nothing is counting. */
  countdown: number
  /** Bumped each time a countdown starts, so the bar starts again. */
  tick: number
  /** The panel of the selected item is folded to its heading: the step is not about what is in it. */
  folds: boolean
}

export const useTour = create<TourState>(() => ({ on: false, menu: false, leaving: false, back: false, step: 0, playing: false, busy: false, speed: 1, countdown: 0, tick: 0, folds: false }))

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

/** Open the list of sections — from anywhere, whether or not the demo is running. */
export async function openTourMenu() {
  const say = setTimeout(() => useStore.getState().toast('Opening the demo…'), 500)
  try {
    const play = await fetchDemo()
    await play.showMenu()
  } catch (e) {
    console.error(e)
    useStore.getState().toast('The demo could not be loaded. Check the connection and try again.')
  } finally {
    clearTimeout(say)
  }
}

/** Where the demo goes on the screen. */
export function TourHost() {
  const up = useTour((s) => s.on || s.menu || s.back)
  // the demo's own house is open and the demo is not: it was cut short by the app being closed
  const stray = useStore((s) => s.ready && s.ui.screen === 'project' && s.project?.id === DEMO_ID)
  useEffect(() => {
    if (stray && !up)
      void fetchDemo()
        .then((play) => play.cameBack())
        .catch(() => {
          // no connection: it is asked again the next time the house is opened
        })
  }, [stray, up])
  return up && Demo ? <Demo /> : null
}
