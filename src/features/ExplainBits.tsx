// The smaller parts of explaining a job step by step: the bar while it is being done, the strip that goes with somebody being
// taken from step to step in the building, and the list of what has been explained on a job.

import { Camera, Check, ChevronLeft, ChevronRight, Clapperboard, Image as ImageIcon, Plus, X } from 'lucide-react'
import { useEffect } from 'react'
import { useRole } from '../account/state'
import { explainName, isDone, notSent, stepName, stepsOf } from '../model/explain'
import { uid } from '../model/ops'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import { fmtDate } from '../ui/kit'
import { finishExplaining, goThrough, inTurn, shoot, shootFile, startExplaining, useShot } from './explaining'
import { PhotoStep } from './Frames'
import { StepPicture } from './Marks'
import { SharedWith } from './SharedWith'
import './explain.css'

/** Along the bottom of the drawing, with the Explain tool in hand. */
export function ExplainBar() {
  const p = useProject()
  const going = useUi().explaining
  const busy = useShot((s) => s.busy)
  const { setUi } = useStore.getState()
  // taken up from the tools, or by its letter
  useEffect(() => {
    if (!going) setUi({ explaining: { id: uid() } })
  }, [going, setUi])
  const there = p.explains?.find((e) => e.id === going?.id)?.steps.length ?? 0
  return (
    <>
      <span className="small bold explain-n">Step {(going?.at ?? there) + 1}</span>
      <button className="btn sm" disabled={busy} onClick={() => void shoot()} title="Take a picture of the view as it is, and point things out on it" data-tour="explain-view">
        <Camera size={16} /> <span className="desk-only">Take this view</span>
        <span className="phone-only">This view</span>
      </button>
      <PhotoStep icon={<ImageIcon size={16} />} label="Photo" title="Use a photo for this step" onFiles={([f]) => void shootFile(f)} />
      <button className={`btn sm ${there ? 'primary' : ''}`} onClick={finishExplaining} data-tour="explain-finish">
        {there ? <Check size={16} /> : <X size={16} />} {there ? 'Finish' : 'Cancel'}
      </button>
    </>
  )
}

/** Over the drawing, while the steps are gone through in the building itself. */
export function ThroughBar() {
  const p = useProject()
  const at = useUi().through
  const { setUi } = useStore.getState()
  const e = at && p.explains?.find((x) => x.id === at.id)
  const s = e?.steps[at!.i]
  if (!at || !e || !s) return null
  const last = at.i >= e.steps.length - 1
  return (
    <div className="only-bar through-bar" role="status" data-tour="through-bar">
      <button className="icon-btn sm" disabled={!at.i} onClick={() => goThrough(e.id, at.i - 1)} aria-label="The step before" title="The step before">
        <ChevronLeft size={18} />
      </button>
      <button className="grow through-say" onClick={() => setUi({ explainId: e.id, explainAt: at.i, through: undefined })} title="See the picture of this step">
        <span className="through-what">
          <b>
            {at.i + 1} of {e.steps.length}
          </b>{' '}
          {stepName(s)}
        </span>
        {s.words && <span className="through-words">{s.words}</span>}
      </button>
      <button className="icon-btn sm" disabled={last} onClick={() => goThrough(e.id, at.i + 1)} aria-label="The next step" title="The next step" data-tour="through-next">
        <ChevronRight size={18} />
      </button>
      <button className="icon-btn sm" onClick={() => setUi({ through: undefined, highlightCables: [] })} aria-label="Close" title="Close">
        <X size={16} />
      </button>
    </div>
  )
}

/** What has been explained on the job that is open, and the way to begin. */
export function ExplainList() {
  const p = useProject()
  const ro = useStore(readOnly)
  const role = useRole()
  const { setUi } = useStore.getState()
  const list = inTurn(p)
  // a customer explains what they would like on their own copy. One that is only to look at is no place for it
  const may = !ro || (role === 'customer' && !!p.shared && !p.shared.look && !p.only)
  if (!may && !list.length) return null
  const begin = p.only ? (
    <PhotoStep
      label="Explain a job with photos"
      className="btn"
      onFiles={([f]) => {
        setUi({ explaining: { id: uid() }, explainId: undefined })
        void shootFile(f)
      }}
    />
  ) : (
    <button className="btn" onClick={() => startExplaining({ id: ro ? notSent(p)?.id : undefined })} data-tour="explain-start">
      {list.length ? <Plus size={16} /> : <Clapperboard size={16} />} Explain a job step by step
    </button>
  )
  if (!list.length) return <div className="row">{begin}</div>
  return (
    <div className="col gap8" data-tour="explain-list">
      <div className="explain-list">
        {list.map((e) => (
          <button key={e.id} className={`explain-card ${isDone(e) ? 'done' : ''}`} onClick={() => setUi({ explainId: e.id, explainAt: Math.max(0, e.steps.findIndex((s) => !s.done)) })}>
            <StepPicture s={e.steps[0]} small />
            <span className="grow">
              <b className="two-lines">{explainName(e)}</b>
              <span className="tiny muted">
                {[stepsOf(e), !ro && e.steps.some((s) => s.done) ? (isDone(e) ? 'all done' : `${e.steps.filter((s) => s.done).length} done`) : '', e.by, fmtDate(e.updated ?? e.created)].filter(Boolean).join(' · ')}
                {!ro && <SharedWith id={e.id} />}
              </span>
            </span>
            <ChevronRight size={18} className="faint" />
          </button>
        ))}
      </div>
      {may && <div className="row">{begin}</div>}
    </div>
  )
}
