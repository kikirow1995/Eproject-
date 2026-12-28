// What a customer has explained step by step, wherever a request is shown: its pictures in a row, and any of them pressed brings
// it up to be gone through.

import { Footprints } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Frame, Frames } from '../features/Frames'
import type { Request } from './asks'
import { toldIn } from './told'

/** `there`: to that step's place on the build, where whoever is looking has the build. */
export function Told({ r, there }: { r: Pick<Request, 'id' | 'explain'>; there?: (i: number) => void }) {
  const e = useMemo(() => toldIn(r), [r])
  const [at, setAt] = useState<number>()
  if (!e) return null
  const s = at === undefined ? undefined : e.steps[at]
  return (
    <>
      <div className="step-film told" data-tour="request-steps">
        {e.steps.map((x, i) => (
          <Frame key={x.id} s={x} n={i + 1} onClick={() => setAt(i)} />
        ))}
      </div>
      {s && (
        <Frames
          // what it was called when it was sent is the name of the request
          name=""
          steps={e.steps}
          i={at!}
          go={setAt}
          onClose={() => setAt(undefined)}
          acts={
            there &&
            (s.from || s.on) && (
              <div>
                <button className="btn" onClick={() => (setAt(undefined), there(at!))} data-tour="explain-go">
                  <Footprints size={16} /> Take me there
                </button>
              </div>
            )
          }
        />
      )}
    </>
  )
}
