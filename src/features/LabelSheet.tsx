import { useState } from 'react'
import { AREA_NAMES, ROOM_TYPE, ROOM_TYPES } from '../model/catalog'
import { findRoom, syncLevelSpaces, uniqueRoomName } from '../model/ops'
import { keepOpenings } from '../model/openings'
import { useProject, useStore } from '../model/store'
import type { ID, RoomType } from '../model/types'
import { Modal } from '../ui/kit'

/** Shortest sensible name for each type, used for the quick picks. */
const QUICK: Partial<Record<RoomType, string>> = {
  living: 'Living room',
  dining: 'Dining room',
  wc: 'WC',
  plant: 'Plant room',
  commercial: 'Shop floor',
  outdoor: 'Garden',
  other: '',
}

/**
 * Name a space. One tap on a common name is enough; anything else can be typed.
 * The first pick also sets what kind of space it is, which drives its colour.
 */
export function LabelSheet(props: { roomId: ID }) {
  const p = useProject()
  const { mutate, setUi } = useStore.getState()
  const found = findRoom(p, props.roomId)
  const [name, setName] = useState(found && found.r.named ? found.r.name : '')
  const close = () => setUi({ labelRoom: undefined })
  if (!found) return null
  const { r, l, b } = found
  const area = r.source === 'zone'
  const picks: [string, RoomType][] = area ? AREA_NAMES : ROOM_TYPES.filter((t) => t.id !== 'other').map((t) => [QUICK[t.id] ?? t.label, t.id])

  const apply = (next: string, type?: RoomType) => {
    const clean = next.trim()
    mutate((d) => {
      const f = findRoom(d, props.roomId)
      if (!f) return
      if (clean) {
        f.r.name = uniqueRoomName(f.l, clean, f.r.id)
        f.r.named = true
      }
      if (type && type !== f.r.type) {
        f.r.type = type
        // an outdoor area has no walls of its own, so the level's walls may change
        if (!f.r.source) {
          keepOpenings(f.l, () => {
            f.r.open = ROOM_TYPE[type]?.open || undefined
            syncLevelSpaces(d, f.b.id, f.l.id)
          })
        }
      }
    })
    close()
  }

  return (
    <Modal
      title={area ? 'Name this area' : 'Name this space'}
      onClose={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => apply(name)} disabled={!name.trim()}>
            Save name
          </button>
        </>
      }
    >
      <div className="col gap12">
        <input
          className="input"
          autoFocus
          value={name}
          placeholder={area ? 'Type a name, e.g. Front desk, Bay 3, Desks 1 to 6' : 'Type a name, e.g. Bedroom 2, Comms room, Unit 4'}
          aria-label={area ? 'Area name' : 'Space name'}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && name.trim()) apply(name)
          }}
        />
        <div>
          <div className="section-title">Or choose one</div>
          <div className="label-picks">
            {picks.map(([say, type]) => (
              <button key={say} className={`label-pick ${r.named && (area ? r.name === say : r.type === type) ? 'on' : ''}`} onClick={() => apply(say, type)}>
                {!area && <span className="swatch" style={{ background: ROOM_TYPE[type].color }} />}
                {say}
              </button>
            ))}
          </div>
        </div>
        <div className="tiny faint">
          {b.name} · {l.name}. A name already in use on this storey gets a number added, so {area ? 'a second lot of desks is Desks 2' : 'two bedrooms become Bedroom and Bedroom 2'}.
        </div>
      </div>
    </Modal>
  )
}
