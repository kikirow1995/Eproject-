// The bar for going round what the app has pointed out, under the drawing: the plan, 3D or on foot. It says which of them this
// is and what there is to say about it, and it is answered there and then. It says so where one has been put right on the
// drawing itself, and at the end what is left.

import { Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ListChecks, ListTree, Route, Wrench, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useOnePress } from '../certs/pressed'
import { kindSaid, stillOpen, type Fault } from '../elec/faults'
import { readOnly, useStore } from '../model/store'
import { checkedSaid, fixesOf, itIsFine, lookAgain, mayBeFine, putRight, sinceSaid } from './answer'
import { useLots } from './Faults'
import { goStop, leaveRound, spotsOf } from './goRound'
import './round.css'

/** Where one is, when the same places are marked as before: a new list of the same ones would have the whole drawing gone through again. */
const sameSpots = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function RoundBar() {
  useOnePress()
  const at = useStore((s) => s.ui.looking)!
  const ro = useStore(readOnly)
  const lots = useLots(true)
  const { stops, i } = at
  const keys = stops[i]
  const of = (list: readonly Fault[]) => list.filter((f) => keys?.includes(f.key))
  const open = of(lots.on)
  const fine = open.length ? [] : of(lots.checked)
  const here = open.length ? open : fine.length ? fine : of(lots.written)
  const spots = spotsOf(here)
  // what was here a moment ago, to say what it is that has been put right
  const [was, setWas] = useState(here[0])
  if (here.length && here[0] !== was) setWas(here[0])
  // it has been moved, or there is one fewer: the marks go with that
  useEffect(() => {
    const now = useStore.getState().ui.looking
    if (now && !sameSpots(now.at, spots)) useStore.getState().setUi({ looking: { ...now, at: spots } })
  })
  // changed over to the plan, to 3D or to being on foot: it is gone to there as well
  const mode = useStore((s) => s.ui.mode)
  const seenIn = useRef(mode)
  useEffect(() => {
    if (seenIn.current === mode) return
    seenIn.current = mode
    if (here.length) goStop(stops, i, here, mode)
  })
  const [all, setAll] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  /** There is more of it than the two lines that there is room for. */
  const [more, setMore] = useState(false)
  useLayoutEffect(() => {
    const words = box.current?.querySelector('.look-words')
    if (!all) setMore(!!words && words.scrollHeight > words.clientHeight + 2)
  })
  /** The button that was pressed from the keyboard is the one that is on again at the next. */
  const again = useRef<string>(undefined)
  useEffect(() => {
    if (!again.current || document.activeElement !== document.body) return
    ;(box.current?.querySelector<HTMLElement>(`[data-do="${again.current}"]`) ?? box.current?.querySelector('button'))?.focus()
    again.current = undefined
  })

  /** To another of them. The ones that have been answered since they set off are gone past. */
  const go = (to: number, by: 1 | -1 = 1) => {
    const { project: p } = useStore.getState()
    if (!p) return
    setAll(false)
    let n = to
    const there = () => lots.on.filter((f) => stops[n]?.includes(f.key))
    while (stops[n] && !there().length) n += by
    if (n < 0) return
    if (n < stops.length) return goStop(stops, n, there())
    useStore.getState().setUi({ looking: { stops, i: stops.length, at: [] }, target: undefined, highlightCables: [] })
  }
  const next = () => (stops.length > 1 ? go(i + 1) : leaveRound())
  const press = (name: string, fn: () => void) => ({ 'data-do': name, onClick: (e: React.MouseEvent) => ((again.current = e.detail ? undefined : name), fn()) })

  const close = (
    <button type="button" className="icon-btn sm look-x" onClick={() => leaveRound()} aria-label="Stop going round" title="Stop going round. The drawing stays as it is.">
      <X size={17} />
    </button>
  )
  if (!keys) {
    const [bad, warn] = (['fail', 'warn'] as const).map((l) => stillOpen(lots.on.filter((f) => f.level === l)))
    const left = stops.filter((k) => lots.on.some((f) => k.includes(f.key)))
    return (
      <div className="look-bar" ref={box} role="region" aria-label="What was pointed out">
        <div className="look-say">
          <span className="look-what">
            <b>That is all of them</b>
          </span>
          <span className="look-words">{bad + warn ? `Left: ${[bad && plural(bad, 'to put right', 'to put right'), warn && plural(warn, 'to check', 'to check')].filter(Boolean).join(' and ')}.` : 'Nothing is left to put right or to check.'}</span>
        </div>
        <div className="look-do">
          {left.length > 0 && (
            <button type="button" className="btn sm" {...press('again', () => goStop(left, 0, lots.on.filter((f) => left[0].includes(f.key))))}>
              <Route size={16} /> Round again
            </button>
          )}
          <button type="button" className="btn sm primary" {...press('notes', () => leaveRound({ tab: 'notes', noteShow: 'fault' }))}>
            <ListChecks size={16} /> Back to Notes
          </button>
        </div>
        {close}
      </div>
    )
  }
  const [f] = here
  const n = here.length
  const fixes = fixesOf(open)
  const may = mayBeFine(open)
  const count = stops.length > 1 ? `${i + 1} of ${stops.length}` : ''
  const title = !f ? was?.title : n > 1 ? `${n} like this: ${kindSaid(f)}` : f.title
  const fix = !ro && fixes && (
    <button type="button" className={`btn sm look-fix ${f.level === 'fail' ? 'primary' : ''}`} {...press('fix', () => putRight(fixes.list) && next())}>
      <Wrench size={15} /> {fixes.label}
    </button>
  )
  const isFine = !ro && may.length > 0 && may.length === n && (
    <button type="button" className={`btn sm ${fix && f.level === 'fail' ? '' : 'primary'}`} {...press('fine', () => itIsFine(may, { then: next }))}>
      {n > 1 ? <CheckCheck size={16} /> : <Check size={16} />} {n === 1 ? (f.bare ? 'Say why' : 'It is fine') : n === 2 ? 'Both are fine' : `All ${n} are fine`}
    </button>
  )
  return (
    // each of them has buttons of its own, so that a second press in the same place is not an answer to the next one
    <div className={`look-bar ${f ? (fine.length ? 'fine' : f.level) : 'fine'}`} key={i} ref={box} role="region" aria-label="What was pointed out">
      {i > 0 && (
        <button type="button" className="icon-btn sm look-back" onClick={() => go(i - 1, -1)} aria-label="The one before" title="The one before">
          <ChevronLeft size={18} />
        </button>
      )}
      <button type="button" className={`look-say ${all ? 'all' : ''}`} onClick={() => setAll(!all)} aria-expanded={all} title={more && !all ? 'All that there is to say about it' : undefined}>
        <span className="look-what">
          {count && <i>{count}</i>} <b>{title}</b>
          {f?.where && n === 1 && <span> · {f.where}</span>}
        </span>
        <span className="look-words">
          {!f ? 'That is put right.' : f.text}
          {open.length > 0 && f.was && ` ${sinceSaid(f)}`}
          {fine.length > 0 && f.was && ` ${checkedSaid(f.was)}`}
        </span>
        {(more || all) && (all ? <ChevronUp className="look-more" size={16} /> : <ChevronDown className="look-more" size={16} />)}
      </button>
      <div className="look-do">
        {f && open.length > 0 && (f.level === 'fail' ? [fix, isFine] : [isFine, fix]).map((x, j) => x && <span key={j}>{x}</span>)}
        {fine.length > 0 && !ro && (
          <button type="button" className="btn sm" {...press('look', () => lookAgain(fine))}>
            Look again
          </button>
        )}
        {n > 1 && (
          <button type="button" className="btn sm" aria-label="One by one" title="Go to each of these by itself" {...press('each', () => goStop([...stops.slice(0, i), ...here.map((x) => [x.key]), ...stops.slice(i + 1)], i, [f]))}>
            <ListTree size={16} /> <span className="look-wide">One by one</span>
          </button>
        )}
        {stops.length > 1 && (
          <button type="button" className={`btn sm ${f ? '' : 'primary'}`} aria-label="Next" {...press('next', next)}>
            <span className="look-wide">Next</span> <ChevronRight size={16} />
          </button>
        )}
      </div>
      {close}
    </div>
  )
}
