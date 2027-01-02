// The small parts of the quick way through a certificate: what every step of it can get at, one box with whatever is likely
// to go in it beside it to be pressed, and a line of words that opens to be changed.

import { ChevronDown, ChevronRight } from 'lucide-react'
import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKey, type ReactNode } from 'react'
import { useStore } from '../model/store'
import type { Certificate, Project, Settings } from '../model/types'
import { typeOn } from '../ui/caret'
import { answersOf, toneOf } from './answers'
import type { SetCert } from './CertDialogs'
import type { CheckRow } from './check'
import { READ_AS, tell, USUAL_IN, wiringSays, withRemark } from './circuitAsks'
import { FieldInput, WhichTester, type Data, type SetFn } from './EditorParts'
import { dayTested } from './listed'
import { MINOR, minorLine } from './looks'
import { pickCircuit, pickedCircuit } from './merge'
import type { At } from './parts'
import { along, Presses } from './Presses'
import { workedOut } from './quick'
import { phraseKey, remember } from './phrases'
import { isCircuit, isIn, isKept, isNumber, isPlace, isTime, offersFor, type Group } from './quickOffers'
import { isPlain, nameOn, TESTERS, type Step } from './quickSteps'
import { blank, counted, isExpectedIn, markExpected, str, type FieldDef, type FormDef } from './schema'
import { isAboutTester, keepAboutTester, pickTester } from './testers'

/** What Next does here before it goes on to the next step, and Back before the one before. */
export interface Foot {
  /** What it says: "Next: circuit 4". Undefined: Next goes on to the next step as ever, and only Back is different. */
  says?: string
  next?: () => void
  back?: () => void
  backSays?: string
}
export interface Quick {
  form: FormDef
  cert: Certificate
  data: Data
  p: Project
  s: Settings
  set: SetFn
  setCert: SetCert
  steps: readonly Step[]
  /** What the check found. */
  found: readonly CheckRow[]
  today: string
  /** To a step, and to a box or a line of it where one is named. */
  go: (step: string, open?: string) => void
  /** Out with it, once what comes first has been done. `onPaper`: it is signed on the printed copy. */
  issue: (onPaper?: boolean) => void
  /** To the next step with something in it to do. */
  onward: () => void
  /** What was asked for by name on the way here, and how many times somebody has gone to anything: the same one can be asked for twice. */
  open: string
  nth: number
  /** To where the check says, on this page where it can be and on the whole form where it cannot. */
  look: (to: At) => void
  /** Back to the step that somebody was on before this one. */
  whence?: () => void
  setFoot: (f: Foot | undefined) => void
}
export const Here = createContext<Quick | undefined>(undefined)
export const useQuick = (): Quick => useContext(Here)!

/** While there is more to go through in this step, Next goes on with that. */
export function useFoot(f: Foot | undefined): void {
  const { setFoot } = useQuick()
  const live = useRef(f)
  live.current = f
  const [says, back, backSays] = [f?.next && f.says, !!f?.back, f?.backSays]
  useLayoutEffect(() => {
    setFoot({ ...(says ? { says, next: () => (finish(), live.current?.next?.()) } : {}), ...(back ? { back: () => (finish(), live.current?.back?.()), backSays } : {}) })
    return () => setFoot(undefined)
  }, [setFoot, says, back, backSays])
}

