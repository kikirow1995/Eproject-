// "Put it in": something out of the library is taken up, and the drawing of the job that is open comes up with it in hand. It goes in with
// the next tap there, just as it does when it is chosen on the drawing. With no job open, the page that it is on asks which one it is for.

import { create } from 'zustand'
import { getPutting } from '../model/atHand'
import { isThere, partsOf, usedFor, type Finish, type FinishOn } from '../model/finishing'
import { libOf } from '../model/library'
import { madeBy } from '../model/made'
import { takePart } from '../model/putup'
import { readOnly, STOPPED, useStore, type UI } from '../model/store'
import type { ID, Project } from '../model/types'
import { dress } from './dress'
import { useMenu } from './things'

/** What a job is still to be chosen for. */
export const useWhichJob = create<{ for?: ID }>(() => ({}))

const LATELY = 24

/** Where a finish would go first: on what is selected, if it is meant for that, or else on whatever is in sight that it is meant for most. */
function placeFor(p: Project, ui: UI, t: Finish): FinishOn | undefined {
  const b = p.buildings.find((x) => x.id === ui.buildingId && !x.grounds) ?? p.buildings.find((x) => !x.grounds)
  const l = b?.levels.find((x) => x.id === ui.levelId) ?? b?.levels[0]
  const inRoom = (id: ID) => partsOf(p, id).map((part): FinishOn => ({ t: 'room', id, part }))
  const sel = ui.selection && 'id' in ui.selection ? ui.selection : undefined
  const picked: FinishOn[] = !sel
    ? []
    : sel.t === 'room'
      ? inRoom(sel.id)
      : sel.t === 'roof'
        ? [{ t: 'roof', id: sel.id, part: sel.part ?? 0 }]
        : sel.t === 'wall' || sel.t === 'ground' || sel.t === 'road'
          ? [{ t: sel.t, id: sel.id }]
          : []
  const about: FinishOn[] = [
    ...(l?.rooms ?? []).flatMap((r) => inRoom(r.id)),
    ...(b ? [{ t: 'building' as const, id: b.id }, { t: 'roof' as const, id: b.id, part: 0 }] : []),
    ...(p.ground ?? []).map((g) => ({ t: 'ground' as const, id: g.id })),
    ...(p.roads ?? []).map((r) => ({ t: 'road' as const, id: r.id })),
  ]
  for (const list of [picked, about])
    for (const use of t.spec.use) {
      const on = list.find((x) => isThere(p, x) && usedFor(p, x) === use)
      if (on) return on
    }
  return undefined
}

/** Take one up to be put in the job that is open. `from`: for a job that has only just been opened for it, the way back to the page that it was chosen on. `tints`: the colours that it is to be had in. */
export function putItIn(id: ID, from?: UI['from'], tints?: string[]): void {
  // a job that is being looked at as its client will see it is not to be drawn on
  if (useStore.getState().own) void useStore.getState().viewAsClient(false)
  const st = useStore.getState()
  const { project: p, ui, jump, setUi, setSettings, toast } = st
  const t = madeBy(id) ?? libOf(p ?? undefined, id)
  if (!t) return toast('That is not in the library any more.')
  if (st.locked) return toast(STOPPED)
  if (!p || readOnly(st)) {
    // which job it is for is asked on the page of the thing itself
    setUi({ screen: 'things', thingId: id })
    return useWhichJob.setState({ for: id })
  }
  jump({ screen: 'project', tab: 'model', panel: 'none', round: false, operate: false, diagram: false, tool: 'select', ...(ui.mode === '2d' ? { face: 'plan' } : {}), ...(from ? { from } : {}) })
  if (t.spec.t === 'model')
    return void getPutting().then(
      (m) => {
        // the menu is one line that says what is in hand, and the drawing has all the rest
        useMenu.setState({ folded: true, room: undefined })
        m.choose(id, tints)
        setUi({ panel: 'things' })
      },
      () => toast('The furniture has not come yet. Check your signal, then try again.'),
    )
  if (t.spec.t === 'part') return void takePart(id)
  const on = placeFor(p, ui, t as Finish)
  if (!on) return toast(`There is nothing on this build yet for ${t.name} to go on. Draw it first.`)
  setSettings((s) => void (s.recentThings = [id, ...(s.recentThings ?? []).filter((x) => x !== id)].slice(0, LATELY)))
  dress(on)
  toast('It is the first of those under Used lately. To have it somewhere else, tap that first.', 6000)
}
