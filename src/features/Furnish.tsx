// "Furnish this room" and "Furnish it all": what is usual in each room goes in with one press, and comes out again with one Undo. Where each
// thing stands is worked out from the walls, the doors and what is there already (model/furnish.ts), which is fetched for it.

import { Sofa } from 'lucide-react'
import { create } from 'zustand'
import { findRoom } from '../model/ops'
import { canFurnish } from '../model/roomuse'
import { readOnly, useProject, useStore } from '../model/store'
import type { ID } from '../model/types'

/** What is being furnished: a room, a storey, or every room of a building. */
interface Furnished {
  buildingId: ID
  levelId?: ID
  roomId?: ID
}
/** What it is at, for whoever pressed. One is done at a time. */
const useGoing = create<{ say?: string }>(() => ({}))
const say = (words?: string) => useGoing.setState({ say: words })
/** Long enough for what is said to be on the screen before the next room is begun on. */
const breath = () => new Promise<void>((done) => setTimeout(done, 16))

async function furnish(at: Furnished): Promise<void> {
  if (useGoing.getState().say || readOnly(useStore.getState())) return
  const { toast } = useStore.getState()
  say('Fetching the furniture…')
  try {
    const [f, { loadShelf, shelfNow }] = await Promise.all([import('../model/furnish'), import('../model/library')])
    await loadShelf()
    if (!shelfNow().size) throw new Error('nothing has come')
    // what is changed on the job meanwhile is seen to by beginning again, and the last time there is no pause for anything to be
    for (let go = 0; ; go++) {
      const p = useStore.getState().project
      const b = p?.buildings.find((x) => x.id === at.buildingId)
      if (!p || !b) return
      const one = at.roomId ? findRoom(p, at.roomId) : undefined
      const rooms = one ? [one] : at.roomId ? [] : f.roomsOf(b, at.levelId)
      const plan = f.furnishingBy(p, rooms)
      let x = plan.next()
      while (!x.done) {
        if (go < 2) {
          say(`Furnishing ${x.value} of ${rooms.length}…`)
          await breath()
        }
        x = plan.next()
      }
      const st = useStore.getState()
      if (st.project !== p && go < 2) continue
      const { planned, left } = x.value
      const short = f.leftWords(left, !!at.roomId)
      if (!planned.length) return toast(short || (at.roomId ? 'What is usual in here is here already.' : 'What is usual is in every room already.'))
      st.mutate((d) => void f.putIn(d, planned))
      if (!st.ui.layers.furniture) st.setLayers({ furniture: true })
      return st.toastUndo(`${f.furnishedWords(planned)} put in.${short ? ` ${short}` : ''}`)
    }
  } catch {
    toast('The furniture has not come yet. Check your signal, then try again.')
  } finally {
    say()
  }
}

/** The press for it, or nothing where nothing is usual: in a corridor, say. */
export function Furnish({ at, label, hint }: { at: Furnished; label?: string; hint?: string }) {
  const p = useProject()
  const going = useGoing((s) => s.say)
  const b = p.buildings.find((x) => x.id === at.buildingId)
  const rooms = b?.levels.filter((l) => !at.levelId || l.id === at.levelId).flatMap((l) => l.rooms.filter((r) => !at.roomId || r.id === at.roomId)) ?? []
  if (!b || !rooms.some((r) => canFurnish(p, b, r))) return null
  return (
    <button className="btn" onClick={() => void furnish(at)} disabled={!!going} title={hint}>
      <Sofa size={16} /> {going ?? label ?? (at.roomId ? 'Furnish this room' : 'Furnish it all')}
    </button>
  )
}
/** The same for a room, by itself. */
export function FurnishRoom({ id }: { id: ID }) {
  const f = findRoom(useProject(), id)
  return f ? <Furnish at={{ buildingId: f.b.id, levelId: f.l.id, roomId: id }} hint="What is usual in a room like this, where it would stand. All of it can be moved, changed or taken out" /> : null
}
