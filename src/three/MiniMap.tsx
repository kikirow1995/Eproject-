// The map in the corner while walking round: where you are, which way you are looking, and a way to go somewhere else.

import { useFloating } from '../ui/floating'
import { Maximize2, X } from 'lucide-react'
import { memo, useEffect, useMemo, useState } from 'react'
import { bbox, fromSite, levelPoints, roomsAt, stairCount, stairLayout, stairRise, toSite, v } from '../geom/geom'
import { roomFloor, roomMiddle } from '../geom/regions'
import { ROOM_TYPE } from '../model/catalog'
import { GROUND_KIND, isLine } from '../model/ground'
import type { Building, Level, Project, Vec2 } from '../model/types'
import { roomsBySize } from './walk'
import { useWalking } from './walking'

const str = (pts: Vec2[]) => pts.map((q) => `${q.x},${q.y}`).join(' ')
const feet = (b: Building): Level | undefined => b.levels.reduce<Level | undefined>((m, l) => (!m || Math.abs(l.elevation) < Math.abs(m.elevation) ? l : m), undefined)

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Everything on the map but the person: drawn again only when the job or the storey changes. */
const Drawing = memo(function Drawing({ p, b, l, out, big, box }: { p: Project; b: Building; l: Level; out: boolean; big: boolean; box: Box }) {
  const size = Math.max(box.w, box.h) * 0.036
  return (
    <>
      {out &&
        (p.ground ?? []).map((g) =>
          isLine(g) ? (
            <polyline key={g.id} points={str(g.pts)} fill="none" stroke={GROUND_KIND[g.kind].color} strokeWidth={Math.max(0.15, GROUND_KIND[g.kind].thick ?? 0.1)} strokeLinejoin="round" />
          ) : (
            <polygon key={g.id} points={str(g.pts)} fill={GROUND_KIND[g.kind].color} fillOpacity={0.6} />
          ),
        )}
      {(p.roads ?? []).map((r) =>
        r.kind === 'parking' ? (
          <polygon key={r.id} points={str(r.pts)} fill="var(--plan-yard)" />
        ) : (
          <polyline key={r.id} points={str(r.pts)} fill="none" stroke={r.kind === 'road' ? 'var(--plan-road)' : 'var(--plan-path)'} strokeWidth={r.width} strokeLinejoin="round" />
        ),
      )}
      {p.buildings
        .filter((x) => x.id !== b.id && !x.grounds)
        .flatMap((x) =>
          (feet(x)?.rooms ?? [])
            .filter((r) => !r.open && r.source !== 'zone')
            .map((r) => <polygon key={r.id} points={str(r.poly.map((q) => toSite(x, q)))} fill="var(--panel)" fillOpacity={0.9} stroke="var(--plan-wall)" strokeWidth={1} vectorEffect="non-scaling-stroke" />),
        )}
      {l.rooms.map((r) => {
        const loose = r.open || r.source === 'zone'
        // the floor that is its own: another room inside it is drawn by itself
        const d = roomFloor(l, r).flatMap((reg) => reg.map((ring) => `M ${str(ring.map((q) => toSite(b, q)))} Z`)).join(' ')
        return (
          <g key={r.id} fillRule="evenodd">
            {!loose && out && <path d={d} fill="var(--panel)" />}
            <path
              d={d}
              fill={ROOM_TYPE[r.type]?.color ?? '#999'}
              fillOpacity={0.35}
              stroke="var(--plan-wall)"
              strokeWidth={loose ? 0.5 : 1.5}
              strokeDasharray={loose ? '3 3' : undefined}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )
      })}
      {(l.walls ?? []).map((w) => {
        const a = toSite(b, w.a)
        const c = toSite(b, w.b)
        return <line key={w.id} x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke="var(--plan-wall)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      })}
      {(l.stairs ?? []).map((st) => (
        <polygon
          key={st.id}
          points={str(stairLayout(st, stairCount(st, stairRise(b, l, st))).outline.map((q) => toSite(b, q)))}
          fill="var(--plan-bg)"
          fillOpacity={0.6}
          stroke="var(--muted)"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {big &&
        roomsBySize({ ...l, rooms: l.rooms.filter((r) => r.poly.length >= 3) }).map((r) => {
          const c = toSite(b, roomMiddle(l, r))
          const bb = bbox(r.poly)
          // as big as the room has space for, and left off where that would be too small to read
          const fit = Math.min(size, (Math.max(bb.maxX - bb.minX, 0.1) * 1.5) / Math.max(3, r.name.length))
          return fit < size * 0.55 ? null : (
            <text key={r.id} x={c.x} y={c.y} fontSize={fit} textAnchor="middle" dominantBaseline="middle" className="mini-name">
              {r.name}
            </text>
          )
        })}
      {big &&
        b.grounds &&
        p.buildings
          .filter((x) => !x.grounds && levelPoints(feet(x), x).length)
          .map((x) => {
            const bb = bbox(levelPoints(feet(x), x))
            const c = toSite(x, v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2))
            return (
              <text key={x.id} x={c.x} y={c.y} fontSize={size} textAnchor="middle" dominantBaseline="middle" className="mini-name">
                {x.name}
              </text>
            )
          })}
    </>
  )
})

/** Whoever is walking, and the way they are looking. */
function Walker({ size }: { size: number }) {
  const pose = useWalking((s) => s.pose)
  return (
    pose && (
      <g transform={`translate(${pose.x} ${pose.z}) rotate(${(-pose.yaw * 180) / Math.PI}) scale(${size})`}>
        <path d="M 0 1.6 L 1 -1 L 0 -0.4 L -1 -1 Z" fill="var(--blue)" stroke="#fff" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </g>
    )
  )
}

export function MiniMap({ p, b, l, target, low, onGo }: { p: Project; b: Building; l: Level; target?: { x: number; z: number }; low: boolean; onGo: (x: number, z: number) => void }) {
  const [big, setBig] = useState(false)
  // made big, it is in the middle, to be tapped on; small, it can be put in whichever corner is free
  const f = useFloating('map', { off: big, whole: true })
  // out on the grounds the map is of the whole site: its roads and every building
  const out = !!b.grounds || Math.abs(l.elevation) < 0.6
  const base = useMemo(() => {
    const house = levelPoints(l, b).map((q) => toSite(b, q))
    const all = [...house]
    if (b.grounds)
      all.push(
        ...p.points.filter((x) => x.buildingId === b.id).map((x) => toSite(b, x)),
        ...(p.roads ?? []).flatMap((r) => r.pts),
        ...p.buildings.filter((x) => !x.grounds).flatMap((x) => levelPoints(feet(x), x).map((q) => toSite(x, q))),
      )
    if (out && (big || b.grounds)) all.push(...(p.ground ?? []).flatMap((g) => g.pts))
    const bb = bbox(all.length ? all : [toSite(b, v(0, 0)), toSite(b, v(8, 6))])
    const pad = b.grounds ? 3 : 1.2
    return { minX: bb.minX - pad, minY: bb.minY - pad, maxX: bb.maxX + pad, maxY: bb.maxY + pad }
  }, [p.points, p.roads, p.buildings, p.ground, b, l, out, big])
  // the person is always on it, however far off they wander: it grows a few metres at a time, not at every step
  const px = useWalking((s) => (s.pose ? Math.round(s.pose.x / 4) * 4 : undefined))
  const pz = useWalking((s) => (s.pose ? Math.round(s.pose.z / 4) * 4 : undefined))
  const box = useMemo<Box>(() => {
    const inside = px === undefined || pz === undefined || (px - 2 > base.minX && px + 2 < base.maxX && pz - 2 > base.minY && pz + 2 < base.maxY)
    const x0 = inside ? base.minX : Math.min(base.minX, px! - 4)
    const y0 = inside ? base.minY : Math.min(base.minY, pz! - 4)
    const x1 = inside ? base.maxX : Math.max(base.maxX, px! + 4)
    const y1 = inside ? base.maxY : Math.max(base.maxY, pz! + 4)
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
  }, [base, px, pz])
  const span = Math.max(box.w, box.h)
  const room = useWalking(({ pose }) => (pose ? roomsAt(l, fromSite(b, v(pose.x, pose.z))).find((r) => !r.open)?.name : undefined))

  useEffect(() => {
    if (!big) return
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setBig(false)
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [big])

  return (
    <div className={`float minimap ${big ? 'big' : low ? 'low' : ''}`} ref={f.ref} {...f.head}>
      <svg
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="button"
        tabIndex={0}
        aria-label={big ? 'Map: tap where you want to go' : 'Make the map bigger'}
        onKeyDown={(e) => {
          if (!big && (e.key === 'Enter' || e.key === ' ')) setBig(true)
        }}
        onClick={(e) => {
          if (!big) return setBig(true)
          const svg = e.currentTarget
          const pt = svg.createSVGPoint()
          pt.x = e.clientX
          pt.y = e.clientY
          const m = svg.getScreenCTM()
          if (!m) return
          const q = pt.matrixTransform(m.inverse())
          onGo(q.x, q.y)
          setBig(false)
        }}
      >
        <Drawing p={p} b={b} l={l} out={out} big={big} box={box} />
        {target && <circle cx={target.x} cy={target.z} r={span * 0.03} fill="var(--accent)" stroke="#000" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
        <Walker size={span * (big ? 0.026 : 0.045)} />
      </svg>
      <div className="mini-title">{big ? `${l.name} — tap where you want to go` : room || l.name}</div>
      {big ? (
        <button className="icon-btn sm mini-corner" onClick={() => setBig(false)} aria-label="Make the map small again">
          <X size={16} />
        </button>
      ) : (
        <span className="mini-corner" aria-hidden>
          <Maximize2 size={13} />
        </span>
      )}
    </div>
  )
}
