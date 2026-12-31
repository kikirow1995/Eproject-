// A line the app has put up of its own accord — a check that does not come out, a
// reading that does not add up, something to look at — with what can be said back
// to it: that it is fine, which stays beside it with who said so, or that nobody
// wants to hear of it, which takes it away. The list on the Notes page has the
// same lines, and an answer given here is given there.

import { Check, CircleCheck, X } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { issueKey, type CircuitResult } from '../elec/calc'
import type { Fault, Lots } from '../elec/faults'
import { checkedSaid, getRid, itIsFine, lookAgain, putRight, regSaid } from '../features/answer'
import { listNow, useSeen } from '../features/faultList'
import { isAway, setLoose } from '../model/away'
import { standing } from '../model/checked'
import { readOnly, useHints, useStore } from '../model/store'
import type { Checked, ID, Project } from '../model/types'
import { StatusChip } from './kit'

const act = () => useStore.getState()

export interface What {
  /** What it is known by, and what every one like it is known by. */
  k: string
  kind?: string
  title: string
  text: string
  /** It was worked out from the lengths drawn. */
  measured?: boolean
}
type Level = Fault['level']

const isIt = (k: string) => (f: Fault) => f.key === k || !!f.also?.some((x) => x.key === k)
/** What the list has of a line, so that it is answered once and holds in both places. One that is only ever said in a panel is answered by itself. */
const faultOf = (lots: { on: Fault[]; checked: Fault[] } | undefined, w: What, level: Level): Fault =>
  [...(lots?.on ?? []), ...(lots?.checked ?? [])].find(isIt(w.k)) ?? { key: w.k, kind: w.kind ?? w.k, level, group: 'design', title: w.title, text: w.text, where: '', ...(w.measured ? { measured: true } : {}) }

/** What somebody has said of a line, for as long as it is as it was then. */
export function useAnswered(k: string, text: string): Checked | undefined {
  const was = useStore((s) => s.project?.checked?.[k])
  const lots = useSeen((s) => s.lots)
  return useMemo(() => {
    if (!was || !lots) return was
    if (lots.on.some(isIt(k))) return undefined
    return lots.checked.some(isIt(k)) || standing({ checked: { [k]: was } }, { key: k, text }) === 'checked' ? was : undefined
  }, [was, lots, k, text])
}

/** Whoever was the last to say so, where all that does not come out on a circuit has been looked at and is right as it is. Nothing while there is one line of it that nobody has answered. */
export function allFine(p: Project, r: CircuitResult, lots?: Lots): Checked | undefined {
  if (r.status !== 'fail' && r.status !== 'warn') return undefined
  const mine = (f: Fault) => f.circuitId === r.circuit.id && f.level !== 'info'
  let last: Checked | undefined
  for (const x of r.issues) {
    if (x.level === 'info') continue
    const key = issueKey(r.circuit.id, x)
    let was = p.checked?.[key]
    if (lots) {
      was = lots.checked.find(isIt(key))?.was
      // what no cable reaches is on the list by itself, each at its own place, and answered there
      if (!was && x.code === 'unreached' && ![...lots.on, ...lots.written].some(mine)) was = lots.checked.find(mine)?.was
    }
    // until all of it has been worked out, which is a moment after a job is opened, it goes by what was said of this very line
    else if (standing(p, { ...x, key }) !== 'checked' || (x.level === 'fail' && !was?.why)) return undefined
    if (!was) return undefined
    if (!last || was.at > last.at) last = was
  }
  return last
}

/** How a circuit comes out, in a word. What somebody has looked at and says is right as it is is not red any more, and who that was is behind it. */
export function CircuitChip({ p, r }: { p: Project; r: CircuitResult }) {
  const was = allFine(p, r, useSeen((s) => s.lots))
  return was ? (
    <span className="chip" title={checkedSaid(was)}>
      Checked
    </span>
  ) : (
    <StatusChip status={r.status} />
  )
}

/** "It is fine", or "Look again" for one that somebody has looked at. */
export function FineButton({ level, fine, ...w }: What & { level: Level; fine?: boolean }) {
  const ro = useStore(readOnly)
  if (ro) return null
  return (
    <button
      type="button"
      className="btn sm"
      onClick={(e) => {
        e.stopPropagation()
        void listNow().then((lots) => (fine ? lookAgain : itIsFine)([faultOf(lots, w, level)]))
      }}
    >
      {fine ? (
        'Look again'
      ) : (
        <>
          <Check size={14} /> It is fine
        </>
      )}
    </button>
  )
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
        const { lots } = useSeen.getState()
        const f = faultOf(lots, w, 'warn')
        getRid([f], lots?.on.filter((x) => x.kind === f.kind && x.key !== f.key) ?? [])
      }}
    >
      <X size={15} />
    </button>
  )
}

/** One such line. Nothing at all once it has been put away. */
export function Heed({ level, reg, children, lead, fix, ...w }: What & { level: Level; reg?: string; lead?: ReactNode; children?: ReactNode; /** What puts it right in one press. */ fix?: ReactNode }) {
  // these are for whoever is doing the job: a customer has what the certificate says
  const gone = useStore((s) => !!s.ui.viewAs || !!s.project?.shared || (!!s.project && isAway(s.project, w.k, w.kind, w.measured)))
  const ro = useStore(readOnly)
  const was = useAnswered(w.k, w.text)
  if (gone) return null
  const number = !!reg && /^\d/.test(reg)
  return (
    <div className={`issue ${was ? 'fine' : level}`}>
      {was ? <CircleCheck size={15} className="ok-ink" /> : lead}
      <div className="grow" style={{ minWidth: 0 }}>
        {children ?? w.text}
        {reg && !number && <span className="issue-said">{regSaid(reg)}</span>}
        {was && <span className="issue-said">{checkedSaid(was)}</span>}
        {!ro && (was || level !== 'info') && (
          <div className="issue-do">
            {!was && fix}
            <FineButton {...w} level={level} fine={!!was} />
          </div>
        )}
      </div>
      {number && <span className="reg">{reg}</span>}
      {!was && <RidButton {...w} />}
    </div>
  )
}

/** What a thing's own panel says further down by itself: how a cable is run and what its cores are, what a point reads, and what is overdue. */
const SAID_THERE = /^(r|w|l|s):|^(pz|ad)$/

/** What is open about the thing whose panel this is, on top of what the panel says of it anyway: only for those who want things pointed out as they draw. */
export function OpenHere({ t, id }: { t: string; id: ID }) {
  const hints = useHints()
  const lots = useSeen((s) => s.lots)
  const mine = useMemo(() => (hints && lots ? lots.on.filter((f) => f.level !== 'info' && f.group !== 'observation' && f.target?.t === t && f.target.id === id && !SAID_THERE.test(f.kind)) : []), [hints, lots, t, id])
  if (!mine.length) return null
  return (
    <div className="col gap4">
      {mine.map((f) => (
        <Heed
          key={f.key}
          k={f.key}
          kind={f.kind}
          level={f.level}
          reg={f.reg}
          title={f.title}
          text={f.text}
          measured={f.measured}
          fix={
            f.fix && (
              <button type="button" className="btn sm" onClick={() => putRight([f])}>
                {f.fix.label}
              </button>
            )
          }
        />
      ))}
    </div>
  )
}

/** Stop holding the drawing's lengths against the job, or start again. */
export function setNotToScale(loose: boolean) {
  act().mutate((d) => setLoose(d, loose))
  act().toastUndo(loose ? 'Nothing measured off the drawing is checked now' : 'Lengths off the drawing are checked again')
}
