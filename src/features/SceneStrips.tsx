// What is said over the drawing about what is lit up on it: what a tap does while a job is being made, where the other end of a
// cable is being waited for, and that one thing is being shown by itself.

import { Eye, Spline } from 'lucide-react'
import { litCalled, litOf, nodeCalled } from '../model/scenes'
import { readOnly, useProject, useStore, type UI } from '../model/store'
import type { Lit, NodeRef, Project } from '../model/types'
import { newJob } from './explaining'
import { sceneNow } from './spotlight'

/** What a tap on the drawing does, until it has been done once in that scene: after that it would only be in the way. */
export function sceneHint(p: Project, ui: UI): string {
  const s = sceneNow(p, ui)
  const had = (t: Lit['t']) => !!s && litOf(s).some((x) => x.t === t)
  const how = ui.lighting ?? 'thing'
  if (how === 'leg') return ui.legFrom ? `Tap where the cable from ${nodeCalled(p, ui.legFrom)} goes` : had('leg') ? '' : 'Tap where the cable starts, then where it goes'
  if (how === 'reading') return had('reading') ? '' : 'Tap what the reading is at'
  if (how === 'place') return had('place') ? '' : 'Tap where something is to go'
  return s && litOf(s).length ? '' : 'Tap anything to highlight it'
}

/** One cable is to be shown by itself: the next thing tapped is where it goes. */
export function LegStrip({ from }: { from: NodeRef }) {
  const p = useProject()
  return (
    <div className="only-bar" role="status">
      <Spline size={15} />
      <span className="grow two-lines">Tap where the cable from {nodeCalled(p, from)} goes</span>
      <button className="btn sm" onClick={() => useStore.getState().setUi({ legFrom: undefined, lighting: undefined, tool: 'select' })}>
        Cancel
      </button>
    </div>
  )
}

/** One thing is being shown by itself, until it is enough: from there it is one press to a job about it. */
export function OnlyStrip({ lit }: { lit: readonly Lit[] }) {
  const p = useProject()
  const ro = useStore(readOnly)
  return (
    <div className="only-bar" role="status" data-tour="only-this">
      <Eye size={15} />
      <span className="grow two-lines">Showing only {lit.map((x) => litCalled(p, x)).join(', ')}</span>
      {!ro && (
        <button className="btn sm" onClick={() => void newJob()} title="Begin a job with only this showing">
          New job
        </button>
      )}
      <button className="btn sm" onClick={() => useStore.getState().setUi({ only: undefined })}>
        Show all
      </button>
    </div>
  )
}
