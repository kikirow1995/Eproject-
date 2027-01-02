// The menu of furniture and equipment: opening it, and putting it away. The tools come with the first page, and this with them; what is
// in the menu is fetched the first time that it is opened (ThingsPanel.tsx).

import { create } from 'zustand'
import { getPutting, putting } from '../model/atHand'
import { fabricOf, type Built } from '../model/fabric'
import { useStore, type UI } from '../model/store'
import type { ID } from '../model/types'

/**
 * How the menu was left. `room`: the one that it was opened for. `folded`: down to the one line that says what is in hand, so that the
 * drawing has the rest. `typed`: what is being looked for. `top`: how far down it had been pushed. `was`: and before there was a word to
 * look for, for once that is gone again.
 */
export const useMenu = create<{ room?: ID; folded: boolean; typed: string; top: number; was?: number }>(() => ({ folded: false, typed: '', top: 0 }))

/** How far down it goes as what is looked for changes: what is found is seen from the top, and with no word left it is where it was before the first letter. */
export function placeFor(found: string): number {
  const { top, was } = useMenu.getState()
  useMenu.setState({ was: found ? (was ?? top) : undefined })
  return found ? 0 : (was ?? top)
}

/** Whether it is up: it has been opened, or something out of it is in hand, and it is there that that is said. */
export const menuUp = (ui: UI): boolean => ui.panel === 'things' || (ui.tool === 'asset' && !!ui.placeLib && ui.panel === 'none' && !fabricOf({ lib: ui.placeLib }))

/** What part of the building is in hand, for which there is a bar of its own along the foot of the drawing: a pillar, a beam, a section of a wall, an open ceiling or an arch. */
export const builtInHand = (ui: UI): Built | 'arch' | undefined => (ui.tool === 'door' && ui.placeArch ? 'arch' : ui.tool === 'asset' && ui.panel !== 'things' ? fabricOf({ lib: ui.placeLib })?.built : undefined)
/** What to do with that. */
export const BUILT_HINT: Record<Built | 'arch', string> = {
  pillar: 'Tap where it goes. It reaches up to whatever is over it, and can be any size',
  beam: 'Tap where it goes across. It fits itself from wall to wall',
  section: 'Tap the wall where it goes. In 3D or on the wall itself it goes at the height you tap',
  open: 'Tap in the room, where the ceiling is to be open to the joists',
  arch: 'Tap a wall for a way through, or tap a door or a window to arch the top of it',
}
/** Take one of those up, to go in with the next tap. */
export function takeBuilt(id: ID): void {
  const m = putting()
  const { setUi } = useStore.getState()
  if (m) m.choose(id)
  else {
    setUi({ tool: 'asset', placeLib: id, placeTints: undefined, selection: null, chainFrom: undefined })
    void getPutting().catch(() => useStore.getState().toast('That has not come yet. Check your signal, then try again.'))
  }
  setUi({ panel: 'none', placePart: undefined, placeArch: undefined, openingLike: undefined, pickWall: false })
  useStore.setState({ said: undefined })
}

/** Open it with nothing in hand yet. `room`: what goes in one of those is shown first. */
export function openThings(room?: ID): void {
  const { ui, setUi } = useStore.getState()
  const sel = ui.selection
  useMenu.setState({ room: room ?? (sel?.t === 'room' ? sel.id : undefined), folded: false, typed: '', top: 0, was: undefined })
  void getPutting().catch(() => {})
  setUi({ panel: 'things', tool: 'select', placeLib: undefined, placeTints: undefined, selection: null, chainFrom: undefined, pickWall: false, pickGroup: undefined, operate: false, opAt: undefined, diagram: false })
  // what was said about the last thing done goes: its Undo is not to be under a finger that has begun on the next
  useStore.setState({ said: undefined })
}

/** Put it away, with whatever is in hand. */
export function closeThings(): void {
  const m = putting()
  if (m) return m.putDown()
  const { ui, setUi } = useStore.getState()
  setUi({ ...(ui.placeLib && ui.tool === 'asset' ? { tool: 'select' as const } : {}), placeLib: undefined, placeTints: undefined, panel: 'none' })
}

/** Take up more of one that is there already, in the colours that it has: each tap puts in another. */
export function moreLike(id: ID): void {
  const st = useStore.getState()
  const a = st.project?.assets.find((x) => x.id === id)
  if (!a?.lib) return
  useMenu.setState({ folded: true })
  void getPutting().then(
    (m) => {
      if (!m.thingBy(a.lib)) return void st.toast('That one is not in the library any more. Use Same again to put another beside it.')
      m.choose(a.lib!, a.tints)
      const { ui, setUi } = useStore.getState()
      const f = fabricOf(a)
      // a part of the building is as big as that one is, but for what is fitted to where it goes
      const looks = f && { d: a.d, ...(f.built !== 'beam' && { w: a.w }), ...(f.built !== 'pillar' && { ht: a.ht }), ...(a.faced && { faced: a.faced }), ...(a.frame && { frame: a.frame }) }
      setUi({ placeTurn: a.angle, panel: f ? 'none' : 'things', ...(looks && { placeLooks: { ...ui.placeLooks, [a.lib!]: looks } }) })
    },
    () => st.toast('The furniture has not come yet. Check your signal, then try again.'),
  )
}
