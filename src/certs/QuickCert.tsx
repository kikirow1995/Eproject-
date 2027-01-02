// The quick way through a certificate: one page over everything, one thing at a time, from the first box that is still
// empty to the signature. What it asks is worked out from the form and from what is on the certificate already, and all that
// is done here is done to the certificate itself, so the whole form shows the same and nothing is lost by closing it.

import { ArrowLeft, ArrowRight, ChevronDown, ChevronLeft, FileCheck2, LayoutList } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKey, type MouseEvent as ReactMouse, type PointerEvent } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { today } from '../model/ops'
import { settingsOn } from '../model/company'
import { useProject, useStore } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { typeOn } from '../ui/caret'
import { Modal, useLayer, useScreen } from '../ui/kit'
import { UndoRedo } from '../ui/Undo'
import './certs.css'
import type { SetCert } from './CertDialogs'
import { checkCertificate, lookOver, type CheckRow } from './check'
import { useCheck } from './EditorBits'
import './editor.css'
import type { SetFn } from './EditorParts'
import { certNo } from './numbering'
import { AGAIN } from './once'
import { WANTED, type At } from './parts'
import { takesLetters } from './Presses'
import { comeTo, FINE, finish, goesOn, Here, hush, isAnswer, isEmpty, isTyping, pressedOn, stops, type Foot, type Quick } from './QuickBits'
import { BoxesStep, LookStep, ResultStep, SignStep, StartsLine, WhoStep } from './QuickBoxes'
import './quickcert.css'
import { FoundStep, ListStep, TableStep } from './QuickLists'
import { CircuitsStep, ReadingsStep, ReadMeanwhile } from './QuickReadings'
import { outcomeKey } from './lists'
import { acceptedOf, beforeIssue } from './looked'
import { keepInStep } from './quickOffers'
import { backTo, beenTo, inWords, nextStep, putUsual, quickSteps, stepAt, type Step } from './quickSteps'
import { layoutOf, pickName } from './forms'
import { boxesFollow, hasSigned, mayBeUnsigned, rolesOn, type FormDef } from './schema'
import { openThisWay } from './way'
import { keepStep, stepLeft } from './whereLeft'

export interface QuickProps {
  cert: Certificate
  form: FormDef
  setCert: SetCert
  /** What somebody has been brought here for: it is gone to once. */
  first?: At
  /** Back to the whole form, and to the part of it that was being done here. */
  onClose: (part?: string) => void
  /** Back to the list of certificates. */
  onLeave: () => void
  /** To a box of the whole form: what the check found, and which of them it is. */
  onBox: (to: At) => void
  /** `accepted`: what was looked at and left as it is. */
  onIssue: (accepted: string[]) => void
}

/** The certificates whose usual answers have been put in while the app has been open: taking that back is not followed by putting them in again. */
const begun = new Set<ID>()

/** Where what the check found is put right, as a step and what to open in it. Undefined: only on the whole form. */
function placeFor({ row }: At, steps: readonly Step[]): [step: string, open: string] | undefined {
  const { field: f = '', section } = row
  if (row.pull || f === 'number') return undefined
  if (section === 'company' || f === 'rev-reason') return ['who', f || 'company']
  const cell = /^b\d+:(?:r\d+:)?(.+)$/.exec(f)
  if (cell) {
    const kind: Step['kind'] = READ.has(cell[1]) ? 'readings' : 'circuits'
    const at = steps.find((x) => x.kind === kind && (!section || x.parts.includes(section))) ?? steps.find((x) => x.kind === 'circuits')
    return at && [at.id, f]
  }
  const box = steps.find((x) => x.boxes.some((b) => b.f.id === f))
  if (box) return [box.id, f]
  const at = steps.find((x) => x.parts.includes(section))
  return at && [at.id, f]
}
/** What is read at a board, and of a circuit: the rest of a schedule is what it is made of. */
const READ = new Set(['zdb', 'ipf', 'polarity', 'phaseSeq', 'spdStatus', 'r1', 'rn', 'r2', 'r1r2', 'r2only', 'irV', 'irLL', 'irLE', 'pol', 'zs', 'rcdMs', 'rcdBtn', 'afdd', 'remarks'])

