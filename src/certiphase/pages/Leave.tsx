// Time off: asking for it, saying you are ill, and for the creator, saying yes or no with everybody's days laid out.

import { CalendarOff, CalendarPlus, ChevronLeft, ChevronRight, FileText, Stethoscope, Trash2 } from 'lucide-react'
import { type CSSProperties, useMemo, useState } from 'react'
import { balanceOf, decideLeave, usual } from '../data/acts'
import { add, awayOn, choicesNow, del, listOf, set, useChoices, useCp, useMe, useRow, useRows, useTeam } from '../data/store'
import { daysOff } from '../model/holidays'
import { type Balance, daysIll, days as inDays, half, LEAVE, leaveState, leaveYear, needsFitNote, offOn, workingDays } from '../model/leave'
import type { Day, ID, Leave, LeaveKind, Staff } from '../model/types'
import { addDays, addMonths, between, brief, dayOf, daysBetween, firstOf, lastOf, long, month, range, short, today, weekday } from '../model/when'
import { Area, Btn, Card, Chip, cls, colourOf, Empty, Face, firstName, Group, Head, Item, Name, Named, Note, oneOf, Pill, Seg, Sheet, sure, Toggle, useAsked, useSome, Who } from '../ui/kit'
import { close, open, say, turn, useNav } from '../ui/nav'
import { MonthPick } from '../ui/monthpick'
import { AddPhotos, Shots } from '../ui/photos'

const KINDS: LeaveKind[] = ['holiday', 'sick', 'appointment', 'family', 'compassionate', 'unpaid', 'other']
const LOOK: Record<Leave['state'], 'warn' | 'good' | 'bad' | 'line'> = { asked: 'warn', agreed: 'good', declined: 'bad', cancelled: 'line' }
const overlaps = (l: Leave, from: Day, to: Day) => l.from_on <= to && l.to_on >= from

/** How many working days some time off comes to for whoever it is. */
function useLong(who: ID) {
  const p = useRow('people', who)
  const choices = useChoices()
  return (l: Pick<Leave, 'from_on' | 'to_on' | 'from_half' | 'to_half'>) => workingDays(l, p ?? { days: choices.day.days }, choices)
}