/** What is still to be done to the box somebody is typing in, for when it goes from the screen before it has been left. */
let leaving: (() => void) | undefined
export const finish = (): void => {
  leaving?.()
  leaving = undefined
}
/** Somebody is typing, so that whatever comes next has the keyboard as well. */
export const isTyping = (): boolean => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement
/** A keyboard and a mouse: whoever is there wants to type at once. */
export const FINE = '(hover: hover) and (pointer: fine)'
/** What can be gone to with Enter, in the order it stands on the page: the boxes, and the questions that are answered by pressing. */
export const stops = (at: HTMLElement): HTMLElement[] => [...at.querySelectorAll<HTMLElement>('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([data-spare]), textarea, select, .outcomes > button[tabindex="0"]')].filter((x) => x.offsetParent !== null && !(x as HTMLInputElement).disabled)
export const isAnswer = (x: Element): x is HTMLButtonElement => x instanceof HTMLButtonElement
/** Whether there is nothing in it yet. */
export const isEmpty = (x: HTMLElement): boolean => (isAnswer(x) ? !x.closest('.outcomes')?.querySelector('[aria-pressed="true"]') : !(x as HTMLInputElement).value)
/** Enter goes on to the next box here, so the key for it on a phone's own keyboard says so. It has to before the keyboard comes up. */
const saysNext = (x: unknown): void => {
  if (x instanceof HTMLInputElement && !x.enterKeyHint) x.enterKeyHint = 'next'
}
/** The box of several lines that was come to last, with what it said. */
let cameTo: { box: Element; says: string } | undefined
/** Somebody presses there themselves. */
export const pressedOn = (x: unknown): void => {
  cameTo = undefined
  saysNext(x)
}
/**
 * Whether Enter goes on from a box of several lines as it does from the rest: with nothing in it, or where it has been come to and left as
 * it was. Whoever is writing in it means the next line, as with Shift.
 */
export const goesOn = (x: HTMLTextAreaElement, shift: boolean): boolean => !x.value || (!shift && cameTo?.box === x && cameTo.says === x.value && x.selectionStart === x.value.length)
/**
 * To a box, or to a question. With a question it is that which has been come to, and none of its answers: a letter gives one,
 * or an arrow and Enter, and Enter by itself goes on. Somebody going through with Enter puts down nothing that they have not said.
 */
export function comeTo(x: HTMLElement, still = false): void {
  const row = isAnswer(x) ? x.closest<HTMLElement>('.outcomes') : null
  if (row && isEmpty(x)) row.dataset.at = ''
  saysNext(x)
  typeOn(x, still)
  cameTo = x instanceof HTMLTextAreaElement ? { box: x, says: x.value } : undefined
}
/** The first box with nothing in it, or at a desk the first question with no answer. On a phone only where the keyboard is up already, or it would come up over what is there to be pressed. `words`: only what is typed. Whether there was one. */
export function startIn(at: HTMLElement | null, typing: boolean, words = false): boolean {
  const desk = window.matchMedia(FINE).matches
  if (!at || (!typing && !desk)) return false
  const to = stops(at).find((x) => isEmpty(x) && ((desk && !words) || x instanceof HTMLInputElement || x instanceof HTMLTextAreaElement))
  if (!to) return false
  comeTo(to, true)
  to.scrollIntoView({ block: 'nearest' })
  return true
}

/** In a sheet as on the page: Enter goes to the next box, and from the last of them on. With Ctrl it goes on at once. */
export function enterOn(e: ReactKey<HTMLElement>, on: () => void): void {
  const from = e.target
  const ctrl = e.ctrlKey || e.metaKey
  if (e.key !== 'Enter' || e.repeat || e.nativeEvent.isComposing || e.altKey) return
  if (!(from instanceof HTMLInputElement || from instanceof HTMLSelectElement || (from instanceof HTMLTextAreaElement && (ctrl || goesOn(from, e.shiftKey))))) return
  e.preventDefault()
  const list = stops(e.currentTarget)
  const to = ctrl ? undefined : list[list.indexOf(from) + 1]
  if (to) comeTo(to)
  else on()
}

/** More answers than this are too many to look over, and are picked from a list. */
const MOST = 14
const asked = new WeakMap<FormDef, WeakMap<FieldDef, FieldDef>>()
/** A box as it is asked here: its answers are there to be pressed however many there are, and a figure has the number pad. */
function here(form: FormDef, f: FieldDef): FieldDef {
  const own = asked.get(form) ?? new WeakMap<FieldDef, FieldDef>()
  asked.set(form, own)
  let x = own.get(f)
  if (!x) {
    x = { ...f, label: nameOn(form, f), ...(f.type === 'select' && answersOf(f).length <= MOST ? { type: 'choice' as const } : isNumber(f) ? { type: 'number' as const } : {}) }
    delete x.usual
    own.set(f, x)
  }
  return x
}

