// The ordinary pieces every page is made of.

import { Check, ChevronRight, CircleAlert, CircleCheck, Eye, EyeOff, Info, Minus, Plus, Search as SearchIcon, TriangleAlert, X } from 'lucide-react'
import { type ButtonHTMLAttributes, type ComponentProps, type CSSProperties, type InputHTMLAttributes, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useFile } from '../data/files'
import { useCp, useRow } from '../data/store'
import { STATUS } from '../model/jobs'
import { penceOf, typed } from '../model/money'
import type { ID, Staff, Status } from '../model/types'
import { cls } from './cls'
import { close as closeTop, open } from './nav'

/** The time now, looked at again every so often. */
export function useNow(every = 30000): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(t)
  }, [every])
  return now
}

export interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** What it is for: `main` is the one thing to do here. */
  as?: 'lead' | 'soft' | 'plain' | 'bad' | 'stop' | 'second'
  small?: boolean
  big?: boolean
  full?: boolean
  busy?: boolean
  /** Only a picture on it: its name is said, and shown when pointed at. */
  icon?: string
}
export function Btn({ as, small, big, full, busy, icon, className, children, ...rest }: BtnProps) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} aria-busy={busy || undefined} aria-label={icon ?? rest['aria-label']} title={icon ?? rest.title} className={cls('cp-btn', as, small && 'mini', big && 'big', full && 'full', icon && 'icon', className)}>
      {children}
    </button>
  )
}
export const LinkBtn = ({ as, small, full, icon, className, ...rest }: ComponentProps<'a'> & { as?: BtnProps['as']; small?: boolean; full?: boolean; icon?: string }) => (
  <a {...rest} aria-label={icon ?? rest['aria-label']} title={icon ?? rest.title} className={cls('cp-btn', as, small && 'mini', full && 'full', icon && 'icon', className)} />
)

export function Card({ title, more, children, className, as: As = 'section', ...rest }: { title?: ReactNode; more?: ReactNode; children?: ReactNode; className?: string; as?: 'section' | 'div' | 'article'; style?: CSSProperties }) {
  return (
    <As className={cls('cp-card', className)} {...rest}>
      {(title || more) && (
        <div className="cp-card-head">
          {title && <h2 className="cp-h">{title}</h2>}
          {more}
        </div>
      )}
      {children}
    </As>
  )
}
export const Head = ({ title, under, children, always }: { title: ReactNode; under?: ReactNode; children?: ReactNode; always?: boolean }) => (
  <header className="cp-head">
    <div className="cp-grow">
      <h1 className={cls('cp-title', always && 'always')}>{title}</h1>
      {under && <div className="cp-2" style={{ marginTop: 5 }}>{under}</div>}
    </div>
    {children && <div className="cp-btns">{children}</div>}
  </header>
)
export const Item = ({ press, act, children, className, go = true, ...rest }: { press?: () => void; /** A button of its own at the end of it. */ act?: ReactNode; children: ReactNode; className?: string; go?: boolean; style?: CSSProperties }) =>
  press && act ? (
    <div className={cls('cp-item press', className)} {...rest}>
      <button type="button" className="cp-item-in" onClick={press}>{children}</button>
      {act}
    </div>
  ) : press ? (
    <button type="button" className={cls('cp-item', className)} onClick={press} {...rest}>
      {children}
      {go && <ChevronRight size={18} className="cp-go" />}
    </button>
  ) : (
    <div className={cls('cp-item', className)} {...rest}>
      {children}
    </div>
  )