export function AskLeave({ staff, kind: first = 'holiday', day }: { staff?: ID; kind?: LeaveKind; day?: Day }) {
  const me = useMe()
  const people = useTeam()
  const [who, setWho] = useState<ID>(staff ?? me.id)
  const [kind, setKind] = useState<LeaveKind>(first)
  const [start] = useState(() => day ?? (first === 'sick' ? today() : nextWorking(staff ?? me.id)))
  const [x, setX] = useState({ from_on: start, to_on: start, from_half: false, to_half: false })
  const [note, setNote] = useState('')
  const [paper, setPaper] = useState<ID>()
  const has = useRow('files', paper)
  const leave = useRows('leave')
  const visits = useRows('visits')
  const p = useRow('people', who)
  const long = useLong(who)
  const n = long(x)
  const b = balanceOf(who, x.from_on)
  const [seen, setSeen] = useState(firstOf(start))
  // the creator can see who is off; everybody else is only told how many
  const { got: away } = useAsked(() => awayOn(addDays(firstOf(seen), -7), addDays(lastOf(seen), 14)), [seen, who])
  const others = (d: Day) => (me.boss ? offOn(leave, d).filter((l) => l.staff_id !== who).length : (away?.find((a) => a.day === d)?.n ?? 0))
  const theirs = leave.filter((l) => l.staff_id === who && (l.state === 'agreed' || l.state === 'asked'))
  const clash = theirs.find((l) => overlaps(l, x.from_on, x.to_on))
  const booked = visits.filter((v) => v.staff.includes(who) && v.job_id && dayOf(v.starts) <= x.to_on && dayOf(v.ends) >= x.from_on).length
  const most = range(x.from_on, x.to_on).reduce((m, d) => Math.max(m, others(d)), 0)
  const ill = kind === 'sick'
  const one = x.from_on === x.to_on
  const save = () => {
    if (clash) return
    const id = add('leave', { staff_id: who, kind, ...x, to_half: one ? false : x.to_half, note: note.trim(), file_id: has?.id ?? null, state: me.boss || ill ? 'agreed' : 'asked', ...(me.boss ? { days: n } : {}) })
    close()
    say(me.boss ? 'Leave added' : ill ? 'Sickness absence reported' : 'Leave request submitted', { name: 'Undo', act: () => (me.boss ? del('leave', id) : set('leave', id, { state: 'cancelled' })) })
  }
  return (
    <Sheet
      title={me.boss ? 'Add leave' : ill ? 'Report sickness' : 'Request leave'}
      foot={
        <Btn as="lead" big disabled={!!clash || (!n && kind === 'holiday')} onClick={save}>
          {me.boss ? 'Add leave' : ill ? 'Submit' : `Request ${inDays(n)}`}
        </Btn>
      }
    >
      {me.boss && <Named label="Employee"><Who one value={[who]} set={([w]) => setWho(w)} among={people} /></Named>}
      <Group label="Leave type">
        {KINDS.map((k) => (
          <Chip key={k} on={k === kind} press={() => setKind(k)}>
            {LEAVE[k].ask}
          </Chip>
        ))}
      </Group>
      <Card>
        <MonthPick
          from={x.from_on}
          to={x.to_on}
          works={p?.days}
          shown={setSeen}
          pick={(from_on, to_on) => setX({ from_on, to_on, from_half: false, to_half: false })}
          marks={(d) => {
            const mine = theirs.find((l) => l.from_on <= d && l.to_on >= d)
            const o = others(d)
            return mine || o ? { look: mine ? (mine.state === 'asked' ? 'asked' : 'mine') : undefined, others: o, words: mine ? `${LEAVE[mine.kind].name}, ${leaveState(mine).toLowerCase()}` : undefined } : undefined
          }}
        />
        <div className="cp-key" style={{ marginTop: 10 }}>
          <span><i className="mine" />Existing leave</span>
          <span><i className="shut" />Bank holiday or closure</span>
          <span><em>2</em>Colleagues on leave</span>
        </div>
      </Card>
      <div className="cp-row far wrap">
        <div>
          <div className="cp-h">{between(x.from_on, x.to_on)}</div>
          <div className="cp-2 cp-sm">
            {n ? `${inDays(n)}` : 'No working days selected'}
            {kind === 'holiday' && n > 0 && `, ${half(Math.max(0, b.left - b.asked - n))} remaining`}
          </div>
        </div>
        {kind === 'holiday' && n > b.left - b.asked && <Pill look="bad">Exceeds remaining allowance</Pill>}
      </div>
      {!!n && (
        <div className="cp-col tight">
          <Toggle on={x.from_half} set={(from_half) => setX({ ...x, from_half })}>
            {one ? 'Half day only' : `Start with a half day on ${brief(x.from_on)}`}
          </Toggle>
          {!one && !ill && (
            <Toggle on={x.to_half} set={(to_half) => setX({ ...x, to_half })}>
              End with a half day on {brief(x.to_on)}
            </Toggle>
          )}
        </div>
      )}
      {clash && <Note as="bad">Leave is already recorded for {between(clash.from_on, clash.to_on)} .</Note>}
      {!clash && !!booked && !ill && <Note>{me.boss ? 'This employee has' : 'You have'} {booked} {booked === 1 ? 'job' : 'jobs'} scheduled during this period{me.boss ? '' : booked === 1 ? '. It will need to be rescheduled' : '. They will need to be rescheduled'}.</Note>}
      {!clash && most > 0 && !ill && <Note as="info">{most === 1 ? 'One colleague is' : `Up to ${most} colleagues are`} on leave during this period.</Note>}
      {ill && <Note as="info">Enter the dates you expect to be absent. You can update your return date later. A fit note is required after seven consecutive days.</Note>}
      <Area label={ill ? 'Details' : 'Reason'} optional value={note} set={setNote} rows={2} />
      {ill &&
        (paper && has ? (
          <Paper id={paper} />
        ) : (
          <AddPhotos where={{ staff_id: who }} kind="sick" any one done={([id]) => setPaper(id)}>
            <FileText size={16} />
            Attach fit note
          </AddPhotos>
        ))}
    </Sheet>
  )
}
/** The next day that they are due at work, and have not got off already. */
const nextWorking = (who: ID): Day => {
  const { days } = usual(who)
  const off = daysOff(today(), addDays(today(), 60), choicesNow())
  const had = listOf(useCp.getState().all, 'leave').filter((l) => l.staff_id === who && (l.state === 'agreed' || l.state === 'asked'))
  return range(addDays(today(), 1), addDays(today(), 60)).find((d) => days.includes(weekday(d)) && !off.has(d) && !had.some((l) => overlaps(l, d, d))) ?? addDays(today(), 1)
}
function Paper({ id }: { id: ID }) {
  const f = useRow('files', id)
  if (!f) return null
  return (
    <div style={{ width: 118 }}>
      <Shots files={[f]} />
    </div>
  )
}

