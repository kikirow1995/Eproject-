// What the rest of the app needs to know of the guided demo. The demo itself —
// its script, its bar and its list of sections — is only fetched when it is opened.

import { CirclePlay } from 'lucide-react'
import type { ComponentType } from 'react'
import { create } from 'zustand'
import { useStore } from '../model/store'

interface TourState {
  /** The demo is on screen. */
  on: boolean
  /** The list of sections is open. */
  menu: boolean
  /** Asking what to do with the demo house on the way out. */
  leaving: boolean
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

export const useTour = create<TourState>(() => ({ on: false, menu: false, leaving: false, step: 0, playing: false, busy: false, speed: 1, countdown: 0, tick: 0, folds: false }))

/**
 * On a phone the panel of the selected item lies over the plan, so while the demo is on it stays folded to its
 * heading unless the step is about what is in it.
 */
export const useTourFolds = () => useTour((t) => t.on && t.folds)

/** The demo, once it has been fetched. */
let Demo: ComponentType | undefined

/** Open the list of sections — from anywhere, whether or not the demo is running. */
export async function openTourMenu() {
  const say = setTimeout(() => useStore.getState().toast('Opening the demo…'), 500)
  try {
    const [view, play] = await Promise.all([import('./Tour'), import('./tour')])
    Demo = view.Tour
    play.showMenu()
  } catch (e) {
    console.error(e)
    useStore.getState().toast('The demo could not be loaded. Check the connection and try again.')
  } finally {
    clearTimeout(say)
  }
}

/** Where the demo goes on the screen. */
export function TourHost() {
  const up = useTour((s) => s.on || s.menu)
  return up && Demo ? <Demo /> : null
}

/** A button that opens the demo, for a top bar. */
export function TourButton() {
  return (
    <button className="icon-btn desk-only" onClick={() => void openTourMenu()} aria-label="Guided demo" title="Guided demo — watch how everything is done" data-tour="demo">
      <CirclePlay size={19} />
    </button>
  )
}
