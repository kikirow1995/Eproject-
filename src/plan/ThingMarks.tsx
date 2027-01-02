// What goes with putting furniture in and turning it round, over the plan and over the building in 3D alike: where the one in hand would
// stand if the mouse were clicked now, which was the last to go in, and beside the one that is picked a button to turn it by.

import { RotateCw } from 'lucide-react'
import type { CSSProperties } from 'react'
import { bbox, toSite, v } from '../geom/geom'
import { usePutting, type Putting } from '../model/atHand'
import { fabricOf } from '../model/fabric'
import { ASSET_TYPE, isLinked } from '../model/site'
import { footprint } from '../model/stand'
import { readOnly, useStore } from '../model/store'
import type { Asset, ID, Vec2 } from '../model/types'
import { Follow } from './Follow'
import type { Ink } from './ink'
import type { Tools } from './tools'

type Standing = Pick<Asset, 'buildingId' | 'levelId' | 'x' | 'y' | 'h' | 'angle' | 'w' | 'd' | 'ht'>

/** Where the corners of a thing are on the site, its back left first, and how high over that its foot and its top are. */
function cornersOf(t: Tools, a: Standing) {
  const b = t.p.buildings.find((x) => x.id === a.buildingId)
  const l = b?.levels.find((x) => x.id === a.levelId)
  return b && l && { pts: footprint(a).map((q) => toSite(b, q)), lo: l.elevation + a.h, hi: l.elevation + a.h + a.ht }
}

/** The ground that a thing takes up, with its front drawn heavier; and in 3D all of it, as a box. */
function Stands({ t, ink, a, last }: { t: Tools; ink: Ink; a: Standing; last?: boolean }) {
  const at = cornersOf(t, a)
  if (!at) return null
  const { pts, lo, hi } = at
  const front = [pts[3], pts[2]]
  return (
    <g pointerEvents="none" className={`thing-to${last ? ' last' : ''}`}>
      <path d={ink.path(pts, true, lo)} />
      {!ink.flat && (
        <>
          <path d={ink.path([...front, front[1], front[0]], true, [lo, lo, hi, hi])} />
          <path d={ink.path(pts, true, hi)} className="edge" />
          {pts.slice(0, 2).map((q, i) => (
            <path key={i} d={ink.path([q, q], false, [lo, hi])} className="edge" />
          ))}
        </>
      )}
      {!last && <path d={ink.path(front, false, lo)} className="front" />}
    </g>
  )
}

function InHand({ t, ink, m }: { t: Tools; ink: Ink; m: Putting }) {
  const put = m.lastPut(t.p, m.useJustPut())
  const built = fabricOf({ lib: t.ui.placeLib })
  const out = ink.flat && !t.level.attic && !t.building.grounds && (built?.built === 'pillar' || built?.built === 'beam') ? m.overhangs(t.building, t.level) : []
  return (
    <>
      {out.map(({ level, area }) =>
        area.map(([ring, ...holes], i) => {
          const box = bbox(ring)
          const at = toSite(t.building, v((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2))
          return (
            <g key={`${level.id}:${i}`}>
              <path d={[ring, ...holes].map((x) => ink.path(x.map((q) => toSite(t.building, q)), true, 0)).join('')} className="plan-overhang" fillRule="evenodd" />
              <text x={at.x} y={at.y} className="plan-overhang-said" fontSize={ink.px(11)}>
                {level.name} over
              </text>
            </g>
          )
        }),
      )}
      {put && (!ink.flat || put.levelId === t.level.id) && <Stands t={t} ink={ink} a={put} last />}
      <Follow mouse={t.mouse}>
        {(under) => {
          const spot = under && t.libSpot(m, under, t.mouse)
          const to = spot && m.wouldLand(spot)
          return to && <Stands t={t} ink={ink} a={{ ...to, buildingId: spot.buildingId, levelId: spot.levelId, w: to.body.w, d: to.body.d, ht: to.body.ht }} />
        }}
      </Follow>
    </>
  )
}

/** The thing out of the library that is in hand. */
export function ThingInHand({ t, ink }: { t: Tools; ink: Ink }) {
  const m = usePutting(true)
  return m ? <InHand t={t} ink={ink} m={m} /> : null
}

/** The equipment off the list that is in hand: as big as its kind is, where it would stand. */
export function KitInHand({ t, ink }: { t: Tools; ink: Ink }) {
  const { w, d, ht } = ASSET_TYPE[t.ui.placeAsset] ?? ASSET_TYPE.other
  return (
    <Follow mouse={t.mouse}>
      {(under) => {
        const to = ink.flat ? under && { buildingId: t.building.id, levelId: t.level.id, ...t.standFor(under), h: 0 } : t.mouse.on && t.kitSpot(t.mouse.on)
        return to && <Stands t={t} ink={ink} a={{ ...to, w, d, ht }} />
      }}
    </Follow>
  )
}

/** Turns what is picked a quarter of the way round. It is beside it, clear of its name, and stays in sight as long as that is. `at`: where a place on the site is on the view, and `size` how big that is. */
export function TurnThing({ t, at, size, flat }: { t: Tools; at: (q: Vec2, high?: number) => Vec2 | undefined; size: { w: number; h: number }; flat?: boolean }) {
  const { p, sel, ui, held } = t
  const locked = useStore(readOnly)
  const a = sel?.t === 'asset' && ui.tool === 'select' && !held && !ui.operate && !locked ? p.assets.find((x) => x.id === sel.id && !isLinked(x)) : undefined
  const m = usePutting(!!a)
  const on = a && m?.turns(p, a) ? cornersOf(t, a) : undefined
  if (!a || !m || !on) return null
  const seen = [on.lo, on.hi].flatMap((high) => on.pts.flatMap((q) => at(q, high) ?? []))
  if (!seen.length) return null
  const [xs, ys] = [seen.map((q) => q.x), seen.map((q) => q.y)]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  if (x1 < 0 || y1 < 0 || x0 > size.w || y0 > size.h) return null
  // its name is under it on the plan, and over it in 3D
  return <TurnButton id={a.id} m={m} x={x1 + 26} y={flat ? Math.min(y0, y1 - 18) : y0 + 30} />
}

function TurnButton({ id, m, x, y }: { id: ID; m: Putting; x: number; y: number }) {
  return (
    <button className="turn-thing" style={{ '--x': `${Math.round(x)}px`, '--y': `${Math.round(y)}px` } as CSSProperties} aria-label="Turn it a quarter of the way round" title="Turn (R)" onClick={() => m.turnThing(id)}>
      <RotateCw size={20} />
    </button>
  )
}
