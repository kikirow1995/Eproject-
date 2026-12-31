// A question on a slide, answered where it is asked. The first answer is the one that counts: the right one is shown there and then, with why.

import { Check, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Ask as Asked } from '../model/lessons'

export default function Ask({ ask, picked, pick }: { ask: Asked; /** Which was chosen, from 1. */ picked?: number; pick: (n: number) => void }) {
  const well = picked === ask.right
  // why comes under the answers, and on a small screen that is out of sight. One that was answered before is left where it is
  const why = useRef<HTMLParagraphElement>(null)
  const was = useRef(picked)
  useEffect(() => {
    const [el, box] = [why.current, why.current?.closest('.lesson-say')]
    if (picked !== undefined && was.current === undefined && el && box) {
      const past = el.getBoundingClientRect().bottom + 12 - box.getBoundingClientRect().bottom
      if (past > 0) box.scrollBy({ top: past, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
    was.current = picked
  }, [picked])
  return (
    <div className="ask">
      <h3>{ask.q}</h3>
      <div className="ask-all" role="group" aria-label={ask.q}>
        {ask.answers.map((a, i) => {
          const n = i + 1
          const how = picked === undefined ? '' : n === ask.right ? 'right' : n === picked ? 'wrong' : 'other'
          return (
            <button key={n} type="button" className={`ask-one ${how}`} disabled={picked !== undefined} aria-pressed={picked === n} onClick={() => pick(n)}>
              <span className="grow">{a}</span>
              {how === 'right' && <Check size={18} aria-label="Right" />}
              {how === 'wrong' && <X size={18} aria-label="Not right" />}
            </button>
          )
        })}
      </div>
      <p className="ask-why" role="status" ref={why}>
        {picked !== undefined && (
          <>
            <b className={well ? 'ok' : 'bad'}>{well ? 'Right.' : 'Not that one.'}</b> {ask.why}
          </>
        )}
      </p>
    </div>
  )
}
