// How the company does things: its name on the papers, how jobs are numbered, the working day, holidays, and
// the lists that are picked from.

import { Copy, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { set, theHost, useChoices, useCp, useLatest, useMe, useRows, useSettings } from '../data/store'
import { choicesOf } from '../model/choices'
import { bankHolidays, type Closure, closures } from '../model/holidays'
import { nextAt, numberAt } from '../model/jobs'
import type { Choices, Settings } from '../model/types'
import { daysBetween, full, range, today } from '../model/when'
import { Tag } from '../ui/brand'
import { Dotted } from '../ui/jobbits'
import { Btn, Card, Choose, Empty, Field, Head, Item, Live, oneOf, Seg, Stepper, Text, Toggle, WorkDays } from '../ui/kit'
import { go, say, turn, useNav } from '../ui/nav'
import { useNight } from '../ui/ways'
import { LinkCard } from './Linked'

const TABS = ['company', 'numbers', 'day', 'lists'] as const
/** Change some of what is chosen, and leave the rest as it is at the time: an Undo can come after something else has been changed. */
function usePut(): [Choices, (x: Partial<Choices> | ((now: Choices) => Partial<Choices>)) => void, Settings | undefined] {
  const s = useSettings()
  const c = useChoices()
  const put = (x: Partial<Choices> | ((now: Choices) => Partial<Choices>)) => {
    const now = useCp.getState().all.settings[s?.id ?? '']
    if (now) set('settings', now.id, { data: { ...now.data, ...(typeof x === 'function' ? x(choicesOf(now)) : x) } })
  }
  return [c, put, s]
}
const Line = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <label className="cp-field">
    <span className="cp-label">{label}</span>
    {children}
    {hint && <span className="cp-hint">{hint}</span>}
  </label>
)

export function SettingsPage() {
  const me = useMe()
  const at = useNav((s) => s.at)
  const tab = oneOf(at.tab, TABS)
  if (!me.boss) return <div className="cp-page"><Card><Empty title="Only the creator can access settings" more={<Btn onClick={() => go('me')}>My profile</Btn>} /></Card></div>
  return (
    <div className="cp-page">
      <Head title="Settings" />
      <Seg full label="Settings sections" value={tab} set={(t) => turn({ tab: t })} options={[['company', 'Company'], ['numbers', 'Job numbers'], ['day', 'Working hours & holiday'], ['lists', 'Lists']]} />
      {tab === 'company' && <Company />}
      {tab === 'numbers' && <Numbers />}
      {tab === 'day' && <Day />}
      {tab === 'lists' && <Lists />}
    </div>
  )
}

function Company() {
  const [c, put] = usePut()
  const latest = useLatest()
  const [night, flip] = useNight()
  const host = theHost()
  const co = (k: keyof Choices['company']) => ({ value: c.company[k], save: (v: string) => put({ company: { ...c.company, [k]: v } }) })
  return (
    <div className="cp-cols even">
      <Card title="Company details">
        <div className="cp-col">
          <Line label="Company name"><Live {...co('name')} /></Line>
          <div className="cp-two"><Line label="Phone"><Live type="tel" {...co('phone')} /></Line><Line label="Email"><Live type="email" {...co('email')} /></Line></div>
          <Line label="Address"><Live area {...co('address')} /></Line>
          <Line label="Website"><Live {...co('web')} /></Line>
          <p className="cp-hint">Shown on job reports and customer messages.</p>
        </div>
      </Card>
      <div className="cp-col">
        <LinkCard />
        <Card title="Customer reviews">
          <Line label="Review page link" hint="For example, your Google review page. You can send this link to customers from a completed job."><Live value={c.review} save={(review) => put({ review })} placeholder="https://" /></Line>
        </Card>
        <Card title="Mileage">
          <Field label="Rate per mile for employees’ own vehicles" hint="45p is the HMRC approved rate for the first 10,000 miles in a tax year.">{() => <Stepper label="Pence per mile" value={c.mile_pence} max={100} show={(v) => `${v}p`} set={(mile_pence) => put({ mile_pence })} />}</Field>
        </Card>
        {latest && <Card title="Cost prices"><Toggle on={!!c.costs_seen} set={(costs_seen) => put({ costs_seen })} hint="On their own jobs, with the supplier invoices and receipts. What you charge the customer is never shown to them.">Employees see what materials cost</Toggle></Card>}
        <Card title="Appearance"><Toggle on={night} set={flip}>Dark mode</Toggle></Card>
        {host.door && <Way to={host.door} />}
        {host.eproject && <p className="cp-2 cp-sm" style={{ padding: '0 4px' }}>Your password and EProject users are managed under Account in EProject.</p>}
      </div>
    </div>
  )
}