/** The box that goes by this name: on the page itself, or in the sheet that has been opened over it for what a circuit or a board is made of. The two sizes of a cable are in one box. */
function boxOf(page: HTMLElement, name: string): HTMLElement | undefined {
  const sheet = [...document.querySelectorAll<HTMLElement>('.scrim .modal-body')].pop()
  for (const f of [name, name.replace(/:cpc$/, ':live')])
    for (const at of [page, sheet]) {
      const box = at?.querySelector<HTMLElement>(`[data-box="${CSS.escape(f)}"], [data-f="${CSS.escape(f)}"]`)
      if (box) return box
    }
  return undefined
}

/** The next one after this with nothing in it. */
function ahead(at: HTMLElement | null, from: Element): HTMLElement | undefined {
  const list = at ? stops(at) : []
  const i = list.findIndex((x) => x === from)
  return i < 0 ? undefined : list.slice(i + 1).find(isEmpty)
}
/** What it is called on the page. */
function nameOn(x: HTMLElement): string {
  const short = x.closest('[data-short]')?.getAttribute('data-short')
  if (short) return short
  const by = isAnswer(x) ? x.parentElement! : x
  const id = by.getAttribute('aria-labelledby')
  const label = (id ? document.getElementById(id) : x.id ? document.querySelector(`label[for="${CSS.escape(x.id)}"]`) : null) ?? x.closest('.field')?.querySelector('label')
  const says = (by.getAttribute('aria-label') ?? label?.firstChild?.textContent ?? label?.textContent ?? '').replace(/, observation \d+$/, '').trim()
  // "Next: done" would be the end of it
  return says === 'Done' ? 'done or not' : says
}
/** A phone's keyboard stays up from one box to the next, wherever that is. */
const hold = (e: PointerEvent) => void (isTyping() && e.preventDefault())

/** Two presses on one button that are nearer than this, in thousandths of a second, are one. It is less than for an answer (AGAIN), as somebody may well press their way through what they have not got. */
const SOON = 300

/** Where the steps are all in sight beside the one that is being done. */
const WIDE = '(min-width: 900px) and (min-height: 521px)'
const isWritten = (el: Element | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'file', 'range'].includes(el.type)) || el instanceof HTMLSelectElement
/** The answer a letter stands for: as in the boxes of a schedule, or the one of them that begins with it, or by its place among them. */
function answerFor(key: string, row: Element): HTMLElement | undefined {
  const all = [...row.querySelectorAll<HTMLElement>(':scope > button')]
  const says = all.map((x) => (x.textContent ?? '').trim())
  // it could be either of the two, and one is not the other
  if (key.toLowerCase() === 'n' && says.includes('No') && says.includes('N/A')) return undefined
  const to = outcomeKey(key, says)
  if (to !== undefined) return to ? all[says.indexOf(to)] : all.find((x) => x.getAttribute('aria-pressed') === 'true')
  if (key.length !== 1) return undefined
  const begin = all.filter((_, i) => says[i].toLowerCase().startsWith(key.toLowerCase()))
  return begin.length === 1 ? begin[0] : all[Number(key) - 1]
}

