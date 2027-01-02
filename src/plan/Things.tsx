// What stands about in the rooms, on the plan: thin lines under the wiring, which is what the plan is for. From far off each is only the
// ground that it takes up, and close to there is its number on it.

import { memo, useEffect, useState } from 'react'
import { numbersOf } from '../model/assets'
import { fabricOf } from '../model/fabric'
import { libOf, type ModelSpec } from '../model/library'
import { isLinked } from '../model/site'
import type { Asset, ID, Project, Vec2 } from '../model/types'
import { roughWidth } from './names'
import { hasLines, pathsOf } from './outlines'

const deg = (r: number) => (r * 180) / Math.PI

/** Hung higher than this it is over the heads of whatever is under it: it is drawn as its edge and no more. */
const OVERHEAD = 1.3
/** What is no thicker than this lies on the floor, and the floor is what is seen of it. */
const FLAT = 0.06
/** The letters on a thing, and how far one line is from the next, in dots on the screen. */
const LETTER = 9
const LINE = 11
/** So many of them have their lines worked out for one picture, and the rest for the next ones: a floor of an office with three hundred on it is there as soon as an empty one. */
const FRESH = 24
/** Close enough for the numbers to be read on the things and not only in the way: so many dots to the metre. */
export const NUMBERED_FROM = 105

/** A thing on the plan, with what it looks like where that is known. */
export interface Stood {
  a: Asset
  spec?: ModelSpec
}

/** What a thing looks like, once that is known. */
export const specOf = (p: Pick<Project, 'lib'>, a: Pick<Asset, 'lib'>): ModelSpec | undefined => {
  const s = libOf(p, a.lib)?.spec
  return s?.t === 'model' ? s : undefined
}
/** The things of a storey, in the order that they are drawn in. What is a part of the building is drawn as that is (Built.tsx). */
export const thingsOn = (p: Pick<Project, 'assets' | 'lib'>, levelId: ID): Stood[] =>
  p.assets
    .filter((a) => a.lib && a.levelId === levelId && !isLinked(a) && !fabricOf(a))
    .map((a) => ({ a, spec: specOf(p, a) }))
    .sort((x, y) => over(x) - over(y))
/** Which is drawn over which: what lies on the floor, then what stands on it, then what that goes in under — a table over its chairs — and last what is stood on something or hung up. */
const over = ({ a, spec }: Stood): number => (a.h > 0.2 ? 3 + a.h : a.ht < FLAT ? 0 : spec?.top ? 2 : 1)

/**
 * What is up over everybody's heads is only its edge, with what is under it to be seen, and so is what lies flat on the floor. What hangs from
 * the ceiling is up there however far down it comes: a lamp over a table does not hide the table.
 */
export const thinly = (a: Pick<Asset, 'h' | 'ht'>, spec?: Pick<ModelSpec, 'stands'>): 'over' | 'flat' | undefined => (a.h > OVERHEAD || spec?.stands === 'ceiling' ? 'over' : a.ht < FLAT && a.h < FLAT ? 'flat' : undefined)

/** The number of a thing as it is said on a plan, where all of them are in the same building: SOF-003. */
export const shortNumber = (a: Pick<Asset, 'tag'>): string => numbersOf([a])

/** How far across and down the plan a thing goes, turned as it is. */
const spanOf = (a: Pick<Asset, 'w' | 'd' | 'angle'>): [number, number] => {
  const [c, s] = [Math.abs(Math.cos(a.angle)), Math.abs(Math.sin(a.angle))]
  return [a.w * c + a.d * s, a.w * s + a.d * c]
}

export interface Said extends Vec2 {
  id: ID
  number: string
  /** Its name as well, where there is room for that under it. */
  name?: string
}
/**
 * What is written on the things at `k` dots to the metre: the number of each, and its name if that goes in, where nothing is drawn over it
 * and nothing is written already. One that there is no room on has nothing. `list`: in the order that they are drawn in.
 */
export function sayings(list: readonly Stood[], k: number): Said[] {
  const boxes = list.map(({ a, spec }, i) => ((s) => ({ a, i, up: thinly(a, spec) === 'over', x0: a.x - s[0] / 2, x1: a.x + s[0] / 2, y0: a.y - s[1] / 2, y1: a.y + s[1] / 2, w: s[0], h: s[1] }))(spanOf(a)))
  const out: Said[] = []
  const taken: { x0: number; x1: number; y0: number; y1: number }[] = []
  // the one that can be said in fewest places is first: what is small, and what is stood on something
  for (const b of [...boxes].sort((p, q) => p.w * p.h - q.w * q.h)) {
    const { a } = b
    if (b.up) continue
    const number = shortNumber(a)
    const on = boxes.filter((o) => o.i > b.i && !o.up && o.x0 < b.x1 && o.x1 > b.x0 && o.y0 < b.y1 && o.y1 > b.y0)
    for (const name of [a.name, undefined]) {
      const [w, h] = [(Math.max(roughWidth(number, LETTER), name ? roughWidth(name, LETTER) : 0) + 6) / k, (name ? LETTER + LINE + 3 : LETTER + 3) / k]
      if (w > b.w || h > b.h) continue
      const [dx, dy] = [(b.w - w) / 2, (b.h - h) / 2]
      const at = [[0, 0], [-dx, 0], [dx, 0], [0, -dy], [0, dy], [-dx, -dy], [dx, dy], [dx, -dy], [-dx, dy]].map(([i, j]) => ({ x: a.x + i, y: a.y + j })).find((q) => {
        const box = { x0: q.x - w / 2, x1: q.x + w / 2, y0: q.y - h / 2, y1: q.y + h / 2 }
        return ![...on, ...taken].some((o) => o.x0 < box.x1 && o.x1 > box.x0 && o.y0 < box.y1 && o.y1 > box.y0)
      })
      if (!at) continue
      out.push({ id: a.id, number, name, ...at })
      taken.push({ x0: at.x - w / 2, x1: at.x + w / 2, y0: at.y - h / 2, y1: at.y + h / 2 })
      break
    }
  }
  return out
}

