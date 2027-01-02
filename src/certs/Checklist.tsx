// A list of things to go through on a certificate: an inspection schedule, the checks of a visit, or which of a number of
// things apply. Where the form has observations and its list is coded, an item given a code gets an observation of its own,
// and the two are kept in step from both ends: the code can be changed here or on the observation.

import { PenLine, Plus, Trash2 } from 'lucide-react'
import { memo, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { useProject } from '../model/store'
import { typeOn } from '../ui/caret'
import { Modal } from '../ui/kit'
import { mayBeAbsent, type Absent } from './absent'
import { onOneLine, toneOf, withUnit } from './answers'
import { Area } from './Area'
import './certs.css'
import './editor.css'
import type { Data, SetFn } from './EditorParts'
import { addItem, describeItem, halves, inParts, isCrossed, itemsOf, leftIn, outcomeKey, outcomesOf, record, recordRest, removeItem, restDone, restOf, restSays, type List } from './lists'
import { useOneOff } from './once'
import { OBS_KEY, phraseKey } from './phrases'
import { Presses, takesLetters } from './Presses'
import { said } from './said'
import { allItems, askKey, chkKey, isAdded, isCode, itemLabel, numbered, observations, remKey, sayKey, str, type CheckItem, type FormDef } from './schema'

/** What can be done to an item. The same functions for as long as the list is on the screen, so that only the item that changes is drawn again. */
interface Acts {
  put: (it: CheckItem, to: string) => void
  /** Its words, where they are written by hand. */
  word: (it: CheckItem, v: string) => void
  ask: (it: CheckItem, v: string) => void
  remark: (it: CheckItem, v: string) => void
  open: (it: CheckItem, on: boolean) => void
  /** `when` it was pressed. */
  off: (it: CheckItem, when: number) => void
  /** What its observation says. */
  found: (it: CheckItem, i: number, v: string) => void
  see: (i: number) => void
}

interface LineProps {
  sec: List
  it: CheckItem
  /** The number it is shown with. Undefined: nothing on this list has one. */
  label?: string
  v: string
  /** What has been written in by hand: what the item is, beside it, and about it. */
  word: string
  ask: string
  remark: string
  open: boolean
  /** It has just been added, so the keyboard goes to it. */
  start: boolean
  locked: boolean
  /** A template: what an item came to can be on it, and nothing that was read or remarked on one job. */
  bare?: boolean
  /** Its observation: which one, what it is known as, and what it says besides what the item does. Nothing of that last where there are several, as each is written up where they are. */
  obs?: number
  obsAs?: string
  obsSays?: string
  /** What wording typed in its remark is kept under. */
  phrase: string
  act: Acts
}

/** One that says for itself what it is: "Section 3", "Annex D". */
const NAMED = /^(annex|appendix|chapter|clause|figure|part|regulation|section|table)s?\b/i
/** The words of an item, with where they come from and who they are for beside them in small letters. */
function Words({ sec, it }: { sec: List; it: CheckItem }) {
  const by = [sec.clause && it.ref && `${NAMED.test(it.ref) ? '' : `${sec.clause} `}${it.ref}`, it.who && `${sec.who ? `${sec.who} ` : ''}${it.who}`].filter(Boolean).join(' · ')
  return (
    <>
      {it.text}
      {it.ref && !sec.clause && (
        <>
          {' '}
          {/* a short one is not broken over two lines */}
          <span className={`tiny faint ${it.ref.length <= 24 ? 'cx-by' : ''}`}>({it.ref})</span>
        </>
      )}
      {by && (
        <>
          {' '}
          <span className="tiny faint cx-by">{by}</span>
        </>
      )}
    </>
  )
}

/** Something to be written in beside an item, with its unit. */
function Beside({ sec, it, ask, locked, act }: Pick<LineProps, 'sec' | 'it' | 'ask' | 'locked' | 'act'>) {
  if (locked)
    return (
      <div className="small cx-beside">
        <span className="muted">{it.asks}: </span>
        {ask ? withUnit(ask, it.unit) : '—'}
      </div>
    )
  return (
    <label className="cx-beside" data-f={askKey(sec.id, it.no)}>
      <span className="small muted">{it.asks}</span>
      {it.unit ? (
        <span className="with-unit">
          <input className="input" value={onOneLine(ask)} onChange={(e) => act.ask(it, e.target.value)} />
          <span className="unit">{it.unit}</span>
        </span>
      ) : (
        <Area className="input cx-line" rows={1} value={ask} onChange={(v) => act.ask(it, v)} />
      )}
    </label>
  )
}

/** What there is to say about an item, under it. */
function About({ sec, it, v, remark, open, locked, bare, obs, obsAs, obsSays, phrase, act }: LineProps) {
  if (bare) return null
  if (locked) return remark ? <p className="small cx-more">{remark}</p> : null
  const crossed = isCrossed(v)
  const several = obsSays === undefined
  const which = `${several ? 'Observations' : 'Observation'} ${obsAs}`
  return (
    <>
      {obs !== undefined && (
        <div className="cx-more">
          {isCode(v) && !several && <Area className="input cx-line" rows={1} value={obsSays} placeholder="What you found" label={`What was found, item ${it.as || itemLabel(it.no)}`} phrase={OBS_KEY} onChange={(t) => act.found(it, obs, t)} />}
          <button type="button" className="cx-word-btn small" onClick={() => act.see(obs)}>
            {!isCode(v) ? `${which} ${several ? 'are' : 'is'} still on the report` : several ? which : `${which}: where it is, photos`}
          </button>
        </div>
      )}
      {(remark || open || (crossed && obs === undefined)) && (
        <div className="cx-more" data-f={remKey(sec.id, it.no)}>
          <Area className="input cx-line" rows={1} start={open} value={remark} placeholder={crossed ? 'What is wrong' : 'Remark'} label={`Remark on item ${it.as || itemLabel(it.no)}: ${it.text}`} phrase={phrase} onChange={(t) => act.remark(it, t)} />
        </div>
      )}
    </>
  )
}

// at a keyboard a remark is one letter away from the marks, so that Tab stops once at an item (see `keys`)
const Pen = ({ it, open, act }: Pick<LineProps, 'it' | 'open' | 'act'>) => (
  <button type="button" className="icon-btn sm cx-edit" tabIndex={-1} title="Add a remark (R)" aria-label={`Add a remark on ${it.text || 'this item'}`} aria-expanded={open} onClick={() => act.open(it, !open)}>
    <PenLine size={14} />
  </button>
)
const Off = ({ it, act }: Pick<LineProps, 'it' | 'act'>) => (
  <button type="button" className="icon-btn sm cx-edit" title="Remove this item" aria-label={`Remove added item ${itemLabel(it.no)}`} onClick={(e) => act.off(it, e.timeStamp)}>
    <Trash2 size={14} />
  </button>
)
/** The box for one whose words are written in by hand. */
const ByHand = ({ it, word, act, label, start }: Pick<LineProps, 'it' | 'word' | 'act' | 'label' | 'start'>) => (
  <input className="input" autoFocus={start} value={onOneLine(word)} placeholder={it.typed ?? 'Describe the item inspected'} aria-label={isAdded(it.no) ? `Added item ${itemLabel(it.no)}` : `Item ${label || it.no}: ${it.typed ?? it.text}`} onChange={(e) => act.word(it, e.target.value)} />
)

const Line = memo(function Line(props: LineProps) {
  const { sec, it, label, v, word, locked, bare, open, start, act } = props
  const byHand = isAdded(it.no) || (!!it.typed && !locked)
  return (
    <div className="cx-item" data-f={chkKey(sec.id, it.no)} data-no={it.no}>
      {label !== undefined && <span className="cx-no">{label}</span>}
      <div className="cx-words">
        {byHand ? (
          <span className="row" style={{ gap: 4 }}>
            <ByHand it={it} word={isAdded(it.no) ? it.text : word} act={act} label={label} start={start} />
            {!locked && !bare && <Pen it={it} open={open} act={act} />}
            {isAdded(it.no) && <Off it={it} act={act} />}
          </span>
        ) : locked || bare ? (
          <span>
            <Words sec={sec} it={it} />
          </span>
        ) : (
          <button type="button" className="cx-say" tabIndex={-1} title="Add a remark (R)" aria-expanded={open} onClick={() => act.open(it, !open)}>
            <Words sec={sec} it={it} />
            <PenLine className="cx-pen" size={12} aria-hidden />
          </button>
        )}
        {it.covers && !locked && <span className="tiny faint cx-covers">{it.covers}</span>}
        {it.asks && !bare && <Beside {...props} />}
      </div>
      <Presses className={`cx-marks ${outcomesOf(sec, it).length > 5 ? 'cx-lots' : ''}`} options={outcomesOf(sec, it)} on={v} tone={toneOf} label={it.text} onPick={(o) => act.put(it, v === o ? '' : o)} />
      <About {...props} />
    </div>
  )
})

/** One of the things that may apply: the whole line is pressed. */
const Choice = memo(function Choice(props: LineProps) {
  const { sec, it, label, v, word, ask, remark, open, start, locked, bare, act } = props
  const once = useOneOff()
  const byHand = isAdded(it.no) || (!!it.typed && !locked)
  const tick = (e: MouseEvent) => once(e.timeStamp) && act.put(it, v ? '' : sec.outcomes[0])
  const box = <span className="cx-box">{v ? '✓' : ''}</span>
  return (
    <div className={`cx-choice ${v ? 'cx-on' : ''}`} data-f={chkKey(sec.id, it.no)} data-no={it.no}>
      <div className="row" style={{ gap: 4 }}>
        {byHand ? (
          <>
            <button type="button" className="cx-whole cx-only" role="checkbox" aria-checked={!!v} aria-label={it.text || 'This item'} onClick={tick}>
              {box}
            </button>
            <ByHand it={it} word={isAdded(it.no) ? it.text : word} act={act} label={label} start={start} />
          </>
        ) : (
          <button type="button" className="cx-whole" role="checkbox" aria-checked={!!v} onClick={tick}>
            {box}
            {label && <span className="cx-no">{label}</span>}
            <span>
              <Words sec={sec} it={it} />
              {it.covers && !locked && <span className="tiny faint cx-covers">{it.covers}</span>}
            </span>
          </button>
        )}
        {!locked && !bare && v && !remark && <Pen it={it} open={open} act={act} />}
        {isAdded(it.no) && <Off it={it} act={act} />}
      </div>
      {it.asks && (v || ask) && <Beside {...props} />}
      <About {...props} />
    </div>
  )
})

/** A heading in the list, with the rest of what is under it at one press. */
function Head({ sec, it, numbers, rest, onRest }: { sec: List; it: CheckItem; numbers: boolean; /** What is still to be recorded under it. */ rest: readonly CheckItem[]; onRest: (items: readonly CheckItem[], to?: string) => void }) {
  const all = restOf(sec, rest)
  return (
    <div className="cx-headline">
      <span className="cx-title">
        {numbers && <span className="cx-no">{it.as ?? itemLabel(it.no)}</span>}
        <span>
          <Words sec={sec} it={it} />
        </span>
      </span>
      {rest.length > 1 && (
        <span className="cx-rest cx-edit">
          <button type="button" title="Record the rest of this part" aria-label={`${it.text}: ${restSays(sec, rest)}`} onClick={() => onRest(rest)}>
            {restSays(sec, rest, true)}
          </button>
          {sec.outcomes.includes('N/A') && !(all.length === 1 && all[0][0] === 'N/A') && (
            <button type="button" title="Record the rest of this part as not applicable" aria-label={`${it.text}: rest N/A`} onClick={() => onRest(rest, 'N/A')}>
              Rest N/A
            </button>
          )}
        </span>
      )}
    </div>
  )
}

/** Up and down the list, a letter for what an item comes to, and R for a remark on it, for somebody at a keyboard. */
function keys(e: KeyboardEvent<HTMLElement>, press: (no: string, key: string) => boolean): void {
  const on = e.target as HTMLElement
  const row = on.closest<HTMLElement>('[data-no]')
  if (!row || !(on instanceof HTMLButtonElement) || e.ctrlKey || e.metaKey || e.altKey) return
  // words straight after a cross from the mouse are what is wrong with it, and go in the box for that
  const words = e.key.length === 1 && !takesLetters(on) && row.querySelector('textarea')
  if (words) return (e.stopPropagation(), typeOn(words, false))
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-no]')]
    const to = all[all.indexOf(row) + (e.key === 'ArrowDown' ? 1 : -1)]
    const at = [...(on.parentElement?.children ?? [])].indexOf(on)
    const next = on.closest('.outcomes') && to?.querySelectorAll<HTMLElement>('.outcomes > button')[at]
    const stop = next || to?.querySelector<HTMLElement>('.outcomes > [tabindex="0"], .cx-whole')
    if (!stop) return
    e.preventDefault()
    stop.focus()
  } else if (press(row.dataset.no!, e.key)) e.preventDefault()
}