export default function QuickCert({ cert, form, first, setCert: change, onClose, onLeave, onBox, onIssue }: QuickProps) {
  const p = useProject()
  const own = useStore((x) => x.settings)
  const s = useMemo(() => settingsOn(p, own), [p, own])
  const wide = useScreen(WIDE)
  useLayer()
  const late = useCheck(form, cert, p, s.company, true)
  /** What the check says is a moment behind what is typed. Where it has to be known at once, it is asked again there and then. */
  const [asked, setAsked] = useState<{ cert: Certificate; list: CheckRow[] }>()
  const found = asked?.cert === cert ? asked.list : late

  // the parts that come on to it as it is filled in have usual answers of their own
  const live = useRef({ form, change })
  live.current = { form, change }
  const setCert = useCallback<SetCert>(
    (fn, key) =>
      live.current.change((c) => {
        const { form } = live.current
        const was = { ...c.data }
        fn(c)
        // what was written before in a box that is asked for again comes before what it nearly always says
        boxesFollow(form, was, c)
        if (c.usual && !c.usual.off) putUsual(form, c)
        keepInStep(form, was, c.data)
      }, key),
    [],
  )
  const set = useCallback<SetFn>((fn, key) => setCert((c) => fn(c.data), key), [setCert])

  /** The boxes that have been on the screen to be filled in: they stay once they are, until it goes on to another layout. */
  const was = useRef(new Set<string>())
  const layout = layoutOf(cert)
  const laid = useRef(layout)
  if (laid.current !== layout) [laid.current, was.current] = [layout, new Set()]
  /** It is about to have its usual answers put in: what is asked is worked out as it will stand then. */
  const [fresh] = useState(() => !cert.usual && !cert.rev && !begun.has(cert.id))
  const steps = useMemo(() => {
    let as = cert
    if (fresh && !cert.usual) {
      as = { ...cert, data: { ...cert.data } }
      putUsual(form, as)
    }
    return quickSteps(form, as, p, s, { was: was.current, found })
  }, [form, cert, p, s, found, fresh])
  /** What has been on the page where it is looked at, since this was opened. */
  const shown = useRef(new Set<string>())
  const [before] = useState(() => stepLeft(cert.id))
  const seen = useRef(new Set(before?.seen))
  const [at, setAt] = useState(() => backTo(steps, before).id)
  const [start] = useState(() => (before ? '' : at))
  const [trail, setTrail] = useState<string[]>([])
  const [{ open, want, nth }, setTo] = useState<{ open: string; want?: string; nth: number }>({ open: '', nth: 0 })
  const setOpen = useCallback((to: string, thing?: string) => setTo((x) => ({ open: to, want: thing, nth: x.nth + 1 })), [])
  const [foot, setFoot] = useState<Foot>()
  const [all, setAll] = useState(false)
  const i = stepAt(steps, at)
  const step = steps[i]
  const room = useRef<HTMLDivElement>(null)
  useEffect(() => keepStep(cert.id, { at: step.id, seen: [...seen.current] }), [cert.id, step.id])

  useEffect(() => {
    if (!fresh) return
    begun.add(cert.id)
    change((c) => putUsual(form, c))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it is opened
  }, [])
  useEffect(() => {
    for (const x of steps) for (const b of x.boxes) if (b.asked && (b.empty || x === step)) was.current.add(b.f.id)
  }, [steps, step])

  useEffect(() => {
    if (step.kind === 'look') for (const r of found) shown.current.add(r.key)
  }, [step.kind, found])

  const go = useCallback(
    (to: string, box = '', thing?: string) => {
      finish()
      // what a box does once it is left is done before it goes from the screen
      const on = document.activeElement
      if (on instanceof HTMLElement && room.current?.contains(on)) on.blur()
      seen.current.add(step.id)
      hush()
      if (to !== step.id) setTrail((x) => [...x, step.id])
      setAt(to)
      setOpen(box, thing)
      setAll(false)
    },
    [step.id, setOpen],
  )
  const look = useCallback(
    (to: At) => {
      const place = placeFor(to, steps)
      if (place) go(...place, WANTED[to.row.code])
      else onBox(to)
    },
    [steps, go, onBox],
  )
  useEffect(() => {
    if (first) look(first)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it is asked for
  }, [first])

  // ───── the bottom of the page: what comes next, and what was before ─────
  const seenNow = beenTo(steps, [...seen.current, step.id])
  /** With nothing in it to be filled in there can still be something to look at, as where nothing was found: it is not ticked before somebody has been there. */
  const through = (x: Step) => x.done && (!x.look || seenNow.has(x.id))
  const after = nextStep(steps, i, seenNow)
  const last = step.kind === 'sign'
  const to = (id: string) => {
    finish()
    hush()
    seen.current.add(step.id)
    setTrail(trail.slice(0, -1))
    setAt(id)
    setOpen('')
  }
  const whence = trail.length ? () => to(trail[trail.length - 1]) : undefined
  const back = foot?.back ?? whence ?? (i > 0 ? () => to(steps[i - 1].id) : undefined)
  const onward = () => {
    if (steps[after].kind !== 'look') return go(steps[after].id)
    const list = checkCertificate(form, cert, p, undefined, s.company)
    const signing = steps[after + 1]
    setAsked({ cert, list })
    go(list.some((r) => !signing.parts.includes(r.section)) ? steps[after].id : signing.id)
  }
  const next = foot?.next ?? onward
  const signs = form.sections.flatMap((x) => (x.kind === 'signatures' && step.parts.includes(x.id) ? [x] : []))
  const unsigned = last ? signs.flatMap((x) => rolesOn(x, cert.data)).filter((r) => !mayBeUnsigned(r) && !hasSigned(r, cert.data)) : []
  const issue = (onPaper = false) => {
    const all = lookOver(form, cert, p, undefined, s.company)
    const first = beforeIssue(all.open, step.parts, shown.current, onPaper)
    if (first === 'look') return go('look')
    if (first === 'sign') return setOpen('unsigned')
    // a figure that may be right as it is can be answered for in the list, or put right from there
    if (first) return first.stop.can ? go('look') : look({ row: first.stop, i: 0 })
    onIssue(acceptedOf(all))
  }

  // ───── where it opens, and what is typed in first ─────
  useLayoutEffect(() => {
    const el = room.current
    if (!el) return
    if (!open) el.scrollTo({ top: 0 })
    let t = 0
    const come = (tries: number) => {
      const to = open ? boxOf(el, open) : undefined
      if (to) {
        const wanted = want ? to.querySelector<HTMLElement>(want) : undefined
        ;(wanted ?? to).scrollIntoView({ block: 'center' })
        to.classList.remove('cx-flash')
        void to.offsetWidth
        to.classList.add('cx-flash')
        window.setTimeout(() => to.classList.remove('cx-flash'), 1700)
        const first = wanted ?? to.querySelector<HTMLElement>('input, textarea, select, .outcomes > button[tabindex="0"]')
        if (first) comeTo(first, true)
      } else if (!open && window.matchMedia(FINE).matches) {
        // on a phone the keyboard would come up over what is there to be pressed. Where nothing is empty Tab goes to the first thing on the page, and Enter goes on
        comeTo(stops(el).find(isEmpty) ?? el, true)
      } else if (open && tries) t = window.setTimeout(come, 90, tries - 1)
    }
    t = window.setTimeout(come, 30, 8)
    return () => window.clearTimeout(t)
  }, [at, open, want, nth])

  /** Enter goes to the next box, and from the last of them to what comes next; with Ctrl it goes there at once. An answer is chosen by its letter, or by going to it, and that goes on as well. */
  const keys = (e: ReactKey<HTMLDivElement>) => {
    const on = e.target as HTMLElement
    // what is typed in a dialog that a step has opened comes by here as well
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.altKey || !e.currentTarget.contains(on)) return
    const row = on instanceof HTMLButtonElement ? on.closest('.outcomes') : null
    const enter = e.key === 'Enter'
    const ctrl = e.ctrlKey || e.metaKey
    const long = on instanceof HTMLTextAreaElement
    // the question has been come to, and nobody has gone to any of its answers
    const past = enter && !!row?.hasAttribute('data-at')
    if (enter && ctrl && !long) {
      e.preventDefault()
      return last ? undefined : next()
    }
    if (row && !past && !ctrl) {
      const several = row.classList.contains('cx-many')
      if (!takesLetters(on) && e.key.length === 1) return e.preventDefault()
      const to = enter ? on : answerFor(e.key, row)
      if (!to) return
      e.preventDefault()
      const was = to.getAttribute('aria-pressed') === 'true'
      // what an answer brings with it is on the page before the next box is looked for: what was wrong with an item that is crossed, and not the next step
      if (!was || !enter) flushSync(() => to.click())
      // one of several is put down, and there may be more of them: Enter on what is down already goes on
      if (several ? !was || !enter : was && !enter) return to.focus()
    } else if (!enter || (!past && !isWritten(on) && on !== e.currentTarget) || (long && !ctrl && !goesOn(on, e.shiftKey))) return
    e.preventDefault()
    const list = stops(e.currentTarget)
    const now = row ? row.querySelector<HTMLElement>('button[tabindex="0"]') : on
    const k = now ? list.indexOf(now) : -1
    const to = k < 0 ? undefined : list[k + 1]
    if (to) comeTo(to)
    else if (!last) next()
  }
  // on a phone with its keyboard up, Next is what Enter is at a desk: it goes on to the next box here that has nothing in it
  const [typing, setTyping] = useState(false)
  const [coming, setComing] = useState<string>()
  useLayoutEffect(() => {
    const to = typing && document.activeElement ? ahead(room.current, document.activeElement) : undefined
    setComing(to && (nameOn(to) || 'the next box'))
  })
  const press = () => {
    const to = typing && document.activeElement ? ahead(room.current, document.activeElement) : undefined
    if (!to) return next()
    finish()
    if (isAnswer(to) || to instanceof HTMLSelectElement) (document.activeElement as HTMLElement).blur()
    else typeOn(to)
    to.scrollIntoView({ block: 'center' })
  }
  /**
   * A cold or a wet hand presses a thing twice without knowing it. On Next that would pass over a step that nobody has seen, or
   * put the next reading against the wrong circuit, and on an answer it would take it off again.
   */
  const hand = useRef<{ on?: Element; at: number }>({ at: -Infinity })
  const once = (e: ReactMouse) => {
    const on = e.target instanceof Element ? e.target.closest('button') : null
    // one that comes from a key is as it is
    if (!on || !e.detail) return
    if (on !== hand.current.on || e.timeStamp - hand.current.at >= (on.hasAttribute('aria-pressed') ? AGAIN : SOON)) hand.current = { on, at: e.timeStamp }
    else {
      e.preventDefault()
      e.stopPropagation()
    }
  }
  // the phone's own Back, and Escape: to the step before, and from the first of them back to the certificates
  const goBack = useRef(() => {})
  goBack.current = back ?? onLeave
  const goOn = useRef(() => {})
  goOn.current = last ? () => {} : next
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || document.querySelector('.scrim')) return
      // what was pressed last has gone from the page, and with it whatever the keyboard was on
      if (e.key === 'Enter' && document.activeElement === document.body) return goOn.current()
      if (e.key !== 'Escape') return
      if (isWritten(document.activeElement) && e.isTrusted) return (document.activeElement as HTMLElement).blur()
      goBack.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const here: Quick = { form, cert, data: cert.data, p, s, set, setCert, steps, found, today: today(), go, issue, onward, open, nth, look, whence, setFoot }
  const list = (
    <nav className="qk-steps" aria-label="The steps">
      {steps.map((x, k) => (
        <button key={x.id} type="button" className={`${k === i ? 'qk-here' : ''} ${through(x) ? 'qk-done' : ''}`} aria-current={k === i ? 'step' : undefined} onClick={() => go(x.id)}>
          <span className="qk-dot" />
          <span className="cx-grow">
            {x.title}
            <span className="tiny muted">{x.says}</span>
          </span>
        </button>
      ))}
    </nav>
  )
  return createPortal(
    <div
      className="qk cx-root"
      role="dialog"
      aria-label={`${pickName(form)}: ${step.title}`}
      data-tour="quick-fill"
      onClickCapture={once}
      onInput={() => void (hand.current.at = -Infinity)}
      onKeyDownCapture={(e) => {
        // and a key that is held down is pressed once
        if (!e.repeat || e.key !== 'Enter' || e.target instanceof HTMLTextAreaElement) return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <header className="qk-head">
        <button type="button" className="icon-btn" onClick={onLeave} aria-label="Back to certificates">
          <ArrowLeft size={19} />
        </button>
        <div className="qk-name">
          <b>{pickName(form)}</b> <span className="tiny muted">{certNo(cert)}</span>
        </div>
        {/* what was said of the last press is not so any longer */}
        <span className="qk-undo" onClickCapture={hush}>
          <UndoRedo />
        </span>
        <button type="button" className="btn sm" onClick={() => (openThisWay(false), finish(), onClose(step.kind === 'who' ? undefined : step.parts[0]))} data-tour="quick-whole">
          <LayoutList size={15} /> Whole form
        </button>
      </header>
      <div className="qk-body">
        {wide && <aside className="qk-side">{list}</aside>}
        <div className="qk-main-col">
          <button type="button" className="qk-where" onClick={() => setAll(true)} disabled={wide} aria-label={`Step ${i + 1} of ${steps.length}: ${step.title}. See all the steps`}>
            <span className="qk-bar" aria-hidden>
              {steps.map((x, k) => (
                <i key={x.id} className={k === i ? 'qk-here' : through(x) ? 'qk-done' : ''} />
              ))}
            </span>
            <span className="qk-title">
              <span className="qk-t">{step.title}</span>
              <span className="small muted">
                {i + 1} of {steps.length}
              </span>
              {!wide && <ChevronDown size={17} />}
            </span>
          </button>
          <div
            ref={room}
            className="qk-room"
            tabIndex={-1}
            aria-label={step.title}
            onPointerDownCapture={(e) => e.currentTarget.contains(e.target as Node) && pressedOn(e.target)}
            onKeyDown={keys}
            onFocus={(e) => setTyping(isWritten(e.target) && !(e.target instanceof HTMLSelectElement) && !window.matchMedia(FINE).matches)}
            onBlur={(e) => {
              setTyping(false)
              if (e.relatedTarget) e.target.closest('[data-at]')?.removeAttribute('data-at')
            }}
          >
            <Here.Provider value={here}>
              <div key={step.id} className="qk-step">
                {step.id === start && step.kind !== 'who' && !trail.length && <StartsLine />}
                <StepBody step={step} />
              </div>
              <ReadMeanwhile step={step} />
            </Here.Provider>
          </div>
          <footer className="qk-feet">
            {back && (
              <button type="button" className="btn lg" onPointerDown={hold} onClick={back}>
                <ChevronLeft size={18} /> {foot?.backSays ?? 'Back'}
              </button>
            )}
            {last ? (
              <button type="button" className="btn primary lg qk-next" onClick={() => issue()}>
                <FileCheck2 size={18} /> <span className="ellipsis">{unsigned.length ? 'Sign it, then issue it' : 'Issue it'}</span>
              </button>
            ) : (
              <button type="button" className="btn primary lg qk-next" onPointerDown={hold} onClick={press} title={wide ? 'Enter goes to the next box, Ctrl and Enter to what this says' : undefined}>
                {/* where it goes over two lines, the second does not begin with a dash */}
                <span className="ellipsis">{(coming ? `Next: ${coming.length > 3 ? inWords(coming) : coming}` : (foot?.says ?? `Next: ${inWords(steps[after].title)}`)).replace(' — ', '\u00a0— ')}</span> <ArrowRight size={18} />
              </button>
            )}
          </footer>
        </div>
      </div>
      {all && (
        <Modal title={pickName(form)} onClose={() => setAll(false)}>
          <div className="cx-root">{list}</div>
        </Modal>
      )}
    </div>,
    document.querySelector('.app') ?? document.body,
  )
}

function StepBody({ step }: { step: Step }) {
  switch (step.kind) {
    case 'who':
      return <WhoStep step={step} />
    case 'boxes':
      return <BoxesStep step={step} />
    case 'circuits':
      return <CircuitsStep />
    case 'readings':
      return <ReadingsStep step={step} />
    case 'list':
      return <ListStep step={step} />
    case 'table':
      return <TableStep step={step} />
    case 'found':
      return <FoundStep step={step} />
    case 'result':
      return <ResultStep step={step} />
    case 'look':
      return <LookStep />
    case 'sign':
      return <SignStep step={step} />
  }
}
