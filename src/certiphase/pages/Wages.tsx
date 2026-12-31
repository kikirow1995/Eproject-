// The payroll: what everybody is due for a week or a month, to pay them by or to send to whoever does the wages.

import { Clock, Download } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { csv } from '../data/csv'
import { remember, remembered } from '../data/kv'
import { set, useChoices, useCp, useLatest } from '../data/store'
import { TIME_KIND } from '../model/choices'
import { PAID_BY } from '../model/bonus'
import { TIME_STATE, worked } from '../model/hours'
import { days } from '../model/leave'
import { pounds } from '../model/money'
import type { Award, Cost, Day } from '../model/types'
import { adds, type Due, unpriced, wageSheet, wagesFor } from '../model/wages'
import { addDays, addMonths, brief, dayOf, firstOf, full, lastOf, monday, timeOf, today } from '../model/when'
import { Btn, Card, Empty, Face, Field, firstName, Note, Seg, Sheet, Toggle } from '../ui/kit'
import { LiveDay } from '../ui/liveday'
import { go, say } from '../ui/nav'

/** 7.5 for 7 h 30: a column of figures is quicker to read, and is what goes in a wages sheet. */
const tidy = (h: number) => (Math.round(h * 100) / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 })
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
const both = (bonuses: Award[], costs: Cost[]) => [bonuses.length && many(bonuses.length, 'bonus', 'bonuses'), costs.length && many(costs.length, 'expense')].filter(Boolean).join(' and ')

const WHICH = [['last-week', 'Last week'], ['week', 'This week'], ['last-month', 'Last month'], ['month', 'This month'], ['own', 'Custom']] as const
type Which = (typeof WHICH)[number][0]
/** The whole of it, and not only as far as today: somebody paid before the month is out has the holiday at the end of it as well. */
function spanOf(which: Exclude<Which, 'own'>, t = today()): [Day, Day] {
  if (which === 'week') return [monday(t), addDays(monday(t), 6)]
  if (which === 'last-week') return [addDays(monday(t), -7), addDays(monday(t), -1)]
  const day = which === 'month' ? t : addMonths(firstOf(t), -1)
  return [firstOf(day), lastOf(day)]
}
// whoever pays by the month does so every time, and comes back to it after putting a timesheet right
const KEPT = 'cp-payroll'
const kept = (): { which: Which; from: Day; to: Day } => {
  const [which, from, to] = (remembered(KEPT) ?? '').split(' ')
  return { which: WHICH.find(([w]) => w === which)?.[0] ?? 'last-week', from: from || firstOf(today()), to: to || today() }
}

