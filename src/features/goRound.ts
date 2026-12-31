// Going to what the app has pointed out, one of them or all of them one after another, each at the very place it is: on the
// plan, in 3D or on foot, whichever they are in. What is there is marked for as long as it is looked at, and what was on show
// before is on show again afterwards. The bar for it is in Round.tsx.

import type { Fault } from '../elec/faults'
import { useStore, type Mode, type Target, type UI } from '../model/store'
import { hasSpot, placeOf } from '../three/where'
import { PHONE, SIDEWAYS } from '../ui/kit'
import { spotOf } from './answer'

type Shown = Pick<UI, 'solo' | 'hidden' | 'highlightCables' | 'activeCircuitId'> & { cables: boolean; points: boolean }
/** What was on show when they set off. */
let before: Shown | undefined
/** The way back that the list had, for whoever had come to it from another page. */
let since: UI['from']

const st = () => useStore.getState()
const showing = (): Shown => {
  const { solo, hidden, highlightCables, activeCircuitId, layers } = st().ui
  return { solo, hidden, highlightCables, activeCircuitId, cables: layers.cables, points: layers.points }
}
const as = ({ cables, points, ...rest }: Shown): Partial<UI> => ({ ...rest, layers: { ...st().ui.layers, cables, points } })

/** There is no room on it for a panel beside what is looked at: a tap on the thing itself brings that up. */
const small = () => typeof window !== 'undefined' && [PHONE, SIDEWAYS].some((q) => window.matchMedia(q).matches)

/** Whether it is anywhere on the drawing. A date on a certificate is not. */
export const isPlaced = (f: Pick<Fault, 'target' | 'circuitId'>): boolean => !!(f.target || f.circuitId)

/** The places to mark. */
export const spotsOf = (list: readonly Fault[]) => list.flatMap((f) => f.target ?? [])

/**
 * Where the view goes for it. A cable by itself would be gone to at the end that it starts from, which can be a long way from the
 * middle of it, where the ring is. In 3D a circuit is looked at where it starts, and the first thing on it may be on another storey.
 */
const goneTo = (t: Target, mode: Mode): Target => {
  const p = st().project
  if (!p || t.at) return t
  if (t.t === 'cable') return { ...t, at: spotOf(p, t) }
  const start = t.t === 'circuit' && mode === '3d' ? placeOf(p, t)?.item : undefined
  return start ? { ...t, at: { buildingId: start.buildingId, levelId: start.levelId, x: start.x, y: start.y, h: start.h } } : t
}

/** Go to one of the stops. `here`: what there is at it, the first of them being where the view goes. `view`: the plan, 3D or on foot, where it is to be another than the drawing was last looked at in. */
export function goStop(stops: string[][], i: number, here: readonly Fault[], view?: Mode): void {
  const { ui, goTo, jump, setUi } = st()
  if (!ui.looking || !before) {
    before = showing()
    since = ui.tab === 'notes' ? ui.from : undefined
  }
  const mode = view ?? ui.mode
  const [f] = here
  const t = f?.target ?? (f?.circuitId ? ({ t: 'circuit', id: f.circuitId } as const) : undefined)
  setUi(as(before))
  if (t) goTo(goneTo(t, mode), mode === 'walk')
  else if (ui.tab !== 'model' || ui.screen !== 'project') jump({ tab: 'model' })
  const now = st().ui
  const lit = here.flatMap((x) => x.cableIds ?? (x.target?.t === 'cable' ? [x.target.id] : []))
  setUi({
    mode,
    looking: { stops, i, at: spotsOf(here) },
    // a whole storey has no one place to go to: all of it is shown
    ...(t && !hasSpot(t) && t.t !== 'room' ? { fitNonce: (now.fitNonce ?? 0) + 1 } : {}),
    // what a cable does is seen best with only its own circuit there. A thing in a room is looked for among all that is round it
    ...(lit.length ? { highlightCables: lit, layers: { ...now.layers, cables: true, points: true }, ...(f.circuitId ? { solo: f.circuitId, activeCircuitId: f.circuitId } : {}) } : {}),
    ...(small() ? { selection: null } : {}),
  })
}

/** Set off, at the first of them. What is nowhere on the drawing is passed over: it is for the list to say. */
export function goRound(stops: readonly (readonly Fault[])[], view?: Mode): void {
  const there = stops.filter((x) => x.some(isPlaced))
  if (there.length) goStop(there.map((x) => x.map((f) => f.key)), 0, there[0], view)
}

/** Done with it: what was on show before is on show again. `to`: the page to go on to, which for the list is as it was left. */
export function leaveRound(to?: Partial<UI>): void {
  const { ui, setUi } = st()
  if (!ui.looking) return
  setUi({ ...(before ? as(before) : {}), looking: undefined, target: undefined, ...(to?.tab === 'notes' ? { from: since } : {}), ...to })
  before = undefined
  since = undefined
}
