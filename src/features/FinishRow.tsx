// A line in a panel that says what something is finished in, with a picture of it: pressed, it opens the menu of all there is.

import { ChevronRight } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { isThere, type FinishOn } from '../model/finishing'
import { useProject } from '../model/store'
import type { Surface } from '../model/surfaces'
import type { ID, Project } from '../model/types'
import { dress } from './dress'
import './finishes.css'
import { HIGH, swatchOn, WIDE } from './swatch'
import { useOwnShelf } from './useShelf'
import { faceNow, isFetched, isOld, nameOf, wornNow } from './worn'

/** The picture of a finish, which comes when there is a moment to draw it: until then it is as it looks from a way off. */
export function Swatch({ s }: { s: Surface | undefined }) {
  const at = useRef<HTMLCanvasElement>(null)
  useEffect(() => (s && at.current ? swatchOn(at.current, s) : undefined), [s])
  return <span className={`fin-pic ${s ? '' : 'none'}`} style={s && { background: s.base }}>{s && s.look.kind !== 'plain' && <canvas ref={at} width={WIDE} height={HIGH} />}</span>
}

/** What has been chosen for something, by name, for whoever only looks at it. */
export function Finishes({ p, of }: { p: Project; of: ID[] }) {
  useOwnShelf(of.some((id) => !isOld(id)))
  return <>{[...new Set(of)].map((id) => nameOf(id, p)).join(', ')}</>
}

export function FinishRow({ on, label }: { on: FinishOn; label: string }) {
  const p = useProject()
  useOwnShelf(isFetched(p, on))
  if (!isThere(p, on)) return null
  return (
    <button type="button" className="fin-row" onClick={() => dress(on)} aria-label={`${label}: choose a finish`}>
      <Swatch s={faceNow(p, on)} />
      <span className="grow">
        <b>{label}</b>
        <span className="tiny muted ellipsis">{wornNow(p, on)}</span>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}