export function Wages() {
  const [at, setAt] = useState(kept)
  const [earlier, setEarlier] = useState(true)
  const all = useCp((s) => s.all)
  const latest = useLatest()
  const choices = useChoices()
  const turnTo = (x: Partial<typeof at>) => {
    const next = { ...at, ...x }
    remember(KEPT, `${next.which} ${next.from} ${next.to}`)
    setAt(next)
  }
  const [from, to] = at.which === 'own' ? [at.from, at.to] : spanOf(at.which)
  const every = useMemo(() => wagesFor(all, choices, from, to), [all, choices, from, to])
  const rows = useMemo(() => (earlier ? every : wagesFor(all, choices, from, to, false)), [every, earlier, all, choices, from, to])
  const before = { bonuses: every.flatMap((r) => r.older.bonuses), costs: every.flatMap((r) => r.older.costs) }
  const times = Object.values(all.times).filter((x) => dayOf(x.starts) >= from && dayOf(x.starts) <= to)
  // what is in the total, and so what would be marked as paid
  const bonuses = rows.flatMap((r) => [...r.bonuses, ...(earlier ? r.older.bonuses : [])])
  const costs = rows.flatMap((r) => [...r.costs, ...(earlier ? r.older.costs : [])])

  const save = () => {
    const { head, lines } = wageSheet(rows, from, earlier)
    csv(`Payroll ${from} to ${to}`, head, lines)
  }
  const each = () =>
    csv(
      `Timesheet entries ${from} to ${to}`,
      ['Name', 'Date', 'Start', 'End', 'End date', 'Break (minutes)', 'Hours', 'Activity', 'Job', 'Status', 'Note'],
      times
        .map((x) => ({ x, name: all.staff[x.staff_id]?.name ?? '' }))
        .sort((a, b) => a.name.localeCompare(b.name) || (a.x.starts < b.x.starts ? -1 : 1))
        .map(({ x, name }) => [name, dayOf(x.starts), timeOf(x.starts), x.ends && timeOf(x.ends), x.ends && dayOf(x.ends), x.break_mins, x.ends && Math.round(worked(x) * 100) / 100, TIME_KIND[x.kind], x.job_id ? [all.jobs[x.job_id]?.number, all.jobs[x.job_id]?.title].filter(Boolean).join(' ') : '', x.ends ? TIME_STATE[x.state] : 'Not clocked out', x.note]),
    )
  const paid = () => {
    const [had, on] = [{ bonuses, costs }, today()]
    had.bonuses.forEach((a) => set('awards', a.id, { paid_on: on }))
    had.costs.forEach((c) => set('costs', c.id, { state: 'paid' }))
    say(`${both(bonuses, costs)} marked as paid`, { name: 'Undo', act: () => (had.bonuses.forEach((a) => set('awards', a.id, { paid_on: null })), had.costs.forEach((c) => set('costs', c.id, { state: 'agreed' }))) })
  }
  return (
    <Sheet
      wide
      loses={false}
      title="Payroll export"
      foot={
        <>
          <Btn disabled={!times.length} onClick={each}>Export all entries</Btn>
          <Btn as="lead" disabled={!rows.length} onClick={save}><Download size={16} />Export summary</Btn>
        </>
      }
    >
      <Seg label="Period" value={at.which} set={(which) => turnTo(which === 'own' ? { which, from, to } : { which })} options={WHICH.map(([w, name]) => [w, name])} />
      {at.which === 'own' && (
        <div className="cp-two half">
          <Field label="From">{(id) => <LiveDay id={id} must value={at.from} save={(v) => v && turnTo({ from: v })} />}</Field>
          <Field label="To" bad={at.to < at.from && 'The last day is before the first.'}>{(id) => <LiveDay id={id} must value={at.to} save={(v) => v && turnTo({ to: v })} />}</Field>
        </div>
      )}
      <p className="cp-2">{from.slice(0, 4) === to.slice(0, 4) ? brief(from) : full(from)} to {full(to)}</p>
      {(before.bonuses.length > 0 || before.costs.length > 0) && <Toggle on={earlier} set={setEarlier} hint={`${both(before.bonuses, before.costs)}, ${pounds(adds(before.bonuses) + adds(before.costs))}`}>Include what is unpaid from before {brief(from)}</Toggle>}
      {rows.length ? (
        <>
          <div className="cp-cards">{rows.map((r) => <Row key={r.staff.id} r={r} from={from} earlier={earlier} />)}</div>
          <dl className="cp-dl cp-sums cp-sum">
            <dt>Total for {many(rows.length, 'person', 'people')}</dt><dd>{pounds(rows.reduce((n, r) => n + r.sum, 0))}</dd>
          </dl>
          {bonuses.length + costs.length > 0 && (
            <div className="cp-row wrap far">
              <p className="cp-2 cp-sm" style={{ flex: '1 1 220px' }}>{bonuses.length + costs.length === 1 ? 'Do this once it has been paid. The employee is' : 'Do this once they have been paid. Each employee is'} notified.</p>
              <Btn onClick={paid}>Mark {both(bonuses, costs)} as paid</Btn>
            </div>
          )}
        </>
      ) : (
        <Card className="none"><Empty icon={<Clock />} title={to < from ? 'No period selected' : 'Nobody to pay in this period'} /></Card>
      )}
      <p className="cp-hint">Pay is approved hours multiplied by {latest ? 'the hourly rate that each employee had on the day' : 'the hourly rate that is on each employee’s profile now'}. Days off are listed, but pay for them is not worked out here and is not in the total. This summary is for reference and is not a payslip.</p>
    </Sheet>
  )
}