/** More sentences than this are a page of them, and go once one has been pressed, so that the next box comes into sight. */
const MANY = 5
/** What is likely to go in a box, to be pressed: what is in it now is marked, and pressing that takes it out again. A few of them stay where they are once one is pressed, so that nothing moves under a finger. */
function Offers({ f, more }: { f: FieldDef; more?: ReactNode }) {
  const { form, cert, data, p, s: now, setCert, today } = useQuick()
  // words are kept as their box is left, and a button for them that came just then would move the next thing from under the finger that is on it
  const [s] = useState(now)
  const [time] = useState(() => new Date().toTimeString().slice(0, 5))
  const [first] = useState(() => str(data[f.id]).trim())
  const [shut, setShut] = useState(!!first)
  const [usual, setUsual] = useState(false)
  const list = offersFor(f, { form, cert, p, s, today, time })
  // what is in it already need not be offered beside it as well
  if (!more && (!list.length || (list.length === 1 && !list[0].put && list[0].says === first && first === str(data[f.id]).trim()))) return null
  const row = (isPlace(f) || isCircuit(f)) && list.length > 4
  const long = f.type === 'area' && list.length > MANY
  // what the one before it brought with it goes, so that nothing of it is left under the name of this one
  const picked = list.some((o) => o.of) ? pickedCircuit(cert, form, p) : undefined
  const chips = (
    <div className={`${row ? 'qk-slide' : 'cx-chips'} qk-offers ${!row && list.length > (f.type === 'date' ? 2 : 4) ? 'qk-many' : ''}`}>
      {long && shut && (
        <button type="button" className="cx-chip" onClick={() => setShut(false)}>
          Others
        </button>
      )}
      {list.map((o) => {
        const put = o.put ?? { [f.id]: o.says }
        const on = o.of ? o.of === picked : isIn(data, put)
        if (long && shut) return null
        return (
          <button
            key={o.says}
            type="button"
            className={`cx-chip ${on ? 'cx-on' : ''}`}
            aria-pressed={on}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              if (o.of) return setCert((c) => pickCircuit(c, form, p, on ? undefined : o.of))
              setCert((c) => {
                if (picked) pickCircuit(c, form, p)
                const d = c.data
                Object.assign(d, on ? Object.fromEntries(Object.entries(put).map(([k, v]) => [k, Array.isArray(v) ? v : ''])) : put)
                if (d.exp) for (const k of Object.keys(put)) markExpected(d, k, false)
              })
              if (long && !on) setShut(true)
              setUsual(!on && isCircuit(f) && Object.entries(put).some(([k, v]) => k !== f.id && !!v))
            }}
          >
            {o.says}
          </button>
        )
      })}
      {more}
    </div>
  )
  return (
    <>
      {chips}
      {usual && <span className="small qk-tell">{USUAL_IN}</span>}
    </>
  )
}

