// Making more of what is there: another room, floor or building the same, and
// more of an item along its wall.

import { Copy, Plus } from 'lucide-react'
import { useState } from 'react'
import { kindName } from '../model/catalog'
import { copyBuilding, type CopyWiring } from '../model/copying'
import { repeatPlaces, repeatPoint, type Way } from '../model/repeat'
import { useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { Field, Seg, Select, Toggle } from '../ui/kit'
import { Size } from '../ui/size'
import { takeUp } from './Dock'
import { Stepper } from './StairShapes'

export type FloorCopy = CopyWiring | 'walls'

/** Make another of a building and go to it. Where it stands is a guess, so moving it is one press away. */
export function anotherBuilding(id: ID, { mirror, wiring }: { mirror: boolean; wiring: FloorCopy }) {
  const { mutate, setUi, toastUndo } = useStore.getState()
  if (wiring === 'walls') return
  let nid: ID | undefined
  mutate((d) => {
    nid = copyBuilding(d, id, { mirror, wiring })
  })
  const made = useStore.getState().project?.buildings.find((x) => x.id === nid)
  if (!made) return
  setUi({ buildingId: made.id, levelId: made.levels[0].id, selection: null, panel: 'none' })
  toastUndo(`${made.name} added beside it`, { label: 'Move it', run: () => takeUp('site') })
}

/** What each has to choose from, in words, the usual one first. */
const COPIES: Record<'room' | 'floor' | 'building', { label: string; add: string; ways: [FloorCopy, string, string][] }> = {
  room: {
    label: 'What to copy',
    add: 'Add the room beside it',
    ways: [
      ['same', 'With its electrics, on the same circuits', 'Everything in it is copied and joined to the circuits that are there. Cookers, showers and the like get their own.'],
      ['new', 'With its electrics, on new circuits', 'Everything in it is copied, with circuits of its own at the board.'],
      ['none', 'The room, without electrics', 'The room, its doors and its windows are copied. Sockets, lights and boards are not.'],
    ],
  },
  floor: {
    label: 'Copy to a new floor on top',
    add: 'Add the floor',
    ways: [
      ['walls', 'Just the walls and windows', 'The same walls and windows. Doors, room names and electrics are left out.'],
      ['none', 'The rooms, without electrics', 'Rooms, doors and windows are copied. Sockets, lights and boards are not.'],
      ['same', 'With its electrics, on the same circuits', 'Everything on it is copied and joined to the circuits that are there. Cookers, showers and the like get their own.'],
      ['new', 'With its electrics, on new circuits', 'Everything on it is copied, with circuits of its own at the board — for a flat, or a floor wired by itself.'],
    ],
  },
  building: {
    label: 'What to copy',
    add: 'Add the building beside it',
    ways: [
      ['new', 'With its electrics', 'Every floor, the roof and everything in it is copied, with boards and circuits of its own.'],
      ['none', 'The building, without electrics', 'Every floor, the roof, the doors and the windows are copied. Sockets, lights and boards are not.'],
    ],
  },
}

export function CopyCard({ what, onCopy }: { what: 'room' | 'floor' | 'building'; onCopy: (o: { mirror: boolean; wiring: FloorCopy }) => void }) {
  const { label, add, ways } = COPIES[what]
  const [mirror, setMirror] = useState(false)
  const [wiring, setWiring] = useState<FloorCopy>(ways[0][0])
  return (
    <div className="card tight col gap8">
      <Select label={label} value={wiring} onChange={(x) => setWiring(x as FloorCopy)} hint={ways.find(([w]) => w === wiring)?.[2]} options={ways.map(([value, name]) => ({ value, label: name }))} />
      {wiring !== 'walls' && <Toggle label={what === 'building' ? 'The other way round and joined on, like a pair of semis' : 'The other way round, like a mirror'} checked={mirror} onChange={setMirror} />}
      <button className="btn primary" onClick={() => onCopy({ mirror, wiring })}>
        <Copy size={16} /> {add}
      </button>
    </div>
  )
}

export function RepeatCard({ id, onDone }: { id: ID; onDone: () => void }) {
  const p = useProject()
  const { mutate, ui, toastUndo } = useStore.getState()
  const [gap, setGap] = useState(1)
  const [way, setWay] = useState<Way>('both')
  const [want, setWant] = useState<number>()
  const pt = p.points.find((x) => x.id === id)
  if (!pt) return null
  const room = repeatPlaces(p, pt, gap, way).length
  const n = Math.min(want ?? room, room)
  const name = kindName(pt.kind).toLowerCase()
  return (
    <div className="card tight col gap8">
      <Size label="Space between them" value={gap} min={0.05} onChange={(x) => setGap(x)} />
      <Field label="Which way, facing the wall">
        <Seg
          value={way}
          onChange={setWay}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'both', label: 'Both' },
            { value: 'right', label: 'Right' },
          ]}
        />
      </Field>
      {room > 0 ? (
        <>
          <Stepper label={`How many (${room} will fit)`} value={n} min={1} max={room} onChange={setWant} />
          <button
            className="btn primary"
            onClick={() => {
              let made = 0
              mutate((d) => {
                made = repeatPoint(d, id, gap, way, n, ui.autoWire)
              })
              toastUndo(`${made} ${name}${made === 1 ? '' : 's'} added along the wall`)
              onDone()
            }}
          >
            <Plus size={16} /> Add {n} more
          </button>
        </>
      ) : (
        <div className="small muted">No more fit along this wall at that spacing.</div>
      )}
    </div>
  )
}
