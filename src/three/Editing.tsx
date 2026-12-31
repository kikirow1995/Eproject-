// What the tools draw over the 3D view: what is selected picked out on the building itself, the handles to move it by, and whatever is
// being drawn. It is flat on the screen, and is drawn afresh each time the view is seen from somewhere else.

import { useEffect, useLayoutEffect, useReducer, useRef, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { worldPos } from '../elec/routes'
import { headAt } from '../geom/attic'
import { add, centroid, lerp, mul, stairCount, stairLayout, stairRise, sub, toSite, v } from '../geom/geom'
import { roomMiddle } from '../geom/regions'
import { glassTop } from '../geom/glass'
import { FLAT_THICK, ROOF_THICK, roofForm } from '../geom/roof'
import { groundHeight, isLine } from '../model/ground'
import { tiedTo } from '../model/lighting'
import { placedIn3D } from '../model/place'
import { readOnly, useStore } from '../model/store'
import { OTHER, isMine } from '../model/wishes'
import type { Vec2, Vec3 } from '../model/types'
import { usualHeight } from '../model/usual'
import { DrawBars } from '../plan/DrawBars'
import { Follow } from '../plan/Follow'
import { CableEnd, Handle, Handles, OutdoorHandles } from '../plan/Handles'
import type { Ink } from '../plan/ink'
import { BoardSymbol, PointSymbol } from '../plan/symbols'
import { TurnThing } from '../plan/ThingMarks'
import type { Tools } from '../plan/tools'
import { floorOf, useHands } from './hands'
import type { Viewer } from './viewer'
import { placeOf } from './where'

interface Props {
  t: Tools
  ink: Ink
}

/** The tools, at work in the 3D view. */
export function Editing({ vw, walk }: { vw: Viewer; walk: boolean }) {
  const drawn = useRef<() => void>(() => {})
  const t = useHands(vw, walk, drawn)
  return (
    <>
      <Marks vw={vw} t={t} drawn={drawn} />
      <DrawBars t={t} />
    </>
  )
}

/** Everything that is drawn over the view. Only this is done again for each picture of it, and not the tools as well. */
function Marks({ vw, t, drawn }: { vw: Viewer; t: Tools; drawn: RefObject<() => void> }) {
  const [, again] = useReducer((n: number) => n + 1, 0)
  const svg = useRef<SVGSVGElement>(null)
  const locked = useStore(readOnly)
  const { ui, p } = t
  // with nothing in hand and nothing picked there is nothing to draw, and what is being given another finish is to be seen as it is
  const some = ui.panel !== 'finishes' && (!locked || ui.tool === 'wish' || ui.selection?.t === 'wish') && !ui.operate && (!!ui.selection || !!ui.pickGroup || ui.tool !== 'select')
  useLayoutEffect(() => {
    drawn.current = some ? () => flushSync(again) : () => {}
  }, [drawn, some])
  // the arrows for the next wall point the way it will go
  const turn = `${((-vw.heading() * 180) / Math.PI).toFixed(1)}deg`
  useLayoutEffect(() => svg.current?.parentElement?.style.setProperty('--turn', turn))
  useEffect(() => {
    // the wheel turned over a handle is meant for the view it is over
    const el = svg.current
    const turned = (e: WheelEvent) => {
      e.preventDefault()
      vw.wheel(e)
    }
    el?.addEventListener('wheel', turned, { passive: false })
    return () => el?.removeEventListener('wheel', turned)
  }, [vw, some])
  if (!some) return null
  const ink = vw.pen(floorOf(t))
  // what is laid out of doors is on the ground, whichever building is being worked on
  const outside = vw.pen((q) => groundHeight(p, q))
  return (
    <>
      <svg
        ref={svg}
        className="marks3d"
        onPointerDown={(e) => {
          const hit = (e.target as Element).getAttribute('data-hit')
          if (!hit) return
          e.stopPropagation()
          vw.press(e.nativeEvent, hit)
        }}
      >
        {ui.tool === 'select' && <Picked t={t} ink={ink} outside={outside} />}
        {ui.tool === 'select' && <Tied t={t} ink={ink} />}
        <OutdoorHandles t={t} ink={outside} live />
        <Handles t={t} ink={ink} cable={ui.tool === 'select'} />
        {(ui.tool === 'select' || ui.selection?.t === 'wish') && !ui.pickGroup && <Movers t={t} ink={ink} outside={outside} />}
        {ui.tool === 'connect' && <CableInHand t={t} ink={ink} />}
        {(ui.tool === 'point' || ui.tool === 'board' || (ui.tool === 'wish' && ui.placeKind !== OTHER)) && <InHand t={t} ink={ink} />}
      </svg>
      <TurnThing t={t} at={ink.at} size={vw.size()} />
    </>
  )
}

/** What is selected, picked out where it stands. An item has a ring round it in the view itself. */
function Picked({ t, ink, outside }: Props & { outside: Ink }) {
  const { p, sel, building: b, level: l, selRoom, selWall, selGround, selRoad } = t
  const at = (q: Vec2) => toSite(b, q)
  const head = (q: Vec2) => l.elevation + (l.attic ? headAt(b, l, q) : l.height)
  const shape = (pts: Vec2[], high: number | number[], key?: number) => <path key={key} className="mark-on" d={ink.path(pts, true, high)} />
  if (selRoom) return shape(selRoom.poly.map(at), l.elevation)
  if (selWall) {
    const [q, r] = [selWall.a, selWall.b]
    const top = (x: Vec2) => (selWall.make ? l.elevation + glassTop(selWall.make, l.height) : head(x))
    return shape([q, r, r, q].map(at), [l.elevation, l.elevation, top(r), top(q)])
  }
  if (selGround) return isLine(selGround) ? <path className="mark-on line" d={outside.path(selGround.pts)} /> : <path className="mark-on" d={outside.path(selGround.pts, true)} />
  if (selRoad) return <path className={`mark-on ${selRoad.kind === 'parking' ? '' : 'line'}`} d={outside.path(selRoad.pts, selRoad.kind === 'parking')} />
  if (sel?.t === 'opening') {
    const o = l.openings.find((q) => q.id === sel.id)
    if (!o) return null
    const by = mul(v(Math.cos(o.angle), Math.sin(o.angle)), o.width / 2)
    const [q, r] = [sub(o, by), add(o, by)]
    const [lo, hi] = [l.elevation + o.sill, l.elevation + o.sill + o.height]
    return shape([q, r, r, q].map(at), [lo, lo, hi, hi])
  }
  if (sel?.t === 'stair') {
    const st = l.stairs?.find((q) => q.id === sel.id)
    return st ? shape(stairLayout(st, stairCount(st, stairRise(b, l, st))).outline.map(at), l.elevation) : null
  }
  if (sel?.t === 'roofwin') {
    const h = roofForm(b)?.holes.find((q) => q.id === sel.id)
    return h ? shape(h.foot.map(at), h.foot.map((q) => h.plane.at(q) + ROOF_THICK)) : null
  }
  if (sel?.t === 'roof') {
    const home = p.buildings.find((q) => q.id === sel.id)
    const form = home && roofForm(home)
    if (!form) return null
    const on = (q: Vec2) => toSite(home, q)
    return (
      <>
        {form.faces.map((f, i) => f.part === sel.part && shape(f.pts.map(on), f.pts.map((q) => q.h + (f.kind === 'wall' ? 0 : ROOF_THICK)), i))}
        {form.flats.map((f, i) => f.part === sel.part && shape(f.region[0].map(on), f.h + FLAT_THICK, -1 - i))}
      </>
    )
  }
  return null
}

/** What the switch that is selected works, or what works the light: each of them ringed, with a line from the one to the other. */
function Tied({ t, ink }: Props) {
  const { p, sel, ui } = t
  const id = sel?.t === 'point' ? sel.id : undefined
  if (!id && !ui.pickGroup) return null
  const { ids, ties } = tiedTo(p, id, ui.pickGroup)
  const at = new Map(p.points.filter((q) => ids.has(q.id)).map((q) => [q.id, worldPos(p, q)]))
  return (
    <g pointerEvents="none">
      {ties.map(([a, b]) => {
        const [q, r] = [at.get(a), at.get(b)]
        return q && r && <path key={`${a}:${b}`} className="mark-tie" d={ink.path([v(q.x, q.z), v(r.x, r.z)], false, [q.y, r.y])} />
      })}
      {[...at].map(([q, w]) => {
        const c = q !== id && ink.at(v(w.x, w.z), w.y)
        return c && <circle key={q} className="mark-tied" cx={c.x} cy={c.y} r={13} />
      })}
    </g>
  )
}

/** A handle to move the whole of something by. */
function Mover({ ink, q, high, hit, below }: { ink: Ink; q: Vec2; high?: number; hit: string; below?: number }) {
  return (
    <Handle ink={ink} q={q} high={high} hit={`hold:${hit}`} cursor="move" wide={20} below={below}>
      {(c) => (
        <g className="mark-mover" transform={`translate(${c.x} ${c.y})`}>
          <circle r={13} />
          <path d="M0-8V8M-8 0H8M-2.6-5.4 0-8 2.6-5.4M-2.6 5.4 0 8 2.6 5.4M-5.4-2.6-8 0-5.4 2.6M5.4-2.6 8 0 5.4 2.6" />
        </g>
      )}
    </Handle>
  )
}

/** Something to take hold of on whatever is selected, wherever the whole of it can be moved. */
function Movers({ t, ink, outside }: Props & { outside: Ink }): ReactNode {
  const { p, sel, building: b, level: l, selRoom, selWall, selGround } = t
  const at = (q: Vec2) => toSite(b, q)
  if (!sel) return null
  // a space that is closed in by walls is moved by moving those
  if (selRoom) return selRoom.source === 'walls' ? null : <Mover ink={ink} q={at(roomMiddle(l, selRoom))} hit={`room:${sel.id}`} below={26} />
  if (selWall) return <Mover ink={ink} q={at(lerp(selWall.a, selWall.b, 0.5))} hit={`wall:${sel.id}`} />
  if (selGround) {
    const { pts } = selGround
    const half = (pts.length - 1) / 2
    return <Mover ink={outside} q={isLine(selGround) ? lerp(pts[Math.floor(half)], pts[Math.ceil(half)], half % 1 ? 0.35 : 0) : centroid(pts)} hit={`ground:${sel.id}`} />
  }
  switch (sel.t) {
    case 'opening': {
      const o = l.openings.find((q) => q.id === sel.id)
      return o ? <Mover ink={ink} q={at(o)} high={l.elevation + o.sill + o.height / 2} hit={`opening:${o.id}`} /> : null
    }
    case 'stair': {
      const st = l.stairs?.find((q) => q.id === sel.id)
      return st ? <Mover ink={ink} q={at(centroid(stairLayout(st, stairCount(st, stairRise(b, l, st))).outline))} hit={`stair:${st.id}`} /> : null
    }
    case 'roofwin': {
      const w = l.roofWindows?.find((q) => q.id === sel.id)
      const h = roofForm(b)?.holes.find((q) => q.id === sel.id)
      return w && h ? <Mover ink={ink} q={at(w)} high={h.plane.at(w) + ROOF_THICK} hit={`roofwin:${w.id}`} /> : null
    }
    case 'point':
    case 'board':
    case 'asset':
    case 'obs':
    case 'note':
    case 'wish': {
      // one that has been sent stays where it is
      const w = sel.t === 'wish' ? p.wishes?.find((q) => q.id === sel.id) : undefined
      if (w && !isMine(p, w, t.ui.wishFor)) return null
      const spot = placeOf(p, { t: sel.t, id: sel.id })
      return (
        spot && (
          <Handle ink={ink} q={v(spot.pos.x, spot.pos.z)} high={spot.pos.y} hit={`hold:${sel.t}:${sel.id}`} wide={20}>
            {(c) => <circle cx={c.x} cy={c.y} r={19} className={`mark-ring ${sel.t === 'obs' || sel.t === 'note' || w?.kind === OTHER ? 'on' : ''}`} />}
          </Handle>
        )
      )
    }
  }
  return null
}

/** The cable in hand, round every bend as far as it has got, and where it would go to from there. */
function CableInHand({ t, ink }: Props) {
  const { p, ui, mouse, cableInHand } = t
  const path = ui.cableDraft ? cableInHand() : []
  const tip = path.at(-1)
  if (!tip) return null
  const line = (...pts: Vec3[]) =>
    ink.path(
      pts.map((q) => v(q.x, q.z)),
      false,
      pts.map((q) => q.y),
    )
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
      <path d={line(...path)} className="mark-cable-under" />
      <path d={line(...path)} className="mark-cable" />
      <Follow mouse={mouse}>{() => mouse.on && <path d={line(tip, worldPos(p, { ...mouse.on, h: mouse.on.up, angle: 0 }))} className="mark-cable next" />}</Follow>
      <CableEnd ink={ink} q={v(tip.x, tip.z)} high={tip.y} />
    </g>
  )
}

/** Where the item in hand would go, if the mouse were clicked now. */
function InHand({ t, ink }: Props) {
  const { p, ui, mouse } = t
  const board = ui.tool === 'board'
  return (
    <Follow mouse={mouse}>
      {() => {
        const to = mouse.on && placedIn3D(p, board ? 'board' : ui.placeKind, mouse.on, board ? undefined : (q) => usualHeight(p, q, ui.placeKind, ui.placeH))
        if (!to || 'error' in to) return null
        const w = worldPos(p, to)
        const c = ink.at(v(w.x, w.z), w.y)
        return (
          c && (
            <g pointerEvents="none" opacity={0.75} transform={`translate(${c.x} ${c.y})`}>
              <circle r={17} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 3" />
              <g transform="scale(9)">{board ? <BoardSymbol /> : <PointSymbol kind={ui.placeKind} color="var(--accent)" turn={0} />}</g>
            </g>
          )
        )
      }}
    </Follow>
  )
}
