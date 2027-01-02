// What there is over the 3D while it is only being looked at: the way back, and the map. Everything else of the app is put out of sight.

import { Check, DoorOpen, Eye, Map as MapIcon, MapPin, Minus, RotateCcw, Trees, Undo2 } from 'lucide-react'
import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { bbox, fromSite, goingUp, levelPoints, levelTags, roomsAt, toSite, v } from '../geom/geom'
import { leaveCalm } from '../model/calm'
import { useStore, type Calm } from '../model/store'
import type { Building, Level, Project, Room } from '../model/types'
import { useKept } from '../platform/kept'
import { asStand, beginFrom, goCalm, roomById, standOf, turnCalm } from './calm'
import { Drawing, Walker } from './MiniMap'
import type { Viewer } from './viewer'
import { EYE } from './walk'
import { useWalking } from './walking'
import './calm.css'

const PAD = 0.7

export function CalmView({ p, calm, walk, b, l, vw, stick }: { p: Project; calm: Calm; walk: boolean; b: Building; l: Level; vw?: Viewer; stick: ReactNode }) {
  // the rest of the app is not taken down: whatever was open in it, or half written, is there again afterwards
  useLayoutEffect(() => {
    document.documentElement.classList.add('calm')
    return () => document.documentElement.classList.remove('calm')
  }, [])
  const rooms = calm.as === 'rooms'
  const [map, setMap] = useKept('calm-map', 'open', ['open', 'shut'])
  const here = roomById(p, calm.room)
  const standing = useWalking(({ pose }) => (walk && pose ? roomsAt(l, fromSite(b, v(pose.x, pose.z))).find((r) => !r.open)?.id : undefined))
  return (
    <>
      <div className="calm-bar">
        <button className="calm-btn" onClick={leaveCalm} title="Bring everything back as it was  ( Esc )">
          <Undo2 size={17} /> Back to normal
        </button>
        {rooms ? (
          <button className="calm-btn" onClick={() => turnCalm('free')} title="Go anywhere, and not one room at a time">
            <Eye size={17} /> Look freely
          </button>
        ) : (
          <button className="calm-btn" onClick={() => turnCalm('rooms', standing)} title="Pick a room on the map and be stood in it, or go round the house from outside">
            <DoorOpen size={17} /> Room by room
          </button>
        )}
      </div>
      {walk && stick}
      {(rooms || walk) &&
        (map === 'shut' ? (
          <div className="calm-side">
            <button className="calm-btn round" onClick={() => setMap('open')} aria-label="Show the map" title="Show the map">
              <MapIcon size={19} />
            </button>
            {rooms && here && vw && <StartHere key={here.r.id} vw={vw} b={here.b} r={here.r} />}
          </div>
        ) : rooms ? (
          <RoomMap key={`${b.id}:${l.id}`} p={p} b={b} l={l} here={here?.r} walk={walk} onShut={() => setMap('shut')}>
            {here && vw && <StartHere key={here.r.id} vw={vw} b={here.b} r={here.r} words />}
          </RoomMap>
        ) : (
          <div className="calm-map small">
            <Plan p={p} b={b} l={l} walk />
            <button className="icon-btn sm calm-shut" onClick={() => setMap('shut')} aria-label="Put the map away" title="Put the map away">
              <Minus size={16} />
            </button>
          </div>
        ))}
    </>
  )
}

/** From now on the room is begun from where somebody is standing, and the way they are looking; or from its doorway again. */
function StartHere({ vw, b, r, words }: { vw: Viewer; b: Building; r: Room; words?: boolean }) {
  // on the device of somebody who may not change the job it is kept beside it, and nothing tells of that
  const [, again] = useState(0)
  const [set, setSet] = useState(false)
  const own = standOf(r)
  const keep = () => {
    const { from, to } = vw.looking()
    beginFrom(r, asStand(b, r, from, to, EYE))
    setSet(true)
    setTimeout(() => setSet(false), 1800)
  }
  const shape = words ? 'btn sm' : 'calm-btn round'
  return (
    <>
      <button className={shape} onClick={keep} aria-label="Start here" title="Stand where this room is best seen from, and press this: that is where the map brings you from now on">
        {set ? <Check size={words ? 15 : 19} /> : <MapPin size={words ? 15 : 19} />} {words && (set ? 'You will start here' : 'Start here')}
      </button>
      {own && !set && (
        <button
          className={shape}
          onClick={() => {
            beginFrom(r, undefined)
            again((n) => n + 1)
            const at = roomById(useStore.getState().project!, r.id)
            if (at) goCalm(at.b, at)
          }}
          aria-label="Start at the doorway"
          title="Start this room at its doorway again"
        >
          <RotateCcw size={words ? 15 : 19} /> {words && 'At the door'}
        </button>
      )}
    </>
  )
}