/** Where the team signs in. It is no secret: nobody gets in without having been added. */
const Way = ({ to }: { to: string }) => (
  <Card title="Employee sign-in address">
    <div className="cp-col">
      <p className="cp-2 cp-sm">Employees you have added can sign in at this address with their email and password.</p>
      <div className="cp-link-box cp-words">{to}</div>
      <div className="cp-btns">
        <Btn onClick={() => void navigator.clipboard?.writeText(to).then(() => say('Link copied'), () => say('Select the link to copy it.'))}><Copy size={16} />Copy link</Btn>
      </div>
    </div>
  </Card>
)

function Numbers() {
  const [, , s] = usePut()
  const jobs = useRows('jobs')
  const [own, setOwn] = useState<string>()
  if (!s) return null
  const put = (x: Partial<Settings>) => set('settings', s.id, x as never)
  // as it is once somebody has given it a number: that one is carried on from, whatever year it is
  const from = (job_next: number): Settings => ({ ...s, job_next, job_counted: new Date().getFullYear() })
  const n = nextAt(s, jobs)
  const next = [n]
  while (next.length < 3) next.push(nextAt(from(next.at(-1)! + 1), jobs))
  const typed = Math.max(0, Math.floor(Number(own)) || 0)
  const free = typed && nextAt(from(typed), jobs)
  return (
    <div className="cp-cols even">
      <Card title="Job number format">
        <div className="cp-col">
          <Text label="Prefix" value={s.job_prefix} set={(v) => put({ job_prefix: v.toUpperCase().slice(0, 12) })} hint="For example, CP-. Leave empty for no prefix." />
          <Toggle on={s.job_year} set={(job_year) => put({ job_year })}>Include the year</Toggle>
          {s.job_year && <Toggle on={s.job_restart} set={(job_restart) => put({ job_restart })}>Restart numbering each January</Toggle>}
          <Field label="Number of digits">{() => <Stepper label="Digits" value={s.job_digits} min={1} max={8} set={(job_digits) => put({ job_digits })} />}</Field>
          <Line label="Next number" hint={free !== typed ? `${numberAt(s, typed)} is already in use, so the next job will be ${numberAt(s, free)}.` : 'Change this to continue from your existing numbering.'}>
            <Live inputMode="numeric" value={String(n)} onInput={(e) => setOwn(e.currentTarget.value)} save={(v) => (Number(v) >= 1 ? put({ job_next: Math.floor(Number(v)), job_counted: new Date().getFullYear() }) : say('Enter a number of 1 or more.', undefined, true))} />
          </Line>
        </div>
      </Card>
      <Card title="Preview">
        <dl className="cp-dl">
          <dt>Next job number</dt><dd><Tag big>{numberAt(s, n)}</Tag></dd>
          <dt>Followed by</dt><dd className="cp-num"><Dotted by="," of={next.slice(1).map((x) => numberAt(s, x))} /></dd>
        </dl>
        <p className="cp-2 cp-sm" style={{ marginTop: 14 }}>Numbers are assigned automatically when a job is created and are never reused.</p>
      </Card>
    </div>
  )
}

