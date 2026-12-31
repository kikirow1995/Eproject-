// What the menu of furniture and the card of one of them both need: a picture of it, drawn from its shapes, and the colours that it can be had in.

import { Pipette } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { V3 } from '../model/look3'
import { bake, picture } from '../model/look3'
import { coloursOf, recoloured, type Model } from '../model/putting'
import { useStore } from '../model/store'
import { surfaceOf } from '../model/surfaces'
import type { ID } from '../model/types'
import { tonesFor } from './thingtones'

// ───────── Pictures ─────────

/** Those drawn lately, the oldest first. As many as a good few pushes of the menu bring by, and no more: each is some sixty thousand numbers. */
const kept = new Map<string, ImageData>()
const MOST = 200
/** Those to be drawn, with who is waiting for each. */
const wanted = new Map<string, { draw: () => ImageData; for: Set<(d: ImageData) => void> }>()
/** How long is spent on them at a time, ms: the menu has to go on moving under the finger. */
const TURN = 6
let next = 0

function drawSome() {
  next = 0
  const until = performance.now() + TURN
  // the last asked for first: it is what is on the screen now, and the rest may have been pushed off it
  while (wanted.size && performance.now() < until) {
    const [key, x] = [...wanted].at(-1)!
    wanted.delete(key)
    const d = x.draw()
    kept.set(key, d)
    if (kept.size > MOST) kept.delete(kept.keys().next().value!)
    for (const put of x.for) put(d)
  }
  if (wanted.size) next = requestAnimationFrame(drawSome)
}

function ask(key: string, draw: () => ImageData, put: (d: ImageData) => void): (() => void) | undefined {
  const had = kept.get(key)
  if (had) {
    kept.delete(key)
    kept.set(key, had)
    return void put(had)
  }
  const x = wanted.get(key) ?? { draw, for: new Set() }
  x.for.add(put)
  wanted.set(key, x)
  if (!next) next = requestAnimationFrame(drawSome)
  return () => {
    x.for.delete(put)
    if (!x.for.size && wanted.get(key) === x) wanted.delete(key)
  }
}

/** A thing as it looks in its colours, `size` across. `by`: how much bigger or smaller it is than it came, each way. */
export function ThingPicture({ t, tints, size, by }: { t: Model; tints?: readonly string[]; size: number; by?: V3 }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // twice as many dots as it is across, and the browser makes the edges smooth
  const dots = Math.round(size * 2)
  // a part that is covered with a finish is the colour that the finish is from a way off, as it is in 3D
  const finish = (id: ID) => surfaceOf(id, useStore.getState().project ?? undefined)?.base
  const key = [t.id, t.v, tints, by?.map((n) => n.toFixed(2)), t.spec.parts.flatMap((x) => (x.skin ? [finish(x.skin)] : [])), dots].join()
  useLayoutEffect(
    () =>
      ask(
        key,
        () => {
          const d = new ImageData(dots, dots)
          d.data.set(picture(bake(t.spec, tints ?? [], by, finish), dots, dots))
          return d
        },
        (d) => ref.current?.getContext('2d')?.putImageData(d, 0, 0),
      ),
    // all that it is drawn from is in the key
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  )
  return <canvas ref={ref} className="thing-pic" width={dots} height={dots} style={{ width: size, height: size }} aria-hidden="true" />
}

// ───────── Colours ─────────

/** Each part of it that comes in a choice of colours, with what there is. `onPick` has what all of them are then, or nothing where that is as it comes. */
export function Colours({ t, tints, onPick }: { t: Model; tints?: readonly string[]; onPick: (tints: string[] | undefined) => void }) {
  const now = coloursOf(t, tints)
  return (t.spec.tints ?? []).map((x, i) => {
    const all = tonesFor(x)
    const other = !all.some(([, c]) => c === now[i].toLowerCase())
    const pick = (c: string) => onPick(recoloured(t, tints, i, c))
    return (
      <div key={i} className="tones" role="group" aria-label={x.name}>
        <span className="tiny muted">{x.name}</span>
        <div>
          {all.map(([name, c]) => (
            <button key={c} type="button" className="tone" style={{ background: c }} aria-label={name} title={name} aria-pressed={c === now[i].toLowerCase()} onClick={() => pick(c)} />
          ))}
          <AnyTone name={x.name} now={now[i]} on={other} onPick={pick} />
        </div>
      </div>
    )
  })
}

/** Any other colour there is. It is given once the finger has come to rest on one: on its way over the wheel it goes through hundreds. */
export function AnyTone({ name, now, on, onPick }: { name: string; now: string; on: boolean; onPick: (c: string) => void }) {
  const [over, setOver] = useState<string>()
  const give = useRef(onPick)
  useEffect(() => void (give.current = onPick))
  useEffect(() => {
    if (!over) return
    const t = setTimeout(() => {
      give.current(over)
      setOver(undefined)
    }, 160)
    return () => clearTimeout(t)
  }, [over])
  return (
    <label className="tone any" style={on ? { background: now } : undefined} title="Any other colour" data-on={on || undefined}>
      <Pipette size={15} />
      <input type="color" value={over ?? now} aria-label={`${name}: any other colour`} onChange={(e) => setOver(e.target.value)} />
    </label>
  )
}
