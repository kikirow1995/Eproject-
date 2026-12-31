// How it is going: the work, what it comes to, who did it, and what was left of each job. For the creator only.

import { ArrowDown, ArrowUp, Download, Table2, ChartColumn } from 'lucide-react'
import { useMemo, useState } from 'react'
import { csv } from '../data/csv'
import { listOf, useCp, useRows } from '../data/store'
import { total } from '../model/hours'
import { isDone, clientOf } from '../model/jobs'
import { pounds, poundsShort } from '../model/money'
import { NONE, profits } from '../model/profit'
import type { All, Day } from '../model/types'
import { addDays, addMonths, between, brief, dayOf, firstOf, lastOf, monday, month, monthShort, span, today } from '../model/when'
import { Bars, Columns, type Point, Rows } from '../ui/charts'
import { Btn, Card, cls, Empty, Face, firstName, Head, Note, Seg, useSome } from '../ui/kit'
import { go } from '../ui/nav'
import { Tag } from '../ui/brand'

type Which = 'month' | 'last' | '3' | '12' | 'year'
interface Stretch {
  from: Day
  to: Day
  /** The same length of time before it, to compare with. */
  was: { from: Day; to: Day; name: string }
  by: 'week' | 'month'
}
function stretch(w: Which, t: Day): Stretch {
  if (w === 'last') {
    const from = firstOf(addMonths(t, -1))
    return { from, to: lastOf(from), was: { from: firstOf(addMonths(from, -1)), to: lastOf(addMonths(from, -1)), name: month(addMonths(from, -1)).split(' ')[0] }, by: 'week' }
  }
  const from = w === 'month' ? firstOf(t) : w === 'year' ? `${t.slice(0, 4)}-01-01` : firstOf(addMonths(t, w === '3' ? -2 : -11))
  const back = w === 'month' ? 1 : w === '3' ? 3 : 12
  return { from, to: t, was: { from: addMonths(from, -back), to: addMonths(t, -back), name: w === 'month' ? 'same period last month' : w === '3' ? 'previous three months' : 'previous year' }, by: w === 'month' || w === '3' ? 'week' : 'month' }
}
function figures(all: All, from: Day, to: Day) {
  const inside = (d: Day) => d >= from && d <= to
  const are = profits(all)
  const jobs = listOf(all, 'jobs').filter((j) => isDone(j) && j.finished_at && inside(dayOf(j.finished_at)))
  const times = listOf(all, 'times').filter((t) => t.ends && inside(dayOf(t.starts)))
  const reviews = listOf(all, 'reviews').filter((r) => inside(r.on_day))
  const p = jobs.map((j) => are.get(j.id) ?? NONE)
  const priced = p.filter((x) => x.worth > 0)
  const worth = p.reduce((n, x) => n + x.worth, 0)
  return { jobs, times, reviews, worth, hours: total(times), left: priced.reduce((n, x) => n + x.left, 0), first: jobs.length ? jobs.filter((j) => !j.returns).length / jobs.length : undefined, stars: reviews.length ? reviews.reduce((n, r) => n + r.stars, 0) / reviews.length : undefined }
}

function Tile({ name, value, was, now, than }: { name: string; value: string; was?: number; now?: number; than: string }) {
  const by = was && now !== undefined ? Math.round(((now - was) / was) * 100) : undefined
  return (
    <div className="cp-figure">
      <span className="cp-2 cp-sm">{name}</span>
      <b className="cp-big">{value}</b>
      {by !== undefined && (
        <span className="cp-sm cp-row tight" style={{ gap: 4 }}>
          {by !== 0 && <span className={cls('cp-row', by > 0 ? 'cp-up' : 'cp-down')} style={{ gap: 2 }}>{by > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}{Math.abs(by)}%</span>}
          <span className="cp-3">{by === 0 ? 'no change on' : 'vs'} {than}</span>
        </span>
      )}
    </div>
  )
}

