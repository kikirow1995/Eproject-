// One person's page: how they are getting on, their jobs, their terms, their cards and their papers. An
// employee has the same about themselves, as "My file".

import { Award as AwardIcon, BriefcaseBusiness, CalendarPlus, Camera, ChevronRight, FilePlus, FileText, IdCard, KeyRound, LogOut, Moon, Plus, Sun, Trash2 } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { balanceOf } from '../data/acts'
import { putBlob, shrink } from '../data/files'
import { add, change, del, set, theHost, useCp, useLatest, useMe, useRow, useRows } from '../data/store'
import { CARDS, FILE_KIND } from '../model/choices'
import { dayHours, expected, weekFor } from '../model/hours'
import { byFinished, byNewest, goesAhead, inTurn, isDone, isLive, onlyChanged } from '../model/jobs'
import { days as inDays, holidayLeft, leaveYear } from '../model/leave'
import { pounds } from '../model/money'
import { ratesOf } from '../model/rates'
import type { Filed, FileKind, ID, Kit, Person, Qual, Staff } from '../model/types'
import { addMonths, ago, daysBetween, full, near, dayOf, span, timesSaid, today, weekOf } from '../model/when'
import { whereIs } from '../model/whereabouts'
import { BonusTrack, scoreOf, toGo, useDoing } from '../ui/bonusbits'
import { Btn, Card, Chip, cls, Empty, Face, firstName, Group, Head, Item, Live, Note, oneOf, Pill, Pounds, Secret, Seg, Sheet, Stepper, Text, Toggle, useNow, useSome, WorkDays } from '../ui/kit'
import { JobRow } from '../ui/jobbits'
import { LiveDay } from '../ui/liveday'
import { close, go, oops, open, say, turn, useNav, useShut } from '../ui/nav'
import { OnPhone } from '../ui/OnPhone'
import { AddPhotos, Look } from '../ui/photos'
import { haveRead } from '../ui/reading'
import { signOut, useNight } from '../ui/ways'
import { choicesNow } from '../data/store'
import { BookIn } from './BookIn'
import { dueNext, KitSheet } from './KitPage'
import { GiveAward } from './later'
import { HandedLink, HandedList } from './Handed'
import { Mine } from './Leave'
import { Marks } from './Measures'
import { Rates } from './Rates'
import { Reports } from './Ranks'
import { Needed, TheirTasks } from './Tasks'
import { Access, Reach } from './Team'

const TABS = ['now', 'jobs', 'leave', 'cards', 'papers', 'kit', 'details'] as const
const MINE = ['about', 'cards', 'papers'] as const

export function PersonPage() {
  const me = useMe()
  const at = useNav((s) => s.at)
  const s = useRow('staff', at.id ?? me.id)
  if (s && s.id === me.id && !me.boss) return <MyFile />
  if (!s || !me.boss) return <div className="cp-page"><Empty title="Employee not found" more={<Btn onClick={() => go('team')}>Employees</Btn>} /></div>
  const tab = oneOf(at.tab, TABS)
  return (
    <div className="cp-page">
      <div className="cp-row wrap" style={{ gap: 14 }}>
        <Face who={s.id} size="l" />
        <div className="cp-grow" style={{ flexBasis: 220 }}>
          <h1 className="cp-title">{s.name || 'Name not entered'}</h1>
          <div className="cp-2" style={{ marginTop: 2 }}>{s.title || (s.boss ? 'Creator' : 'No job title')}</div>
          <Reports s={s} />
        </div>
        <div className="cp-btns">
          <Reach phone={s.phone} words />
        </div>
      </div>
      <Seg full label="Employee sections" value={tab} set={(t) => turn({ tab: t })} options={[['now', 'Overview'], ['jobs', 'Jobs'], ['leave', 'Leave'], ['cards', 'Qualifications'], ['papers', 'Documents'], ['kit', 'Equipment'], ['details', 'Details']]} />
      {tab === 'now' && <Going s={s} />}
      {tab === 'jobs' && <Jobs who={s.id} />}
      {tab === 'leave' && <Mine who={s.id} bare />}
      {tab === 'cards' && <Cards who={s.id} />}
      {tab === 'papers' && <Papers who={s.id} />}
      {tab === 'kit' && <TheirKit who={s.id} />}
      {tab === 'details' && <Details s={s} />}
    </div>
  )
}

