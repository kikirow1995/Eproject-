// A line the app has put up of its own accord — a check that does not come out, a
// reading that does not add up, something to look at — and the button that gets
// rid of it. Whatever is put away can be brought back, from the message that says
// so or from the list on the Notes page.

import { RotateCcw, Ruler, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { awayFaults, siteFaults, type Fault } from '../elec/readings'
import { awayList, bringAllBack, bringBack, isAway, putAway, putAwayKind, setLoose } from '../model/away'
import { readOnly, useStore } from '../model/store'

const act = () => useStore.getState()

/** Everything of one kind on the job, whether or not it is on this page. */
const alike = (kind: string) => {
  const { project, settings } = act()
  return project ? siteFaults(project, settings.hints).filter((f) => f.kind === kind).length : 0
}

export interface What {
  /** What it is known by, and what every one like it is known by. */
  k: string
  kind?: string
  title: string
  text: string
  /** It was worked out from the lengths drawn. */
  measured?: boolean
}

/** Put one away, with a way back and, where there are more like it, a way to be done with them all. */
export function getRid(w: What) {
  act().mutate((d) => putAway(d, w.k, w.title, w.text))
  const more = w.kind ? alike(w.kind) : 0
  act().toastUndo('Put away', more ? { label: more === 1 ? 'The other one too' : `All ${more} others like it`, run: () => ridOfKind(w.kind!, w.text) } : undefined)
}

export function ridOfKind(kind: string, text: string) {
  act().mutate((d) => putAwayKind(d, kind, text))
  act().toastUndo('Put away everywhere on this job')
}

export function RidButton(w: What) {
  const ro = useStore(readOnly)
  if (ro) return null
  return (
    <button
      type="button"
      className="icon-btn sm rid"
      title="Get rid of this. You can bring it back from Notes."
      aria-label="Get rid of this"
      onClick={(e) => {
        e.stopPropagation()
        getRid(w)
      }}
    >
      <X size={15} />
    </button>
  )
}

/** One such line. Nothing at all once it has been put away. */
export function Heed({ level, reg, children, lead, ...w }: What & { level: 'fail' | 'warn' | 'info'; reg?: string; lead?: ReactNode; children?: ReactNode }) {
  // these are for whoever is doing the job: a customer has what the certificate says
  const gone = useStore((s) => !!s.ui.viewAs || !!s.project?.shared || (!!s.project && isAway(s.project, w.k, w.kind, w.measured)))
  if (gone) return null
  return (
    <div className={`issue ${level}`}>
      {lead}
      <div className="grow" style={{ minWidth: 0 }}>
        {children ?? w.text}
      </div>
      {reg && <span className="reg">{reg}</span>}
      <RidButton {...w} />
    </div>
  )
}

/** Stop holding the drawing's lengths against the job, or start again. */
export function setNotToScale(loose: boolean) {
  act().mutate((d) => setLoose(d, loose))
  act().toastUndo(loose ? 'Nothing measured off the drawing is checked now' : 'Lengths off the drawing are checked again')
}

/** Offered above the faults for as long as any of them come from the lengths drawn. */
export function ScaleOffer({ list }: { list: Fault[] }) {
  const ro = useStore(readOnly)
  const n = list.filter((f) => f.measured).length
  if (ro || !n) return null
  return (
    <button type="button" className="btn scale-offer" onClick={() => setNotToScale(true)}>
      <Ruler size={16} />
      <span>
        <b>Not drawn to scale?</b> Get rid of {n === 1 ? 'the one that comes' : `all ${n} that come`} from the lengths on the drawing
      </span>
    </button>
  )
}

/** What has been put away, each with a way back. */
export function PutAway() {
  const p = useStore((s) => s.project)
  const ro = useStore(readOnly)
  const hints = useStore((s) => s.settings.hints)
  const [open, setOpen] = useState(false)
  const list = useMemo(() => (p ? awayList(p) : []), [p])
  const byScale = useMemo(() => (p?.away?.loose ? awayFaults(p, hints).filter((f) => f.measured).length : 0), [p, hints])
  const n = list.length + (p?.away?.loose ? 1 : 0)
  if (!p || ro || !n) return null
  return (
    <div className="col gap6">
      <div className="row wrap" style={{ gap: 6 }}>
        <button type="button" className="btn ghost sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide what is put away' : `Put away: ${n}`}
        </button>
        {open && (
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              act().mutate((d) => bringAllBack(d))
              act().toastUndo('All brought back')
            }}
          >
            <RotateCcw size={14} /> Bring it all back
          </button>
        )}
      </div>
      {open && (
        <>
          {p.away?.loose && (
            <div className="away-row">
              <div className="grow" style={{ minWidth: 0 }}>
                <b>This drawing is not to scale</b>
                <div className="small muted">Nothing that comes from the lengths on it is pointed out{byScale ? ` (${byScale} just now)` : ''}. A length you type into a circuit is still checked.</div>
              </div>
              <button type="button" className="btn sm" onClick={() => setNotToScale(false)}>
                Bring back
              </button>
            </div>
          )}
          {list.map((x) => (
            <div key={(x.all ? 'all ' : '') + x.key} className="away-row">
              <div className="grow" style={{ minWidth: 0 }}>
                <b>{x.title}</b>
                <div className="small muted">
                  {x.all ? 'All like this: ' : ''}
                  {x.text}
                </div>
              </div>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  act().mutate((d) => bringBack(d, x.key))
                  act().toastUndo('Brought back')
                }}
              >
                Bring back
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
