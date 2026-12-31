// A ring round what is being looked at, on the way round everything that the app has pointed out, or the outline of it where that
// is a whole room: there for as long as that one is, and gone with it. Nothing of the kind is on the plan at any other time.

import { useMemo } from 'react'
import { spotOf } from '../features/answer'
import '../features/round.css'
import { useProject, useStore } from '../model/store'
import type { Building, ID } from '../model/types'
import { hasSpot } from '../three/where'
import { standsAt } from './Fabric'

export function LookRing({ building, levelId, k }: { building: Building; levelId: ID; /** How many dots a metre is: the ring is as big at any size of drawing. */ k: number }) {
  const p = useProject()
  const at = useStore((s) => s.ui.looking?.at)
  const spots = useMemo(() => (at ?? []).flatMap((t) => (hasSpot(t) ? (spotOf(p, t) ?? []) : [])).filter((q) => q.buildingId === building.id && q.levelId === levelId), [p, at, building.id, levelId])
  const rooms = building.levels.find((l) => l.id === levelId)?.rooms.filter((r) => at?.some((t) => !hasSpot(t) && t.t === 'room' && t.id === r.id)) ?? []
  if (!spots.length && !rooms.length) return null
  return (
    <g transform={standsAt(building)} pointerEvents="none">
      {rooms.map((r) => (
        <polygon key={r.id} className="look-room" points={r.poly.map((q) => `${q.x},${q.y}`).join(' ')} strokeWidth={3.5 / k} />
      ))}
      {spots.map((q) => (
        <g key={`${q.x} ${q.y}`} transform={`translate(${q.x} ${q.y}) scale(${1 / k})`}>
          <g className="look-ring">
            <circle r={24} />
            <circle r={24} />
          </g>
        </g>
      ))}
    </g>
  )
}