/** One lot of time off, and what can be done about it. */
export function LeaveSheet({ id }: { id: ID }) {
  const me = useMe()
  const l = useRow('leave', id)
  const long = useLong(l?.staff_id ?? me.id)
  const [reply, setReply] = useState('')
  if (!l) return null
  const mine = l.staff_id === me.id
  const begun = l.from_on <= today()
  const live = l.state === 'asked' || l.state === 'agreed'
  const canStop = live && (me.boss || l.kind === 'sick' || l.state === 'asked' || !begun)
  const stop = () => {
    set('leave', l.id, { state: 'cancelled' })
    close()
    say(l.state === 'asked' ? 'Request withdrawn' : 'Leave cancelled')
  }
  return (
    <Sheet
      title={LEAVE[l.kind].name}
      foot={
        me.boss && l.state === 'asked' ? (
          <>
            <Btn onClick={() => (decideLeave(l, false, reply.trim()), close(), say('Request declined'))}>Decline</Btn>
            <Btn as="lead" onClick={() => (decideLeave(l, true, reply.trim()), close(), say('Leave approved'))}>Approve</Btn>
          </>
        ) : undefined
      }
    >
      <div className="cp-row">
        {me.boss && <Face who={l.staff_id} size="l" />}
        <div className="cp-grow">
          {me.boss && <div className="cp-b"><Name who={l.staff_id} me={false} /></div>}
          <div className={me.boss ? undefined : 'cp-b'}>{between(l.from_on, l.to_on)}</div>
          <div className="cp-2 cp-sm">{inDays(l.state === 'agreed' && l.days !== null ? Number(l.days) : long(l))}{l.from_half || l.to_half ? ', including a half day' : ''}</div>
        </div>
        <Pill look={LOOK[l.state]}>{leaveState(l)}</Pill>
      </div>
      {l.note && <p className="cp-words">{l.note}</p>}
      {l.reply && <Note as="info">{l.reply}</Note>}
      {me.boss && l.state === 'asked' && (
        <>
          <Clashes l={l} />
          <Area label="Message to employee" optional value={reply} set={setReply} rows={2} />
        </>
      )}
      {l.kind === 'sick' && live && (
        <>
          <div className="cp-row far wrap">
            <div>
              <div className="cp-b">{daysIll(l)} {daysIll(l) === 1 ? 'day' : 'days'} absent in total</div>
              <div className="cp-2 cp-sm">Expected return: {long_(addDays(l.to_on, 1))}</div>
            </div>
            <div className="cp-btns">
              <Btn small disabled={l.to_on <= l.from_on} onClick={() => set('leave', l.id, { to_on: addDays(l.to_on, -1) })}>One day less</Btn>
              <Btn small onClick={() => set('leave', l.id, { to_on: addDays(l.to_on, 1) })}>One day more</Btn>
            </div>
          </div>
          {needsFitNote(l) && <Note>This absence is longer than seven consecutive days, so a fit note is required.</Note>}
          {l.file_id ? (
            <Paper id={l.file_id} />
          ) : (
            <AddPhotos where={{ staff_id: l.staff_id }} kind="sick" any one done={([file_id]) => (set('leave', l.id, { file_id }), say('Fit note attached'))}>
              <FileText size={16} />
              Attach fit note
            </AddPhotos>
          )}
        </>
      )}
      {canStop && (
        <Btn as="bad" onClick={() => (l.state === 'asked' ? stop() : sure({ title: 'Cancel this leave?', children: mine ? 'The days will be returned to your allowance and you will be expected at work.' : 'The days will be returned to their allowance and they will be notified.', yes: 'Cancel leave', no: 'Keep leave', as: 'stop', act: stop }))}>
          {l.state === 'asked' && mine ? 'Withdraw request' : 'Cancel leave'}
        </Btn>
      )}
      {me.boss && !live && (
        <Btn as="bad" onClick={() => (del('leave', l.id), close(), say('Leave record deleted'))}>
          <Trash2 size={16} />
          Delete record
        </Btn>
      )}
    </Sheet>
  )
}
const long_ = long