function Going({ s }: { s: Staff }) {
  const me = useMe()
  const all = useCp((x) => x.all)
  const now = useNow()
  const w = whereIs(all, s.id, new Date(now).toISOString())
  const times = useRows('times')
  const p = useRow('people', s.id)
  const week = weekFor(times, s.id, today(), now)
  const b = balanceOf(s.id)
  const most = Math.max(p ? dayHours(p) : 8, ...week.days.map((d) => d.hours))
  const next = useRows('visits').filter((v) => v.staff.includes(s.id) && v.ends > new Date(now).toISOString() && goesAhead(v, all.jobs)).sort((a, z) => (a.starts < z.starts ? -1 : 1)).slice(0, 4)
  return (
    <div className="cp-pack">
      <div>
      <Card title="Current status" more={<Btn small onClick={() => open(<BookIn staff={[s.id]} />)}><CalendarPlus size={16} />Schedule</Btn>}>
        <button type="button" className="cp-row" style={{ width: '100%' }} onClick={() => w.job && go('job', { id: w.job })}>
          <span className="cp-grow">
            <span className="cp-h" style={{ display: 'block' }}>{w.words}</span>
            <span className="cp-2">{w.under}</span>
          </span>
          {w.job && <ChevronRight size={16} />}
        </button>
        {next.length > 0 && (
          <div className="cp-list cp-inner">
            {next.map((v) => {
              const j = v.job_id ? all.jobs[v.job_id] : undefined
              return (
                <Item key={v.id} press={() => (j ? go('job', { id: j.id }) : go('calendar', { day: dayOf(v.starts) }))}>
                  <span className="cp-2 cp-sm" style={{ width: 82 }}>{near(dayOf(v.starts))}</span>
                  <span className="cp-grow">
                    <span className="cp-cut2 cp-b">{(j?.title ?? v.title) || 'Other'}</span>
                    <span className="cp-2 cp-sm">{v.all_day ? 'All day' : timesSaid(v)}</span>
                  </span>
                </Item>
              )
            })}
          </div>
        )}
      </Card>
      {(!s.boss || s.id === me.id) && <TheirTasks who={s.id} />}
      {(!s.boss || s.id === me.id) && (
        <TheirBonus s={s} />
      )}
      </div>
      <div>
      <Card title="This week" more={<Btn small as="plain" onClick={() => go('times', { id: s.id })}>Timesheet<ChevronRight size={16} /></Btn>}>
        <div className="cp-row far" style={{ alignItems: 'flex-end' }}>
          <div>
            <div className="cp-big">{span(week.hours)}</div>
            {!!(p ? expected(p) : 40) && <div className="cp-2 cp-sm" style={{ marginTop: 2 }}>of {span(p ? expected(p) : 40)} contracted</div>}
          </div>
          <div className="cp-week" aria-hidden="true">
            {weekOf(today()).map((d, i) => (
              <span key={d} className={cls(d === today() && 'now', !p?.days.includes(i + 1) && !week.days[i].hours && 'off')}>
                <i style={{ height: `${(week.days[i].hours / most) * 100}%` }} />
                <b>{'MTWTFSS'[i]}</b>
              </span>
            ))}
          </div>
        </div>
        <div className="cp-row far" style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
          <span className="cp-b">{holidayLeft(b.left)}</span>
          <Btn small as="plain" onClick={() => turn({ tab: 'leave' })}>Leave<ChevronRight size={16} /></Btn>
        </div>
      </Card>
      <Past who={s.id} />
      </div>
    </div>
  )
}
/** What they have been handed and signed for, and what is theirs under Vehicles & equipment. */
function TheirKit({ who }: { who: ID }) {
  const kit = useRows('kit').filter((k) => k.staff_id === who && !k.retired).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div className="cp-cols">
      <div className="cp-col"><HandedList who={who} /></div>
      <Card className="none" title="Assigned vehicles and equipment" more={<Btn small as="plain" onClick={() => go('kit')}>View all<ChevronRight size={15} /></Btn>}>
        {kit.length ? <div className="cp-list">{kit.map((k) => <Has key={k.id} k={k} />)}</div> : <Empty title="Nothing assigned" />}
      </Card>
    </div>
  )
}
/** One thing that is theirs, with anything wrong with it and whatever it is due for first. */
function Has({ k }: { k: Kit }) {
  const d = dueNext(k)
  return (
    <Item press={() => open(<KitSheet id={k.id} />)}>
      <span className="cp-grow">
        <span className="cp-b" style={{ display: 'block' }}>{k.name}</span>
        {k.ident && <span className="cp-2 cp-sm">{k.ident}</span>}
        {k.fault && <span className="cp-sm cp-late" style={{ display: 'block' }}>Fault: {k.fault}</span>}
        {d && <span style={{ display: 'block', marginTop: 5 }}><Pill look={d.look ?? 'line'}>{d.words}</Pill></span>}
      </span>
    </Item>
  )
}
function TheirBonus({ s }: { s: Staff }) {
  const doing = useDoing(s.id)
  // the creator has one only where they have set themselves something
  if (s.boss && !doing.length) return null
  return (
        <Card title="Bonus" more={<Btn small onClick={() => open(<GiveAward staff={s.id} />)}><AwardIcon size={16} />Award bonus</Btn>}>
          {doing.length ? (
            <div className="cp-col" style={{ gap: 20 }}>
              {doing.map((d) => (
                <div key={d.bonus.id}>
                  <div className="cp-row far" style={{ marginBottom: 8 }}>
                    <span className="cp-b">{d.bonus.name} <span className="cp-2 cp-sm">{scoreOf(d.bonus, d.result)}</span></span>
                    <span className="cp-b cp-num" style={{ whiteSpace: 'nowrap' }}>{pounds(d.result.pence)}</span>
                  </div>
                  <BonusTrack b={d.bonus} steps={d.steps} value={d.result.value} all={d.all} />
                  <div className="cp-2 cp-sm" style={{ marginTop: 6 }}>{toGo(d)}</div>
                  {d.all.length > 0 && <Marks b={d.bonus} who={s.id} p={d.period} all={d.all} />}
                  <Needed tasks={d.result.held?.tasks} />
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Not included in a bonus scheme" more={<Btn onClick={() => go('bonus', { tab: 'set' })}>Bonus schemes</Btn>} />
          )}
        </Card>
  )
}
/** Jobs a month, over the last half year. */
function Past({ who }: { who: ID }) {
  const jobs = useRows('jobs')
  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => addMonths(today().slice(0, 8) + '01', i - 5).slice(0, 7)), [])
  const done = jobs.filter((j) => isDone(j) && j.finished_at && j.staff.includes(who))
  const by = months.map((m) => done.filter((j) => dayOf(j.finished_at!).startsWith(m)))
  const most = Math.max(4, ...by.map((x) => x.length))
  const all = done.length
  const once = done.filter((j) => !j.returns).length
  return (
    <Card title="Jobs completed">
      <div className="cp-bars" role="img" aria-label={by.map((x, i) => `${months[i]}: ${x.length}`).join(', ')}>
        {by.map((x, i) => (
          <span key={months[i]} title={`${x.length} completed`}>
            <b className="cp-num">{x.length || ''}</b>
            <i style={{ height: `${(x.length / most) * 100}%` }} className={i === 5 ? 'now' : undefined} />
            <em>{new Date(`${months[i]}-15T12:00`).toLocaleDateString('en-GB', { month: 'short' })}</em>
          </span>
        ))}
      </div>
      <p className="cp-2 cp-sm" style={{ marginTop: 12 }}>{all ? `${once} of ${all} completed without a return visit.` : 'No completed jobs yet.'}</p>
    </Card>
  )
}

function Jobs({ who }: { who: ID }) {
  const jobs = useRows('jobs')
  const visits = useRows('visits')
  const [done, setDone] = useState<'live' | 'done'>('live')
  const list = useMemo(() => jobs.filter((j) => j.staff.includes(who) && (done === 'live' ? isLive(j) : isDone(j))).sort(done === 'live' ? inTurn(visits) : byFinished), [jobs, visits, who, done])
  const [shown, more] = useSome(list, 40)
  return (
    <Card className="none" title="Assigned jobs" more={<Seg label="Jobs shown" value={done} set={setDone} options={[['live', 'Open'], ['done', 'Completed']]} />}>
      {list.length ? <div className="cp-list">{shown.map((j) => <JobRow key={j.id} job={j} />)}</div> : <Empty icon={<BriefcaseBusiness />} title={done === 'live' ? 'No open jobs' : 'No completed jobs'} />}
      {more}
    </Card>
  )
}

const Line = ({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) => (
  <label className="cp-field">
    <span className="cp-label">{label}</span>
    {children}
    {hint && <span className="cp-hint">{hint}</span>}
  </label>
)
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** What somebody is paid, or costs. It is saved when the box is left and not as it is typed: on the way to £18.50 there is £1, and that is nobody’s wage. */
function Rate({ label, hint, value, save }: { label: string; hint: string; value: number; save: (pence: number) => void }) {
  const [is, setIs] = useState(value || null)
  const [had, setHad] = useState(value)
  if (had !== value) {
    setHad(value)
    // changed on another device: what is being typed here is not taken away for it
    if ((is ?? 0) === had) setIs(value || null)
  }
  const done = () => (is ?? 0) !== value && save(is ?? 0)
  // Back takes the whole page away with the box in it, which the box is not told of
  const last = useRef(done)
  useEffect(() => void (last.current = done))
  useEffect(() => () => void last.current(), [])
  return <div onBlur={done} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).blur()}><Pounds label={label} hint={hint} value={is} set={setIs} /></div>
}

