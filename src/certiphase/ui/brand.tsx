// The logo, a job's number, and the bar that shows how near somebody is to their targets.

import { Check } from 'lucide-react'
import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import logo from './logo.svg'
import { cls } from './cls'

export const LOGO = logo
export const Logo = ({ className, style }: { className?: string; style?: CSSProperties }) => <img src={logo} alt="Certiphase Electrical" className={cls('cp-logo', className)} style={style} draggable={false} />

/** How wide something is, as it changes. */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    const o = new ResizeObserver(() => setW(el.clientWidth))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, w]
}

/** A bar in as many parts as there are targets, each filled by how much of it (0 to 1) has been done. */
export const Track = ({ parts, marks, label }: { parts: number[]; marks?: { top: string; under: string; got: boolean }[]; label?: string }) => (
  <div className="cp-track" role="img" aria-label={label}>
    <div className="cp-track-bar">
      {parts.map((p, i) => (
        <i key={i} className={cls(p >= 1 && 'got')} style={{ '--at': `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%` } as CSSProperties} />
      ))}
    </div>
    {marks && (
      <div className="cp-track-marks">
        {marks.map((m, i) => (
          <div key={i} className={cls(m.got && 'got')}>
            <b>
              {m.got && <Check size={13} strokeWidth={2.6} />}
              {m.top}
            </b>
            <span>{m.under}</span>
          </div>
        ))}
      </div>
    )}
  </div>
)

/** A job's number. */
export const Tag = ({ children, big }: { children: string; big?: boolean }) => <span className={cls('cp-tag', big && 'big')}>{children || 'No number'}</span>
