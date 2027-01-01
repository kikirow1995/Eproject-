// What has been spent on the AI, to look at: how far along the week is, and a column for each day or each week.

import { type KeyboardEvent, type PointerEvent, useState } from 'react'
import './spend.css'
import type { Spend, Sum } from './spend'
import { pounds2 } from './text'

const day = (d: string, how: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', how)

/** How much of the most there can be has been used. `says`: the same in words, where it is not in pounds. */
export function Meter({ used, most, label, says }: { used: number; most: number; label: string; says?: string }) {
  const part = Math.min(1, most > 0 ? used / most : 1)
  return (
    <div className={`ai-meter ${part >= 1 ? 'full' : part >= 0.8 ? 'near' : ''}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(most)} aria-valuenow={Math.round(Math.min(used, most))} aria-valuetext={says ?? `${pounds2(used)} of ${pounds2(most)}`}>
      <i style={{ width: `${part * 100}%` }} />
    </div>
  )
}

/** Round amounts to put lines at: no more than four of them, and the highest is never under the tallest column. */
export function linesAt(most: number): number[] {
  const top = Math.max(most, 1)
  const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50].map((x) => x * 100).find((x) => top / x <= 3) ?? Math.ceil(top / 30000) * 10000
  return Array.from({ length: Math.ceil(top / step) }, (_, i) => (i + 1) * step)
}

interface Point {
  key: string
  /** Under the column. Nothing: there is no room for one under each. */
  name?: string
  full: string
  /** The same in a table, where there may be no room for all of it. */
  short: string
  sum: Sum
  now?: boolean
  /** It has not come yet. */
  ahead?: boolean
}

/** A column for each. A press, or the arrow keys, says what each was; and there is the same in words under it for whoever would rather read it. */
function Columns({ points, limit, tell, label }: { points: Point[]; /** The most for a week. */ limit?: number; tell: (s: Sum) => string[]; label: string }) {
  const [at, setAt] = useState<number>()
  const most = Math.max(...points.map((p) => p.sum.p), limit ?? 0)
  const lines = linesAt(most)
  const top = lines.at(-1)!
  const up = (x: number) => `${(x / top) * 100}%`
  const over = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const i = Math.floor(((e.clientX - box.left) / box.width) * points.length)
    setAt(i >= 0 && i < points.length ? i : undefined)
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && at !== undefined) return (e.stopPropagation(), setAt(undefined))
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!by) return
    e.preventDefault()
    setAt((was) => Math.min(points.length - 1, Math.max(0, was === undefined ? points.length - 1 : was + by)))
  }
  const p = at === undefined ? undefined : points[at]
  return (
    <div className="ai-chart">
      <div className="ai-plot" role="img" aria-label={label} tabIndex={0} onPointerMove={over} onPointerDown={over} onPointerLeave={() => setAt(undefined)} onBlur={() => setAt(undefined)} onKeyDown={key}>
        {lines.map((x) => (
          <i key={x} className="ai-rule" style={{ bottom: up(x) }}>
            <span>{pounds2(x)}</span>
          </i>
        ))}
        <div className="ai-cols">
          {points.map((x, i) => (
            <span key={x.key} className={`${x.now ? 'now' : ''} ${at === i ? 'at' : ''}`}>
              {x.sum.p > 0 && <i style={{ height: up(x.sum.p) }} />}
            </span>
          ))}
        </div>
        {limit !== undefined && (
          <i className="ai-most" style={{ bottom: up(limit) }}>
            <span>Your limit, {pounds2(limit)}</span>
          </i>
        )}
        {p && (
          <div className="ai-tip" style={{ left: `clamp(84px, ${((at! + 0.5) / points.length) * 100}%, calc(100% - 84px))` }}>
            <b>{p.ahead ? 'Not here yet' : pounds2(p.sum.p)}</b>
            <span>{p.full}</span>
            {!p.ahead && tell(p.sum).map((x) => <span key={x}>{x}</span>)}
          </div>
        )}
      </div>
      <div className="ai-under" aria-hidden="true">
        {points.map((x) => (
          <span key={x.key} className={x.now ? 'now' : ''}>
            {x.name}
          </span>
        ))}
      </div>
      <p className="ai-heard" role="status">
        {p && `${p.full}: ${p.ahead ? 'not here yet' : pounds2(p.sum.p)}`}
      </p>
    </div>
  )
}

const todayIs = () => new Date().toLocaleDateString('en-CA')
function pointsOf(it: Exclude<Spend, { kind: 'ours' }>, by: 'day' | 'week', only?: number): Point[] {
  if (by === 'day') {
    const now = todayIs()
    return it.days.slice(only ? -only : 0).map((sum) => ({ key: sum.d, name: day(sum.d, { weekday: 'short' }).slice(0, only && only <= 7 ? 3 : 1), full: day(sum.d, { weekday: 'long', day: 'numeric', month: 'long' }), short: sum.d === now ? 'Today' : day(sum.d, { weekday: 'short', day: 'numeric', month: 'short' }), sum, now: sum.d === now, ahead: sum.d > now }))
  }
  return it.weeks.map((sum, i, all) => ({ key: sum.d, name: (all.length - 1 - i) % 3 ? undefined : day(sum.d, { day: 'numeric', month: 'short' }), full: i === all.length - 1 ? 'This week' : `The week of ${day(sum.d, { day: 'numeric', month: 'long' })}`, short: i === all.length - 1 ? 'This week' : `From ${day(sum.d, { day: 'numeric', month: 'short' })}`, sum, now: i === all.length - 1 }))
}
/** What goes under an amount: whose it was, and, for the creator, what others had and were charged. */
const teller = (it: Exclude<Spend, { kind: 'ours' }>) => (s: Sum) =>
  [it.who.length > 1 && s.p > 0 && s.me > 0 && s.me < s.p && `${pounds2(s.me)} of it yours`, s.others > 0 && `Others used ${pounds2(s.others)}, charged ${pounds2(s.charged)}`].filter((x): x is string => !!x)

/** This week by itself, for the front page. */
export function ThisWeek({ it }: { it: Exclude<Spend, { kind: 'ours' }> }) {
  return <Columns points={pointsOf(it, 'day', 7)} tell={teller(it)} label={`The AI this week, a day at a time: ${pounds2(it.weeks.at(-1)?.p ?? 0)} altogether`} />
}

/** Two weeks by the day or twelve by the week, as a chart or as a table. */
export function SpendChart({ it }: { it: Exclude<Spend, { kind: 'ours' }> }) {
  const [by, setBy] = useState<'day' | 'week'>('day')
  const [table, setTable] = useState(false)
  const points = pointsOf(it, by)
  const creator = it.kind === 'creator'
  const others = creator && points.some((x) => x.sum.others > 0)
  const total = points.reduce((n, x) => n + x.sum.p, 0)
  return (
    <div className="col gap8">
      <div className="row wrap between" style={{ gap: 8 }}>
        <div className="seg ai-by">
          {(['day', 'week'] as const).map((x) => (
            <button key={x} type="button" className={by === x ? 'on' : ''} aria-pressed={by === x} onClick={() => setBy(x)}>
              {x === 'day' ? 'Two weeks' : 'Twelve weeks'}
            </button>
          ))}
        </div>
        <button type="button" className="link small" onClick={() => setTable(!table)}>
          {table ? 'Show the chart' : 'Show the figures'}
        </button>
      </div>
      {table ? (
        <div className="table-wrap ai-figures" role="region" aria-label="What the AI came to" tabIndex={0}>
          <table className="tbl">
            <thead>
              <tr>
                <th>{by === 'day' ? 'Day' : 'Week'}</th>
                <th className="num">{others ? 'Yours' : 'Used'}</th>
                {others && <th className="num">Others</th>}
                {others && <th className="num">Charged</th>}
              </tr>
            </thead>
            <tbody>
              {[...points]
                .reverse()
                .filter((x) => !x.ahead)
                .map((x) => (
                  <tr key={x.key}>
                    <td>{x.short}</td>
                    <td className="num">{pounds2(x.sum.p)}</td>
                    {others && <td className="num">{pounds2(x.sum.others)}</td>}
                    {others && <td className="num">{pounds2(x.sum.charged)}</td>}
                  </tr>
                ))}
            </tbody>
          </table>
          {others && <p className="small muted ai-figures-say">Yours is what you and those you pay for have used. The others paid what is under Charged.</p>}
        </div>
      ) : (
        <Columns points={points} limit={by === 'week' && it.kind === 'pays' ? it.limit : undefined} tell={teller(it)} label={`What the AI came to, a ${by} at a time. ${pounds2(total)} altogether`} />
      )}
    </div>
  )
}
