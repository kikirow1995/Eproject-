// The strip over one of the app's own examples (model/examples). While one is only being looked at it says so, and has what can be
// done with it: how whoever it was made for sees it, a copy of it to keep, and the way out. Over a copy that was kept it says, until
// it is put away, that the copy counts for nothing. A copy that has been shared with somebody has a bar of its own (App.tsx).

import { ArrowLeft, Copy, Eye, FlaskConical, Pencil, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { lookedAt, type UI, useStore } from '../model/store'
import type { ID } from '../model/types'
import { goToPlace } from '../platform/back'
import { keep, kept } from '../platform/kept'
import './example.css'
import { jobSheet, run } from './jobs'

const st = () => useStore.getState()

/** Where the one that is open was opened from. The app's own way back is done with as soon as another page of it is turned to, and the way out of an example is always the same. */
let came: { id: ID; from: NonNullable<UI['from']> } | undefined

/** Out of it, to the page it was opened from and the job that was open there. Another example that was open is gone: nothing of one is kept. */
const close = (id: ID) => {
  const from = came?.id === id ? came.from : undefined
  const job = st().index.some((m) => m.id === from?.project) ? from?.project : undefined
  run(goToPlace(from ? { project: job, ui: from.ui } : { ui: { screen: 'home' } }))
}

async function asThey() {
  const { shareFor } = await import('../model/share')
  const p = st().project
  if (p) await st().viewAsClient(true, shareFor(p))
}

export default function ExampleBar() {
  const p = useStore((s) => s.own ?? s.project)
  const seen = useStore((s) => !!s.own)
  const only = useStore(lookedAt)
  const [told, setTold] = useState(() => !!kept<boolean>('exampleTold'))
  const from = useStore((s) => s.ui.from)
  const id = p?.id
  useEffect(() => {
    // the way back from one page of it to another is not the way out
    if (only && id && from && from.project !== id) came = { id, from }
  }, [only, id, from])
  if (!p?.example || p.shared) return null
  const who = p.client?.name.trim() || 'the customer'
  // from a lesson, the way out is the way back to it, and says so. How a customer sees the job is no part of what is being learned
  const lesson = (from && from.project !== id ? from : came && came.id === id ? came.from : undefined)?.ui.screen === 'learning'
  if (only)
    return (
      <div className="ro-bar example-bar" role="status" data-tour="example">
        {seen ? <Eye size={15} /> : <FlaskConical size={15} />}
        <span className={seen ? 'grow example-who' : 'grow ellipsis'}>
          {seen ? (
            `What ${who} ${/^(mr|mrs|ms|miss|dr)\.? (&|and) /i.test(who) ? 'see' : 'sees'}`
          ) : (
            <>
              An example<span className="example-all">. Everybody in it is made up, and nothing is saved</span>
            </>
          )}
        </span>
        {seen ? (
          <button type="button" className="btn sm" onClick={() => run(st().viewAsClient(false))}>
            <Pencil size={14} className="desk-only" /> Back to the build
          </button>
        ) : (
          <>
            {!lesson && (
              <button type="button" className="btn sm" onClick={() => run(asThey())}>
                <Eye size={14} className="desk-only" />
                {/* the engineers' own is the one where “they” could be whoever is looking: it is said in full where there is room */}
                {p.example === 'trade' ? (
                  <span>
                    As <span className="example-full">the customer sees</span>
                    <span className="example-near">they see</span> it
                  </span>
                ) : (
                  'As they see it'
                )}
              </button>
            )}
            <button type="button" className="btn sm" onClick={() => run(import('../model/examples/open').then((m) => m.keepCopy()))} title="A copy among your own builds, to try things on. It stays on this device.">
              <Copy size={14} className="desk-only" /> Keep a copy
            </button>
          </>
        )}
        {lesson ? (
          <button type="button" className="btn sm primary" onClick={() => close(p.id)}>
            <ArrowLeft size={16} /> Back to the lesson
          </button>
        ) : (
          <button type="button" className="btn sm example-shut" onClick={() => close(p.id)} aria-label="Close the example">
            <X size={16} /> <span className="desk-only">Close</span>
          </button>
        )}
      </div>
    )
  if (seen || told) return null
  return (
    <div className="ro-bar example-bar" role="status" data-tour="example">
      <FlaskConical size={15} />
      <span className="grow ellipsis">
        A copy of an example<span className="example-all">. It stays on this device, and nothing on it counts as yours</span>
      </span>
      <button type="button" className="btn sm" onClick={() => jobSheet({ does: 'copy', job: p.id })} title="The drawing and the wiring, for a real build at another place">
        <span>
          Start a build<span className="example-full"> from it</span>
        </span>
      </button>
      <button
        type="button"
        className="icon-btn sm"
        onClick={() => {
          keep('exampleTold', true)
          setTold(true)
        }}
        aria-label="Put this away"
        title="Put this away"
      >
        <X size={15} />
      </button>
    </div>
  )
}
