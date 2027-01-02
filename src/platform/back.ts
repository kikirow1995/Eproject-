// The Back of a phone or a browser — the arrow, the button, the swipe from the
// edge — goes back through the pages of the app, and closes whatever is open over
// them first, rather than leaving the app altogether.

import { putSceneAway } from '../features/scene'
import { closeThings, menuUp } from '../features/things'
import { putting } from '../model/atHand'
import { leaveCalm } from '../model/calm'
import { useStore, type UI } from '../model/store'
import type { ID } from '../model/types'
import { useTry } from '../try/state'
import { dialogOpen, overPage } from '../ui/kit'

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

/** What was in the hand, picked or drawn out on the drawing as somebody came to it: that is what they came for, and goes with the page. */
type Came = Partial<Pick<UI, 'tool' | 'selection' | 'diagram' | 'operate'>>

/**
 * What is open over the drawing, in the hand or picked on it goes before the page does, one thing at a time: what puts away the next of it, or
 * nothing where there is only the drawing. Escape goes by this as well as the Back of a phone, which leaves what somebody came for as it is.
 */
export function nextOnDrawing(came?: Came): (() => void) | undefined {
  const { ui, setUi, select } = useStore.getState()
  // with nothing but the view there, that is all there is to come out of
  if (ui.calm) return leaveCalm
  const hand = ui.tool === 'asset' && ui.placeLib && menuUp(ui) ? putting() : undefined
  // what is in hand is put down first, and then the menu that it came out of is put away
  if (hand) return () => hand.putDown(true)
  if (menuUp(ui)) return closeThings
  if (ui.panel !== 'none') return () => setUi({ panel: 'none' })
  if (ui.operate && ui.opAt) return () => setUi({ opAt: undefined })
  if (ui.operate && !came?.operate) return () => setUi({ operate: false })
  if (ui.pickWall) return () => setUi({ pickWall: false })
  if (ui.pickGroup) return () => setUi({ pickGroup: undefined })
  // a cable that has been pointed out half way; what has been picked by whoever is going through a job; and then the job itself
  if (ui.legFrom) return () => setUi({ legFrom: undefined, ...(ui.through ? {} : { tool: 'select' as const, lighting: undefined }) })
  if (ui.through && ui.selection) return () => select(null)
  if (ui.through) return putSceneAway() ?? (() => setUi({ through: undefined, tool: 'select' }))
  if (ui.only) return () => setUi({ only: undefined })
  if (ui.tool !== 'select' && ui.tool !== came?.tool) return () => setUi({ tool: 'select', chainFrom: undefined })
  // on the way round what has been pointed out, each of them is picked in its turn: Back is out of that
  if (ui.selection && !(came && (ui.looking || ui.selection === came.selection))) return () => select(null)
  if (ui.diagram && !came?.diagram) return () => setUi({ diagram: false, highlightCables: [] })
  return undefined
}

/** What goes before the page does: the topmost of what is open over it, and then what there is on the drawing. A dialog hears Escape itself. */
function nextToGo(came: Came): (() => void) | undefined {
  if (dialogOpen()) return () => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  const { screen, tab } = useStore.getState().ui
  return overPage() ?? (screen === 'project' && tab === 'model' ? nextOnDrawing(came) : undefined)
}

let started = false

export function startBack(): void {
  // inside another page the arrow is that page's, not the app's
  if (started || window.top !== window.self || !window.history?.pushState) return
  started = true
  /** `as`: whoever made up it was a page of, while the app is being tried out. */
  const places: (Place & { as?: string; came?: Came })[] = []
  let at = 0
  let moving = false
  /** Until when the browser may still be on its way back to a page that it was stopped from leaving. */
  let stays = 0
  let waiting: ReturnType<typeof setTimeout> | undefined
  const mark = (n: number) => ({ place: n })

  const look = () => {
    waiting = undefined
    const s = useStore.getState()
    const { on: as, busy } = useTry.getState()
    // while somebody made up is being got ready there is no page
    if (!s.ready || moving || busy) return
    if (performance.now() < stays) return void (waiting = setTimeout(look, 40))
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
    // from scene to scene of a job, and from room to room, the view that each is looked at in is no page of its own
    const drawing = (x: Place) => x.ui.screen === 'project' && x.ui.tab === 'model'
    if ((s.ui.through || s.ui.calm) && drawing(here) && drawing(places[at]) && here.project === places[at].project && places[at].as === as) return void (places[at] = { ...here, came: places[at].came })
    places.length = at + 1
    places.push({ ...here, came: { tool: s.ui.tool, selection: s.ui.selection, diagram: s.ui.diagram, operate: s.ui.operate } })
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
    stays = 0
    if (n === undefined || n === at) return
    // something is open over the page: that is what goes, and the page stays
    const goes = n < at ? nextToGo(places[at].came ?? {}) : undefined
    if (goes) {
      const { as } = places[at]
      goes()
      const here = { ...placeOf(useStore.getState()), as }
      if (!samePlace(here, places[at])) {
        // that was all there was of it, and another page has come up. Where it is the one before, this was going back to it, and otherwise it has taken its place: never a new one after it, which Back would come round to again and again
        if (at && places[at - 1].as === as && samePlace(here, places[at - 1])) at--
        else places[at] = here
      }
      if (n === at) return
      stays = performance.now() + 1000
      return window.history.go(at - n)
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
