// The one 3D view of the job that is open. It is slow to put up and quick to put away, so while the plan or another page is
// being looked at it is only taken off the screen, to be put back as it was. It is let go of when the job is closed, when it
// has not been looked at for a while, and when the whole app is put to one side.

import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { Viewer, type ViewerEvents } from './viewer'
import { useWalking } from './walking'

/** How long it is kept while nobody is looking at it, milliseconds. */
const KEPT = 4 * 60_000

let kept: { viewer: Viewer; job: ID } | undefined
let timer: ReturnType<typeof setTimeout> | undefined

/** The 3D there is, to be looked into from the browser’s own tools: only while there is one, or everything in it would be held on to. */
const known = (v?: Viewer) => void ((window as unknown as { __viewer?: Viewer }).__viewer = v)

function letGo() {
  clearTimeout(timer)
  kept?.viewer.dispose()
  kept = undefined
  known()
}
const open = () => useStore.getState().project?.id

/** Put the 3D of a job on the page. `close` takes it off again. Throws where there is no 3D to be had. */
export function openView(job: ID, el: HTMLElement, ev: ViewerEvents): { viewer: Viewer; close: () => void } {
  clearTimeout(timer)
  if (kept && (kept.job !== job || kept.viewer.lost)) letGo()
  // nobody has walked anywhere in this one yet
  if (!kept) useWalking.setState({ pose: null, look: null })
  const mine = (kept ??= { viewer: new Viewer(), job })
  mine.viewer.show(el, ev)
  known(mine.viewer)
  return {
    viewer: mine.viewer,
    close: () => {
      if (kept !== mine) return mine.viewer.dispose()
      mine.viewer.rest()
      if (open() !== job || document.hidden) return letGo()
      clearTimeout(timer)
      timer = setTimeout(letGo, KEPT)
    },
  }
}

useStore.subscribe((s) => {
  if (kept?.viewer.away && s.project?.id !== kept.job) letGo()
})
// a phone that is short of memory closes the page that holds the most of it
document.addEventListener('visibilitychange', () => {
  if (document.hidden && kept?.viewer.away) letGo()
})
