// Making more of what is there: another room or floor the same, and more of an
// item along its wall.

import { Copy, Plus } from 'lucide-react'
import { useState } from 'react'
import { kindName } from '../model/catalog'
import type { CopyWiring } from '../model/copying'
import { repeatPlaces, repeatPoint, type Way } from '../model/repeat'
import { useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { Field, Seg, Select, Toggle } from '../ui/kit'
import { Size } from '../ui/size'
import { Stepper } from './StairShapes'

export type FloorCopy = CopyWiring | 'walls'

export function CopyCard(props: { what: 'room' | 'floor'; onCopy: (o: { mirror: boolean; wiring: FloorCopy }) => void }) {
  const [mirror, setMirror] = useState(false)
  const [wiring, setWiring] = useState<FloorCopy>(props.what === 'floor' ? 'walls' : 'same')
  const says: Record<FloorCopy, string> = {
    walls: 'The same walls and windows. Doors, room names and electrics are left out.',
    same: 'Everything in it is copied and joined to the circuits that are there. Cookers, showers and the like get their own.',
    new: 'Everything in it is copied, with circuits of its own at the board — for a flat, or a floor wired by itself.',
    none: 'Rooms, doors and windows are copied. Sockets, lights and boards are not.',
  }
  return (
    <div className="card tight col gap8">
      <Select
        label={props.what === 'floor' ? 'Copy to a new floor on top' : 'What to copy'}
        value={wiring}
        onChange={(x) => setWiring(x as FloorCopy)}
        hint={says[wiring]}
        options={[
          ...(props.what === 'floor' ? [{ value: 'walls', label: 'Just the walls and windows' }] : []),
          { value: 'none', label: `The ${props.what === 'floor' ? 'rooms' : 'room'}, without electrics` },
          { value: 'same', label: 'With its electrics, on the same circuits' },
          { value: 'new', label: 'With its electrics, on new circuits' },
        ]}
      />
      {wiring !== 'walls' && <Toggle label="The other way round, like a mirror" checked={mirror} onChange={setMirror} />}
      <button className="btn primary" onClick={() => props.onCopy({ mirror, wiring })}>
        <Copy size={16} /> {props.what === 'floor' ? 'Add the floor' : 'Add the room beside it'}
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