/** The readings of one circuit that stand in boxes of their own, and the column of a schedule that each of them is. */
const AS_READ = new Map(Object.entries(MINOR).flatMap(([col, id]) => (READ_AS[col]?.[1] ? [[id, col] as const] : [])))
/** What there is to say of one of them as it is typed, and what it comes to where the others say. */
function OfReading({ f, col }: { f: FieldDef; col: string }) {
  const { form, data, set } = useQuick()
  const r = minorLine(data)
  const has = (id: string) => form.sections.flatMap((x) => (x.kind === 'fields' ? x.fields.filter((y) => y.id === id) : []))[0]
  // on a Minor Works what is read at the board the circuit is on stands in the box for Ze
  const f0 = { zdb: /\bZdb\b/.test(has('ze')?.label ?? '') ? str(data.ze) : '', ipf: str(data.ipf) }
  const { tone, say } = tell(col, r, { f: f0 }, str(data.earthing) === 'TT')
  const w = blank(data[f.id]) ? workedOut(r, col, f0) : undefined
  return (
    <>
      {w && (
        <button
          type="button"
          className="cx-chip qk-worked qk-self"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() =>
            set((d) => {
              d[f.id] = w.v
              if (has('circuitRemarks')) d.circuitRemarks = withRemark(str(d.circuitRemarks), w.remark)
            })
          }
        >
          Worked out, {w.how}: {w.v} {f.unit}
        </button>
      )}
      {say && <span className={`small qk-tell ${tone ? `qk-say-${tone}` : ''}`}>{say}</span>}
    </>
  )
}

/** One box of the certificate. `under`: what goes under it besides. `headed`: its name is over it already, as the heading of its part, and is not said again. */
export function Box({ f, under, headed }: { f: FieldDef; under?: ReactNode; headed?: boolean }) {
  const { form, data, set, steps, go, today } = useQuick()
  const v = data[f.id]
  const n = f.auto ? counted(f.id, data) : undefined
  if (n !== undefined)
    return (
      <div className="qk-box" data-box={f.id}>
        <div className="field">
          <label>{f.label}</label>
          <div className="cx-counted">{n}</div>
        </div>
      </div>
    )
  // whoever read R2 alone has a box for it, and nobody else is asked
  const r2 = f.id === 'r1r2' && blank(v) && blank(data.r2) ? steps.find((x) => x.boxes.some((b) => b.f.id === 'r2')) : undefined
  const put = (to: unknown) =>
    set((d) => {
      d[f.id] = to
      // what is typed is what was found
      if (d.exp) markExpected(d, f.id, false)
    }, f.id)
  const { setSettings } = useStore.getState()
  // what is the same on the next one is kept once the box is left
  const keep = isAboutTester(f.id) ? (x: Settings) => keepAboutTester(x, str(data.instMft), str(v)) : isKept(f) ? (x: Settings) => void remember(x, phraseKey(form.id, f.id), str(v), 2) : undefined
  return (
    <div
      className={`qk-box ${headed ? 'qk-headed' : ''} ${isNumber(f) || isTime(f) ? 'qk-num' : f.type === 'date' ? 'qk-date' : ''} ${(f.unit?.length ?? 0) > 7 ? 'qk-longunit' : ''}`}
      data-box={f.id}
      data-short={READ_AS[AS_READ.get(f.id) ?? '']?.[0]}
      onBlur={keep ? (e) => e.target instanceof HTMLInputElement && !blank(v) && setSettings(keep) : undefined}
    >
      <FieldInput
        f={here(form, f)}
        formId={form.id}
        value={v}
        expected={isExpectedIn(data, f.id)}
        onChange={put}
        quick={
          <>
            <Offers f={f} more={r2 && <button type="button" className="cx-chip" onClick={() => go(r2.id, 'r2')}>R2 instead</button>} />
            {f.id === 'instMft' && <WhichTester value={str(v)} pat={form.id === 'pat'} day={dayTested(data, today)} onPick={(x) => set((d) => pickTester(useStore.getState().settings, d, x, form.id === 'pat'))} all={TESTERS.some((id) => id !== f.id && str(data[id]).trim() && str(data[id]) !== str(v)) ? () => set((d) => void TESTERS.forEach((id) => (d[id] = d.instMft))) : undefined} />}
            {AS_READ.has(f.id) && <OfReading f={f} col={AS_READ.get(f.id)!} />}
            {f.id === 'wiringType' && !!wiringSays(str(v)) && <span className="small qk-tell">{wiringSays(str(v))}</span>}
            {under}
          </>
        }
      />
    </div>
  )
}

