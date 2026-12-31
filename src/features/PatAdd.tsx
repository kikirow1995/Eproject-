// Something that is found on the way round with the tester and is not on the drawing: a kettle that somebody has brought in. It is chosen
// by its picture or typed in, goes in the room that it is in with a number, and is there to be tested.

import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { putInRoom } from '../model/assets'
import { putIn } from '../model/furnish'
import { thingsIn } from '../model/library'
import { useMine } from '../model/made'
import { forRoom } from '../model/roomthings'
import { isHome } from '../model/roomuse'
import { oneMore } from '../model/setdown'
import { addAssetOfType } from '../model/site'
import type { Model } from '../model/space'
import { useProject, useStore } from '../model/store'
import { findThings } from '../model/thingsearch'
import type { ID } from '../model/types'
import { FindBox, Some } from '../ui/Arrange'
import { Modal, Select } from '../ui/kit'
import { ThingPicture } from './ThingBits'
import { useShelf } from './useShelf'

/** What is most often found that nobody had put down, for wherever it is. */
const OFTEN = ['extension-4', 'fan-heater', 'fan-desk', 'kettle', 'laptop', 'monitor', 'computer-small', 'printer-small', 'desk-lamp', 'microwave', 'toaster-2', 'heater-oil', 'vacuum-upright', 'desk-phone', 'radio', 'tv-43', 'hair-dryer', 'iron', 'tool-battery-charger']

export default function PatAdd({ roomId, onClose }: { roomId?: ID; onClose: () => void }) {
  const p = useProject()
  const shelf = useShelf()
  const mine = useMine()
  const { mutate, setUi, toast } = useStore.getState()
  const rooms = useMemo(() => p.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms.filter((r) => r.poly.length > 2).map((r) => ({ b, l, r })))), [p.buildings])
  const [to, setTo] = useState(roomId ?? rooms[0]?.r.id ?? '')
  const [q, setQ] = useState('')
  const at = rooms.find((x) => x.r.id === to) ?? rooms[0]
  const typed = q.trim()
  const list = useMemo(() => {
    const all = [...new Map([...shelf.values(), ...thingsIn(mine), ...(p.lib ?? [])].map((t) => [t.id, t])).values()].filter((t): t is Model => t.spec.t === 'model' && !!t.spec.elec)
    if (typed) return findThings(all, typed)
    const usual = at ? forRoom(at.r.type, isHome(p, at.b)) : []
    return [...new Set([...usual, ...OFTEN])].flatMap((id) => all.find((t) => t.id === id) ?? [])
  }, [shelf, mine, p, typed, at])

  const put = (t?: Model) => {
    if (!at) return
    const { b, l, r } = at
    let id: ID | undefined
    // where it goes is worked out on the job as it is, and it is put in there in one change
    const one = t && oneMore(p, at, t)
    mutate((d) => {
      if (one) id = putIn(d, [one], thingsIn(mine))[0]
      else {
        id = addAssetOfType(d, { buildingId: b.id, levelId: l.id, x: 0, y: 0, h: 0, angle: 0 }, 'appliance', { name: typed }).id
        putInRoom(d, id, l.id, r.id)
      }
    })
    onClose()
    if (id) setUi({ pat: id })
    else toast('That did not go in. Try again.')
  }
  return (
    <Modal title="Add an appliance" className="pat-add" onClose={onClose}>
      <div className="col gap12">
        {rooms.length ? (
          <>
            <Select label="Where it is" value={at.r.id} onChange={setTo} options={rooms.map(({ b, l, r }) => ({ value: r.id, label: [r.name || 'Room', l.name, p.buildings.filter((x) => !x.grounds).length > 1 && b.name].filter(Boolean).join(' · ') }))} />
            <FindBox value={q} onChange={setQ} placeholder="What it is: kettle, fan, drill" label="Find an appliance to add" autoFocus={window.matchMedia('(pointer: fine)').matches} />
            {!shelf.size && <div className="muted small">Fetching the appliances. You can type the name of one meanwhile.</div>}
            <div className="pat-rows">
              <Some rows={list} every={`${typed}:${to}`} first={24}>
                {(some) =>
                  some.map((t) => (
                    <button key={t.id} className="pat-row" onClick={() => put(t)}>
                      <ThingPicture t={t} size={40} />
                      <span className="grow two-lines small bold">{t.name}</span>
                      <Plus size={16} />
                    </button>
                  ))
                }
              </Some>
              {typed && (
                <button className="pat-row" onClick={() => put()}>
                  <span className="grow two-lines small">
                    Something else, called <b>{typed}</b>
                  </span>
                  <Plus size={16} />
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="muted small">Draw a room for it to be in first.</div>
        )}
      </div>
    </Modal>
  )
}
