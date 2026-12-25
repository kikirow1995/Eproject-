// Showing somebody round: every room in turn, from where most of it can be seen, with what is in it.

import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useProject, useStore, type Target } from '../model/store'
import { useWalking } from './walking'
import { roomAt, roundOf, whatIsIn } from './where'

export function ShowRound({ onGo, onClose }: { onGo: (t: Target) => void; onClose: () => void }) {
  const p = useProject()
  const stops = useMemo(() => roundOf(p), [p])
  // begin in the room being stood in — or at the front door, where the walk has only just begun
  const [i, setI] = useState(() => {
    const at = useWalking.getState().pose
    const b = at && p.buildings.find((x) => x.id === at.buildingId)
    const r = b && roomAt(b, b.levels.find((l) => l.id === at.levelId), at)
    return Math.max(0, stops.findIndex((s) => s.r.id === r?.id))
  })
  const k = Math.min(i, stops.length - 1)
  const stop = stops[k]
  const what = useMemo(() => (stop ? whatIsIn(p, stop) : []), [p, stop])
  const go = useRef(onGo)
  go.current = onGo
  const id = stop?.r.id
  useEffect(() => {
    if (id) go.current({ t: 'room', id })
  }, [id])
  const turn = (d: number) => {
    // whatever was picked out in the last room is done with
    useStore.getState().select(null)
    setI((k + d + stops.length) % stops.length)
  }
  return (
    <div className="float show-round">
      <button className="icon-btn" disabled={stops.length < 2} onClick={() => turn(-1)} aria-label="Previous room">
        <ChevronLeft size={20} />
      </button>
      <div className={stop ? 'ellipsis' : 'muted'} aria-live="polite">
        {stop ? (
          <>
            <b>{stop.r.name}</b>{' '}
            <span className="muted small">
              {k + 1} of {stops.length} · {stop.l.name}
            </span>
          </>
        ) : (
          'There are no rooms to show yet. Draw some on the plan first.'
        )}
      </div>
      <button className="icon-btn" disabled={stops.length < 2} onClick={() => turn(1)} aria-label="Next room">
        <ChevronRight size={20} />
      </button>
      <button className="icon-btn" onClick={onClose} aria-label="Finish showing round">
        <X size={18} />
      </button>
      {stop && <div className="small muted round-what">{what.length ? what.join(' · ') : 'Nothing electrical in here yet'}</div>}
    </div>
  )
}
