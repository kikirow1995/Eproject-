// Pictures on their way to EProject's AI: photos, floor plans and pages of a PDF, which are as they are for any chat (holding.ts), and
// what there only is here: what somebody has drawn by hand, and the view that is on the screen.

import { whichAccount } from '../account/api'
import { pictureOf } from '../features/camera'
import { useStore } from '../model/store'
import { holdingOf, SIDE } from './holding'
import { drawSketch } from './paper'
import { type Sketch, sketchWords } from './sketch'
import { useAi } from './state'

export { MOST, pageWords, pictureFor, type SentPic, thumbOf } from './holding'

export const holding = holdingOf({ store: useAi, side: 'eproject', keys: { draft: 'ai-draft', sent: 'ai-sent' }, pdf: 'plan', toast: (words) => useStore.getState().toast(words) })
export const { keepDraft, findDraft, clearDraft, say, about, drop, addFiles, handOver, sentLately } = holding

/** What has been drawn by hand, or the same one again after more has been done to it. */
export async function addSketch(s: Sketch, was?: string): Promise<void> {
  const of = whichAccount()
  const pic = drawSketch(s, SIDE.sketch)
  if (was) await drop([was])
  await holding.add(pic, { kind: 'sketch', name: 'Drawn by hand', label: s.floor, read: sketchWords(s).slice(0, 5900), sketch: s }, of)
}

/** The drawing as it is on the screen now. */
export async function addView(): Promise<void> {
  const { ui, toast } = useStore.getState()
  const of = whichAccount()
  const view = ui.mode === '2d' ? (ui.face === 'wall' ? 'wall' : 'plan') : ui.mode
  const pic = await pictureOf(view, SIDE.view, 4000).catch(() => undefined)
  if (!pic) return toast('There is no drawing on the screen to take a picture of.')
  await holding.add(pic, { kind: 'view', name: 'What is on the screen', label: { plan: 'The plan', wall: 'A wall', '3d': 'In 3D', walk: 'On foot' }[view] }, of)
}
