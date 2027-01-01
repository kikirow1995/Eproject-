// Something that has just been made, in the chat that it was asked for in: what it looks like, where it is to be found, and what can be done
// about it there and then.

import { useEffect, useRef, useState } from 'react'
import { putItIn } from '../features/putItIn'
import { useShelf } from '../features/useShelf'
import { SHELVES, type LibThing } from '../model/library'
import { cannotKeep, keepMine, madeBy, useEverybodys, useMade, useMine } from '../model/made'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { asItWas, taken, takeOut, wasBefore } from './keeper'
import { BESIDE, putAway } from './state'

/** Its picture, drawn once it is in sight: an old chat may have dozens of them. */
function Picture({ of }: { of: LibThing }) {
  const ref = useRef<HTMLDivElement>(null)
  const [got, setGot] = useState<{ of: LibThing; src?: string }>()
  useEffect(() => {
    let on = true
    const see = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      see.disconnect()
      void import('./shots')
        .then(({ shotOf }) => shotOf(of))
        .catch(() => undefined)
        .then((x) => on && setGot({ of, src: x?.pic.data }))
    })
    if (ref.current) see.observe(ref.current)
    return () => {
      on = false
      see.disconnect()
    }
  }, [of])
  if (got?.of === of && !got.src) return null
  // the one from before it was changed stays up until there is another
  return (
    <div ref={ref} className="ai-thing-pic">
      {got?.src && <img src={got.src} alt={of.name} />}
    </div>
  )
}

export function MadeCard({ id }: { id: ID }) {
  // what somebody has made is read by what comes with the shelf
  const shelf = useShelf()
  const mine = useMine()
  useEverybodys()
  const known = useMade((s) => !!shelf.size && (!s.ways || !!s.own))
  const everybodys = useMade((s) => s.stands.get(id)?.state === 'shared')
  const t = madeBy(id) ?? shelf.get(id)
  const was = taken.get(id)
  const { setUi, toast } = useStore.getState()
  /** There is not the room for both the chat and what they are going to. */
  const go = (to: () => void) => {
    if (!window.matchMedia(BESIDE).matches) putAway()
    to()
  }
  if (!t) {
    if (!was) return known ? <p className="ai-note">It is not in the library any more.</p> : null
    const back = () => {
      const full = cannotKeep()
      if (full) return toast(full)
      keepMine(was)
      taken.delete(id)
    }
    return (
      <div className="ai-thing">
        <p>
          <b>{was.name}</b> is out of your library. Builds that have it keep their own copy.
        </p>
        <div className="ai-made">
          <button type="button" className="btn sm" onClick={back}>
            Put it back
          </button>
        </div>
      </div>
    )
  }
  const own = mine.some((x) => x?.id === id)
  const under = SHELVES.find((s) => s.id === t.kind)?.label
  return (
    <div className="ai-thing">
      <Picture of={t} />
      <p>
        <b>{t.name}</b> {shelf.has(id) ? 'comes with the app' : `is in ${own ? 'your' : 'everybody’s'} library`}, under {under}.
      </p>
      <div className="ai-made">
        <button type="button" className="btn sm" onClick={() => go(() => putItIn(id))}>
          Put it in
        </button>
        <button type="button" className="btn sm" onClick={() => go(() => setUi({ screen: 'things', thingId: id }))}>
          Open it
        </button>
        {own && !everybodys && wasBefore(t) && (
          <button type="button" className="btn sm ghost" onClick={() => asItWas(t)}>
            As it was before
          </button>
        )}
        {/* one that everybody has would be gone for all of them: that is done on its page, where it says so */}
        {own && !everybodys && (
          <button type="button" className="btn sm ghost" onClick={() => takeOut(id)}>
            Take it out
          </button>
        )}
      </div>
    </div>
  )
}