function Row({ r, from, earlier }: { r: Due; from: Day; earlier: boolean }) {
  const s = r.staff
  const was = earlier ? [...r.older.bonuses, ...r.older.costs] : []
  const sheet = () => go('times', { id: s.id, day: r.see ?? r.odd ?? from })
  const onLeave = r.off.some((x) => x.kind !== 'bank' && x.kind !== 'shut')
  const ways = [...new Set(r.apart.map((a) => PAID_BY[a.paid_by].toLowerCase()))].join(', ')
  const none = unpriced(r)
  return (
    <Card title={<span className="cp-row"><Face who={s.id} size="s" />{s.name || 'Name not entered'}</span>}>
      <dl className="cp-dl cp-sums">
        {/* a line for each rate, where it has changed */}
        {r.parts.map((x) => <Fragment key={x.rate}><dt>{tidy(x.hours)} approved {tidy(x.hours) === '1' ? 'hour' : 'hours'}{x.rate > 0 && ` at ${pounds(x.rate)}`}</dt><dd>{x.rate ? pounds(x.pay) : '–'}</dd></Fragment>)}
        {!r.parts.length && <><dt>No approved hours</dt><dd>{pounds(0)}</dd></>}
        {r.bonuses.map((a) => <Fragment key={a.id}><dt>{a.title}</dt><dd>{pounds(a.pence)}</dd></Fragment>)}
        {r.costs.length > 0 && <><dt>{many(r.costs.length, 'expense')}</dt><dd>{pounds(adds(r.costs))}</dd></>}
        {was.length > 0 && <><dt>From before {brief(from)}: {both(r.older.bonuses, r.older.costs)}</dt><dd>{pounds(adds(was))}</dd></>}
        <dt className="cp-sumrow cp-b">Total</dt><dd className="cp-sumrow">{pounds(r.sum)}</dd>
      </dl>
      <div className="cp-col" style={{ gap: 8, marginTop: 12 }}>
        {r.off.length > 0 && <p className="cp-2 cp-sm">{r.off.map((x) => `${x.name}: ${days(x.days)}`).join(' · ')}</p>}
        {r.apart.length > 0 && <p className="cp-2 cp-sm">{pounds(adds(r.apart))} of bonuses to be paid separately ({ways})</p>}
        {r.paid > 0 && <p className="cp-2 cp-sm">{pounds(r.paid)} of bonuses and expenses already paid</p>}
        {r.waiting > 0 && <Note more={<Btn small onClick={sheet}>Timesheet</Btn>}>{tidy(r.waiting)} {tidy(r.waiting) === '1' ? 'hour is' : 'hours are'} not approved and not in the total.</Note>}
        {r.asked.length > 0 && <Note more={<Btn small onClick={() => go('costs', { tab: 'asked' })}>Expenses</Btn>}>{many(r.asked.length, 'expense')} ({pounds(adds(r.asked))}) not approved and not in the total.</Note>}
        {none > 0 && !s.boss && <Note more={<Btn small onClick={() => go('person', { id: s.id, tab: 'details' })}>Set rate</Btn>}>{none < r.hours ? `No hourly rate is set for ${tidy(none)} of the hours, so they are not in the total.` : 'No hourly rate is set, so there is no pay in the total.'}</Note>}
        {r.look.length > 0 && <Note as="info" more={r.odd && !r.waiting ? <Btn small onClick={() => go('times', { id: s.id, day: r.odd })}>Timesheet</Btn> : undefined}>{r.look.map((x) => <div key={x}>{x}</div>)}</Note>}
        {!r.hours && !r.see && !onLeave && !s.boss && <Note as="info" more={<Btn small onClick={sheet}>Timesheet</Btn>}>{firstName(s)} has no time recorded.</Note>}
      </div>
    </Card>
  )
}
