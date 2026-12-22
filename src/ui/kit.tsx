import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'

export function Modal(props: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className={`modal ${props.wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2 className="grow ellipsis">{props.title}</h2>
          <button className="icon-btn" onClick={props.onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{props.children}</div>
        {props.footer && <div className="modal-foot">{props.footer}</div>}
      </div>
    </div>
  )
}

export function Drawer(props: { title: ReactNode; onClose: () => void; children: ReactNode; side?: 'left' | 'right'; head?: ReactNode }) {
  return (
    <>
      <div className="scrim" style={{ position: 'absolute', zIndex: 39, background: 'rgba(3,6,10,.35)' }} onPointerDown={props.onClose} />
      <div className={`drawer ${props.side === 'right' ? 'right' : ''}`}>
        <div className="drawer-head">
          <h2 className="grow ellipsis">{props.title}</h2>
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
  return (
    <div className={`field ${props.className ?? ''}`}>
      <label>{props.label}</label>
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

/** Numeric input that tolerates partial typing ("0.", "-") without fighting the user. */
export function NumInput(props: {
  value: number | undefined
  onChange: (v: number | undefined) => void
  className?: string
  placeholder?: string
  step?: number
  min?: number
  dp?: number
  allowEmpty?: boolean
  title?: string
}) {
  const fmt = (v: number | undefined) => (v === undefined || !isFinite(v) ? '' : props.dp !== undefined ? String(Number(v.toFixed(props.dp))) : String(v))
  const [text, setText] = useState(fmt(props.value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(fmt(props.value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.value])
  return (
    <input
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
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        setText(t)
        if (t.trim() === '') {
          if (props.allowEmpty !== false) props.onChange(undefined)
          return
        }
        const n = Number(t)
        if (isFinite(n) && (props.min === undefined || n >= props.min)) props.onChange(n)
      }}
    />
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
      <div className="with-unit">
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

const STATUS_LOOK = { pass: ['ok', 'Pass'], warn: ['warn', 'Check'], fail: ['bad', 'Fail'], open: ['', 'Not wired'] } as const

export function StatusChip(props: { status: 'pass' | 'warn' | 'fail' | 'open'; label?: string }) {
  const [cls, word] = STATUS_LOOK[props.status]
  const txt = props.label ?? word
  return <span className={`chip ${cls}`}>{txt}</span>
}

// ───────── Confirm dialog (window.confirm is unavailable in some hosts) ─────────

interface ConfirmState {
  open?: { title: string; text: string; ok: string; danger: boolean; resolve: (v: boolean) => void }
}
const useConfirm = create<ConfirmState>(() => ({}))

export function confirmDialog(title: string, text: string, ok = 'Delete', danger = true): Promise<boolean> {
  return new Promise((resolve) => useConfirm.setState({ open: { title, text, ok, danger, resolve } }))
}

export function ConfirmHost() {
  const open = useConfirm((s) => s.open)
  if (!open) return null
  const done = (v: boolean) => {
    open.resolve(v)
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
          <button className={`btn ${open.danger ? '' : 'primary'}`} style={open.danger ? { background: 'var(--bad)', borderColor: 'var(--bad)', color: '#fff' } : undefined} onClick={() => done(true)}>
            {open.ok}
          </button>
        </>
      }
    >
      <p className="muted">{open.text}</p>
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

export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 760px)').matches : false))
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)')
    const on = () => setPhone(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return phone
}

export const fmtOhm = (n: number | undefined, dp = 2) => (n === undefined ? '—' : !isFinite(n) ? '∞' : n.toFixed(dp))
export const fmtDate = (iso: string | undefined) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
