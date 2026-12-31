// The names of the rooms on the plan, over everything else that is drawn on it, each with a soft edge of the paper behind
// it so that it can be read across a line.

import { memo, useMemo } from 'react'
import { fromSite } from '../geom/geom'
import { floorArea } from '../geom/regions'
import { isLinked } from '../model/site'
import type { Asset, Board, Building, ID, Level, Point, Vec2 } from '../model/types'
import { bandOf, blotsOf, kitBlots, kitOnScreen, onScreen, roomNames, roughWidth, rowsOf, scalesOf, type Blot } from './names'
import { symSize } from './marks'

/** The letters on the screen, in pixels, for a scale of so many pixels to the metre. */
const lettersAt = (k: number) => Math.max(10, Math.min(14, k * 0.22))

const lines = new WeakMap<object, { b: Building; blot: Blot }>()
/** A cable as something to keep clear of. Its corners are the way of the site. */
function wire(c: { pts: Vec2[] }, b: Building): Blot {
  const was = lines.get(c)
  if (was?.b === b) return was.blot
  const blot: Blot = { of: c, pts: c.pts.map((q) => fromSite(b, q)), r: 0.02, cost: 1 }
  lines.set(c, { b, blot })
  return blot
}

interface Props {
  building: Building
  level: Level
  k: number
  points: Point[]
  boards: Board[]
  assets: Asset[]
  cables: { pts: Vec2[] }[]
  letters?: Map<ID, string>
  sides?: Map<ID, number>
  /** Where the names of the equipment go. */
  kit?: Map<ID, number>
  /** An item is being dragged: the names stay where they are until it comes to rest, unless the rooms themselves are changing. */
  still?: boolean
}
const asItWas = (was: Props, now: Props) => (now.still && was.level === now.level && was.k === now.k) || (Object.keys(now) as (keyof Props)[]).every((x) => was[x] === now[x])

export const RoomNames = memo(function RoomNames(props: Props) {
  const { building, level, k, points, boards, assets, cables, letters, sides, kit } = props
  const band = bandOf(k)
  const names = useMemo(() => {
    const k0 = scalesOf(band)[0]
    const sym = symSize(k0)
    const size = lettersAt(k0) / k0
    const here = <T extends { levelId: string }>(all: T[]) => all.filter((x) => x.levelId === level.id)
    const blots = [
      ...blotsOf(building, level, here(points), here(boards), sym, { ...onScreen(band, letters), sides }),
      ...cables.map((c) => wire(c, building)),
      ...kitBlots(here(assets).filter((a) => !isLinked(a)), sym, kitOnScreen(band), kit),
    ]
    return roomNames(level.rooms, (r) => (k0 > 24 ? `${floorArea(level, r).toFixed(1)} m²` : undefined), [{ size, sub: size * 0.8, wide: roughWidth }], blots, band)
  }, [building, level, band, points, boards, assets, cables, letters, sides, kit])
  const size = lettersAt(k) / k
  return (
    <g pointerEvents="none">
      {level.rooms.map((r) => {
        const n = names.get(r.id)
        return (
          n && (
            <g key={r.id} className="plan-room-name">
              {rowsOf(n, size, size * 0.8).map((row, i) => (
                <text key={i} x={n.x} y={row.y} textAnchor="middle" fontSize={row.size} className={row.sub ? 'plan-room-sub' : 'plan-room-label'}>
                  {row.text}
                </text>
              ))}
            </g>
          )
        )
      })}
    </g>
  )
}, asItWas)
