// Showing somebody round is on for as long as `ui.round` is, and it is done with the job as it will look.

import { useStore } from '../model/store'

/** How things were shown before it began, if it was begun from here: put back when it is over. */
let before: boolean | undefined

/** Begin showing somebody round, or finish. */
export function showRound(on: boolean) {
  const { ui, setUi, setLayers } = useStore.getState()
  if (on === !!ui.round) return
  if (on) {
    before = !!ui.layers.plain
    if (!before) setLayers({ plain: true })
  } else {
    // unless the wiring has been asked for since
    if (before === false && ui.layers.plain) setLayers({ plain: false })
    before = undefined
  }
  setUi({ round: on || undefined })
}

// it is over whichever way the walk is left: for the plan, for the view from outside, or for another job
useStore.subscribe((s, was) => {
  if (s.ui.round && (s.ui.mode !== 'walk' || s.project?.id !== was.project?.id)) showRound(false)
})
