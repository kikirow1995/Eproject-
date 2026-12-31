// A customer showing what they would like on their own build: where it starts from, wherever in the app they thought of it,
// and keeping what shows on the build in step with what they have sent.

import { today } from '../model/ops'
import { useStore } from '../model/store'
import { goThrough, startExplaining } from '../features/explaining'
import { notSent, putWith, settleExplains } from '../model/explain'
import type { ID, ProjectMeta } from '../model/types'
import { answerOffers, bringWants, readWants, settleWishes, wishesOf } from '../model/wishes'
import { keep } from '../platform/kept'
import type { PaperSent } from './papers'
import type { Request } from './requests'

/** Open one of their builds, as it will look with none of the wiring over it. */
async function openTheirs(copy: ID): Promise<boolean> {
  const st = useStore.getState
  // it may be open already, behind another page
  if (st().project?.id === copy) {
    st().jump({ screen: 'project' })
    return true
  }
  await st().openProject(copy)
  if (st().project?.id !== copy) return false
  keep(`looked:${copy}`, st().project!.shared?.at ?? today())
  st().setLayers({ plain: true })
  return true
}

const sameQuote = (x: PaperSent, o: { paper: ID; no: string }): boolean => x.kind === 'quote' && x.paper_id === o.paper && x.number === o.no
/** The build of theirs that shows what a quote is for. Two electricians may well have given theirs the same number. */
export const buildFor = (x: PaperSent, index: readonly ProjectMeta[]): ProjectMeta | undefined =>
  index.find((m) => m.sharedBy && m.shows?.some((o) => sameQuote(x, o)) && (!x.by_name || m.sharedBy === x.by_name))
/** What they are being quoted for, in 3D, where it is to go. */
export async function seeOffer(copy: ID, x: PaperSent): Promise<void> {
  if (!(await openTheirs(copy))) return
  const { ui, setUi, setLayers, goTo, project } = useStore.getState()
  setUi({ tab: 'model', mode: ui.tab === 'model' && ui.mode === 'walk' ? 'walk' : '3d', round: false, panel: 'none', selection: null, operate: false, tool: 'select' })
  const first = wishesOf(project!).find((w) => w.offer && sameQuote(x, w.offer))
  if (!first) return
  // out of doors, the building beside it stands to its full height with its roof on: there is nothing indoors to look down at
  setLayers(project!.buildings.find((b) => b.id === first.buildingId)?.grounds ? { allLevels: true, roof: true } : { allLevels: false })
  goTo({ t: 'wish', id: first.id })
}
/** What they have said to their quotes goes for what their builds show of them. */
export function answersInStep(list: readonly PaperSent[]): void {
  const { project: p, settle } = useStore.getState()
  if (p?.shared) settle((d) => answerOffers(d, (o) => list.some((x) => sameQuote(x, o) && x.answer === 'no' && (!x.by_name || x.by_name === d.shared!.by.name))))
}

/** Open a build in 3D with something in hand to put where they would like it; or with what they sent before, to look at or to change. `explain`: to go on explaining it step by step. */
export async function propose(copy: ID, o: { was?: Request; change?: boolean; at?: ID; explain?: boolean } = {}): Promise<void> {
  const st = useStore.getState
  if (!(await openTheirs(copy))) return
  const { was } = o
  if (was)
    st().settle((d) => {
      bringWants(d, was.id, readWants(was.wants))
      putWith(d, was.id, was.explain)
    })
  // what is done from here can all be taken back in one go
  if (o.change) useStore.setState({ past: [], future: [], undone: [], coalesceKey: undefined })
  const { ui, setUi, goTo, project } = st()
  setUi({ tab: 'model', mode: ui.tab === 'model' && ui.mode === 'walk' ? 'walk' : '3d', round: false, panel: 'none', selection: null, operate: false, wishFor: was && o.change ? was.id : undefined, ...(was ? { tool: 'select' as const } : inHand()) })
  if (o.explain) return startExplaining({ id: notSent(project!, was?.id)?.id })
  const those = was ? wishesOf(project!).filter((w) => w.ask === was.id) : []
  const first = those.find((w) => w.id === o.at) ?? those[0]
  if (first) goTo({ t: 'wish', id: first.id })
}

/** What they explained, gone through on the build itself from that step on. */
export async function seeSteps(copy: ID, r: Request, i: number): Promise<void> {
  await propose(copy, { was: r })
  const e = useStore.getState().project?.explains?.find((x) => x.sent === r.id)
  if (e) goThrough(e.id, i)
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
    .map((r) => ({ id: r.id, wants: readWants(r.wants), explain: r.explain, gone: r.status === 'declined' || !!r.done_at }))
  settle((d) => {
    settleWishes(d, asks, ui.wishFor)
    settleExplains(d, asks, ui.wishFor)
  })
}