export function Checklist({ form, sec, data, set, hasObs, locked, bare, copy, onSee }: { /** A template: there is no job to look at. */ bare?: boolean; /** Copied from another app: what its original left empty is not still to be recorded, nor filled in with one press. */ copy?: boolean; form: FormDef; sec: List; data: Data; set: SetFn; hasObs: boolean; locked: boolean; /** To an observation, by its place in the list of them. */ onSee?: (i: number) => void }) {
  const p = useProject()
  const [asking, setAsking] = useState(false)
  /** The items whose remark has been asked for. */
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  /** The one that has just been added. */
  const [fresh, setFresh] = useState('')
  const once = useOneOff()
  const items = allItems(sec, data)
  const real = itemsOf(sec, data)
  const left = locked || copy ? [] : leftIn(sec, data, real)
  const sync = hasObs && sec.outcomes.includes('C1')
  const live = useRef({ sec, set, hasObs, onSee })
  live.current = { sec, set, hasObs, onSee }
  const act = useMemo<Acts>(() => {
    const put = (fn: (d: Data, s: List) => void, key?: string) => live.current.set((d) => fn(d, live.current.sec), key)
    const opened = (no: string, on: boolean) =>
      setOpen((x) => {
        const n = new Set(x)
        if (on) n.add(no)
        else n.delete(no)
        return n
      })
    return {
      put: (it, to) => put((d, s) => record(d, s, it, to, live.current.hasObs)),
      word: (it, v) => put((d, s) => (isAdded(it.no) ? describeItem(d, s, it.no, v) : void (d[sayKey(s.id, it.no)] = v)), `say${it.no}`),
      ask: (it, v) => put((d, s) => void (d[askKey(s.id, it.no)] = v), `ask${it.no}`),
      remark: (it, v) => put((d, s) => void (d[remKey(s.id, it.no)] = v), `rem${it.no}`),
      open: (it, on) => opened(it.no, on),
      off: (it, when) => {
        if (!once(when, 'off')) return
        put((d, s) => removeItem(d, s, it, live.current.hasObs))
        // brought back by Undo, it does not ask for the keyboard again
        opened(it.no, false)
        setFresh('')
        said('Item taken off')
      },
      // left empty, it says what the item says
      found: (it, i, v) => put((d) => void (d.obs = observations(d).map((o, n) => (n === i ? { ...o, text: v.trim() ? v : it.text } : o))), `obtext${i}`),
      see: (i) => live.current.onSee?.(i),
    }
  }, [once])
  const rest = (of: readonly CheckItem[], to?: string) => {
    set((d) => recordRest(d, sec, of, to))
    said(restDone(sec, of, to))
  }
  const press = (no: string, key: string): boolean => {
    const it = real.find((x) => x.no === no)
    if (it && key.toLowerCase() === 'r' && !bare && (!sec.pick || data[chkKey(sec.id, no)])) return (act.open(it, true), true)
    const to = it && outcomeKey(key, outcomesOf(sec, it))
    if (to === undefined) return false
    act.put(it!, to)
    return true
  }
  const absent = locked || bare || copy || !p ? [] : mayBeAbsent(form, sec, data, p)
  const under = new Map(inParts(items).flatMap((x) => (x.head && !copy ? [[x.head.no, leftIn(sec, data, x.items)] as const] : [])))
  // an item with one observation against it has the words of that under it. One that is given no code after all still has it,
  // where it has been written up, and says so
  const obs = new Map<string, { i: number; says: string[]; text: string }>()
  if (sync && !locked && onSee)
    for (const { o, i, says } of numbered(observations(data))) {
      if (!o.item || !(isCode(data[chkKey(sec.id, o.item)]) || isCode(o.code))) continue
      const had = obs.get(o.item)
      if (had) had.says.push(says)
      else obs.set(o.item, { i, says: [says], text: o.text })
    }
  const label = (it: CheckItem) => it.as ?? itemLabel(it.no)
  // as wide as the longest number, so that the words have the rest
  const wide = Math.max(0, ...items.filter((it) => !it.note).map((it) => label(it).length))
  const phrase = phraseKey(form.id, 'remarks')

  const draw = (it: CheckItem): ReactNode => {
    if (it.note)
      return (
        <p key={it.no} className="tiny faint cx-inlist">
          {it.text}
        </p>
      )
    if (it.head) return <Head key={`h${it.no}`} sec={sec} it={it} numbers={wide > 0} rest={locked ? [] : (under.get(it.no) ?? [])} onRest={rest} />
    const o = obs.get(it.no)
    const One = sec.pick ? Choice : Line
    return (
      <One
        key={it.no}
        sec={sec}
        it={it}
        label={wide ? label(it) : undefined}
        v={str(data[chkKey(sec.id, it.no)])}
        word={str(data[sayKey(sec.id, it.no)])}
        ask={str(data[askKey(sec.id, it.no)])}
        remark={str(data[remKey(sec.id, it.no)])}
        open={open.has(it.no)}
        start={fresh === it.no}
        locked={locked}
        bare={bare}
        obs={o?.i}
        obsAs={o?.says.join(' and ')}
        obsSays={o?.says.length === 1 ? (o.text.trim() === it.text.trim() ? '' : o.text) : undefined}
        phrase={phrase}
        act={act}
      />
    )
  }
  const [one, two] = sec.cols === 2 ? halves(items) : [items, []]
  const every = restOf(sec, left)
  return (
    <div className={`cx-list ${wide ? '' : 'cx-plain'}`} style={{ '--no': wide ? `${Math.max(2, wide) * 7.4 + 6}px` : '0px' } as CSSProperties}>
      {!sec.pick && !locked && !copy && (
        <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
          <span className="small muted grow">{left.length ? `${left.length} of ${real.length} still to record` : `All ${real.length} items recorded`}</span>
          {left.length > 0 && (
            <span className="row wrap cx-edit" style={{ gap: 6 }}>
              <button type="button" className="btn sm" onClick={() => rest(left)} title="Record every item that has nothing against it yet as what it nearly always is">
                {restSays(sec, left)}
              </button>
              {sec.outcomes.includes('N/A') && !(every.length === 1 && every[0][0] === 'N/A') && (
                <button type="button" className="btn sm" onClick={() => rest(left, 'N/A')}>
                  Rest N/A
                </button>
              )}
            </span>
          )}
        </div>
      )}
      {absent.length > 0 && (
        <button type="button" className="btn sm cx-edit" style={{ marginBottom: 8 }} onClick={() => setAsking(true)}>
          Mark N/A what the build does not have…
        </button>
      )}
      {asking && (
        <AbsentModal
          list={absent}
          onClose={() => setAsking(false)}
          onDone={(nos) => {
            rest(leftIn(sec, data, real.filter((x) => nos.includes(x.no))), 'N/A')
            setAsking(false)
          }}
        />
      )}
      <div className={two.length ? 'cx-two' : undefined} onKeyDown={locked ? undefined : (e) => keys(e, press)}>
        {two.length ? (
          <>
            <div>{one.map(draw)}</div>
            <div>{two.map(draw)}</div>
          </>
        ) : (
          one.map(draw)
        )}
      </div>
      <button type="button" className="btn sm ghost cx-edit" style={{ marginTop: 8 }} onClick={(e) => once(e.timeStamp, 'add') && set((d) => setFresh(addItem(d, sec)))}>
        <Plus size={14} /> Add an item
      </button>
    </div>
  )
}