/** One thing. Nothing about it goes by how far the plan is zoomed, so that zooming draws none of them again. `fine`: near enough to for its own lines. `grab`: metres round the middle of a small one that a finger gets it by. */
export const ThingItem = memo(function ThingItem({ a, spec, fine, selected, grab = 0 }: Stood & { fine: boolean; selected: boolean; grab?: number }) {
  const own = fine && spec
  const thin = thinly(a, spec)
  const [across, down] = own ? [a.w / own.w, a.d / own.d] : [1, 1]
  return (
    <g data-hit={`asset:${a.id}`} className={`plan-thing${selected ? ' sel' : ''}${thin ? ` ${thin}` : ''}`} transform={`translate(${a.x} ${a.y}) rotate(${deg(a.angle)})${own ? ` scale(${across} ${down})` : ''}`}>
      {own ? pathsOf(own, 'above', thin === 'flat' ? 'edges' : undefined).map((d, i) => <path key={i} d={d} />) : <rect x={-a.w / 2} y={-a.d / 2} width={a.w} height={a.d} />}
      {grab > 0 && <ellipse rx={grab / across} ry={grab / down} className="plan-thing-grab" />}
    </g>
  )
})

/** All of those on a storey. `k`: dots to the metre, for how much of each to draw, and `shown` whether one is near enough to what can be seen. */
export function Things({ list, k, named, picked, shown }: { list: readonly Stood[]; k: number; named: boolean; picked?: ID; shown: (a: Asset) => boolean }) {
  const here = list.filter(({ a }) => a.id === picked || shown(a))
  const [, again] = useState(0)
  const across = (a: Asset) => Math.max(a.w, a.d) * k
  const later = new Set(here.filter(({ a, spec }) => spec && across(a) > 22 && !hasLines(spec, 'above')).slice(FRESH).map(({ a }) => a.id))
  const more = later.size > 0
  useEffect(() => {
    if (!more) return
    const t = requestAnimationFrame(() => again((n) => n + 1))
    return () => cancelAnimationFrame(t)
  })
  return (
    <>
      {here.map(({ a, spec }) => (
        <ThingItem key={a.id} a={a} spec={spec} fine={across(a) > 22 && !later.has(a.id)} selected={a.id === picked} grab={across(a) < 26 ? 13 / k : 0} />
      ))}
      {named &&
        k > NUMBERED_FROM &&
        sayings(here, k)
          .filter((x) => x.id !== picked)
          .map((x) => (
            <text key={x.id} x={x.x} y={x.y} className="plan-thing-said">
              <tspan x={x.x} dy={x.name ? '-0.25em' : '0.35em'}>
                {x.number}
              </tspan>
              {x.name && (
                <tspan x={x.x} dy="1.2em">
                  {x.name}
                </tspan>
              )}
            </text>
          ))}
    </>
  )
}

/** The number and the name of the one that has been picked, over everything else: on it where they go in, and by its lower edge where they do not. `x` and `y` are its middle on the drawing, `w` and `h` how big it is there. */
export function PickedThing({ a, k, x = a.x, y = a.y, size: [w, h] = spanOf(a) }: { a: Asset; k: number; x?: number; y?: number; size?: [number, number] }) {
  const on = h * k > 26 && w * k > roughWidth(`${a.tag} ${a.name}`, 11) + 14
  return (
    <text x={x} y={on ? y + 4 / k : y + h / 2 + 14 / k} textAnchor="middle" fontSize={11 / k} className="plan-pt-label">
      <tspan fontWeight={800}>{a.tag}</tspan> {a.name}
    </text>
  )
}

/** A thing by the wall that is being looked at: as it is from its front, or only how much of the wall it takes up where it is turned some other way. `wide`: how far along the wall it goes. */
export function ThingByWall({ a, spec, s, wide, square, k, named, picked }: Stood & { s: number; wide: number; square: boolean; k: number; named: boolean; picked: boolean }) {
  const own = square ? spec : undefined
  const number = shortNumber(a)
  const [w, h] = [wide * k - 8, a.ht * k - 4]
  const both = h > 2 * LINE + 2 && w > Math.max(roughWidth(number, LETTER), roughWidth(a.name, LETTER))
  return (
    <g data-hit={`asset:${a.id}`} className={`plan-thing${picked ? ' sel' : ''}`} transform={`translate(${s} ${-a.h})`}>
      <g transform={own ? `scale(${a.w / own.w} ${a.ht / own.ht})` : undefined}>{own ? pathsOf(own, 'front').map((d, i) => <path key={i} d={d} />) : <rect x={-wide / 2} y={-a.ht} width={wide} height={a.ht} />}</g>
      {named && !picked && h > LINE && w > roughWidth(number, LETTER) && (
        <text y={-a.ht / 2} className="plan-thing-said">
          <tspan x={0} dy={both ? '-0.25em' : '0.35em'}>
            {number}
          </tspan>
          {both && (
            <tspan x={0} dy="1.2em">
              {a.name}
            </tspan>
          )}
        </text>
      )}
    </g>
  )
}