/** The map that a room is picked off, of whichever storey is wanted. */
function RoomMap({ p, b: at, l: on, here, walk, onShut, children }: { p: Project; b: Building; l: Level; here?: Room; walk: boolean; onShut: () => void; children: ReactNode }) {
  const houses = p.buildings.filter((x) => !x.grounds && x.levels.some((q) => q.rooms.length))
  const [picked, pick] = useState({ b: at.id, l: on.id })
  const b = houses.find((x) => x.id === picked.b) ?? houses[0]
  const levels = useMemo(() => [...(b?.levels ?? [])].filter((x) => x.rooms.length).sort(goingUp), [b])
  const l = levels.find((x) => x.id === picked.l) ?? levels[0]
  if (!b || !l)
    return (
      <div className="calm-map">
        <div className="calm-foot">There are no rooms yet. Draw some on the plan first.</div>
      </div>
    )
  const tags = levelTags(b)
  return (
    <div className="calm-map">
      <div className="calm-head">
        {houses.length > 1 && (
          <select
            className="input"
            value={b.id}
            aria-label="Building"
            onChange={(e) => {
              const to = houses.find((x) => x.id === e.target.value)!
              pick({ b: to.id, l: '' })
              // from outside, it is the one that is picked that is looked at
              if (!here) goCalm(to)
            }}
          >
            {houses.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        )}
        <div className="calm-levels" role="group" aria-label="Storey">
          {levels.map((x) => (
            <button key={x.id} className={x.id === l.id ? 'on' : ''} aria-pressed={x.id === l.id} aria-label={x.name} title={x.name} onClick={() => pick({ b: b.id, l: x.id })}>
              {tags.get(x.id)}
            </button>
          ))}
        </div>
        <button className={`btn sm ${here ? '' : 'on'}`} aria-pressed={!here} onClick={() => (goCalm(b), window.innerWidth < 600 && onShut())} title="The house from outside: swipe to go round it, pinch or turn the wheel to come closer">
          <Trees size={15} /> Outside
        </button>
        <button className="icon-btn sm" onClick={onShut} aria-label="Put the map away" title="Put the map away">
          <Minus size={16} />
        </button>
      </div>
      <Plan p={p} b={b} l={l} walk={walk && l.id === on.id} here={here} onPick={(r) => goCalm(b, r && { l, r })} />
      <div className="calm-foot">
        <span className="ellipsis grow">{here ? here.name : `${l.name}: tap a room`}</span>
        {children}
      </div>
    </div>
  )
}

/** A storey from above, with whoever is walking on it. `onPick`: a room that is tapped, or nothing for outside of the house. */
function Plan({ p, b, l, walk, here, onPick }: { p: Project; b: Building; l: Level; walk: boolean; here?: Room; onPick?: (r?: Room) => void }) {
  const box = useMemo(() => {
    const pts = levelPoints(l, b).map((q) => toSite(b, q))
    const bb = bbox(pts.length ? pts : [toSite(b, v(0, 0)), toSite(b, v(8, 6))])
    return { x: bb.minX - PAD, y: bb.minY - PAD, w: bb.maxX - bb.minX + PAD * 2, h: bb.maxY - bb.minY + PAD * 2 }
  }, [b, l])
  const shown = l.rooms.find((r) => r.id === here?.id)
  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      preserveAspectRatio="xMidYMid meet"
      className={onPick ? 'pick' : ''}
      role="img"
      aria-label={onPick ? `${l.name}: tap a room to stand in it` : l.name}
      onClick={(e) => {
        const m = onPick && e.currentTarget.getScreenCTM()
        if (!m) return
        const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
        onPick(roomsAt(l, fromSite(b, v(q.x, q.y))).find((r) => !r.open))
      }}
    >
      <Drawing p={p} b={b} l={l} out={false} big={!!onPick} box={box} text={0.058} />
      {shown && <polygon points={shown.poly.map((q) => toSite(b, q)).map((q) => `${q.x},${q.y}`).join(' ')} className="calm-here" vectorEffect="non-scaling-stroke" />}
      {walk && <Walker size={Math.max(box.w, box.h) * 0.035} />}
    </svg>
  )
}