/** What the job may not have, to be marked N/A in one go. What the project shows is not there starts ticked. */
function AbsentModal({ list, onClose, onDone }: { list: Absent[]; onClose: () => void; onDone: (items: string[]) => void }) {
  const [on, setOn] = useState(() => new Set(list.filter((x) => x.sure).map((x) => x.what)))
  const items = list.filter((x) => on.has(x.what)).flatMap((x) => x.items)
  return (
    <Modal
      title="What does the build not have?"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!items.length} onClick={() => onDone(items)}>
            Mark {items.length} item{items.length === 1 ? '' : 's'} N/A
          </button>
        </>
      }
    >
      <div className="cx-root col gap4">
        <p className="small muted">Ticked ones are not in this build. Untick anything that is really there. Items already recorded are left alone.</p>
        {list.map((x) => (
          <label key={x.what} className="cx-tickrow">
            <input
              type="checkbox"
              checked={on.has(x.what)}
              onChange={() =>
                setOn((s) => {
                  const n = new Set(s)
                  if (!n.delete(x.what)) n.add(x.what)
                  return n
                })
              }
            />
            <span className="grow small">
              No {x.what}
              <span className="tiny faint" style={{ display: 'block' }}>
                {x.items.length === 1 ? 'Item' : 'Items'} {x.says.filter(Boolean).join(', ')}
                {x.sure ? '' : ' · the build does not say'}
              </span>
            </span>
          </label>
        ))}
      </div>
    </Modal>
  )
}
