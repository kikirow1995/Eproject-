// Days drawn by the hour, next to each other: a week of somebody's, or one day of everybody's. What is on is a block as tall as it is
// long. A press on an empty part of a day puts something in there, and a block can be picked up, or made longer by its lower edge.

import { Ban, Check, Clock, RotateCcw } from 'lucide-react'
import { type CSSProperties, type PointerEvent, type ReactNode, useLayoutEffect, useRef } from 'react'
import { useCp } from '../data/store'
import { clientOf, goesAhead, isDone, isLive, placeOf, town } from '../model/jobs'
import { hoursFor, sideBySide, spanOn } from '../model/lanes'
import type { Day, ID, Visit } from '../model/types'
import { clock, dayOf, minutes, timeOf, timesOn, today } from '../model/when'
import { useAtNow } from './atnow'
import { type Dropped, grab } from './drag'
import { cls, Faces, firstName, useNow } from './kit'

/** One of them: a day, and whose it is where it is only one person's. */
export interface Column {
  key: string
  day: Day
  who?: ID
  /** What is along the top of it. */
  head: ReactNode
  /** What is on for all of it, under that. */
  top?: ReactNode
  visits: Visit[]
  /** When they usually work. Nothing: not on this day. */
  works?: [number, number]
  /** With nothing in it, and not worked: given less room. */
  thin?: boolean
  /** Nothing can be put in it. */
  shut?: boolean
}
/** As much as `Hours` needs to know of what can be done with them. */
interface Does {
  press: (v: Visit) => void
  add: (c: Column, time: string) => void
  /** For those who can move things about. */
  drop?: (v: Visit, c: Column) => (d: Dropped) => void
  longer?: (v: Visit, ends: string) => void
}
/** To the quarter of an hour. */
const near = (m: number, by = 15) => Math.round(m / by) * by
/** Where on a day something came down that was let go over it, and the day is drawn from one hour to another. */
export function timeIn(el: HTMLElement, line: string, top: number): string {
  const [a, z] = line.split('-').map(Number)
  const r = el.getBoundingClientRect()
  return clock(Math.min(z - 15, Math.max(a, near(a + ((top - r.top) / r.height) * (z - a)))))
}
/** Says on the day itself what time it would be. */
export const hint = (() => {
  let last: HTMLElement | null = null
  return (d?: Dropped) => {
    const line = d?.to.split('|')[2]
    if (last && last !== d?.el) delete last.dataset.at
    last = null
    if (!d || !line) return
    last = d.el
    const time = timeIn(d.el, line, d.top)
    d.el.dataset.at = time
    d.el.style.setProperty('--at', String((minutes(time) - Number(line.split('-')[0])) / 60))
  }
})()