/** What is in the way of agreeing to it: jobs they are down for, and whoever else is off. */
function Clashes({ l }: { l: Leave }) {
  const all = useCp((s) => s.all)
  const jobs = listOf(all, 'visits').filter((v) => v.staff.includes(l.staff_id) && v.job_id && dayOf(v.starts) <= l.to_on && dayOf(v.ends) >= l.from_on)
  const off = [...new Set(listOf(all, 'leave').filter((x) => x.id !== l.id && x.staff_id !== l.staff_id && x.state === 'agreed' && overlaps(x, l.from_on, l.to_on)).map((x) => x.staff_id))]
  if (!jobs.length && !off.length) return <Note as="good">No scheduled jobs or other absences during this period.</Note>
  return (
    <>
      {jobs.length > 0 && <Note>{jobs.length} {jobs.length === 1 ? 'visit' : 'visits'} to reschedule: {jobs.slice(0, 3).map((v) => `${all.jobs[v.job_id!]?.number ?? 'Job'} on ${short(dayOf(v.starts))}`).join(', ')}{jobs.length > 3 ? ' and more' : ''}.</Note>}
      {off.length > 0 && <Note as="info">{off.map((id) => firstName(all.staff[id])).join(' and ')} {off.length === 1 ? 'is' : 'are'} also on leave during this period.</Note>}
    </>
  )
}

const LeaveRow = ({ l, who }: { l: Leave; who?: boolean }) => {
  const long = useLong(l.staff_id)
  const n = l.state === 'agreed' && l.days !== null ? Number(l.days) : long(l)
  const Icon = l.kind === 'sick' ? Stethoscope : CalendarOff
  return (
    <Item press={() => open(<LeaveSheet id={l.id} />)}>
      {who ? <Face who={l.staff_id} /> : <Icon size={18} />}
      <span className="cp-grow">
        <span className="cp-b">{who ? <Name who={l.staff_id} me={false} /> : between(l.from_on, l.to_on)}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>
          {who && `${between(l.from_on, l.to_on)} · `}
          {LEAVE[l.kind].name}, {inDays(n)}
          {l.note && ` · ${l.note}`}
        </span>
      </span>
      <Pill look={LOOK[l.state]}>{leaveState(l)}</Pill>
    </Item>
  )
}

/** A square for every day there is in the year: gone, booked, asked for, or still to take. */
export function DaysLeft({ b }: { b: Balance }) {
  const marks: string[] = []
  const put = (n: number, look: string) => {
    for (let i = 0; i < Math.floor(n + 0.001); i++) marks.push(look)
    if (n % 1 >= 0.25) marks.push(`${look} half`)
  }
  put(b.taken, 'taken')
  put(b.banks, 'bank')
  put(b.booked, 'booked')
  put(Math.min(b.asked, Math.max(0, b.left)), 'asked')
  put(Math.max(0, b.left - b.asked), 'left')
  return (
    <div>
      <div className="cp-days" aria-hidden="true">
        {marks.map((m, i) => (
          <i key={i} className={m} />
        ))}
      </div>
      <div className="cp-key" style={{ marginTop: 12 }}>
        <span><i className="left" />{half(Math.max(0, b.left - b.asked))} remaining</span>
        {b.asked > 0 && <span><i className="asked" />{half(b.asked)} requested</span>}
        <span><i className="booked" />{half(b.booked)} booked</span>
        <span><i className="taken" />{half(b.taken)} taken</span>
        {b.banks > 0 && <span><i className="bank" />{half(b.banks)} bank holiday{b.banks > 1 ? 's' : ''}</span>}
      </div>
    </div>
  )
}

