// At the head of the panel of whatever is picked on the drawing: that by itself, with nothing else that is fitted or wired in
// the way; the cable from it to any other place; and a job about it.

import { ClipboardPlus, Eye, Spline } from 'lucide-react'
import { useRole } from '../account/state'
import { canLight } from '../model/scenes'
import { readOnly, useProject, useStore } from '../model/store'
import type { About, NoteOn, NodeRef, Project, Selection } from '../model/types'
import { legFromHere, litFrom, mayMake, newJob, nodeOf, showOnly } from './explaining'

/** What there is a way to see by itself: what is fitted, and what is wired. */
const ALONE = new Set<NoteOn>(['point', 'board', 'asset', 'cable'])

/** What is picked, as something to point out. */
export const aboutPicked = (sel: Selection | undefined): About | undefined => (sel && 'id' in sel ? { t: sel.t as NoteOn, id: sel.id, ...(sel.t === 'roof' ? { part: sel.part } : {}) } : undefined)

const wired = (p: Project, n: NodeRef) => p.cables.some((c) => (c.a.t === n.t && c.a.id === n.id) || (c.b.t === n.t && c.b.id === n.id))

export function ShowThis({ sel }: { sel: Selection }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const only = useStore((s) => s.ui.only?.lit[0])
  const role = useRole()
  const on = aboutPicked(sel)
  if (p.only || !canLight(on)) return null
  const may = mayMake(p, ro, role)
  const alone = ALONE.has(on.t)
  // the ends of cables are the trade's own business
  const from = role === 'customer' ? undefined : nodeOf(p, on)
  const leg = from && wired(p, from) ? from : undefined
  const now = !!only && (only.t === 'thing' ? only.on.id === on.id : only.t === 'leg' && only.cables.length === 1 && only.cables[0] === on.id)
  if (!may && !alone) return null
  return (
    <div className="row wrap show-this" data-tour="show-this">
      {alone && (
        <button className={`btn sm ${now ? 'on' : ''}`} aria-pressed={now} onClick={() => showOnly(now ? undefined : litFrom(p, on))} title={now ? 'Everything else is out of sight. Press to have it back' : 'Put everything else that is fitted or wired out of sight'}>
          <Eye size={15} /> Show only this
        </button>
      )}
      {may && (
        <button className="btn sm" onClick={() => void newJob({ lit: [litFrom(p, on)].filter((x) => !!x) })} title="A new job, with this pointed out in it to begin with">
          <ClipboardPlus size={15} /> New job
        </button>
      )}
      {leg && (
        <button className="btn sm" onClick={() => legFromHere(leg)} title="Then tap where it goes: only the cable between the two is shown">
          <Spline size={15} /> Cable leg from here to…
        </button>
      )}
    </div>
  )
}