/** Their face: a photo, or the colour that goes round their initials. */
function Looks({ s, colours }: { s: Staff; colours?: boolean }) {
  const [busy, setBusy] = useState(false)
  const pick = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    try {
      const { small } = await shrink(f)
      set('staff', s.id, { photo: await putBlob(`staff/${s.id}`, small) })
    } catch (e) {
      oops(e)
    }
    setBusy(false)
  }
  return (
    <div className="cp-row wrap" style={{ gap: 16 }}>
      <Face who={s.id} size="xl" />
      <div className="cp-col" style={{ gap: 10 }}>
        <div className="cp-btns">
          <label className={cls('cp-btn mini', busy && 'soft')}>
            <Camera size={16} />
            {s.photo ? 'Change photo' : 'Upload photo'}
            <input type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
          {s.photo && <Btn small as="soft" onClick={() => say('Photo removed', { name: 'Undo', act: change('staff', s.id, { photo: null }) })}>Remove</Btn>}
        </div>
        {colours && (
          <div className="cp-row tight" role="group" aria-label="Calendar colour">
            {Array.from({ length: 8 }, (_, i) => (
              <button key={i} type="button" className="cp-dab" aria-pressed={s.colour % 8 === i} aria-label={`Calendar colour ${i + 1}`} style={{ background: `var(--p${i})` }} onClick={() => set('staff', s.id, { colour: i })} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Details({ s }: { s: Staff }) {
  const p = useRow('people', s.id)
  const pay = useRow('pay', s.id)
  const latest = useLatest()
  const key = leaveYear(today(), choicesNow().leave.starts)
  const put = (x: Partial<Staff>) => set('staff', s.id, x)
  if (!p) return <Empty title="Loading…" />
  const them = (x: Partial<Person>) => set('people', s.id, x)
  const extra = Number(p.leave_extra[key.key]) || 0
  const shows = pay && !s.boss && <Toggle on={pay.shown} set={(shown) => set('pay', s.id, { shown })} hint="Shown on their own profile only.">Show hourly rate to employee</Toggle>
  // for an account with no place for a rate that holds from a day
  const rate = (what: string, x: { hour_pence?: number; cost_pence?: number }, to: number) => say(to ? `${what} for ${firstName(s)} set to ${pounds(to)}` : `${what} for ${firstName(s)} removed`, { name: 'Undo', act: change('pay', s.id, x) })
  return (
    <div className="cp-cols even">
      <Card title="Personal details">
        <div className="cp-col">
          <Looks s={s} colours />
          <Line label="Name"><Live must value={s.name} save={(name) => put({ name })} /></Line>
          <div className="cp-two half">
            <Line label="Job title"><Live value={s.title} save={(title) => put({ title })} placeholder="Electrician" /></Line>
            <Line label="Phone"><Live type="tel" value={s.phone} save={(phone) => put({ phone })} /></Line>
          </div>
          <Line label="Address"><Live area value={p.address} save={(address) => them({ address })} /></Line>
          <div className="cp-two half">
            <Line label="Postcode"><Live value={p.postcode} save={(postcode) => them({ postcode })} /></Line>
            <Line label="Start date"><LiveDay value={p.started_on} save={(started_on) => them({ started_on })} /></Line>
          </div>
          {(!s.active || p.left_on || (latest && !s.boss)) && <Line label="Leaving date" hint={s.active && latest ? 'Once it is known. Holiday and payroll are worked out up to this date. Their access is removed separately.' : 'Set when their access is removed. Holiday and payroll are worked out up to this date, so change it if their last day was different.'}><LiveDay value={p.left_on} save={(left_on) => them({ left_on })} /></Line>}
        </div>
      </Card>
      <div className="cp-col">
        <Card title="Working hours and holiday">
          <div className="cp-col">
            <div className="cp-field">
              <span className="cp-label">Working days</span>
              <WorkDays value={p.days} set={(days) => them({ days })} />
            </div>
            <div className="cp-two half">
              <Line label="Start"><input type="time" className="cp-input" value={p.day_start.slice(0, 5)} onChange={(e) => e.target.value && them({ day_start: e.target.value })} /></Line>
              <Line label="End"><input type="time" className="cp-input" value={p.day_end.slice(0, 5)} onChange={(e) => e.target.value && them({ day_end: e.target.value })} /></Line>
            </div>
            <div className="cp-row wrap" style={{ gap: 18 }}>
              <div className="cp-field"><span className="cp-label">Break</span><Stepper label="Break" value={p.break_mins} step={15} max={120} show={(v) => `${v} min`} set={(break_mins) => them({ break_mins })} /></div>
              <div className="cp-field"><span className="cp-label">Annual holiday</span><Stepper label="Annual holiday" value={Number(p.leave_days)} step={0.5} max={60} show={(v) => `${v} days`} set={(leave_days) => them({ leave_days })} /></div>
              <div className="cp-field"><span className="cp-label">Extra in {key.name}</span><Stepper label="Extra this year" value={extra} step={0.5} min={-30} max={30} show={(v) => (v > 0 ? `+${v}` : String(v))} set={(v) => them({ leave_extra: { ...p.leave_extra, [key.key]: v } })} /></div>
            </div>
            <p className="cp-hint">{p.days.length ? `${span(expected(p))} a week` : 'No fixed working days'}. Use extra days for carried-over or long-service leave.</p>
          </div>
        </Card>
        {pay && (
          <Card title="Pay" more={<span className="cp-3 cp-sm">{pay.shown && !s.boss ? `Hourly rate visible to ${firstName(s)}` : 'Visible to you only'}</span>}>
            {latest ? <Rates s={s}>{shows}</Rates> : <div className="cp-col">
              <div className="cp-two half">
                <Rate label="Hourly rate" value={pay.hour_pence} save={(v) => rate('Hourly rate', { hour_pence: v }, v)} hint="Payroll uses this rate for every period, so export earlier periods before you change it." />
                <Rate label="Hourly cost to the business" value={pay.cost_pence} save={(v) => rate('Hourly cost', { cost_pence: v }, v)} hint="Including employer costs. Used to calculate job profitability." />
              </div>
              {shows}
            </div>}
          </Card>
        )}
        <Access s={s} />
        <Kin p={p} />
      </div>
    </div>
  )
}
function Kin({ p }: { p: Person }) {
  const them = (x: Partial<Person>) => set('people', p.id, x)
  return (
    <Card title="Emergency contact">
      <div className="cp-col">
        <div className="cp-two half">
          <Line label="Name"><Live value={p.kin_name} save={(kin_name) => them({ kin_name })} /></Line>
          <Line label="Relationship"><Live value={p.kin_is} save={(kin_is) => them({ kin_is })} placeholder="Partner or parent" /></Line>
        </div>
        <Line label="Phone"><Live type="tel" value={p.kin_phone} save={(kin_phone) => them({ kin_phone })} /></Line>
      </div>
    </Card>
  )
}

// ── cards and training ──

export const lasts = (until: string | null): { words: string; look: 'good' | 'warn' | 'bad' } => {
  if (!until) return { words: 'No expiry', look: 'good' }
  const n = daysBetween(today(), until)
  return n < 0 ? { words: `Expired ${full(until)}`, look: 'bad' } : n <= 42 ? { words: n ? `Expires in ${inDays(n)}` : 'Expires today', look: 'warn' } : { words: `Valid until ${full(until)}`, look: 'good' }
}
export function Cards({ who }: { who: ID }) {
  const quals = useRows('quals').filter((q) => q.staff_id === who).sort((a, b) => (a.until_on ?? '9999') < (b.until_on ?? '9999') ? -1 : 1)
  return (
    <>
      <div className="cp-cards">
        {quals.map((q) => (
          <CardFor key={q.id} q={q} />
        ))}
        <button type="button" className="cp-card flat cp-add" onClick={() => open(<QualForm who={who} />)}>
          <Plus size={18} />
          <b>Add qualification</b>
          <span className="cp-2 cp-sm">A reminder is shown on the dashboard before it expires</span>
        </button>
      </div>
    </>
  )
}
function CardFor({ q }: { q: Qual }) {
  const f = useRow('files', q.file_id)
  const l = lasts(q.until_on)
  return (
    <button type="button" className="cp-card cp-qual" onClick={() => open(<QualForm who={q.staff_id} was={q} />)}>
      <IdCard size={24} />
      <b className="cp-h">{q.name}</b>
      <span className="cp-2 cp-sm">{[q.number, q.got_on && `issued ${full(q.got_on)}`].filter(Boolean).join(' · ') || 'No reference number'}</span>
      <span className="cp-row far" style={{ width: '100%', marginTop: 'auto' }}>
        <Pill look={l.look}>{l.words}</Pill>
        {f && <span className="cp-3 cp-sm">Copy attached</span>}
      </span>
    </button>
  )
}
export function QualForm({ who, was }: { who: ID; was?: Qual }) {
  const [x, setX] = useState({ name: was?.name ?? '', number: was?.number ?? '', got_on: was?.got_on ?? '', until_on: was?.until_on ?? '', file_id: was?.file_id ?? null })
  const f = useRow('files', x.file_id)
  const put = (y: Partial<typeof x>) => setX((z) => ({ ...z, ...y }))
  const wrong = !!x.got_on && !!x.until_on && x.until_on < x.got_on
  const save = () => {
    const row = { staff_id: who, name: x.name.trim(), number: x.number.trim(), got_on: x.got_on || null, until_on: x.until_on || null, file_id: f?.id ?? null }
    const id = was?.id ?? add('quals', row)
    const back = was ? change('quals', was.id, onlyChanged(row, was)) : () => del('quals', id)
    close()
    say('Qualification saved', { name: 'Undo', act: back })
  }
  return (
    <Sheet title={was ? was.name : 'Add qualification'} foot={<Btn as="lead" big disabled={!x.name.trim() || wrong} onClick={save}>Save</Btn>}>
      <Text label="Qualification" value={x.name} set={(name) => put({ name })} />
      {!was && (
        <div className="cp-chips">
          {CARDS.filter((c) => !x.name || c.toLowerCase().includes(x.name.toLowerCase())).slice(0, 10).map((c) => (
            <Chip key={c} on={x.name === c} press={() => put({ name: c })}>{c}</Chip>
          ))}
        </div>
      )}
      <Text label="Reference number" optional value={x.number} set={(number) => put({ number })} />
      <div className="cp-two half">
        <Text label="Date issued" type="date" optional value={x.got_on} set={(got_on) => put({ got_on })} />
        <Text label="Expiry date" type="date" optional value={x.until_on} set={(until_on) => put({ until_on })} bad={wrong ? 'This is before the date issued.' : undefined} />
      </div>
      {f ? (
        <div className="cp-row">
          <Btn onClick={() => open(<Look files={[f]} at={0} />)}><FileText size={16} />View copy</Btn>
          <Btn as="soft" onClick={() => put({ file_id: null })}>Remove</Btn>
        </div>
      ) : (
        <AddPhotos where={{ staff_id: who }} kind="training" any one done={([file_id]) => put({ file_id })}><Camera size={16} />Attach copy</AddPhotos>
      )}
      {was && (
        <Btn as="bad" onClick={() => (del('quals', was.id), close(), say('Qualification deleted', { name: 'Undo', act: () => add('quals', was) }))}><Trash2 size={16} />Delete qualification</Btn>
      )}
    </Sheet>
  )
}

// ── papers ──

const THEIRS: FileKind[] = ['payslip', 'contract', 'training', 'sick', 'other']
/** Payslips, contracts and the like, that are between them and the creator. */
export function Papers({ who }: { who: ID }) {
  const me = useMe()
  const s = useRow('staff', who)
  const files = useRows('files').filter((f) => f.staff_id === who && !f.for_id && f.kind !== 'receipt' && !(f.kind === 'photo' && !f.name)).sort(byNewest)
  const [kind, setKind] = useState<FileKind>('payslip')
  const mine = who === me.id
  return (
    <div className="cp-cols">
      <div className="cp-col">
        {THEIRS.map((k) => {
          const some = files.filter((f) => (k === 'other' ? !THEIRS.slice(0, -1).includes(f.kind) : f.kind === k))
          if (!some.length) return null
          return (
            <Card key={k} className="none" title={{ payslip: 'Payslips', contract: 'Contracts', training: 'Qualifications', sick: 'Fit notes', other: 'Other documents' }[k as 'payslip']}>
              <div className="cp-list">{some.map((f) => <PaperRow key={f.id} f={f} />)}</div>
            </Card>
          )
        })}
        {!files.length && <Card><Empty icon={<FileText />} title="No documents">{mine ? 'Your payslips, contract and other documents will be listed here.' : `Payslips, contracts and other documents are visible to you and ${firstName(s)} only.`}</Empty></Card>}
      </div>
      {me.boss && (
        <Card title="Upload document">
          <div className="cp-col">
            <Group label="Document type">
              {THEIRS.map((k) => <Chip key={k} on={k === kind} press={() => setKind(k)}>{FILE_KIND[k]}</Chip>)}
            </Group>
            <AddPhotos where={{ staff_id: who }} kind={kind} any as="lead"><FilePlus size={16} />Select file</AddPhotos>
            <p className="cp-hint">Visible to you and {firstName(s)} only. They will be notified. To share a document with all employees, use Company documents.</p>
          </div>
        </Card>
      )}
      {!me.boss && (
        <Card title="Send a document">
          <div className="cp-col">
            <p className="cp-2">Upload a course certificate, letter or other document for your manager.</p>
            <AddPhotos where={{ staff_id: who }} kind="other" any><FilePlus size={16} />Upload document</AddPhotos>
          </div>
        </Card>
      )}
    </div>
  )
}
export function PaperRow({ f, read, more }: { f: Filed; read?: boolean; more?: ReactNode }) {
  return (
    <Item press={() => open(<Look files={[f]} at={0} />)}>
      <FileText size={18} />
      <span className="cp-grow">
        <span className="cp-b cp-cut" style={{ display: 'block' }}>{f.name.replace(/\.\w{2,5}$/, '') || FILE_KIND[f.kind]}</span>
        <span className="cp-2 cp-sm">{ago(f.created_at)}</span>
      </span>
      {more}
      {f.must_read && read !== undefined && (read ? <Pill look="good">Read</Pill> : <Pill look="warn">To read</Pill>)}
    </Item>
  )
}

function NewPassword() {
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const shut = useShut()
  const save = async () => {
    setBusy(true)
    try {
      await theHost().password!(to)
      shut()
      say('Password changed')
    } catch (e) {
      oops(e)
    }
    setBusy(false)
  }
  return (
    <Sheet title="Change password" form={() => to.length >= 8 && void save()} foot={<Btn as="lead" big busy={busy} disabled={to.length < 8} onClick={() => void save()}>Change password</Btn>}>
      <Secret label="New password" value={to} set={setTo} hint="At least 8 characters. You will stay signed in on your other devices." />
    </Sheet>
  )
}

/** An employee's own page. */
export function MyFile() {
  const me = useMe()
  const s = useRow('staff', me.id)
  const p = useRow('people', me.id)
  const pay = useRow('pay', me.id)
  const rates = useCp((x) => ratesOf(x.all, me.id)).filter((r) => r.hour_pence > 0).reverse()
  const at = useNav((x) => x.at)
  const tab = oneOf(at.tab, MINE)
  const files = useRows('files')
  const seen = useRows('seen')
  const kit = useRows('kit').filter((k) => k.staff_id === me.id && !k.retired)
  const [night, flip] = useNight()
  const host = theHost()
  // the scans of an invoice stay when the job that it was on is deleted, and are on none after that
  const everybody = files.filter((f) => !f.job_id && !f.staff_id && !f.hidden && f.kind !== 'invoice').sort(byNewest)
  const toRead = everybody.filter((f) => f.must_read && !seen.some((x) => x.what === f.id))
  if (!s || !p) return <div className="cp-page"><Empty title="Loading…" /></div>
  return (
    <div className="cp-page">
      <Head title="My profile" under={s.title ? [s.title, p.started_on && `started ${full(p.started_on)}`].filter(Boolean).join(', ') : p.started_on && `Started ${full(p.started_on)}`} />
      <Seg full label="Profile sections" value={tab} set={(t) => turn({ tab: t })} options={[['about', 'Personal details'], ['cards', 'Qualifications'], ['papers', <>Documents{toRead.length > 0 && <span className="cp-count">{toRead.length}</span>}</>]]} />
      {tab === 'cards' && <Cards who={me.id} />}
      {tab === 'papers' && (
        <>
          {toRead.map((f) => (
            <Note key={f.id} more={<Btn small as="lead" onClick={() => haveRead(f.id)}>Mark as read</Btn>}>
              <button type="button" className="cp-b cp-link" onClick={() => open(<Look files={[f]} at={0} />)}>{f.name.replace(/\.\w{2,5}$/, '')}</button>
              <div className="cp-2 cp-sm">Read this document and confirm that you have done so.</div>
            </Note>
          ))}
          <Papers who={me.id} />
          {everybody.length > 0 && (
            <Card className="none" title="Company documents">
              <div className="cp-list">{everybody.map((f) => <PaperRow key={f.id} f={f} read={f.must_read ? !toRead.includes(f) : undefined} />)}</div>
            </Card>
          )}
        </>
      )}
      {tab === 'about' && (
        <div className="cp-cols even">
          <Card title="Contact details">
            <div className="cp-col">
              <Looks s={s} />
              <Line label="Phone"><Live type="tel" value={s.phone} save={(phone) => set('staff', s.id, { phone })} /></Line>
              <Line label="Address"><Live area value={p.address} save={(address) => set('people', p.id, { address })} /></Line>
              <Line label="Postcode"><Live value={p.postcode} save={(postcode) => set('people', p.id, { postcode })} /></Line>
            </div>
          </Card>
          <div className="cp-col">
            <Kin p={p} />
            <Card title="Terms of employment">
              <dl className="cp-dl">
                <dt>Working days</dt>
                <dd>{p.days.map((d) => DAY[d - 1]).join(', ') || 'No fixed days'}</dd>
                <dt>Working hours</dt>
                <dd>{p.day_start.slice(0, 5)} to {p.day_end.slice(0, 5)}{p.days.length > 0 && `, ${span(expected(p))} a week`}</dd>
                <dt>Holiday</dt>
                <dd>{Number(p.leave_days)} days a year</dd>
                {p.started_on && (<><dt>Start date</dt><dd>{full(p.started_on)}</dd></>)}
                {pay?.shown && pay.hour_pence > 0 && (<><dt>Hourly rate</dt><dd>{rates.length > 1 ? rates.map((r) => <div key={r.id}>{pounds(r.hour_pence)} from {full(r.from_on)}</div>) : `${pounds(rates[0]?.hour_pence ?? pay.hour_pence)} an hour`}</dd></>)}
              </dl>
            </Card>
            <Card title="Workwear sizes" >
              <div className="cp-two half">
                {['Top', 'Trousers', 'Boots', 'Gloves'].map((k) => (
                  <Line key={k} label={k}><Live value={p.sizes[k] ?? ''} save={(v) => set('people', p.id, { sizes: { ...p.sizes, [k]: v } })} /></Line>
                ))}
              </div>
            </Card>
            <HandedLink who={me.id} />
            {kit.length > 0 && (
              <Card className="none" title="Vehicles and equipment assigned to you">
                <div className="cp-list">
                  {kit.map((k) => <Has key={k.id} k={k} />)}
                </div>
              </Card>
            )}
            <OnPhone />
            <div className="cp-btns">
              <Btn onClick={flip}>{night ? <Sun size={16} /> : <Moon size={16} />}{night ? 'Light mode' : 'Dark mode'}</Btn>
              {host.password && <Btn onClick={() => open(<NewPassword />)}><KeyRound size={16} />Change password</Btn>}
              {!host.back && <Btn onClick={signOut}><LogOut size={16} />Sign out</Btn>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
