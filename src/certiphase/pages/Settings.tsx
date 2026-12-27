// How the company does things: its name on the papers, how jobs are numbered, the working day, holidays, and
// the lists that are picked from.

import { Copy, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { set, theHost, useChoices, useMe, useRows, useSettings } from '../data/store'
import { bankHolidays } from '../model/holidays'
import { nextNumber } from '../model/jobs'
import type { Choices, Settings } from '../model/types'
import { full, today } from '../model/when'
import { Tag } from '../ui/brand'
import { Btn, Card, Choose, Empty, Field, Head, Item, Live, oneOf, Seg, Stepper, Text, Toggle, WorkDays } from '../ui/kit'
import { go, say, turn, useNav } from '../ui/nav'
import { useNight } from '../ui/ways'
import { LinkCard } from './Linked'

const TABS = ['company', 'numbers', 'day', 'lists'] as const
/** Change some of what is chosen, and leave the rest as it is. */
function usePut(): [Choices, (x: Partial<Choices>) => void, Settings | undefined] {
  const s = useSettings()
  const c = useChoices()
  return [c, (x) => s && set('settings', s.id, { data: { ...s.data, ...x } }), s]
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
  const [night, flip] = useNight()
  const host = theHost()
  const co = (k: keyof Choices['company']) => ({ value: c.company[k], save: (v: string) => put({ company: { ...c.company, [k]: v } }) })
  return (
    <div className="cp-cols even">
      <Card title="Company details">
        <div className="cp-col">
          <Line label="Company name"><Live {...co('name')} /></Line>
          <div className="cp-two half"><Line label="Phone"><Live type="tel" {...co('phone')} /></Line><Line label="Email"><Live type="email" {...co('email')} /></Line></div>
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
  const next = nextNumber(s)
  const taken = (n: number) => jobs.some((j) => j.number === nextNumber({ ...s, job_next: n }))
  return (
    <div className="cp-cols even">
      <Card title="Job number format">
        <div className="cp-col">
          <Text label="Prefix" value={s.job_prefix} set={(v) => put({ job_prefix: v.toUpperCase().slice(0, 12) })} hint="For example, CP-. Leave empty for no prefix." />
          <Toggle on={s.job_year} set={(job_year) => put({ job_year })}>Include the year</Toggle>
          {s.job_year && <Toggle on={s.job_restart} set={(job_restart) => put({ job_restart })}>Restart numbering each January</Toggle>}
          <Field label="Number of digits">{() => <Stepper label="Digits" value={s.job_digits} min={1} max={8} set={(job_digits) => put({ job_digits })} />}</Field>
          <Line label="Next number" hint={own && taken(Number(own)) ? 'This number is already in use and will be skipped.' : 'Change this to continue from your existing numbering.'}>
            <Live inputMode="numeric" value={String(s.job_next)} onInput={(e) => setOwn(e.currentTarget.value)} save={(v) => Number(v) > 0 && put({ job_next: Math.floor(Number(v)) })} />
          </Line>
        </div>
      </Card>
      <Card title="Preview">
        <dl className="cp-dl">
          <dt>Next job number</dt><dd><Tag big>{next}</Tag></dd>
          <dt>Followed by</dt><dd className="cp-num">{[1, 2].map((n) => nextNumber({ ...s, job_next: s.job_next + n })).join(', ')}</dd>
        </dl>
        <p className="cp-2 cp-sm" style={{ marginTop: 14 }}>Numbers are assigned automatically when a job is created and are never reused.</p>
      </Card>
    </div>
  )
}

function Day() {
  const [c, put] = usePut()
  const [d, setD] = useState({ on: '', name: '', counts: true })
  const day = (x: Partial<Choices['day']>) => put({ day: { ...c.day, ...x } })
  const leave = (x: Partial<Choices['leave']>) => put({ leave: { ...c.leave, ...x } })
  const [m, dd] = c.leave.starts.split('-')
  const shut = [...c.shut].filter((x) => x.on >= `${Number(today().slice(0, 4)) - 1}`).sort((a, b) => (a.on < b.on ? -1 : 1))
  const banks = bankHolidays(Number(today().slice(0, 4)), c.leave.where)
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
          <Choose label="Bank holiday region" value={c.leave.where} set={(where) => leave({ where })} options={[['england', 'England and Wales'], ['scotland', 'Scotland'], ['ni', 'Northern Ireland']] as [Choices['leave']['where'], string][]} />
          <Toggle on={c.leave.banks} set={(v) => leave({ banks: v })} hint="The statutory minimum for a five-day week is 28 days, which can include bank holidays.">Include bank holidays in the entitlement</Toggle>
        </div>
      </Card>
      <Card className="none" title="Company closures">
        <p className="cp-2 cp-sm" style={{ padding: '12px 16px' }}>For example, between Christmas and New Year. Closures apply to all employees and are shown on the calendar.</p>
        <div className="cp-list">
          {shut.map((x) => (
            <Item key={x.on + x.name}>
              <span className="cp-grow"><span className="cp-b">{x.name || 'Closed'}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{full(x.on)}{x.counts ? ', deducted from holiday' : ', in addition to holiday'}</span></span>
              <Btn small as="plain" icon="Remove closure" onClick={() => put({ shut: c.shut.filter((y) => y !== x) })}><Trash2 size={16} /></Btn>
            </Item>
          ))}
        </div>
        <div className="cp-col" style={{ padding: 16, borderTop: shut.length ? '1px solid var(--line)' : 0 }}>
          <div className="cp-two half">
            <Text label="Date" type="date" value={d.on} set={(on) => setD({ ...d, on })} />
            <Text label="Description" value={d.name} set={(name) => setD({ ...d, name })} placeholder="For example, Christmas closure" />
          </div>
          <Toggle on={d.counts} set={(counts) => setD({ ...d, counts })}>Deduct from holiday entitlement</Toggle>
          <Btn disabled={!d.on} onClick={() => (put({ shut: [...c.shut.filter((y) => y.on !== d.on), { ...d, name: d.name.trim() || 'Closed' }] }), setD({ on: '', name: d.name, counts: d.counts }), say('Closure added'))}><Plus size={16} />Add closure</Btn>
        </div>
      </Card>
      <Card className="none" title={`Bank holidays in ${today().slice(0, 4)}`}>
        <div className="cp-list">{banks.map((b) => <Item key={b.on}><span className="cp-grow">{b.name}</span><span className="cp-2 cp-num">{full(b.on)}</span></Item>)}</div>
      </Card>
    </div>
  )
}

function ListOf({ title, about, items, save, placeholder }: { title: string; about: string; items: string[]; save: (x: string[]) => void; placeholder: string }) {
  const [text, setText] = useState('')
  const put = () => {
    const t = text.trim()
    if (t && !items.some((x) => x.toLowerCase() === t.toLowerCase())) save([...items, t])
    setText('')
  }
  return (
    <Card title={title}>
      <p className="cp-2 cp-sm" style={{ marginBottom: 14 }}>{about}</p>
      <div className="cp-chips">
        {items.map((x) => (
          <span key={x} className="cp-chip cp-taken">
            {x}
            <button type="button" aria-label={`Remove ${x}`} onClick={() => (save(items.filter((y) => y !== x)), say(`${x} removed`, { name: 'Undo', act: () => save(items) }))}><X size={15} /></button>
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
      <ListOf title="Completion checklist" about="Shown to the employee completing a job. Confirmed items are recorded with their completion note." items={c.wrap} save={(wrap) => put({ wrap })} placeholder="For example, keys returned to client" />
      <ListOf title="Standard job checklist" about="Added to the checklist of every new job." items={c.tasks} save={(tasks) => put({ tasks })} placeholder="For example, isolate and lock off supply" />
      <ListOf title="Job types" about="Used when creating jobs and in reports." items={c.kinds} save={(kinds) => put({ kinds })} placeholder="For example, data cabling" />
      <ListOf title="Suppliers" about="Suggested when adding a supplier invoice." items={c.suppliers} save={(suppliers) => put({ suppliers })} placeholder="Supplier name" />
      <Card title="Equipment declaration">
        <Line label="Wording" hint="What an employee puts their name to when they sign an equipment list. A change applies to new lists, and not to those already made."><Live area value={c.handed} save={(handed) => put({ handed })} /></Line>
      </Card>
    </div>
  )
}