const NOT_YET = { on: '', to: '', name: '', counts: true }
/** The longest that can be put down at once: more than that is a slip of the finger in one of the dates. */
const LONGEST = 60
function Day() {
  const [c, put] = usePut()
  const [d, setD] = useState(NOT_YET)
  const day = (x: Partial<Choices['day']>) => put({ day: { ...c.day, ...x } })
  const leave = (x: Partial<Choices['leave']>) => put({ leave: { ...c.leave, ...x } })
  const [m, dd] = c.leave.starts.split('-')
  const year = Number(today().slice(0, 4))
  const shut = closures(c.shut).filter((x) => x.to >= `${year - 1}`)
  const [of, setOf] = useState(year)
  const banks = bankHolidays(of, c.leave.where)
  const wrong = !d.on || !d.to ? '' : d.to < d.on ? 'This is before the first day.' : daysBetween(d.on, d.to) > LONGEST ? `This is more than ${LONGEST} days after the first day.` : ''
  /** Those days as they are to be, and the way back to how they were. */
  const days = (x: Pick<Closure, 'from' | 'to'>, to: Choices['shut'], words: string) => {
    const among = (y: { on: string }) => y.on >= x.from && y.on <= x.to
    const had = c.shut.filter(among)
    const save = (list: Choices['shut']) => put((now) => ({ shut: [...now.shut.filter((y) => !among(y)), ...list] }))
    save(to)
    say(words, { name: 'Undo', act: () => save(had) })
  }
  const add = () => {
    const [from, to] = [d.on, d.to || d.on]
    days({ from, to }, range(from, to).map((on) => ({ on, name: d.name.trim() || 'Closed', counts: d.counts })), 'Closure added')
    setD(NOT_YET)
  }
  return (
    <div className="cp-cols even">
      <Card title="Standard working hours">
        <div className="cp-col">
          <WorkDays value={c.day.days} set={(days) => day({ days })} />
          <div className="cp-two half">
            <Text label="Start" type="time" value={c.day.start} set={(start) => start && day({ start })} />
            <Text label="End" type="time" value={c.day.end} set={(end) => end && day({ end })} />
          </div>
          <Field label="Unpaid break">{() => <Stepper label="Break" value={c.day.break_mins} step={15} max={120} show={(v) => (v ? `${v} min` : 'None')} set={(break_mins) => day({ break_mins })} />}</Field>
          <p className="cp-hint">Applied to new employees. Individual hours can be changed on each employee’s Details tab.</p>
        </div>
      </Card>
      <Card title="Holiday entitlement">
        <div className="cp-col">
          <div className="cp-two half">
            <Choose label="Leave year starts" value={m} set={(v) => leave({ starts: `${v}-${dd}` })} options={['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((n, i): [string, string] => [String(i + 1).padStart(2, '0'), n])} />
            <Field label="Annual entitlement">{() => <Stepper label="Days" value={c.leave.days} max={60} step={0.5} set={(days) => leave({ days })} />}</Field>
          </div>
          <Choose label="Bank holiday region" value={c.leave.where} set={(where) => leave({ where })} options={[['england', 'England and Wales'], ['scotland', 'Scotland'], ['ireland', 'Northern Ireland']]} />
          <Toggle on={c.leave.banks} set={(v) => leave({ banks: v })} hint="The statutory minimum for a five-day week is 28 days, which can include bank holidays.">Include bank holidays in the entitlement</Toggle>
        </div>
      </Card>
      <Card className="none" title="Company closures">
        <p className="cp-2 cp-sm" style={{ padding: '12px 16px' }}>For example, between Christmas and New Year. Closures apply to all employees and are shown on the calendar.</p>
        <div className="cp-list">
          {shut.map((x) => (
            <Item key={x.from + x.name}>
              <span className="cp-grow"><span className="cp-b">{x.name || 'Closed'}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{full(x.from)}{x.to > x.from && ` to ${full(x.to)}`}{x.counts ? ', deducted from holiday' : ', in addition to holiday'}</span></span>
              <Btn small as="plain" icon="Remove closure" onClick={() => days(x, [], 'Closure removed')}><Trash2 size={16} /></Btn>
            </Item>
          ))}
        </div>
        <div className="cp-col" style={{ padding: 16, borderTop: shut.length ? '1px solid var(--line)' : 0 }}>
          <div className="cp-two half">
            <Text label="First day" type="date" value={d.on} set={(on) => setD({ ...d, on })} />
            <Text label="Last day" optional type="date" min={d.on} value={d.to} set={(to) => setD({ ...d, to })} bad={wrong} />
          </div>
          <Text label="Description" value={d.name} set={(name) => setD({ ...d, name })} placeholder="For example, Christmas closure" />
          <Toggle on={d.counts} set={(counts) => setD({ ...d, counts })} hint="Only the days an employee normally works are deducted, and a bank holiday is not deducted twice.">Deduct from holiday entitlement</Toggle>
          <Btn disabled={!d.on || !!wrong} onClick={add}><Plus size={16} />Add closure</Btn>
        </div>
      </Card>
      <Card className="none" title="Bank holidays" more={<Seg label="Year" value={`${of}`} set={(y) => setOf(Number(y))} options={[year, year + 1].map((y): [string, string] => [`${y}`, `${y}`])} />}>
        <div className="cp-list">{banks.map((b) => <Item key={b.on}><span className="cp-grow">{b.name}</span><span className="cp-2 cp-num">{full(b.on)}</span></Item>)}</div>
      </Card>
    </div>
  )
}

function ListOf({ title, about, of, placeholder }: { title: string; about: string; of: 'wrap' | 'tasks' | 'kinds' | 'suppliers'; placeholder: string }) {
  const [c, change] = usePut()
  const items = c[of]
  const [text, setText] = useState('')
  const has = (list: string[], t: string) => list.some((x) => x.toLowerCase() === t.toLowerCase())
  const save = (to: (list: string[]) => string[]) => change((now) => ({ [of]: to(now[of]) }))
  const put = () => {
    const t = text.trim()
    if (t && has(items, t)) return say(`${t} is already on the list.`)
    if (t) save((list) => [...list, t])
    setText('')
  }
  const drop = (x: string, i: number) => {
    save((list) => list.filter((y) => y !== x))
    // back where it was, among whatever has been put on the list since
    say(`${x} removed`, { name: 'Undo', act: () => save((list) => (has(list, x) ? list : [...list.slice(0, i), x, ...list.slice(i)])) })
  }
  return (
    <Card title={title}>
      <p className="cp-2 cp-sm" style={{ marginBottom: 14 }}>{about}</p>
      <div className="cp-chips">
        {items.map((x, i) => (
          <span key={x} className="cp-chip cp-taken">
            {x}
            <button type="button" aria-label={`Remove ${x}`} onClick={() => drop(x, i)}><X size={15} /></button>
          </span>
        ))}
      </div>
      <form className="cp-row" style={{ marginTop: 14 }} onSubmit={(e) => (e.preventDefault(), put())}>
        <input className="cp-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={`Add to ${title.toLowerCase()}`} />
        <Btn icon="Add" disabled={!text.trim()} onClick={put}><Plus size={17} /></Btn>
      </form>
    </Card>
  )
}
function Lists() {
  const [c, put] = usePut()
  return (
    <div className="cp-cols even">
      <ListOf title="Completion checklist" about="Shown to the employee completing a job. Confirmed items are recorded with their completion note." of="wrap" placeholder="For example, keys returned" />
      <ListOf title="Standard job checklist" about="Added to the checklist of every new job." of="tasks" placeholder="For example, isolate supply" />
      <ListOf title="Job types" about="Used when creating jobs and in reports." of="kinds" placeholder="For example, data cabling" />
      <ListOf title="Suppliers" about="Suggested when adding a supplier invoice." of="suppliers" placeholder="Supplier name" />
      <Card title="Equipment declaration">
        <Line label="Wording" hint="What an employee puts their name to when they sign an equipment list. A change applies to new lists, and not to those already made."><Live area value={c.handed} save={(handed) => put({ handed })} /></Line>
      </Card>
    </div>
  )
}
