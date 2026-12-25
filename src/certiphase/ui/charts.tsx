// The two kinds of chart there are, always drawn the same way: columns for how something goes over time, and
// bars for comparing things. Each can be shown as a table instead.

import { type ReactNode, useState } from 'react'
import { useWidth } from './brand'
import { cls } from './kit'

export interface Point {
  name: string
  /** What it is called in full, when it is pointed at. */
  full?: string
  value: number
  /** Not over yet. */
  now?: boolean
}
/** Round numbers up the side: about four of them. */
export function ticks(most: number): number[] {
  if (most <= 0) return [0, 1]
  const rough = most / 4
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((x) => x * unit).find((x) => x >= rough)!)
  const out: number[] = []
  for (let v = 0; v < most + step; v += step) out.push(Math.round(v * 100) / 100)
  return out
}
const HIGH = 176
const TOP = 22

export function Columns({ points, show, axis = show, over = show, label }: { points: Point[]; show: (v: number) => string; /** Up the side. */ axis?: (v: number) => string; /** Over a column. */ over?: (v: number) => string; label: string }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [at, setAt] = useState<number>()
  const marks = ticks(Math.max(...points.map((p) => p.value), 0))
  const top = marks.at(-1)!
  const left = 46
  const band = Math.max(1, (w - left) / Math.max(1, points.length))
  const wide = Math.min(24, band * 0.62)
  const y = (v: number) => TOP + HIGH * (1 - v / top)
  const best = points.reduce((m, p, i) => (p.value > points[m].value ? i : m), 0)
  // names under them, as many as there is room for, counting back from the last
  const every = Math.max(1, Math.ceil(46 / band))
  const on = at === undefined ? undefined : points[at]
  // the highest says what it is, and so does the last, unless it would be written across the one before it
  const said = (i: number) => {
    const v = points[i].value
    if (!v || (i !== best && i !== points.length - 1)) return false
    return i === best || (band * (i - best) > 40 + over(v).length * 3 && (over(v).length * 7.4 < band || (points[i - 1]?.value ?? 0) <= v))
  }
  // words near the right-hand edge end at it, so that none is cut off
  const edge = (x: number, long: number): [number, 'middle' | 'end'] => (x + long / 2 > w ? [w - 1, 'end'] : [x, 'middle'])
  return (
    <div className="cp-chart" ref={ref}>
      {w > 0 && (
        <svg
          width={w}
          height={TOP + HIGH + 26}
          role="img"
          tabIndex={0}
          aria-label={`${label}. ${points.map((p) => `${p.full ?? p.name}: ${show(p.value)}`).join(', ')}`}
          onPointerLeave={() => setAt(undefined)}
          onBlur={() => setAt(undefined)}
          onKeyDown={(e) => {
            const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
            if (!by) return
            e.preventDefault()
            setAt(Math.min(points.length - 1, Math.max(0, (at ?? points.length - (by < 0 ? 0 : 1)) + by)))
          }}
        >
          {marks.map((m) => (
            <g key={m}>
              <line x1={left} x2={w} y1={y(m)} y2={y(m)} className="cp-chart-line" />
              <text x={left - 8} y={y(m) + 4} textAnchor="end">{axis(m)}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const x = left + band * i + (band - wide) / 2
            const h = (HIGH * p.value) / top
            const r = Math.min(4, h, wide / 2)
            const base = TOP + HIGH
            return (
              <g key={i} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
                <rect x={left + band * i} y={TOP} width={band} height={HIGH + 26} fill="transparent" />
                {h > 0 && <path className={cls('cp-chart-bar', p.now && 'now', at === i && 'on')} d={`M${x} ${base}V${base - h + r}q0 ${-r} ${r} ${-r}h${wide - 2 * r}q${r} 0 ${r} ${r}V${base}z`} />}
                {said(i) && at === undefined && <text className="cp-chart-value" x={edge(x + wide / 2, over(p.value).length * 7.4)[0]} y={base - h - 7} textAnchor={edge(x + wide / 2, over(p.value).length * 7.4)[1]}>{over(p.value)}</text>}
                {(points.length - 1 - i) % every === 0 && <text x={edge(x + wide / 2, p.name.length * 6.4)[0]} y={base + 18} textAnchor={edge(x + wide / 2, p.name.length * 6.4)[1]}>{p.name}</text>}
              </g>
            )
          })}
        </svg>
      )}
      {on && (
        <div className="cp-chart-tip" role="status" style={{ left: Math.min(w - 70, Math.max(left + 40, left + band * at! + band / 2)), top: Math.max(0, y(on.value) - 58) }}>
          <b>{show(on.value)}</b>
          <span>{on.full ?? on.name}{on.now && ' (to date)'}</span>
        </div>
      )}
    </div>
  )
}

export interface BarRow {
  key: string
  name: ReactNode
  value: number
  /** Said when it is pointed at. */
  more?: string
  press?: () => void
  /** All the ones that are not shown by themselves. */
  rest?: boolean
}
export function Bars({ rows, show }: { rows: BarRow[]; show: (v: number) => string }) {
  const most = Math.max(...rows.map((r) => r.value), 0.0001)
  return (
    <div className="cp-chart-bars">
      {rows.map((r) => {
        const inside = (
          <>
            <span className="cp-chart-name">{r.name}</span>
            <span className="cp-chart-track">
              <i style={{ width: `calc((100% - 76px) * ${Math.max(0, r.value) / most})` }} />
              <b>{show(r.value)}</b>
            </span>
          </>
        )
        return r.press ? (
          <button key={r.key} type="button" className={r.rest ? 'rest' : undefined} title={r.more} onClick={r.press}>{inside}</button>
        ) : (
          <div key={r.key} className={r.rest ? 'rest' : undefined} title={r.more}>{inside}</div>
        )
      })}
    </div>
  )
}
export const Rows = ({ head, rows }: { head: string[]; rows: (string | number)[][] }) => (
  <div className="cp-table-wrap">
    <table className="cp-table">
      <thead><tr>{head.map((h, i) => <th key={h} className={i ? 'n' : undefined}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, k) => <tr key={k}>{r.map((x, i) => (i ? <td key={i} className="n">{x}</td> : <th key={i}>{x}</th>))}</tr>)}</tbody>
    </table>
  </div>
)
