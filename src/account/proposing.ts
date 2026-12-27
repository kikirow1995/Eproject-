// A customer showing what they would like on their own build: where it starts from, wherever in the app they thought of it,
// and keeping what shows on the build in step with what they have sent.

import { today } from '../model/ops'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { bringWants, readWants, settleWishes, wishesOf } from '../model/wishes'
import { keep } from '../platform/kept'
import type { Request } from './requests'

/** Open a build in 3D with something in hand to put where they would like it; or with what they sent before, to look at or to change. */
export async function propose(copy: ID, o: { was?: Request; change?: boolean; at?: ID } = {}): Promise<void> {
  const st = useStore.getState
  if (st().project?.id !== copy) {
    await st().openProject(copy)
    if (st().project?.id !== copy) return
    keep(`looked:${copy}`, st().project!.shared?.at ?? today())
    // the house as it will look, with none of the wiring over it
    st().setLayers({ plain: true })
  }
  const { was } = o
  if (was) st().settle((d) => void bringWants(d, was.id, readWants(was.wants)))
  // what is done from here can all be taken back in one go
  if (o.change) useStore.setState({ past: [], future: [], undone: [], coalesceKey: undefined })
  const { ui, setUi, goTo, project } = st()
  setUi({ tab: 'model', mode: ui.tab === 'model' && ui.mode === 'walk' ? 'walk' : '3d', round: false, panel: 'none', selection: null, operate: false, wishFor: was && o.change ? was.id : undefined, ...(was ? { tool: 'select' as const } : inHand()) })
  const those = was ? wishesOf(project!).filter((w) => w.ask === was.id) : []
  const first = those.find((w) => w.id === o.at) ?? those[0]
  if (first) goTo({ t: 'wish', id: first.id })
}

/** Something to put down: what was in hand last, or a socket to begin with. */
export const inHand = () => ({ tool: 'wish' as const, selection: null, panel: 'none' as const, ...(useStore.getState().ui.tool === 'wish' ? {} : { round: false }) })

/** Leave what was sent as it was sent, and put nothing more with it. */
export function leaveIt(list: readonly Request[] | undefined): void {
  const st = useStore.getState
  while (st().past.length) st().undo()
  useStore.setState({ future: [], undone: [] })
  st().setUi({ wishFor: undefined, tool: 'select', selection: null })
  if (list) inStep(list)
}

/** Bring what shows on the build that is open into line with what has been asked for, on this device or any other of theirs. */
export function inStep(list: readonly Request[]): void {
  const { project: p, ui, settle } = useStore.getState()
  if (!p?.shared) return
  const asks = list
    .filter((r) => r.copy_id === p.id && r.status !== 'draft' && r.id !== ui.wishFor)
    .map((r) => ({ id: r.id, wants: readWants(r.wants), gone: r.status === 'declined' || !!r.done_at }))
  settle((d) => settleWishes(d, asks, ui.wishFor))
}