export function Seg<T extends string>({ value, set, options, full, label }: { value: T; set: (v: T) => void; options: [T, ReactNode][]; full?: boolean; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current!
    const on = el.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!on || el.scrollWidth <= el.clientWidth) return
    const [a, b] = [el.getBoundingClientRect(), on.getBoundingClientRect()]
    el.scrollLeft += b.left - a.left - (a.width - b.width) / 2
  }, [value])
  return (
    <div ref={box} className={cls('cp-seg', full && 'full')} role="group" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => set(v)}>
          {name}
        </button>
      ))}
    </div>
  )
}
/** What was asked for, if it is one of these; if not, the first of them. */
export const oneOf = <T extends string>(asked: string | undefined, all: readonly T[], first: T = all[0]): T => (all.includes(asked as T) ? (asked as T) : first)
export const Chip = ({ on, press, children, className }: { on?: boolean; press: () => void; children: ReactNode; className?: string }) => (
  <button type="button" className={cls('cp-chip', className)} aria-pressed={on} onClick={press}>
    {children}
  </button>
)
/** A name over something to choose from. */
export const Named = ({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) => (
  <div className="cp-field">
    <span className="cp-label">{label}{optional && <span className="cp-3">Optional</span>}</span>
    {children}
  </div>
)
/** One of a few, each a button of its own, under its name. */
export const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <Named label={label}>
    <div className="cp-chips" role="group" aria-label={label}>{children}</div>
  </Named>
)
/** Pick one of some words, or type another. */
export function Pick({ value, set, options, label }: { value: string; set: (v: string) => void; options: string[]; label: string }) {
  return (
    <div className="cp-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <Chip key={o} on={o === value} press={() => set(o === value ? '' : o)}>
          {o}
        </Chip>
      ))}
    </div>
  )
}

const LOOKS: Record<Status, string> = { new: 'warn', booked: 'info', going: 'on', unfinished: 'bad', finished: 'good', closed: '', cancelled: 'line' }
export const StatusPill = ({ status }: { status: Status }) => <span className={cls('cp-pill', LOOKS[status])}>{STATUS[status].name}</span>
export const Pill = ({ look, children }: { look?: 'good' | 'warn' | 'bad' | 'info' | 'on' | 'line'; children: ReactNode }) => <span className={cls('cp-pill', look)}>{children}</span>

export const colourOf = (s: Pick<Staff, 'colour'> | undefined): string => `var(--p${(s?.colour ?? 0) % 8})`
export const initials = (name: string): string => {
  const w = name.trim().split(/\s+/)
  return ((w[0]?.[0] ?? '?') + (w.length > 1 ? (w.at(-1)![0] ?? '') : '')).toUpperCase()
}
export const firstName = (s: Pick<Staff, 'name'> | undefined): string => s?.name.trim().split(/\s+/)[0] || 'Unknown'
export function Face({ who, size }: { who: ID | null | undefined; size?: 's' | 'l' | 'xl' }) {
  const s = useRow('staff', who)
  const url = useFile(s?.photo)
  const [bad, setBad] = useState<string>()
  return (
    <span className={cls('cp-face', size)} style={{ '--who': s ? colourOf(s) : undefined } as CSSProperties} title={s?.name}>
      {url && url !== bad ? <img src={url} alt="" onError={() => setBad(url)} /> : <span aria-hidden="true">{s ? initials(s.name) : '?'}</span>}
    </span>
  )
}
export const Faces = ({ who, size = 's' }: { who: ID[]; size?: 's' }) => (
  <span className="cp-faces">
    {who.slice(0, 4).map((w) => (
      <Face key={w} who={w} size={size} />
    ))}
    {who.length > 4 && <span className={cls('cp-face', size)}>+{who.length - 4}</span>}
  </span>
)
export function Name({ who, first, me = true }: { who: ID | null | undefined; first?: boolean; me?: boolean }) {
  const s = useRow('staff', who)
  const mine = useCp((x) => x.me.id)
  return <>{me && who === mine ? 'You' : s ? (first ? firstName(s) : s.name) : 'Former employee'}</>
}

/** A long list a part at a time: as much of it as is to be shown, and a button for more. `of` is what they are, where that is not plain. */
export function useSome<T>(list: T[], n: number, of = ''): [T[], ReactNode] {
  const [most, setMost] = useState(n)
  if (list.length <= most) return [list, null]
  return [
    list.slice(0, most),
    <button key="more" type="button" className="cp-show-more" onClick={() => setMost(most + n * 2)}>
      Show more<span className="cp-3 cp-sm cp-num">{most} of {list.length} {of}</span>
    </button>,
  ]
}

const NOTES = { warn: TriangleAlert, bad: CircleAlert, info: Info, good: CircleCheck }
export function Note({ as = 'warn', children, more }: { as?: keyof typeof NOTES; children: ReactNode; more?: ReactNode }) {
  const Icon = NOTES[as]
  return (
    <div className={cls('cp-note', as)}>
      <Icon size={17} />
      <div className="cp-grow">{children}</div>
      {more}
    </div>
  )
}
export const Empty = ({ icon, title, children, more }: { icon?: ReactNode; title: string; children?: ReactNode; more?: ReactNode }) => (
  <div className="cp-empty">
    {icon}
    <div className="cp-h sm">{title}</div>
    {children && <p>{children}</p>}
    {more}
  </div>
)