/** What a heading has before its colon, where it has one: "Bonded: gas installation pipes". */
const before = (f: FieldDef): string => /^([^:]{3,40}): /.exec(f.label)?.[1] ?? ''
const capital = (x: string) => x[0].toUpperCase() + x.slice(1)
const isTickOrNa = (f: FieldDef): boolean => f.type === 'check' && !!f.na
/** The box to write in what else there is, under the same heading as those that are only pressed. */
const otherOf = (form: Pick<FormDef, 'sections'>, f: FieldDef): FieldDef[] => form.sections.flatMap((x) => (x.kind === 'fields' ? x.fields.filter((y) => y.type === 'text' && before(y) === before(f)) : []))
/** Several of the same thing, each there or not: what there is is pressed, and one press more says that there are none of the rest. `whole`: what says so of all of them, and of more besides. */
function WhichOf({ fields, whole }: { fields: readonly FieldDef[]; whole?: Group }) {
  const { form, data, set } = useQuick()
  const id = useId()
  const is = (f: FieldDef) => (data[f.id] === true || data[f.id] === 'Yes' ? 'yes' : str(data[f.id]).trim())
  const open = fields.filter((f) => !is(f))
  // whoever says that there are none of them says it of the box for any other as well
  const none = open.length < fields.length ? open : [...open, ...otherOf(form, fields[0]).filter((f) => blank(data[f.id]))]
  return (
    <div className="qk-box">
      <div className="field">
        <label id={id}>
          {before(fields[0])}
          <span className="cx-unit"> · one or more</span>
        </label>
        <div className="outcomes cx-answers cx-many" role="group" aria-labelledby={id} onKeyDown={along}>
          {fields.map((f, k) => {
            const v = is(f)
            return (
              <button key={f.id} type="button" className={v === 'yes' ? 'on cx-any' : v ? 'qk-not' : ''} aria-pressed={v === 'yes'} aria-label={v && v !== 'yes' ? `${f.label}: ${v}` : undefined} tabIndex={k ? -1 : 0} data-box={f.id} onClick={() => set((d) => void (d[f.id] = v === 'yes' ? '' : true))}>
                {capital(f.label.slice(before(f).length + 2))}
              </button>
            )
          })}
        </div>
        {(whole || open.length > 0) && (
          <div className="cx-chips qk-offers">
            {whole ? (
              <WholeOf of={whole} className="cx-chip" />
            ) : (
              <button type="button" className="cx-chip" onClick={() => set((d) => void none.forEach((f) => (d[f.id] = 'N/A')))}>
                N/A for {open.length === fields.length ? 'all of them' : open.length === 1 ? 'the other one' : `the other ${open.length}`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/** What stands or falls together, where there is nothing of the kind. */
function WholeOf({ of: x, className }: { of: Group; className: string }) {
  const { set } = useQuick()
  return (
    <button type="button" className={className} onClick={() => (set((d) => void Object.assign(d, x.put)), told(`${x.says}: ${several(Object.keys(x.put).length, 'box', 'boxes')}`))}>
      {x.says}
    </button>
  )
}

/** Boxes one after another. Plain ticks that stand together are pressed in a row. `head`: the heading they are under. `groups`: what can be said of several of them in one press, each over the first of its own. */
export function BoxList({ fields, head, groups = [], under }: { fields: readonly FieldDef[]; head?: string; groups?: readonly Group[]; under?: (f: FieldDef) => ReactNode }) {
  const { form, data, set } = useQuick()
  const out: ReactNode[] = []
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i]
    const whole = groups.find((x) => x.at === f.id)
    if (isTickOrNa(f) && before(f)) {
      let n = i
      while (fields[n + 1] && isTickOrNa(fields[n + 1]) && before(fields[n + 1]) === before(f)) n++
      if (n - i >= 2) {
        out.push(<WhichOf key={f.id} fields={fields.slice(i, n + 1)} whole={whole} />)
        i = n
        continue
      }
    }
    if (whole)
      out.push(
        <div key={whole.says} className="qk-presses">
          <WholeOf of={whole} className="btn sm" />
        </div>,
      )
    if (!isPlain(f)) {
      out.push(<Box key={f.id} f={f} under={under?.(f)} headed={!i && nameOn(form, f) === head} />)
      continue
    }
    const row = [f]
    while (fields[i + 1] && isPlain(fields[i + 1])) row.push(fields[++i])
    out.push(
      <div key={f.id} className="qk-box qk-ticks outcomes cx-answers cx-many" role="group" onKeyDown={along}>
        {row.map((x, k) => {
          const on = data[x.id] === true || data[x.id] === 'Yes'
          return (
            <button key={x.id} type="button" className={on ? 'on cx-any' : ''} aria-pressed={on} tabIndex={k ? -1 : 0} data-box={x.id} onClick={() => set((d) => void (d[x.id] = !on))}>
              {x.label}
            </button>
          )
        })}
      </div>,
    )
  }
  return <div className="qk-boxes">{out}</div>
}

// ───────── One box of a line ─────────

export interface Press {
  says: string
  v: string
  /** In full, where there is little room for it. */
  title?: string
}
/** A small box with its name before it, and what is likely to go in it after it. `leave`: what is done to what was typed once it is. */
export function ReadBox({ label, unit, value, onChange, onPress = onChange, leave, presses = [], tone, say, exp, wide, long, mark, number = true, date, more, spare }: { label: ReactNode; unit?: string; value: string; onChange: (v: string) => void; /** Where one that is pressed does more than put in what it says. */ onPress?: (v: string) => void; leave?: (v: string) => void; presses?: readonly Press[]; tone?: 'ok' | 'warn' | 'bad'; say?: ReactNode; exp?: boolean; wide?: boolean; /** What is said at length: as many lines as it takes, so that all of it can be read while it is typed. */ long?: boolean; mark?: string; number?: boolean; date?: boolean; more?: ReactNode; /** Empty more often than not: Next and Enter pass over it. */ spare?: boolean }) {
  const id = useId()
  const live = useRef({ value, leave })
  live.current = { value, leave }
  const day = date && (!value || /^\d{4}-\d{2}-\d{2}$/.test(value))
  const chips = presses.length > 0 || !!more
  return (
    <div className={`qk-read ${wide ? 'qk-wide' : ''} ${day ? 'qk-dated' : ''} ${chips ? '' : 'qk-bare'}`} data-box={mark}>
      <label htmlFor={id}>{label}</label>
      <span className={`with-unit ${tone ? `qk-is-${tone}` : ''}`}>
        {long ? (
          <textarea id={id} className="input" rows={Math.min(6, 1 + Math.floor(value.length / 38))} data-spare={spare || undefined} value={value} onFocus={() => (leaving = () => live.current.leave?.(live.current.value))} onBlur={finish} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input
            id={id}
            type={day ? 'date' : 'text'}
            className={`input ${exp ? 'cx-exp' : ''}`}
            inputMode={number && !day ? 'decimal' : undefined}
            autoComplete="off"
            data-spare={spare || undefined}
            value={value}
            onFocus={() => (leaving = () => live.current.leave?.(live.current.value))}
            onBlur={finish}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
        {unit && <span className="unit">{unit}</span>}
      </span>
      {chips && (
        <span className="qk-side-of">
          {presses.map((x) => (
            <button key={x.says} type="button" className={`cx-chip ${value === x.v ? 'cx-on' : ''}`} title={x.title} aria-label={x.title} aria-pressed={value === x.v} onPointerDown={(e) => e.preventDefault()} onClick={() => onPress(value === x.v ? '' : x.v)}>
              {x.says}
            </button>
          ))}
          {more}
        </span>
      )}
      {say && <span className={`small qk-tell ${tone ? `qk-say-${tone}` : ''}`}>{say}</span>}
    </div>
  )
}
/** The same for what is only ever one of a few things. */
export function PressRow({ label, options, value, onChange, mark, say, fact }: { label: ReactNode; options: readonly string[]; value: string; onChange: (v: string) => void; mark?: string; say?: ReactNode; fact?: boolean }) {
  const id = useId()
  // more of them than there is room for beside the name have the whole line
  const over = options.length > 4 || options.join('').length > 26
  return (
    <div className={`qk-read qk-pressed ${over ? 'qk-over' : ''}`} data-box={mark}>
      <span className="qk-lab" id={id}>
        {label}
      </span>
      <Presses className="cx-answers" options={options} on={value} by={id} tone={(o) => toneOf(o, fact)} onPick={(o) => onChange(value === o ? '' : o)} />
      {say && <span className="small qk-tell qk-say-bad">{say}</span>}
    </div>
  )
}

/** The rooms of the job, and wherever else things have been put on this certificate: in one row, that goes along under a finger. */
export function Places({ on, list, onPick, onWrite, label = 'Places' }: { on: string; list: readonly string[]; onPick: (v: string) => void; /** Somewhere that is not one of them. */ onWrite?: () => void; label?: string }) {
  if (!list.length) return null
  return (
    <div className="qk-slide" role="group" aria-label={label}>
      {list.map((x) => (
        <button key={x} type="button" className={`cx-chip ${on === x ? 'cx-on' : ''}`} aria-pressed={on === x} onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(on === x ? '' : x)}>
          {x}
        </button>
      ))}
      {onWrite && (
        <button type="button" className="cx-chip" onClick={onWrite}>
          Somewhere else
        </button>
      )}
    </div>
  )
}

/** One of a few big things to press: what it does, and a word about it. */
export function Big({ icon, title, say, onClick, main }: { icon?: ReactNode; title: ReactNode; say?: ReactNode; onClick: () => void; main?: boolean }) {
  return (
    <button type="button" className={`qk-big ${main ? 'qk-main' : ''}`} onClick={onClick}>
      {icon && <span className="qk-ico">{icon}</span>}
      <span className="cx-grow">
        <b>{title}</b>
        {say && <span className="small muted">{say}</span>}
      </span>
      <ChevronRight size={18} className="qk-to" />
    </button>
  )
}

/** Something that is known already, in words: pressed to be changed. */
export function Known({ label, says, onClick, strong }: { label: ReactNode; says: ReactNode; onClick?: () => void; strong?: boolean }) {
  return (
    <button type="button" className={`qk-known ${strong ? 'qk-strong' : ''}`} onClick={onClick} disabled={!onClick}>
      <span className="small muted">{label}</span>
      <span className="qk-says">{says}</span>
    </button>
  )
}

/** A line that opens to the rest of it. */
export function More({ say, n, start, children, mark }: { say: ReactNode; n?: ReactNode; start?: boolean; children: ReactNode; mark?: string }) {
  const [open, setOpen] = useState(!!start)
  return (
    <div className={`qk-more ${open ? 'qk-open' : ''}`} data-more={mark}>
      <button type="button" className="qk-morebtn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="cx-grow">{say}</span>
        {n !== undefined && <span className="small muted">{n}</span>}
        <ChevronDown size={17} />
      </button>
      {open && <div className="qk-inside">{children}</div>}
    </div>
  )
}

export const several = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
/** What has just been done, for a moment: Undo is at the top of this page all the time. */
export const told = (text: string): void => {
  saying = text
  useStore.getState().toast(text, 2600)
}
let saying = ''
/** What was said about a press in one step is not left lying over the name of the next. Anything else that is said stays, as that it could not be saved, or that a board has been read from its photos. */
export const hush = (): void => {
  const now = useStore.getState().said
  if (now && (now.text === saying || now.undo || now.more?.label === 'Undo')) useStore.setState({ said: undefined })
  saying = ''
}
