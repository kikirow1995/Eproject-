import { ChevronDown, X } from 'lucide-react'
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { holdStill, lookAgain } from '../platform/keyboard'

/** The dialogs open now, the topmost last. */
const layers: symbol[] = []
/** Whether a dialog is open: shortcuts meant for what is behind it are left alone. */
export const dialogOpen = () => layers.length > 0
/** There is one, with nothing over it. */
export const oneDialog = () => layers.length === 1

/**
 * Counts a panel that is not a Modal as a dialog for as long as it is on screen, so that a key pressed in it does nothing to what is behind it.
 * `escape`: what Escape does, wherever on the page the typing is, and with it the Back of a phone, for one that does not hear the key itself.
 */
export function useLayer(escape?: (e: KeyboardEvent) => void) {
  const [now] = useState(() => ({ escape }))
  now.escape = escape
  useEffect(() => {
    const me = Symbol()
    layers.push(me)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !now.escape || layers[layers.length - 1] !== me) return
      // only this one, and not what it was opened from as well
      e.stopImmediatePropagation()
      now.escape(e)
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      layers.splice(layers.indexOf(me), 1)
    }
  }, [now])
}

/** What lies over the page and is no dialog, the last to come up last: the keys go on doing what they do on the page. */
const over: (() => void)[] = []
/** What the Back of a phone does to that, before it goes back a page. */
export const overPage = (): (() => void) | undefined => over[over.length - 1]
/** The Back of a phone does this for as long as there is one, rather than turn the page behind it. */
export function useOver(back: (() => void) | undefined) {
  const [now] = useState(() => ({ back }))
  now.back = back
  const up = !!back
  useEffect(() => {
    if (!up) return
    const me = () => now.back?.()
    over.push(me)
    return () => void over.splice(over.indexOf(me), 1)
  }, [now, up])
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
const isTyping = (el: Element | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button', 'color'].includes(el.type))

/**
 * Dialogs go at the very end of the app, not inside whatever opened them: there, a list that scrolls, a panel that
 * cuts off what sticks out of it or one drawn over something else would take the dialog along with it.
 */
const dialogHome = () => document.querySelector('.app') ?? document.body
/** The dialog that this one was opened from, which it goes on top of. */
const Outer = createContext<{ id: symbol; scrim: RefObject<HTMLDivElement | null> } | undefined>(undefined)

/**
 * A dialog. Escape closes the topmost one only, and Tab stays inside it.
 *
 * `draft` is for a dialog whose contents are lost unless its own button saves
 * them: once something in it has been filled in, or `dirty` says it has been
 * changed, closing it asks first. Most dialogs save as they are typed in and
 * need neither.
 *
 * `onBack` is for a step of it with another one behind: Escape, and the Back of
 * a phone, go to that one, where nothing is lost.
 */
export function Modal(props: { title: ReactNode; onClose: () => void; onBack?: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; draft?: boolean; dirty?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const [home] = useState(dialogHome)
  const [self] = useState(() => ({ id: Symbol(), scrim }))
  const outer = useContext(Outer)
  const typed = useRef(false)
  const [asking, setAsking] = useState(false)
  const [up] = useState(() => performance.now())
  const title = useId()
  const close = () => {
    if (asking) return props.onClose()
    if (props.dirty || (props.draft && typed.current)) return setAsking(true)
    props.onClose()
  }
  const esc = useRef(close)
  esc.current = () => (asking ? setAsking(false) : props.onBack ? props.onBack() : close())

  useEffect(() => {
    const el = box.current
    const me = self.id
    const from = document.activeElement
    // where both come up in the same moment, the one inside is told first
    for (const x of [outer?.id, me]) if (x && !layers.includes(x)) layers.push(x)
    const under = outer?.scrim.current
    if (under && scrim.current && scrim.current.compareDocumentPosition(under) & Node.DOCUMENT_POSITION_FOLLOWING) under.after(scrim.current)
    if (el && !el.contains(from) && layers[layers.length - 1] === me) el.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (layers[layers.length - 1] !== me) return
      if (e.key === 'Escape') {
        e.stopPropagation()
        esc.current()
      } else if (e.key === 'Tab' && el && !document.documentElement.classList.contains('touring')) {
        // round and round what is in the dialog, never out into what is behind it
        const all = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null)
        if (!all.length) return e.preventDefault()
        const at = document.activeElement
        const out = !el.contains(at) || at === el
        if (e.shiftKey ? out || at === all[0] : at === all[all.length - 1] || (out && at !== el)) {
          e.preventDefault()
          all[e.shiftKey ? all.length - 1 : 0].focus()
        }
      }
    }
    window.addEventListener('keydown', onKey, true)
    const free = scrim.current ? holdStill(scrim.current) : undefined
    lookAgain()
    return () => {
      free?.()
      window.removeEventListener('keydown', onKey, true)
      if (layers.includes(me)) layers.splice(layers.indexOf(me), 1)
      // back to the button that opened it, for whoever is working from the keyboard
      if (from instanceof HTMLElement && from.isConnected && !el?.isConnected && !isTyping(from) && document.activeElement === document.body) from.focus({ preventScroll: true })
    }
  }, [self, outer])

  return createPortal(
    <div
      ref={scrim}
      className={`scrim ${props.className ?? ''}`}
      // a box that is being typed in stays the one that is typed in
      onMouseDown={(e) => e.target === e.currentTarget && e.preventDefault()}
      onPointerDown={(e) => {
        // the second press of a double one on the button that opened it is not meant for what is beside it
        if (e.target !== e.currentTarget || e.timeStamp < up + 400) return
        // with the keyboard up on a phone, a tap outside puts that away and nothing else
        const at = document.activeElement
        if (e.pointerType === 'touch' && isTyping(at) && box.current?.contains(at)) (at as HTMLElement).blur()
        else close()
      }}
    >
      <div ref={box} className={`modal ${props.wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={title} tabIndex={-1}>
        <div className="modal-head">
          <h2 className={`grow ${typeof props.title === 'string' ? 'two-lines' : 'ellipsis'}`} id={title}>
            {props.title}
          </h2>
          <button className="icon-btn" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body" onInput={() => (typed.current = true)}>
          <Outer.Provider value={self}>{props.children}</Outer.Provider>
        </div>
        {asking ? (
          <div className="modal-foot asking" role="alert">
            <span className="grow small bold">This has not been saved.</span>
            <button className="btn" onClick={props.onClose}>
              Close without saving
            </button>
            <button className="btn primary" onClick={() => setAsking(false)}>
              Go back to it
            </button>
          </div>
        ) : (
          props.footer && (
            <div className="modal-foot">
              <Outer.Provider value={self}>{props.footer}</Outer.Provider>
            </div>
          )
        )}
      </div>
    </div>,
    home,
  )
}

export function Drawer(props: { title: ReactNode; onClose: () => void; children: ReactNode; side?: 'left' | 'right'; head?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current ? holdStill(box.current) : undefined, [])
  return (
    <>
      <div className="scrim within" onPointerDown={props.onClose} />
      <div ref={box} className={`drawer ${props.side === 'right' ? 'right' : ''}`}>
        <div className="drawer-head">
          <h2 className={`grow ${typeof props.title === 'string' ? 'two-lines' : 'ellipsis'}`}>{props.title}</h2>
          <button className="icon-btn" onClick={props.onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {props.head}
        <div className="drawer-body">{props.children}</div>
      </div>
    </>
  )
}

export function Field(props: { label: ReactNode; children: ReactNode; className?: string; hint?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  // tapping the words puts you in the box they are for, and a screen reader says them
  useEffect(() => {
    const el = box.current?.querySelector('input:not([type=checkbox], [type=radio], [type=range], [type=file]), select, textarea')
    if (el && !el.id && !el.hasAttribute('aria-label')) el.id = id
  })
  return (
    <div ref={box} className={`field ${props.className ?? ''}`}>
      <label htmlFor={id}>{props.label}</label>
      {props.children}
      {props.hint && <span className="tiny faint">{props.hint}</span>}
    </div>
  )
}

export function Text(props: {
  label: ReactNode
  value: string | undefined
  onChange: (v: string) => void
  placeholder?: string
  className?: string
  type?: string
  area?: boolean
  rows?: number
}) {
  return (
    <Field label={props.label} className={props.className}>
      {props.area ? (
        <textarea rows={props.rows ?? 3} value={props.value ?? ''} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} />
      ) : (
        <input type={props.type ?? 'text'} value={props.value ?? ''} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} />
      )}
    </Field>
  )
}

/** The same number on the other side of nought, as it is being typed: with nothing typed yet, or nought, it is the minus that comes first. */
export const otherSide = (text: string): string => {
  const t = text.trim()
  return /^[-−]/.test(t) ? t.slice(1) : Number(t) ? `-${t}` : '-'
}

/**
 * Numeric input that tolerates partial typing ("0.", "-") without fighting the user. The keys that a phone or a tablet puts up for a number
 * have no minus on them, so a box that can hold less than nought has one of its own beside it there.
 */
export function NumInput(props: {
  value: number | undefined
  onChange: (v: number | undefined) => void
  className?: string
  placeholder?: string
  step?: number
  /** The least that it may be. With none, or one below nought, it can be a minus number. */
  min?: number
  dp?: number
  allowEmpty?: boolean
  title?: string
}) {
  const fmt = (v: number | undefined) => (v === undefined || !isFinite(v) ? '' : props.dp !== undefined ? String(Number(v.toFixed(props.dp))) : String(v))
  const [text, setText] = useState(fmt(props.value))
  const focused = useRef(false)
  const box = useRef<HTMLInputElement>(null)
  /** What is to be picked out in the box once it has been drawn again. */
  const pick = useRef<number>(undefined)
  const signed = props.min === undefined || props.min < 0
  useEffect(() => {
    if (!focused.current) setText(fmt(props.value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.value])
  useLayoutEffect(() => {
    if (pick.current === undefined) return
    if (focused.current) box.current?.setSelectionRange(pick.current, text.length)
    pick.current = undefined
  }, [text])
  const typed = (said: string) => {
    const t = said.replace(',', '.').replace('−', '-')
    setText(t)
    if (t.trim() === '') {
      if (props.allowEmpty !== false) props.onChange(undefined)
      return
    }
    const n = Number(t)
    if (isFinite(n) && (props.min === undefined || n >= props.min)) props.onChange(n)
  }
  const turn = () => {
    const el = box.current
    const to = otherSide(text)
    // all of it is picked out when the box is gone into, so that what is typed takes its place: the minus stays, and it is the figures after it that are typed over
    if (el && focused.current) pick.current = el.selectionStart === 0 && el.selectionEnd === text.length ? Number(to.startsWith('-')) : to.length
    else if (!Number(to)) el?.focus()
    typed(to)
  }
  const input = (
    <input
      ref={box}
      className={props.className}
      title={props.title}
      inputMode="decimal"
      value={text}
      placeholder={props.placeholder}
      onFocus={(e) => {
        focused.current = true
        e.target.select()
      }}
      onBlur={() => {
        focused.current = false
        setText(fmt(props.value))
      }}
      onChange={(e) => typed(e.target.value)}
    />
  )
  if (!signed) return input
  return (
    <span className="num-in">
      {input}
      {/* the keys stay up: the box is still the one that is being typed in */}
      <button type="button" className="num-sign" tabIndex={-1} aria-label={text.trim().startsWith('-') ? 'Make it a plus number' : 'Make it a minus number'} title="Plus or minus" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={turn}>
        ±
      </button>
    </span>
  )
}

export function Num(props: {
  label: ReactNode
  value: number | undefined
  onChange: (v: number | undefined) => void
  unit?: string
  className?: string
  placeholder?: string
  min?: number
  dp?: number
  hint?: ReactNode
  required?: boolean
}) {
  return (
    <Field label={props.label} className={props.className} hint={props.hint}>
      <div className={`with-unit ${props.unit === '£' ? 'pound' : ''}`}>
        <NumInput
          value={props.value}
          onChange={(v) => (v === undefined && props.required ? undefined : props.onChange(v))}
          placeholder={props.placeholder}
          min={props.min}
          dp={props.dp}
        />
        {props.unit && <span className="unit">{props.unit}</span>}
      </div>
    </Field>
  )
}

export function Select<T extends string | number>(props: {
  label: ReactNode
  value: T
  onChange: (v: T) => void
  options: readonly (T | { value: T; label: string })[]
  className?: string
  hint?: ReactNode
}) {
  const opts = props.options.map((o) => (typeof o === 'object' ? o : { value: o, label: String(o) }))
  const numeric = typeof props.value === 'number'
  return (
    <Field label={props.label} className={props.className} hint={props.hint}>
      <select value={String(props.value)} onChange={(e) => props.onChange((numeric ? Number(e.target.value) : e.target.value) as T)}>
        {!opts.some((o) => String(o.value) === String(props.value)) && <option value={String(props.value)}>{String(props.value)}</option>}
        {opts.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

export function Toggle(props: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="track" />
      <span>{props.label}</span>
    </label>
  )
}

export function Seg<T extends string>(props: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div className="seg">
      {props.options.map((o) => (
        <button key={o.value} className={o.value === props.value ? 'on' : ''} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Something usually left alone: a line that says how it stands, and opens out to the rest of it. */
export function Fold(props: { title: ReactNode; say?: ReactNode; icon?: ReactNode; start?: boolean; mark?: string; children: ReactNode }) {
  const [open, setOpen] = useState(!!props.start)
  return (
    <>
      <button type="button" className="fold" aria-expanded={open} onClick={() => setOpen(!open)} data-tour={props.mark}>
        {props.icon}
        <span className="grow" style={{ minWidth: 0 }}>
          <b>{props.title}</b>
          {props.say && <span className="tiny muted">{props.say}</span>}
        </span>
        <ChevronDown size={18} />
      </button>
      {open && props.children}
    </>
  )
}

export function Empty(props: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="ico">{props.icon}</div>
      <div className="bold" style={{ color: 'var(--text)', fontSize: 15 }}>
        {props.title}
      </div>
      {props.text && <div style={{ maxWidth: 420 }}>{props.text}</div>}
      {props.children}
    </div>
  )
}

const STATUS_LOOK = { pass: ['ok', 'Pass'], warn: ['warn', 'Check'], fail: ['bad', 'Fail'], open: ['', 'Not wired'], away: ['', 'Put away'] } as const

export function StatusChip(props: { status: keyof typeof STATUS_LOOK; label?: string }) {
  const [cls, word] = STATUS_LOOK[props.status]
  const txt = props.label ?? word
  return <span className={`chip ${cls}`}>{txt}</span>
}

// ───────── Confirm dialog (window.confirm is unavailable in some hosts) ─────────

interface ConfirmState {
  open?: { title: string; text: string; ok: string; danger: boolean; tick?: { label: string; on: boolean }; resolve: (v: boolean, ticked: boolean) => void }
}
/** The question that is up, if one is. */
export const useConfirm = create<ConfirmState>(() => ({}))

export function confirmDialog(title: string, text: string, ok = 'Delete', danger = true): Promise<boolean> {
  return new Promise((resolve) => useConfirm.setState({ open: { title, text, ok, danger, resolve } }))
}

/** The same with one thing to settle about it: how its tick was left, or undefined if the whole thing was called off. */
export function confirmTick(title: string, text: string, tick: { label: string; on: boolean }, ok = 'Delete', danger = true): Promise<boolean | undefined> {
  return new Promise((resolve) => useConfirm.setState({ open: { title, text, ok, danger, tick, resolve: (v, ticked) => resolve(v ? ticked : undefined) } }))
}

export function ConfirmHost() {
  const open = useConfirm((s) => s.open)
  if (!open) return null
  const done = (v: boolean) => {
    open.resolve(v, !!open.tick?.on)
    useConfirm.setState({ open: undefined })
  }
  return (
    <Modal
      title={open.title}
      onClose={() => done(false)}
      footer={
        <>
          <button className="btn" onClick={() => done(false)}>
            Cancel
          </button>
          <button className={`btn ${open.danger ? '' : 'primary'}`} style={open.danger ? { background: 'var(--bad)', borderColor: 'var(--bad)', color: 'var(--bg)' } : undefined} onClick={() => done(true)}>
            {open.ok}
          </button>
        </>
      }
    >
      <div className="col gap12">
        <p className="muted">{open.text}</p>
        {open.tick && <Toggle label={open.tick.label} checked={open.tick.on} onChange={(on) => useConfirm.setState({ open: { ...open, tick: { ...open.tick!, on } } })} />}
      </div>
    </Modal>
  )
}

export function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])
  return [ref, size]
}

/** A screen laid out for one hand. A phone on its side has the width for the menu down the side, and no height to spare for it along the bottom. The same as in the styles. */
export const PHONE = '(max-width: 760px) and (min-height: 521px), (max-width: 519px)'
/** A phone on its side: what lies over a drawing lies over a good half of it. */
export const SIDEWAYS = '(max-height: 520px) and (min-width: 520px)'

/** Whether the screen is like that, now and whenever the phone is turned or the window pulled about. */
export function useScreen(like: string): boolean {
  const [yes, setYes] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(like).matches : false))
  useEffect(() => {
    const mq = window.matchMedia(like)
    const on = () => setYes(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [like])
  return yes
}

export function useIsPhone(): boolean {
  return useScreen(PHONE)
}

export const fmtOhm = (n: number | undefined, dp = 2) => (n === undefined ? '—' : !isFinite(n) ? '∞' : n.toFixed(dp))
/** What writes a date out. It is slow to make, and a list of certificates asks it for hundreds: one is kept for all of them. */
let writer: Intl.DateTimeFormat | undefined
export const fmtDate = (iso: string | undefined) => {
  if (!iso) return '—'
  // a date by itself is that day wherever this is read
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  return isNaN(d.getTime()) ? iso : (writer ??= new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })).format(d)
}