// ── filling things in ──

export function Field({ label, hint, bad, optional, children }: { label: string; hint?: ReactNode; bad?: string | false; optional?: boolean; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="cp-field">
      <label className="cp-label" htmlFor={id}>
        {label}
        {optional && <span className="cp-3">Optional</span>}
      </label>
      {children(id)}
      {bad ? <div className="cp-hint bad" role="alert">{bad}</div> : hint && <div className="cp-hint">{hint}</div>}
    </div>
  )
}
type Plain = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>
type WithLabel = { label: string; hint?: ReactNode; bad?: string | false; optional?: boolean }
export const Text = ({ label, hint, bad, optional, value, set, ...rest }: WithLabel & Plain & { value: string; set: (v: string) => void }) => (
  <Field label={label} hint={hint} bad={bad} optional={optional}>
    {(id) => <input id={id} className="cp-input" autoComplete="off" value={value} onChange={(e) => set(e.target.value)} aria-invalid={!!bad || undefined} {...rest} />}
  </Field>
)
/** A password, which can be looked at while it is typed. */
export function Secret({ label, value, set, known, hint }: { label: string; value: string; set: (v: string) => void; known?: boolean; hint?: string }) {
  const [seen, setSeen] = useState(false)
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <span className="cp-secret">
          <input id={id} className="cp-input" type={seen ? 'text' : 'password'} value={value} onChange={(e) => set(e.target.value)} autoComplete={known ? 'current-password' : 'new-password'} autoCapitalize="none" spellCheck={false} required />
          <button type="button" onClick={() => setSeen(!seen)} aria-label={seen ? 'Hide password' : 'Show password'} title={seen ? 'Hide password' : 'Show password'}>
            {seen ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </span>
      )}
    </Field>
  )
}
export const Area = ({ label, hint, bad, optional, value, set, rows = 3, placeholder, autoFocus }: WithLabel & { value: string; set: (v: string) => void; rows?: number; placeholder?: string; autoFocus?: boolean }) => (
  <Field label={label} hint={hint} bad={bad} optional={optional}>
    {(id) => <textarea id={id} className="cp-input" rows={rows} value={value} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => set(e.target.value)} />}
  </Field>
)
export const Choose = <T extends string>({ label, hint, bad, optional, value, set, options, small }: WithLabel & { value: T; set: (v: T) => void; options: [T, string][]; small?: boolean }) => (
  <Field label={label} hint={hint} bad={bad} optional={optional}>
    {(id) => (
      <select id={id} className={cls('cp-input', small && 'mini')} value={value} onChange={(e) => set(e.target.value as T)}>
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    )}
  </Field>
)
/** An amount of money, kept in pence, and typed as anybody would. */
export function Pounds({ label, hint, bad, optional, value, set, autoFocus, placeholder = '0' }: WithLabel & { value: number | null; set: (v: number | null) => void; autoFocus?: boolean; placeholder?: string }) {
  const [text, setText] = useState(() => typed(value))
  const wrong = penceOf(text) === undefined
  const last = useRef(value)
  if (value !== last.current) {
    // changed from outside, not by typing here
    last.current = value
    if (penceOf(text) !== value) setText(typed(value))
  }
  return (
    <Field label={label} hint={hint} bad={wrong ? 'Enter an amount, for example 240 or 12.50.' : bad} optional={optional}>
      {(id) => (
        <div className="cp-with">
          <span className="cp-before">£</span>
          <input
            id={id}
            className="cp-input cp-num"
            inputMode="decimal"
            autoComplete="off"
            autoFocus={autoFocus}
            value={text}
            placeholder={placeholder}
            aria-invalid={wrong || undefined}
            onChange={(e) => {
              setText(e.target.value)
              const p = penceOf(e.target.value)
              if (p !== undefined) {
                last.current = p
                set(p)
              }
            }}
          />
        </div>
      )}
    </Field>
  )
}
export const Toggle = ({ on, set, children, hint }: { on: boolean; set: (v: boolean) => void; children: ReactNode; hint?: ReactNode }) => (
  <button type="button" role="switch" aria-checked={on} className="cp-toggle" onClick={() => set(!on)}>
    <i />
    <span className="cp-grow">
      <span className="cp-b">{children}</span>
      {hint && <span className="cp-hint" style={{ display: 'block' }}>{hint}</span>}
    </span>
  </button>
)
export const Tick = ({ on, set, children, className, disabled }: { on: boolean; set: (v: boolean) => void; children: ReactNode; className?: string; disabled?: boolean }) => (
  <button type="button" role="checkbox" aria-checked={on} className={cls('cp-check', className)} disabled={disabled} onClick={() => set(!on)}>
    <i>
      <Check size={14} strokeWidth={3} />
    </i>
    <span className="cp-grow">{children}</span>
  </button>
)
export function Stepper({ value, set, step = 1, min = 0, max = 999, show = String, label }: { value: number; set: (v: number) => void; step?: number; min?: number; max?: number; show?: (v: number) => ReactNode; label: string }) {
  const to = (v: number) => set(Math.min(max, Math.max(min, Math.round(v * 100) / 100)))
  return (
    <div className="cp-step" role="group" aria-label={label}>
      <button type="button" aria-label="Less" onClick={() => to(value - step)} disabled={value <= min}>
        <Minus size={18} />
      </button>
      <output>{show(value)}</output>
      <button type="button" aria-label="More" onClick={() => to(value + step)} disabled={value >= max}>
        <Plus size={18} />
      </button>
    </div>
  )
}
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** Which days of the week somebody works. */
export const WorkDays = ({ value, set, label = 'Working days' }: { value: number[]; set: (v: number[]) => void; label?: string }) => (
  <div className="cp-chips" role="group" aria-label={label}>
    {DAY.map((d, i) => (
      <Chip key={d} on={value.includes(i + 1)} press={() => set(value.includes(i + 1) ? value.filter((x) => x !== i + 1) : [...value, i + 1].sort())}>{d}</Chip>
    ))}
  </div>
)
export function Search({ value, set, placeholder = 'Search', autoFocus }: { value: string; set: (v: string) => void; placeholder?: string; autoFocus?: boolean }) {
  return (
    <div className="cp-with cp-grow">
      <SearchIcon size={18} />
      <input className="cp-input" type="search" enterKeyHint="search" value={value} autoFocus={autoFocus} onChange={(e) => set(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoComplete="off" />
      {value && (
        <button type="button" className="cp-x" onClick={() => set('')} aria-label="Clear">
          <X size={17} />
        </button>
      )}
    </div>
  )
}
/** Some of the people, picked by their faces. `one`: only one of them. */
export function Who({ value, set, among, one, label = 'Employees' }: { value: ID[]; set: (v: ID[]) => void; among: Staff[]; one?: boolean; label?: string }) {
  return (
    <div className="cp-chips" role="group" aria-label={label}>
      {among.map((s) => {
        const on = value.includes(s.id)
        return (
          <Chip key={s.id} className="person" on={on} press={() => set(one ? [s.id] : on ? value.filter((x) => x !== s.id) : [...value, s.id])}>
            <Face who={s.id} size="s" />
            {firstName(s)}
          </Chip>
        )
      })}
    </div>
  )
}
/** Something that can be typed over where it stands, and is saved when it is left. */
export function Live({ value, save, area, ...rest }: Plain & { value: string; save: (v: string) => void; area?: boolean }) {
  const [text, setText] = useState(value)
  const [had, setHad] = useState(value)
  if (had !== value) {
    setHad(value)
    setText(value)
  }
  const done = () => text.trim() !== value.trim() && save(text.trim())
  return area ? (
    <textarea className="cp-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} onBlur={done} placeholder={rest.placeholder} aria-label={rest['aria-label']} />
  ) : (
    <input {...rest} className={cls('cp-input', rest.className)} value={text} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  )
}

// ── over the page ──

const FOCUS = 'button:not(:disabled), a[href], input:not(:disabled):not([type="file"]), select, textarea, [tabindex="0"]'
export function Sheet({ title, children, foot, wide, mid, more, onClose, form, loses }: { title: ReactNode; children: ReactNode; foot?: ReactNode; wide?: boolean; mid?: boolean; more?: ReactNode; onClose?: () => void; /** Whether there is anything to lose by leaving it, where that is not simply whether something has been put in. */ loses?: boolean; /** Pressing Enter in it does this. */ form?: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const touched = useRef(false)
  // boxes with a button of their own beside them: once sent they are cleared or gone, and there is nothing left to lose
  const own = useRef(new Set<HTMLInputElement>())
  const id = useId()
  const shut = () => (onClose ?? closeTop)()
  const ask = () => {
    const unsent = [...own.current].some((x) => x.isConnected && x.value.trim())
    if ((!touched.current && !unsent) || loses === false) return shut()
    open(<Sure title="Discard changes?" yes="Discard" no="Keep editing" as="stop" act={shut}>The changes you have made have not been saved.</Sure>)
  }
  useLayoutEffect(() => {
    const was = document.activeElement as HTMLElement | null
    const el = box.current!
    // on a phone the keyboard is not brought up until it is asked for
    const first = el.querySelector<HTMLElement>('[autofocus]') ?? (matchMedia('(pointer: fine)').matches ? el.querySelector<HTMLElement>('.cp-sheet-body input:not([type="file"], [type="date"], [type="time"], [type="range"], [type="color"], :disabled), .cp-sheet-body textarea:not(:disabled)') : null)
    ;(first ?? el).focus({ preventScroll: true })
    return () => was?.focus?.({ preventScroll: true })
  }, [])
  // where the page has lost its place, such as after what was pressed has gone, Escape still closes what is on top
  const asks = useRef(ask)
  useEffect(() => void (asks.current = ask))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || box.current?.contains(e.target as Node)) return
      if ([...document.querySelectorAll('.cp-over')].at(-1) === box.current?.parentElement) asks.current()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  const Body = form ? 'form' : 'div'
  return (
    <div className={cls('cp-over', mid && 'mid')} onPointerDown={(e) => e.target === e.currentTarget && ask()}>
      <div
        ref={box}
        className={cls('cp-sheet', wide && 'wide')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        // looking for something is not putting anything in. And with nothing to save at the foot, all but what is typed has been kept already
        onInput={(e) => {
          const x = e.target as HTMLInputElement
          if (x.type === 'search') return
          if (foot && !x.closest('[data-own]')) touched.current = true
          else if (/^text/.test(x.type)) own.current.add(x)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            ask()
          }
          if (e.key !== 'Tab') return
          const all = [...box.current!.querySelectorAll<HTMLElement>(FOCUS)].filter((x) => x.offsetParent !== null)
          const at = document.activeElement
          if (e.shiftKey ? at === all[0] || at === box.current : at === all.at(-1)) {
            e.preventDefault()
            ;(e.shiftKey ? all.at(-1) : all[0])?.focus()
          }
        }}
      >
        <div className="cp-sheet-head">
          <h2 id={id}>{title}</h2>
          {more}
          <Btn as="plain" icon="Close" onClick={ask}>
            <X size={22} />
          </Btn>
        </div>
        <Body
          style={{ display: 'contents' }}
          onSubmit={(e) => {
            e.preventDefault()
            form?.()
          }}
        >
          <div className="cp-sheet-body">{children}</div>
          {foot && <div className="cp-sheet-foot">{foot}</div>}
          {form && <button type="submit" hidden />}
        </Body>
      </div>
    </div>
  )
}
/** Ask before doing something that cannot be taken back. */
export function Sure({ title, children, yes, no = 'Cancel', as = 'lead', act }: { title: string; children?: ReactNode; yes: string; no?: string; as?: 'lead' | 'stop'; act: () => void }) {
  return (
    <Sheet
      mid
      title={title}
      foot={
        <>
          <Btn onClick={closeTop}>{no}</Btn>
          <Btn
            as={as}
            onClick={() => {
              closeTop()
              act()
            }}
          >
            {yes}
          </Btn>
        </>
      }
    >
      {children && <p className="cp-2">{children}</p>}
    </Sheet>
  )
}
export const sure = (p: ComponentProps<typeof Sure>) => open(<Sure {...p} />)

/** Fetch something as the page opens, and again when what it depends on changes. */
export function useAsked<T>(ask: () => Promise<T>, on: unknown[]): { got?: T; wrong?: string; again: () => void } {
  const [s, setS] = useState<{ got?: T; wrong?: string }>({})
  const [n, setN] = useState(0)
  useEffect(() => {
    let mine = true
    ask().then(
      (got) => mine && setS({ got }),
      (e: Error) => mine && setS((x) => ({ got: x.got, wrong: e.message })),
    )
    return () => void (mine = false)
  }, [n, ...on])
  return { ...s, again: () => setN((x) => x + 1) }
}
export { cls }