export function Reports() {
  const all = useCp((s) => s.all)
  const staff = useRows('staff')
  const [which, setWhich] = useState<Which>('3')
  const [table, setTable] = useState(false)
  const [sort, setSort] = useState<'new' | 'least' | 'most'>('new')
  const day = today()
  const s = useMemo(() => stretch(which, day), [which, day])
  const now = useMemo(() => figures(all, s.from, s.to), [all, s])
  const was = useMemo(() => figures(all, s.was.from, s.was.to), [all, s])
  const are = profits(all)
  // the columns: a week or a month each
  const over = useMemo(() => {
    const out: { from: Day; to: Day }[] = []
    if (s.by === 'month') for (let d = firstOf(s.from); d <= s.to; d = addMonths(d, 1)) out.push({ from: d, to: lastOf(d) })
    else for (let d = monday(s.from); d <= s.to; d = addDays(d, 7)) out.push({ from: d < s.from ? s.from : d, to: addDays(d, 6) > s.to && which === 'last' ? s.to : addDays(d, 6) })
    return out.map((x) => {
      const jobs = now.jobs.filter((j) => dayOf(j.finished_at!) >= x.from && dayOf(j.finished_at!) <= x.to)
      const name = s.by === 'month' ? monthShort(x.from).split(' ')[0] : brief(x.from).replace(/ \d{4}$/, '')
      const full = s.by === 'month' ? month(x.from) : between(x.from, x.to)
      return { name, full, now: x.to >= today(), jobs: jobs.length, worth: jobs.reduce((n, j) => n + (are.get(j.id)?.worth ?? 0), 0) }
    })
  }, [now, s, are, which])
  const points = (k: 'jobs' | 'worth'): Point[] => over.map((o) => ({ name: o.name, full: o.full, value: k === 'jobs' ? o.jobs : o.worth / 100, now: o.now }))
  const group = (key: (j: (typeof now.jobs)[number]) => string) => {
    const by = new Map<string, { n: number; worth: number }>()
    for (const j of now.jobs) {
      const k = key(j)
      const x = by.get(k) ?? { n: 0, worth: 0 }
      x.n++
      x.worth += are.get(j.id)?.worth ?? 0
      by.set(k, x)
    }
    const list: { k: string; n: number; worth: number; rest?: boolean }[] = [...by].map(([k, x]) => ({ k, ...x })).sort((a, b) => b.worth - a.worth || b.n - a.n)
    // the ones past the first few are taken together
    if (list.length <= 7) return list
    const rest = list.slice(6)
    return [...list.slice(0, 6), { k: `${rest.length} others`, rest: true, n: rest.reduce((n, x) => n + x.n, 0), worth: rest.reduce((n, x) => n + x.worth, 0) }]
  }
  const kinds = group((j) => j.kind || 'Not set')
  const clients = group((j) => clientOf(j, all.clients)?.name ?? 'No client')
  const people = staff
    .map((x) => {
      const theirs = now.times.filter((t) => t.staff_id === x.id)
      return { s: x, hours: total(theirs), on: total(theirs.filter((t) => t.kind === 'job')), jobs: now.jobs.filter((j) => j.staff.includes(x.id)).length }
    })
    .filter((x) => x.hours > 0 || x.jobs > 0)
    .sort((a, b) => b.hours - a.hours)
  // one with no price has no margin, high or low, and comes after those that do
  const book = now.jobs
    .map((j) => ({ j, p: are.get(j.id) ?? NONE }))
    .sort((a, b) => (sort === 'new' ? 0 : Number(!a.p.worth) - Number(!b.p.worth) || (sort === 'least' ? a.p.left - b.p.left : b.p.left - a.p.left)) || (a.j.finished_at! < b.j.finished_at! ? 1 : -1))
  const [shown, more] = useSome(book, 15)
  const short = book.some((x) => x.p.short)
  const save = () =>
    csv(`Jobs ${s.from} to ${s.to}`, ['Number', 'Job', 'Client', 'Completed', 'Value', 'Labour', 'Materials', 'Expenses', 'Margin', 'Hours'], book.map(({ j, p }) => [j.number, j.title, clientOf(j, all.clients)?.name, dayOf(j.finished_at!), p.worth / 100, Math.round(p.labour) / 100, p.parts / 100, p.costs / 100, Math.round(p.left) / 100, Math.round(p.hours * 100) / 100]))
  const jobsWord = (v: number) => `${v} ${v === 1 ? 'job' : 'jobs'}`
  return (
    <div className="cp-page">
      <Head title="Reports" />
      <div className="cp-row far wrap">
        <Seg label="Period" value={which} set={setWhich} options={[['month', 'This month'], ['last', 'Last month'], ['3', '3 months'], ['12', '12 months'], ['year', 'Year to date']]} />
        <Seg label="View" value={table ? 'table' : 'chart'} set={(v) => setTable(v === 'table')} options={[['chart', <><ChartColumn size={16} />Charts</>], ['table', <><Table2 size={16} />Tables</>]]} />
      </div>
      {!now.jobs.length && !now.times.length ? (
        <Card><Empty icon={<ChartColumn />} title="No data for this period">Completed jobs and recorded hours will be summarised here.</Empty></Card>
      ) : (
        <>
          <div className="cp-kpis">
            <Tile name="Completed work (excl. VAT)" value={poundsShort(now.worth)} now={now.worth} was={was.worth} than={s.was.name} />
            <Tile name="Jobs completed" value={String(now.jobs.length)} now={now.jobs.length} was={was.jobs.length} than={s.was.name} />
            <Tile name="Margin after costs" value={poundsShort(now.left)} now={now.left} was={was.left > 0 ? was.left : undefined} than={s.was.name} />
            <Tile name="First-time completion" value={now.first === undefined ? 'No data' : `${Math.round(now.first * 100)}%`} than="" />
            <Tile name="Average customer rating" value={now.stars === undefined ? 'No data' : `${now.stars.toFixed(1)} / 5`} than="" />
          </div>
          <div className="cp-cols even">
            <Card title={`Value of completed work by ${s.by}`}>
              {table ? <Rows head={[s.by === 'week' ? 'Week' : 'Month', 'Value']} rows={over.map((o) => [o.full, pounds(o.worth)])} /> : <Columns label="Completed work" points={points('worth')} show={(v) => pounds(v * 100)} axis={(v) => poundsShort(v * 100)} />}
            </Card>
            <Card title={`Jobs completed by ${s.by}`}>
              {table ? <Rows head={[s.by === 'week' ? 'Week' : 'Month', 'Jobs']} rows={over.map((o) => [o.full, o.jobs])} /> : <Columns label="Jobs completed" points={points('jobs')} show={jobsWord} axis={String} over={String} />}
            </Card>
            <Card title="Value by job type">
              {table ? <Rows head={['Job type', 'Jobs', 'Value']} rows={kinds.map((x) => [x.k, x.n, pounds(x.worth)])} /> : <Bars show={(v) => poundsShort(v)} rows={kinds.map((x) => ({ key: x.k, rest: x.rest, name: <span className="cp-cut">{x.k}</span>, value: x.worth, more: `${x.k}: ${jobsWord(x.n)}, ${pounds(x.worth)}` }))} />}
            </Card>
            <Card title="Value by client">
              {table ? <Rows head={['Client', 'Jobs', 'Value']} rows={clients.map((x) => [x.k, x.n, pounds(x.worth)])} /> : <Bars show={(v) => poundsShort(v)} rows={clients.map((x) => ({ key: x.k, rest: x.rest, name: <span className="cp-cut">{x.k}</span>, value: x.worth, more: `${x.k}: ${jobsWord(x.n)}, ${pounds(x.worth)}` }))} />}
            </Card>
            <Card title="Hours by employee">
              {table ? (
                <Rows head={['Name', 'Hours', 'On jobs', 'Jobs completed']} rows={people.map((x) => [x.s.name, span(x.hours), span(x.on), x.jobs])} />
              ) : (
                <Bars show={(v) => span(v)} rows={people.map((x) => ({ key: x.s.id, value: x.hours, name: <><Face who={x.s.id} size="s" /><span className="cp-cut">{firstName(x.s)}</span></>, more: `${x.s.name}: ${span(x.hours)} recorded, ${span(x.on)} on jobs, ${jobsWord(x.jobs)} completed`, press: () => go('person', { id: x.s.id }) }))} />
              )}
            </Card>
            <Card title="Jobs completed by employee">
              {table ? <Rows head={['Name', 'Jobs', 'Hours per job']} rows={people.map((x) => [x.s.name, x.jobs, x.jobs && x.on ? span(x.on / x.jobs) : ''])} /> : <Bars show={String} rows={[...people].sort((a, b) => b.jobs - a.jobs).map((x) => ({ key: x.s.id, value: x.jobs, name: <><Face who={x.s.id} size="s" /><span className="cp-cut">{firstName(x.s)}</span></>, more: `${x.s.name}: ${jobsWord(x.jobs)}`, press: () => go('person', { id: x.s.id, tab: 'jobs' }) }))} />}
            </Card>
          </div>
          <Card className="none" title="Job profitability" more={<div className="cp-btns"><Seg label="Sort by" value={sort} set={setSort} options={[['new', 'Newest'], ['least', 'Lowest margin'], ['most', 'Highest margin']]} /><Btn small icon="Export to spreadsheet" onClick={save}><Download size={16} /></Btn></div>}>
            <div className="cp-table-wrap">
              <table className="cp-table cp-book">
                <thead><tr><th>Job</th><th className="n">Value</th><th className="n part">Labour</th><th className="n part">Materials</th><th className="n part">Expenses</th><th className="n">Margin</th><th className="n share" /></tr></thead>
                <tbody>
                  {shown.map(({ j, p }) => (
                    <tr key={j.id} className="press" onClick={() => go('job', { id: j.id, tab: 'money' })}>
                      <th><button type="button" className="cp-row"><Tag>{j.number}</Tag><span className="cp-cut2 cp-plain">{j.title}</span></button></th>
                      <td className="n">{p.worth ? pounds(p.worth) : <span className="cp-3">Not priced</span>}</td>
                      <td className="n part">{p.labour ? pounds(Math.round(p.labour)) : ''}</td>
                      <td className="n part">{p.parts ? pounds(p.parts) : ''}</td>
                      <td className="n part">{p.costs ? pounds(p.costs) : ''}</td>
                      <td className="n"><b className={p.left < 0 ? 'cp-late' : ''}>{p.worth ? pounds(Math.round(p.left)) : ''}</b></td>
                      <td className="n cp-2 share">{p.worth ? `${Math.round((p.left / p.worth) * 100)}%` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {more}
          </Card>
          {short && <Note as="info">Some recorded time is not costed because the employee has no hourly cost set, so actual margins may be lower. Set hourly costs under Employees, on the Details tab.</Note>}
        </>
      )}
    </div>
  )
}
