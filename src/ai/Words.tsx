// What the AI says, set out to be read. Where it names a page of the app, or something else that there is a way to, the name is that way.

import { memo, useMemo, type ReactNode } from 'react'
import { useFront } from './front'
import { besidePage } from './state'
import { type Bit, blocksOf } from './text'

export const Words = memo(function Words({ text }: { text: string }) {
  const { useWays, away } = useFront()
  const wayTo = useWays()
  const blocks = useMemo(() => blocksOf(text), [text])
  const said = (bits: Bit[]): ReactNode[] =>
    bits.map((b, i) => {
      if (!b.b) return b.s
      const to = b.s.length < 80 && wayTo(b.s)
      if (!to) return <b key={i}>{b.s}</b>
      const go = () => {
        if (!besidePage()) away()
        to()
      }
      return (
        <button key={i} type="button" className="ai-to" onClick={go}>
          {b.s}
        </button>
      )
    })
  return (
    <div className="ai-words">
      {blocks.map((b, i) => {
        if (!('items' in b)) return b.t === 'h' ? <h4 key={i}>{said(b.bits)}</h4> : <p key={i}>{said(b.bits)}</p>
        const items = b.items.map((x, n) => (
          <li key={n} style={x.deep ? { marginLeft: x.deep * 16 } : undefined}>
            {said(x.bits)}
          </li>
        ))
        return b.t === 'ul' ? <ul key={i}>{items}</ul> : <ol key={i} start={b.from}>{items}</ol>
      })}
    </div>
  )
})