/** `tint`: the colour of each. `who`: say who is on it. `show`: what is shown, which is put in its place again when it changes. `all`: from midnight to midnight. */
export function Hours({ columns, tint, who, show, all, least, ...does }: { columns: Column[]; tint: (v: Visit, c: Column) => string; who?: boolean; show: string; all?: boolean; /** How narrow a day can be, in pixels. */ least: number } & Does) {
  const now = useNow()
  const body = useAtNow(show)
  const top = useRef<HTMLDivElement>(null)
  // the names along the top stay in sight as the page goes up, and go sideways with the days under them
  const along = () => {
    if (top.current && body.current) top.current.scrollLeft = body.current.scrollLeft
  }
  useLayoutEffect(along, [show, columns.length]) // eslint-disable-line react-hooks/exhaustive-deps -- it only reads what is on the screen
  const timed = columns.map((c) => c.visits.filter((v) => !v.all_day).map((x) => ({ x, span: spanOn(x, c.day) })))
  const works = columns.flatMap((c) => (c.works ? [c.works] : []))
  const [from, to] = all ? [0, 1440] : hoursFor([...timed.flat().map((t) => t.span), ...works.map(([a, z]): [number, number] => (z > a ? [a, z] : [a, 1440]))])
  // the top of it and the days under that are drawn apart, and have to come out the same
  const narrow = Math.min(44, least)
  const grid = { gridTemplateColumns: `var(--gutter) ${columns.map((c) => (c.thin ? `minmax(${narrow}px, 0.45fr)` : `minmax(${least}px, 1fr)`)).join(' ')}`, minWidth: `calc(var(--gutter) + ${columns.reduce((n, c) => n + (c.thin ? narrow : least), 0)}px)` }
  const line = minutes(timeOf(new Date(now)))
  const high = (m: number) => `calc(var(--hr) * ${m / 60})`
  const shows = columns.some((c) => c.day === today()) && line >= from && line <= to
  const wholes = columns.some((c) => c.top)
  return (
    <div className="cp-hrs">
      <div className="cp-hrs-top" ref={top}>
        <div className="cp-hrs-row" style={grid}>
          <div className="cp-hrs-corner" />
          {columns.map((c) => (
            <div key={c.key} className={cls('cp-hrs-head', c.day === today() && 'now')}>
              {c.head}
              {wholes && <div className="cp-hrs-whole">{c.top}</div>}
            </div>
          ))}
        </div>
      </div>
      <div className="cp-hrs-body" data-sideways ref={body} onScroll={along}>
        <div className="cp-hrs-row" style={{ ...grid, height: high(to - from) }}>
          <div className="cp-hrs-gutter" data-names aria-hidden="true">
            {Array.from({ length: (to - from) / 60 - 1 }, (_, i) => (shows && Math.abs(from + (i + 1) * 60 - line) < 18 ? null : <span key={i} style={{ top: high((i + 1) * 60) }}>{clock(from + (i + 1) * 60)}</span>))}
            {shows && <b style={{ top: high(line - from) }}>{clock(line)}</b>}
          </div>
          {columns.map((c, i) => (
            <Lane key={c.key} c={c} from={from} to={to} high={high} line={c.day === today() && line >= from && line <= to ? line : undefined} blocks={sideBySide(timed[i].map(({ x, span }) => ({ x, from: span[0], to: span[1] })))} tint={tint} who={who} {...does} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Lane({ c, from, to, high, line, blocks, tint, who, press, add, drop, longer }: { c: Column; from: number; to: number; high: (m: number) => string; line?: number; blocks: ReturnType<typeof sideBySide<Visit>>; tint: (v: Visit, c: Column) => string; who?: boolean } & Does) {
  const span = `${from}-${to}`
  const [a, z] = c.works ? [c.works[0], c.works[1] > c.works[0] ? c.works[1] : 1440] : [to, to]
  const slot = (e: { clientY: number; currentTarget: HTMLElement }) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(to - 30, Math.max(from, Math.floor((from + ((e.clientY - r.top) / r.height) * (to - from)) / 30) * 30))
  }
  // with a mouse, what a press would do is shown where it is
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (e.pointerType !== 'mouse' || e.buttons || e.target !== el) return void (!e.buttons && delete el.dataset.at)
    const m = slot(e)
    el.dataset.at = `+ ${clock(m)}`
    el.style.setProperty('--at', String((m - from) / 60))
  }
  return (
    <div
      className={cls('cp-hrs-lane', c.day === today() && 'now', c.thin && 'thin', c.shut && 'closed')}
      data-drop={c.shut || !drop ? undefined : `${c.who ?? '*'}|${c.day}|${span}`}
      onClick={(e) => e.target === e.currentTarget && !c.shut && add(c, clock(slot(e)))}
      onPointerMove={c.shut ? undefined : point}
      onPointerLeave={(e) => !e.buttons && delete e.currentTarget.dataset.at}
    >
      {a > from && <i style={{ top: 0, height: high(Math.min(a, to) - from) }} />}
      {z < to && a < to && <i style={{ top: high(z - from), bottom: 0 }} />}
      {blocks.map((b) => (
        <div key={b.x.id} className="cp-hrs-at" style={{ top: high(b.from - from), height: high(b.to - b.from), left: `${(b.lane / b.of) * 100}%`, width: `${(b.wide / b.of) * 100}%` }}>
          <Block v={b.x} day={c.day} tint={tint(b.x, c)} who={who} mine={c.who} press={press} drop={drop?.(b.x, c)} />
          {longer && dayOf(b.x.ends) === c.day && <div className="cp-hrs-edge" aria-hidden="true" onPointerDown={(e) => stretch(e, b.to, Math.max(b.from, 0), to, (m) => longer(b.x, clock(m)))} />}
        </div>
      ))}
      {line !== undefined && <u style={{ top: high(line - from) }} />}
    </div>
  )
}
/** Made longer or shorter by its lower edge, with a mouse. */
function stretch(e: PointerEvent<HTMLElement>, is: number, from: number, most: number, done: (m: number) => void) {
  if (e.button || e.pointerType !== 'mouse') return
  e.preventDefault()
  e.stopPropagation()
  const box = e.currentTarget.parentElement!
  const was = box.style.height
  const [y, hour] = [e.clientY, box.getBoundingClientRect().height / ((is - from) / 60)]
  let to = is
  const move = (m: globalThis.PointerEvent) => {
    to = Math.min(most === 1440 ? 1425 : most, Math.max(from + 15, near(is + ((m.clientY - y) / hour) * 60)))
    box.style.height = `calc(var(--hr) * ${(to - from) / 60})`
    box.dataset.to = clock(to)
  }
  const end = (ok: boolean) => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', up)
    removeEventListener('keydown', key)
    box.style.height = was
    delete box.dataset.to
    // letting go is not a press on what is under it
    const swallow = (c: MouseEvent) => (c.stopPropagation(), c.preventDefault())
    addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => removeEventListener('click', swallow, true), 60)
    if (ok && to !== is) done(to)
  }
  const up = () => end(true)
  const key = (k: KeyboardEvent) => k.key === 'Escape' && end(false)
  addEventListener('pointermove', move)
  addEventListener('pointerup', up)
  addEventListener('keydown', key)
}

/** What a visit is on the calendar: when, what, who for and where, and how it stands. `line`: on one line, as along the top of a day. */
export function Block({ v, day, tint, who, mine, press, drop, line, flow }: { v: Visit; day: Day; tint: string; who?: boolean; /** Whose column it is in: they are not named on it. */ mine?: ID; press: (v: Visit) => void; drop?: (d: Dropped) => void; line?: boolean; /** As tall as what is in it, in a list of them. */ flow?: boolean }) {
  const all = useCp((s) => s.all)
  const j = v.job_id ? all.jobs[v.job_id] : undefined
  const c = clientOf(j, all.clients)
  const [starts, ends] = timesOn(v, day)
  const not = goesAhead(v, all.jobs) ? undefined : all.jobs[v.job_id!].status === 'cancelled' ? 'Cancelled' : 'Job completed before this visit'
  const Icon = not ? Ban : j && isDone(j) ? Check : j?.status === 'going' ? Clock : j?.status === 'unfinished' ? RotateCcw : undefined
  const when = v.all_day ? 'All day' : starts === 'Until' ? `Until ${ends}` : `${starts} to ${ends}`
  const what = j ? j.title : v.title || 'Other'
  const where = [c?.name, j && town(placeOf(j, c))].filter(Boolean).join(', ')
  const me = useCp((s) => s.me)
  const others = v.staff.filter((s) => s !== mine && (me.boss || s !== me.id))
  const look = cls('cp-appt', line && 'line', flow && 'flow', (not || (j && !isLive(j))) && 'done', not && 'not', j?.status === 'going' && 'going', !j && 'other')
  const style = { '--who': tint } as CSSProperties
  const words = (
    <>
      {!line && <span className="cp-appt-time cp-num"><span>{v.all_day || starts === 'Until' ? when : <>{starts}<span className="to"> to {ends}</span></>}</span>{Icon && <Icon size={13} />}</span>}
      <b>{line && !v.all_day && <span className="cp-num">{starts === 'Until' ? '' : `${starts} `}</span>}{what}</b>
      {!line && where && <span className="cp-appt-who">{where}</span>}
      {!line && !j && v.notes && <span className="cp-appt-who">{v.notes}</span>}
      {!line && who && others.length > 0 && <Faces who={others} />}
    </>
  )
  const names = v.staff.map((s) => firstName(all.staff[s])).join(', ')
  return (
    <button
      type="button" className={look} style={style} title={[when, `${j ? `${j.number} ` : ''}${what}`, where, names, not].filter(Boolean).join('\n')}
      onClick={() => press(v)}
      onPointerDown={drop && ((e) => grab(e, { ghost: <div className={look} style={style}>{words}</div>, drop, over: hint }))}
    >
      {words}
    </button>
  )
}