export function LeavePage() {
  const me = useMe()
  return me.boss ? <Desk /> : <Mine />
}

/** Somebody's own time off. */
export function Mine({ who, bare }: { who?: ID; bare?: boolean }) {
  const me = useMe()
  const id = who ?? me.id
  const choices = useChoices()
  const [back, setBack] = useState(0)
  const all = useRows('leave')
  const mine = useMemo(() => all.filter((l) => l.staff_id === id).sort((a, b) => (a.from_on < b.from_on ? 1 : -1)), [all, id])
  useRow('people', id)
  const day = back ? addMonths(leaveYear(today(), choices.leave.starts).from, back * 12) : today()
  const b = balanceOf(id, day)
  const now = today()
  const ahead = mine.filter((l) => l.to_on >= now && (l.state === 'asked' || l.state === 'agreed')).reverse()
  const past = mine.filter((l) => !ahead.includes(l))
  const [before, more] = useSome(past, 12)
  const banks = [...daysOff(now, addDays(now, 150), choices)].slice(0, 5)
  const ill = mine.filter((l) => l.kind === 'sick' && l.state === 'agreed' && overlaps(l, b.year.from, b.year.to)).reduce((n, l) => n + daysIll(l), 0)
  const page = (
    <>
      <div className="cp-cols">
        <div className="cp-col">
          <Card>
            <div className="cp-row far top" style={{ marginBottom: 16 }}>
              <div>
                <div className="cp-2 cp-sm">Holiday allowance {b.year.name}</div>
                <div className="cp-big">{half(Math.abs(b.left))} {Math.abs(b.left) === 1 ? 'day' : 'days'}</div>
                <div className="cp-2 cp-sm">{b.left < 0 ? 'over the' : 'remaining of the'} {half(b.whole)} day entitlement</div>
              </div>
              <div className="cp-row tight">
                <Btn small as="soft" icon="Previous year" onClick={() => setBack(back - 1)}><ChevronLeft size={16} /></Btn>
                <Btn small as="soft" icon="Next year" onClick={() => setBack(back + 1)}><ChevronRight size={16} /></Btn>
              </div>
            </div>
            <DaysLeft b={b} />
          </Card>
          <Card className="none" title="Upcoming leave">
            {ahead.length ? (
              <div className="cp-list">{ahead.map((l) => <LeaveRow key={l.id} l={l} />)}</div>
            ) : (
              <Empty icon={<CalendarOff />} title="No upcoming leave" />
            )}
          </Card>
          {past.length > 0 && (
            <Card className="none" title="Leave history">
              <div className="cp-list">{before.map((l) => <LeaveRow key={l.id} l={l} />)}</div>
              {more}
            </Card>
          )}
        </div>
        <div className="cp-col">
          <Card title="Company holidays">
            <dl className="cp-dl">
              {banks.map(([d, x]) => (
                <div key={d} style={{ display: 'contents' }}>
                  <dt>{short(d)}</dt>
                  <dd>{x.name}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card title={`Sickness absence ${b.year.name}`}>
            <div className="cp-big">{ill} {ill === 1 ? 'day' : 'days'}</div>
            <div className="cp-2 cp-sm">Calendar days</div>
          </Card>
        </div>
      </div>
    </>
  )
  if (bare) return page
  return (
    <div className="cp-page">
      <Head title="Leave">
        <Btn onClick={() => open(<AskLeave kind="sick" />)}>
          <Stethoscope size={16} />
          Report sickness
        </Btn>
        <Btn as="lead" onClick={() => open(<AskLeave />)}>
          <CalendarPlus size={16} />
          Request leave
        </Btn>
      </Head>
      {page}
    </div>
  )
}

/** Everybody's time off, for the creator. */
function Desk() {
  const staff = useRows('staff')
  const leave = useRows('leave')
  const team = useMemo(() => staff.filter((s) => s.active).sort((a, b) => Number(a.boss) - Number(b.boss) || a.name.localeCompare(b.name)), [staff])
  const asked = leave.filter((l) => l.state === 'asked').sort((a, b) => (a.from_on < b.from_on ? -1 : 1))
  const at = useNav((s) => s.at)
  const tab = oneOf(at.tab, ['plan', 'left', 'all'])
  const rest = useMemo(() => leave.filter((l) => l.state !== 'asked').sort((a, b) => (a.from_on < b.from_on ? 1 : -1)), [leave])
  const [shown, more] = useSome(rest, 40)
  return (
    <div className="cp-page wide">
      <Head title="Leave">
        <Btn as="lead" onClick={() => open(<AskLeave staff={team[0]?.id} />)}>
          <CalendarPlus size={16} />
          Add leave
        </Btn>
      </Head>
      {asked.length > 0 && (
        <div className="cp-cards">
          {asked.map((l) => (
            <Asked key={l.id} l={l} />
          ))}
        </div>
      )}
      <Seg full label="View" value={tab} set={(t) => turn({ tab: t })} options={[['plan', 'Planner'], ['left', 'Balances'], ['all', 'All records']]} />
      {tab === 'plan' && <Planner team={team} day={at.day ?? today()} />}
      {tab === 'left' && <Left team={team} />}
      {tab === 'all' && (
        <Card className="none">
          {rest.length ? <div className="cp-list">{shown.map((l) => <LeaveRow key={l.id} l={l} who />)}</div> : <Empty icon={<CalendarOff />} title="No leave recorded" />}
          {more}
        </Card>
      )}
    </div>
  )
}
function Asked({ l }: { l: Leave }) {
  const long = useLong(l.staff_id)
  useRows('leave')
  const b = balanceOf(l.staff_id, l.from_on)
  const n = long(l)
  const ahead = daysBetween(today(), l.from_on)
  return (
    <Card as="article">
      <div className="cp-row" style={{ marginBottom: 12 }}>
        <Face who={l.staff_id} />
        <div className="cp-grow">
          <div className="cp-b"><Name who={l.staff_id} me={false} /></div>
          <div className="cp-2 cp-sm">{LEAVE[l.kind].name}{l.kind === 'holiday' && `, ${half(b.left)} days remaining`}</div>
        </div>
        <Btn small as="plain" onClick={() => open(<LeaveSheet id={l.id} />)}>View</Btn>
      </div>
      <div className="cp-b">{between(l.from_on, l.to_on)}</div>
      <div className="cp-2 cp-sm">{inDays(n)}, {ahead > 1 ? `starts in ${ahead} days` : ahead === 1 ? 'starts tomorrow' : ahead === 0 ? 'starts today' : 'start date has passed'}</div>
      {l.note && <p style={{ marginTop: 6 }}>{l.note}</p>}
      <div className="cp-col tight" style={{ margin: '12px 0' }}>
        <Clashes l={l} />
      </div>
      <div className="cp-btns end">
        <Btn onClick={() => open(<LeaveSheet id={l.id} />)}>Decline</Btn>
        <Btn as="lead" onClick={() => (decideLeave(l, true), say('Leave approved', { name: 'Undo', act: () => set('leave', l.id, { state: 'asked' }) }))}>Approve</Btn>
      </div>
    </Card>
  )
}

/** A line for each of them and a column for each day, like the one on the office wall. */
function Planner({ team, day }: { team: Staff[]; day: Day }) {
  const first = firstOf(day)
  const days = range(first, lastOf(first))
  const leave = useRows('leave')
  const choices = useChoices()
  const people = useCp((s) => s.all.people)
  const off = daysOff(first, days.at(-1)!, choices)
  const show = (n: number) => turn({ day: addMonths(first, n) })
  return (
    <Card>
      <div className="cp-row far wrap" style={{ marginBottom: 14 }}>
        <h2 className="cp-h">{month(first)}</h2>
        <div className="cp-row tight">
          <Btn small as="soft" onClick={() => turn({ day: today() })}>This month</Btn>
          <Btn small as="soft" icon="Previous month" onClick={() => show(-1)}><ChevronLeft size={16} /></Btn>
          <Btn small as="soft" icon="Next month" onClick={() => show(1)}><ChevronRight size={16} /></Btn>
        </div>
      </div>
      <div className="cp-plan-wrap">
        <div className="cp-plan" style={{ '--n': days.length } as CSSProperties}>
          <div className="cp-plan-row head">
            <span />
            {days.map((d) => (
              <span key={d} className={cls(d === today() && 'now', (weekday(d) > 5 || off.has(d)) && 'off')} title={off.get(d)?.name}>
                <b>{Number(d.slice(8))}</b>
                {'MTWTFSS'[weekday(d) - 1]}
              </span>
            ))}
          </div>
          {team.map((s) => {
            const theirs = leave.filter((l) => l.staff_id === s.id && (l.state === 'agreed' || l.state === 'asked') && overlaps(l, first, days.at(-1)!))
            return (
              <div className="cp-plan-row" key={s.id}>
                <span className="cp-plan-who">
                  <Face who={s.id} size="s" />
                  <span className="cp-cut">{firstName(s)}</span>
                </span>
                {days.map((d, i) => (
                  <button key={d} type="button" style={{ gridColumn: i + 2 }} className={cls((!(people[s.id]?.days ?? [1, 2, 3, 4, 5]).includes(weekday(d)) || off.has(d)) && 'off', d === today() && 'now')} aria-label={`${s.name}, ${long(d)}: add leave`} onClick={() => open(<AskLeave staff={s.id} day={d} />)} />
                ))}
                {theirs.map((l) => {
                  const a = Math.max(0, daysBetween(first, l.from_on))
                  const z = Math.min(days.length - 1, daysBetween(first, l.to_on))
                  return (
                    <button key={l.id} type="button" className={cls('cp-plan-bar', l.kind === 'sick' && 'sick', l.kind !== 'sick' && l.kind !== 'holiday' && 'other', l.state === 'asked' && 'asked')} style={{ gridColumn: `${a + 2} / ${z + 3}`, '--who': colourOf(s) } as CSSProperties} aria-label={`${LEAVE[l.kind].name}, ${between(l.from_on, l.to_on)}`} title={`${LEAVE[l.kind].name}, ${between(l.from_on, l.to_on)}`} onClick={() => open(<LeaveSheet id={l.id} />)}>
                      {z > a && <span className="cp-cut">{LEAVE[l.kind].name}</span>}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <div className="cp-key" style={{ marginTop: 14 }}>
        <span><i className="off" />Holiday</span>
        <span><i className="sick" />Sickness</span>
        <span><i className="other" />Other leave</span>
        <span><i className="asked" />Awaiting approval</span>
        <span><i className="bank" />Non-working day</span>
      </div>
    </Card>
  )
}
function Left({ team }: { team: Staff[] }) {
  const leave = useRows('leave')
  useCp((s) => s.all.people)
  const day = today()
  return (
    <Card className="none">
      <div className="cp-table-wrap">
        <table className="cp-table">
          <thead>
            <tr>
              <th>Name</th>
              <th className="n">Entitlement</th>
              <th className="n">Taken</th>
              <th className="n">Booked</th>
              <th className="n">Requested</th>
              <th className="n">Remaining</th>
              <th className="n">Sick days</th>
            </tr>
          </thead>
          <tbody>
            {team.map((s) => {
              const b = balanceOf(s.id, day)
              const ill = leave.filter((l) => l.staff_id === s.id && l.kind === 'sick' && l.state === 'agreed' && overlaps(l, b.year.from, b.year.to)).reduce((n, l) => n + daysIll(l), 0)
              return (
                <tr key={s.id}>
                  <th>
                    <span className="cp-row">
                      <Face who={s.id} size="s" />
                      {s.name}
                    </span>
                  </th>
                  <td className="n">{half(b.whole)}</td>
                  <td className="n">{half(b.taken + b.banks)}</td>
                  <td className="n">{half(b.booked)}</td>
                  <td className="n">{b.asked ? half(b.asked) : ''}</td>
                  <td className="n"><b>{half(b.left)}</b></td>
                  <td className="n">{ill || ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
