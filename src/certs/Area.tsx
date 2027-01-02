// A box for a sentence or more that remembers what was typed in it before, and a row of answers to tap in.

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useStore } from '../model/store'
import { typeOn } from '../ui/caret'
import './certs.css'
import { remember, suggest } from './phrases'

/** A row of chips that put a value in a box. They keep the keyboard where it is. */
export function Chips({ options, onPick, on }: { options: readonly string[]; onPick: (v: string) => void; on?: string }) {
  if (!options.length) return null
  return (
    <div className="cx-chips cx-edit">
      {options.map((o) => (
        <button key={o} type="button" className={`cx-chip ${on === o ? 'cx-on' : ''}`} onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}

/**
 * A long text box that remembers. What is typed is kept in Settings when the
 * box is left, and offered again — here and on later certificates — as it is
 * typed.
 */
export function Area(props: { id?: string; value: string; onChange: (v: string) => void; phrase?: string; rows?: number; placeholder?: string; className?: string; style?: CSSProperties; label?: string; /** Put the keyboard in it: it has just been added. */ start?: boolean }) {
  const list = useStore((s) => (props.phrase ? s.settings.phrases?.[props.phrase] : undefined))
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const start = useRef('')
  const hits = open && list ? suggest(list, props.value) : []
  useEffect(() => {
    if (props.start) typeOn(box.current, false)
  }, [props.start])
  return (
    <>
      <textarea
        ref={box}
        id={props.id}
        className={props.className}
        style={props.style}
        rows={props.rows ?? Math.max(2, Math.min(8, props.value.split('\n').length + 1))}
        value={props.value}
        placeholder={props.placeholder}
        aria-label={props.label}
        onFocus={() => {
          start.current = props.value
          setOpen(true)
        }}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 180)
          const key = props.phrase
          // only wording that was typed here is worth keeping, not what the project filled in
          if (key && props.value.trim() !== start.current.trim()) useStore.getState().setSettings((s) => void remember(s, key, props.value))
        }}
        onChange={(e) => props.onChange(e.target.value)}
      />
      {hits.length > 0 && (
        <div className="cx-sugg cx-edit">
          {hits.map((h) => (
            <button key={h} type="button" className="cx-sugg-item" title={h} onPointerDown={(e) => e.preventDefault()} onClick={() => props.onChange(h)}>
              {h}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
