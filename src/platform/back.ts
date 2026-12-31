// The Back of a phone or a browser — the arrow, the button, the swipe from the
// edge — goes back through the pages of the app, and closes whatever is open over
// them first, rather than leaving the app altogether.

import { closeThings, menuUp } from '../features/things'
import { useStore, type UI } from '../model/store'
import type { ID } from '../model/types'
import { useTry } from '../try/state'
import { dialogOpen } from '../ui/kit'

export interface Place {
  project?: ID
  ui: Partial<UI>
}

/** What makes one page different from another. */
export function placeOf(s: { ui: UI; project: { id: ID } | null; own: { id: ID } | null }): Place {
  const u = s.ui
  const project = (s.own ?? s.project)?.id
  if (u.screen === 'jobs') return { project, ui: { screen: 'jobs', jobsAt: u.jobsAt, jobsShow: u.jobsShow, jobsSide: u.jobsSide } }
  // the pages of a lesson are turned in the lesson: Back is out of it
  if (u.screen === 'learning') return { project, ui: { screen: 'learning', lesson: u.lesson } }
  if (u.screen !== 'project' || !project) return { project: u.screen === 'home' ? undefined : project, ui: { screen: u.screen === 'project' ? 'home' : u.screen, libView: u.libView, ...(u.screen === 'library' ? { libKind: u.libKind } : {}), templateId: u.templateId, ...(u.screen === 'tools' ? { calc: u.calc } : {}), ...(u.screen === 'things' ? { thingId: u.thingId } : {}) } }
  const more: Partial<UI> =
    u.tab === 'more'
      ? { moreView: u.moreView, ...(u.moreView === 'prices' ? { pricePage: u.pricePage, paperId: u.paperId } : {}) }
      : u.tab === 'certs'
        ? { certId: u.certId }
        : u.tab === 'circuits'
          ? { labId: u.labId }
          : u.tab === 'test'
            ? { testView: u.testView, guideBoard: u.guideBoard }
            : u.tab === 'model'
              ? { mode: u.mode }
              : u.tab === 'assets'
                ? // from one appliance to the next is not from page to page
                  { pat: u.pat && 'round' }
                : {}
  return { project, ui: { screen: 'project', tab: u.tab, ...more } }
}

export const samePlace = (a: Place, b: Place) => JSON.stringify([a.project, a.ui]) === JSON.stringify([b.project, b.ui])

/** Go to a page as it was: the job it belongs to is opened, or the one that is open put away. */
export async function goToPlace(to: Place): Promise<void> {
  const st = useStore.getState()
  const now = (st.own ?? st.project)?.id
  if (to.project && to.project !== now) {
    if (!st.index.some((m) => m.id === to.project)) return st.setUi({ screen: 'home' })
    await st.openProject(to.project)
  } else if (!to.project && now) await st.closeProject()
  useStore.getState().setUi({ ...to.ui, from: undefined })
}

let started = false

export function startBack(): void {
  // inside another page the arrow is that page's, not the app's
  if (started || window.top !== window.self || !window.history?.pushState) return
  started = true
  /** `as`: whoever made up it was a page of, while the app is being tried out. */
  const places: (Place & { as?: string })[] = []
  let at = 0
  let moving = false
  let waiting: ReturnType<typeof setTimeout> | undefined
  const mark = (n: number) => ({ place: n })

  const look = () => {
    waiting = undefined
    const s = useStore.getState()
    const { on: as, busy } = useTry.getState()
    // while somebody made up is being got ready there is no page
    if (!s.ready || moving || busy) return
    const here = { ...placeOf(s), as }
    if (!places.length) {
      // the app opens on the job it was left on: Back from there is the front page, not out of the app
      if (here.project) places.push({ ui: { screen: 'home' } })
      window.history.replaceState(mark(0), '')
      if (here.project) window.history.pushState(mark(1), '')
      places.push(here)
      at = places.length - 1
      return
    }
    // themselves again: Back goes on from the page that they went in from, and never through those of whoever they were
    if (places[at].as && !as) {
      const from = places.findLastIndex((x) => !x.as)
      const n = from - at
      places[(at = from)] = here
      return window.history.go(n)
    }
    if (samePlace(here, places[at]) && places[at].as === as) return
    // the demo turns the pages itself
    if (document.documentElement.classList.contains('touring')) return void (places[at] = here)
    places.length = at + 1
    places.push(here)
    at++
    window.history.pushState(mark(at), '')
  }
  useStore.subscribe((s, was) => {
    if (s.ui === was.ui && s.project === was.project && s.ready === was.ready) return
    // a job opening passes through its first page on the way to the one that was wanted
    waiting ??= setTimeout(look, 40)
  })
  useTry.subscribe((s, was) => void (s.on !== was.on || s.busy !== was.busy ? (waiting ??= setTimeout(look, 40)) : undefined))
  look()

  window.addEventListener('popstate', (e) => {
    const n = (e.state as { place?: number } | null)?.place
    if (n === undefined || n === at) return
    const st = useStore.getState()
    // something is open over the page: that is what goes, and the page stays
    if (n < at && (dialogOpen() || (st.ui.screen === 'project' && (st.ui.panel !== 'none' || (st.ui.tab === 'model' && menuUp(st.ui)))))) {
      window.history.go(at - n)
      if (dialogOpen()) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      else if (menuUp(st.ui)) closeThings()
      else st.setUi({ panel: 'none' })
      return
    }
    // nobody goes back into the pages of somebody else, nor is one turned while they are being got ready: it stays where it is
    const { on, busy } = useTry.getState()
    if (busy || places[n]?.as !== on) return window.history.go(at - n)
    const to = places[n]
    if (!to) return
    at = n
    moving = true
    void goToPlace(to).finally(() => {
      moving = false
      // it could not be gone to, or not quite: this is where we are now
      places[at] = { ...placeOf(useStore.getState()), as: on }
    })
  })
}
