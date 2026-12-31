// Time off: asking for it, saying you are ill, and for the creator, saying yes or no with everybody's days laid out.

import { CalendarOff, CalendarPlus, ChevronLeft, ChevronRight, FileText, Pencil, Stethoscope, Trash2 } from 'lucide-react'
import { type CSSProperties, Fragment, useMemo, useState } from 'react'
import { balanceOf, decideLeave, usual, wayOf } from '../data/acts'
import { add, awayOn, change, choicesNow, del, listOf, set, useChoices, useCp, useMe, useRow, useRows, useTeam } from '../data/store'
import { VISIT_KIND } from '../model/choices'
import { daysOff } from '../model/holidays'
import { goesAhead, onlyChanged } from '../model/jobs'
import { type Balance, comesTo, daysIll, days as inDays, half, holidayLeft, illIn, inTheWay, LEAVE, leaveState, leaveYear, needsFitNote, offOn, takes } from '../model/leave'
import type { Day, ID, Leave, LeaveKind, Staff } from '../model/types'
import { addDays, addMonths, between, brief, dayOf, daysBetween, firstOf, lastOf, long, month, range, short, today, weekday } from '../model/when'
import { Area, Btn, Card, Chip, cls, colourOf, Empty, Face, firstName, Group, Head, Item, Name, Named, Note, oneOf, Pill, Seg, Sheet, sure, Toggle, useAsked, useSome, Who } from '../ui/kit'
import { useAtNow } from '../ui/atnow'
import { dropLater, useDropped } from '../ui/dropped'
import { close, go, open, say, turn, useNav } from '../ui/nav'
import { MonthPick } from '../ui/monthpick'
import { AddPhotos, Shots } from '../ui/photos'

const KINDS: LeaveKind[] = ['holiday', 'sick', 'appointment', 'family', 'compassionate', 'unpaid', 'other']
const LOOK: Record<Leave['state'], 'warn' | 'good' | 'bad' | 'line'> = { asked: 'warn', agreed: 'good', declined: 'bad', cancelled: 'line' }
const overlaps = (l: Leave, from: Day, to: Day) => l.from_on <= to && l.to_on >= from

/** How many days some time off comes to for whoever it is. */
function useLong(who: ID) {
  const p = useRow('people', who)
  const choices = useChoices()
  return (l: Pick<Leave, 'from_on' | 'to_on' | 'from_half' | 'to_half' | 'kind' | 'state' | 'days'>) => comesTo(l, p ?? { days: choices.day.days }, choices)
}
/** What somebody has to do with it can change, so that a change can be undone as well. */
const kept = ({ kind, from_on, to_on, from_half, to_half, note, file_id }: Leave) => ({ kind, from_on, to_on, from_half, to_half, note, file_id })

/** Asking for time off, or for the creator, putting it in. With `was`, it is that one which is changed. */
export function AskLeave({ staff, kind: first = 'holiday', day, was }: { staff?: ID; kind?: LeaveKind; day?: Day; was?: Leave }) {
  const me = useMe()
  const people = useTeam()
  const [who, setWho] = useState<ID>(was?.staff_id ?? staff ?? me.id)
  const [kind, setKind] = useState<LeaveKind>(was?.kind ?? first)
  const [start] = useState(() => was?.from_on ?? day ?? (first === 'sick' ? today() : nextWorking(staff ?? me.id)))
  const [x, setX] = useState({ from_on: start, to_on: was?.to_on ?? start, from_half: !!was?.from_half, to_half: !!was?.to_half })
  const [note, setNote] = useState(was?.note ?? '')
  const [paper, setPaper] = useState<ID | undefined>(was?.file_id ?? undefined)
  const has = useRow('files', paper)
  const choices = useChoices()
  const leave = useRows('leave')
  const visits = useRows('visits')
  const jobs = useCp((s) => s.all.jobs)
  const p = useRow('people', who)
  const long = useLong(who)
  const ill = kind === 'sick'
  const one = x.from_on === x.to_on
  const span = { ...x, to_half: x.to_half && !one && !ill }
  // with only what is written about it changed, it is still as many days as it was agreed as, whatever they work by now
  const settled = !!was && was.state === 'agreed' && was.days !== null && kind === was.kind && (Object.keys(span) as (keyof typeof span)[]).every((k) => span[k] === was[k])
  const n = long(settled ? was : { ...span, kind, state: 'asked', days: null })
  const [seen, setSeen] = useState(firstOf(start))
  // the creator can see who is off; everybody else is only told how many
  const { got: away } = useAsked(() => awayOn(addDays(firstOf(seen), -7), addDays(lastOf(seen), 14)), [seen, who])
  const others = (d: Day) => (me.boss ? offOn(leave, d).filter((l) => l.staff_id !== who).length : (away?.find((a) => a.day === d)?.n ?? 0))
  const theirs = leave.filter((l) => l.staff_id === who && l.id !== was?.id && (l.state === 'agreed' || l.state === 'asked'))
  const clash = theirs.find((l) => overlaps(l, x.from_on, x.to_on))
  const booked = inTheWay({ ...span, id: was?.id ?? '', staff_id: who, kind }, visits.filter((v) => goesAhead(v, jobs)), theirs, p, choices).visits.length
  // over the new year, some of it comes out of each year
  const years = kind === 'holiday' && !settled ? takes(span, p, theirs, choices) : []
  const most = range(x.from_on, x.to_on).reduce((m, d) => Math.max(m, others(d)), 0)
  // the account takes no more than a year of it at a time
  const far = daysBetween(x.from_on, x.to_on) > 366
  // nobody chooses when they are ill, so that is taken down whatever else they had off
  const stopped = far || (!!clash && (!ill || clash.kind === 'sick'))
  const save = () => {
    if (stopped) return
    const row = { kind, ...span, note: note.trim(), file_id: has?.id ?? null }
    if (was) {
      // only what was changed here: a fit note that was attached in the meantime stays on it. The days go together, with how many they come to
      const to = onlyChanged(row, was, ['kind', 'from_on', 'to_on', 'from_half', 'to_half'])
      const back = change('leave', was.id, { ...to, ...(me.boss && to.kind && (ill || was.state === 'agreed') ? { days: n } : {}), ...(me.boss && ill && was.state !== 'agreed' ? { state: 'agreed' as const } : {}) })
      close()
      return say(was.state === 'asked' ? 'Leave request updated' : 'Leave updated', { name: 'Undo', act: back })
    }
    const id = add('leave', { staff_id: who, ...row, state: me.boss || ill ? 'agreed' : 'asked', ...(me.boss ? { days: n } : {}) })
    close()
    say(me.boss ? 'Leave added' : ill ? 'Sickness absence reported' : 'Leave request submitted', { name: 'Undo', act: () => (me.boss ? del('leave', id) : set('leave', id, { state: 'cancelled' })) })
  }
  return (
    <Sheet
      title={was ? (was.state === 'asked' ? 'Edit leave request' : 'Edit leave') : me.boss ? 'Add leave' : ill ? 'Report sickness' : 'Request leave'}
      foot={
        <Btn as="lead" big disabled={stopped || (!n && kind === 'holiday')} onClick={save}>
          {was ? 'Save changes' : me.boss ? 'Add leave' : ill || !n ? 'Submit' : `Request ${inDays(n)}`}
        </Btn>
      }
    >
      {me.boss && (was ? <div className="cp-row"><Face who={who} /><b className="cp-b"><Name who={who} me={false} /></b></div> : <Named label="Employee"><Who one value={[who]} set={([w]) => setWho(w)} among={people} /></Named>)}
      <Group label="Leave type">
        {KINDS.filter((k) => me.boss || !was || k !== 'sick').map((k) => (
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
          {years.length ? (
            years.map((y) => <div key={y.year.key} className="cp-2 cp-sm">{inDays(y.days)}{years.length > 1 && ` from the ${y.year.name} allowance`}, {y.left < 0 ? `${inDays(-y.left)} over the allowance` : `${half(y.left)} remaining`}</div>)
          ) : (
            <div className="cp-2 cp-sm">{n ? inDays(n) : kind !== 'holiday' || !p || p.days.length ? 'No working days selected' : me.boss ? 'No working days are set for this employee, so holiday cannot be counted. Set them under Details on their page.' : 'No working days are set for you, so holiday cannot be counted. Ask your manager to set them.'}</div>
          )}
        </div>
        {years.some((y) => y.left < 0) && <Pill look="bad">Exceeds remaining allowance</Pill>}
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
      {far && <Note as="bad">Leave can be up to a year long. Add the rest as a second entry.</Note>}
      {clash && (
        <Note as={stopped ? 'bad' : 'warn'} more={<Btn small onClick={() => open(<LeaveSheet id={clash.id} />)}>View</Btn>}>
          {clash.state === 'asked' ? `${LEAVE[clash.kind].name} has already been requested for` : `${LEAVE[clash.kind].name} is already recorded for`} {between(clash.from_on, clash.to_on)}.{!stopped && clash.kind === 'holiday' && (me.boss ? ' Edit it to return the days to their allowance.' : ' Your manager can return the days to your allowance.')}
        </Note>
      )}
      {!clash && !!booked && !ill && <Note>{me.boss ? 'This employee has' : 'You have'} {booked} {booked === 1 ? 'visit' : 'visits'} scheduled during this period{me.boss ? '' : booked === 1 ? '. It will need to be rescheduled' : '. They will need to be rescheduled'}.</Note>}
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
  const all = useRows('leave')
  const long = useLong(l?.staff_id ?? me.id)
  const [reply, setReply] = useState('')
  if (!l) return null
  const mine = l.staff_id === me.id
  const begun = l.from_on <= today()
  const live = l.state === 'asked' || l.state === 'agreed'
  // what somebody else has asked for is turned down, and not cancelled as well
  const canStop = live && (l.state === 'asked' ? mine : me.boss || l.kind === 'sick' || !begun)
  const canEdit = live && (me.boss || l.state === 'asked')
  // something else that is down for the same days, which is only so where they were ill
  const other = me.boss && live && all.find((x) => x.id !== l.id && x.staff_id === l.staff_id && (x.state === 'asked' || x.state === 'agreed') && overlaps(x, l.from_on, l.to_on))
  const decide = (yes: boolean) => {
    const act = decideLeave(l, yes, reply.trim())
    close()
    say(yes ? 'Leave approved' : 'Request declined', { name: 'Undo', act })
  }
  const stop = () => {
    const { state } = l
    set('leave', l.id, { state: 'cancelled' })
    close()
    const words = state === 'asked' ? 'Request withdrawn' : 'Leave cancelled'
    // an employee cannot bring back one that is cancelled, so theirs goes in again. What had been approved has to be asked for again
    say(words, { name: me.boss || state === 'asked' || l.kind === 'sick' ? 'Undo' : 'Request again', act: () => (me.boss ? set('leave', l.id, { state }) : void add('leave', { staff_id: l.staff_id, ...kept(l), state: l.kind === 'sick' ? 'agreed' : 'asked' })) })
  }
  return (
    <Sheet
      title={LEAVE[l.kind].name}
      more={canEdit && <Btn small onClick={() => open(<AskLeave was={l} />)}><Pencil size={16} />Edit</Btn>}
      foot={
        me.boss && l.state === 'asked' ? (
          <>
            <Btn onClick={() => decide(false)}>Decline</Btn>
            <Btn as="lead" onClick={() => decide(true)}>Approve</Btn>
          </>
        ) : undefined
      }
    >
      <div className="cp-row">
        {me.boss && <Face who={l.staff_id} size="l" />}
        <div className="cp-grow">
          {me.boss && <div className="cp-b"><Name who={l.staff_id} me={false} /></div>}
          <div className={me.boss ? undefined : 'cp-b'}>{between(l.from_on, l.to_on)}</div>
          <div className="cp-2 cp-sm">{inDays(long(l))}{l.from_half || l.to_half ? ', including a half day' : ''}</div>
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
      {other && <Note more={<Btn small onClick={() => open(<LeaveSheet id={other.id} />)}>View</Btn>}>{LEAVE[other.kind].name} is {other.state === 'asked' ? 'requested' : 'recorded'} for some of the same days: {between(other.from_on, other.to_on)}.</Note>}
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
            <AddPhotos where={{ staff_id: l.staff_id }} kind="sick" any one done={([file_id]) => say('Fit note attached', { name: 'Undo', act: change('leave', l.id, { file_id }) })}>
              <FileText size={16} />
              Attach fit note
            </AddPhotos>
          )}
        </>
      )}
      {canStop && (
        <Btn as="bad" onClick={() => (l.state === 'asked' ? stop() : sure({ title: 'Cancel this leave?', children: `${LEAVE[l.kind].counts ? `The days will be returned to ${mine ? 'your' : 'their'} allowance and ${mine ? 'you' : 'they'}` : mine ? 'You' : 'They'} will be ${mine ? 'expected at work' : 'notified'}.`, yes: 'Cancel leave', no: 'Keep leave', as: 'stop', act: stop }))}>
          {l.state === 'asked' ? 'Withdraw request' : 'Cancel leave'}
        </Btn>
      )}
      {me.boss && !live && (
        <div className="cp-btns">
          <Btn onClick={() => decide(true)}>{l.state === 'declined' ? 'Approve' : 'Reinstate'}</Btn>
          <Btn as="bad" onClick={() => (close(), dropLater('leave', [l.id], 'Leave record deleted'))}>
            <Trash2 size={16} />
            Delete record
          </Btn>
        </div>
      )}
    </Sheet>
  )
}
const long_ = long

/** What is in the way of agreeing to it: what they are booked for, whoever else is off, and days that they do not have. */
function Clashes({ l }: { l: Leave }) {
  const all = useCp((s) => s.all)
  const { visits, off, over } = wayOf(l)
  if (!visits.length && !off.length && !over) return <Note as="good">No scheduled visits or other absences during this period.</Note>
  const names = off.map((id) => firstName(all.staff[id]))
  return (
    <>
      {over > 0 && <Note>Exceeds the remaining holiday allowance by {inDays(over)}.</Note>}
      {visits.length > 0 && (
        <Note more={<Btn small onClick={() => go('calendar', { day: dayOf(visits[0].starts) })}>Calendar</Btn>}>
          {visits.length} {visits.length === 1 ? 'visit' : 'visits'} to reschedule: {visits.slice(0, 3).map((v, i) => {
            const number = v.job_id && all.jobs[v.job_id]?.number
            return <Fragment key={v.id}>{i > 0 && ', '}{number ? <span style={{ whiteSpace: 'nowrap' }}>{number}</span> : v.title || VISIT_KIND[v.kind]} on {short(dayOf(v.starts))}</Fragment>
          })}{visits.length > 3 && ` and ${visits.length - 3} more`}.
        </Note>
      )}
      {off.length > 0 && <Note as="info">{names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are` : `${names[0]} is`} also on leave during this period.</Note>}
    </>
  )
}

const LeaveRow = ({ l, who }: { l: Leave; who?: boolean }) => {
  const n = useLong(l.staff_id)(l)
  const Icon = l.kind === 'sick' ? Stethoscope : CalendarOff
  return (
    <Item press={() => open(<LeaveSheet id={l.id} />)}>
      {who ? <Face who={l.staff_id} /> : <Icon size={18} />}
      <span className="cp-grow">
        <span className="cp-b">{who ? <Name who={l.staff_id} me={false} /> : between(l.from_on, l.to_on)}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>
          {who ? `${between(l.from_on, l.to_on)}, ${inDays(n)} · ${LEAVE[l.kind].name}` : `${LEAVE[l.kind].name}, ${inDays(n)}`}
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
      <div className="cp-allowance" aria-hidden="true">
        {marks.map((m, i) => (
          <i key={i} className={m} />
        ))}
      </div>
      <div className="cp-key" style={{ marginTop: 12 }}>
        <span><i className="left" />{half(Math.max(0, b.left - b.asked))} remaining{b.asked > 0 && ' if approved'}</span>
        {b.asked > 0 && <span><i className="asked" />{half(b.asked)} requested</span>}
        <span><i className="booked" />{half(b.booked)} booked</span>
        <span><i className="taken" />{half(b.taken)} taken</span>
        {b.banks > 0 && <span><i className="bank" />{half(b.banks)} bank holiday{b.banks > 1 ? 's' : ''}</span>}
      </div>
    </div>
  )
}

/** The leave year that is looked at, by a day in it, and what to press for the one before and the one after. */
function useYear() {
  const choices = useChoices()
  const [by, setBy] = useState(0)
  const day = by ? addMonths(leaveYear(today(), choices.leave.starts).from, by * 12) : today()
  const turning = (
    <div className="cp-row tight">
      <Btn small as="soft" icon="Previous year" onClick={() => setBy(by - 1)}><ChevronLeft size={16} /></Btn>
      <Btn small as="soft" icon="Next year" onClick={() => setBy(by + 1)}><ChevronRight size={16} /></Btn>
    </div>
  )
  return [day, turning] as const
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
  const [day, turning] = useYear()
  const all = useRows('leave')
  const dropped = useDropped()
  const mine = useMemo(() => all.filter((l) => l.staff_id === id && !dropped.has(l.id)).sort((a, b) => (a.from_on < b.from_on ? 1 : -1)), [all, id, dropped])
  useRow('people', id)
  const b = balanceOf(id, day)
  const now = today()
  const ahead = mine.filter((l) => l.to_on >= now && (l.state === 'asked' || l.state === 'agreed')).reverse()
  const past = mine.filter((l) => !ahead.includes(l))
  const [before, more] = useSome(past, 12)
  const banks = [...daysOff(now, addDays(now, 150), choices)].slice(0, 5)
  const ill = illIn(mine, b.year.from, b.year.to)
  const page = (
    <>
      <div className="cp-cols">
        <div className="cp-col">
          <Card>
            <div className="cp-row far top" style={{ marginBottom: 16 }}>
              <div>
                <div className="cp-2 cp-sm">Holiday allowance {b.year.name}</div>
                <div className="cp-big">{inDays(Math.abs(b.left))}</div>
                <div className="cp-2 cp-sm">{b.left < 0 ? 'over the' : 'remaining of the'} {half(b.whole)} day entitlement</div>
              </div>
              {turning}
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
  const dropped = useDropped()
  const rest = useMemo(() => leave.filter((l) => l.state !== 'asked' && !dropped.has(l.id)).sort((a, b) => (a.from_on < b.from_on ? 1 : -1)), [leave, dropped])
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
          <div className="cp-2 cp-sm">{LEAVE[l.kind].name}{l.kind === 'holiday' && `, ${holidayLeft(b.left).replace(' of holiday', '')}`}</div>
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
        <Btn as="lead" onClick={() => say('Leave approved', { name: 'Undo', act: decideLeave(l, true) })}>Approve</Btn>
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
  const box = useAtNow(first, 54)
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
      <div className="cp-plan-wrap" ref={box}>
        <div className="cp-plan" style={{ '--n': days.length } as CSSProperties}>
          <div className="cp-plan-row head">
            <span data-names />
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
  const choices = useChoices()
  const [day, turning] = useYear()
  return (
    <Card className="none" title={`Holiday ${leaveYear(day, choices.leave.starts).name}`} more={turning}>
      <div className="cp-table-wrap">
        <table className="cp-table cp-balances">
          <thead>
            <tr>
              <th>Name</th>
              <th className="n">Remaining</th>
              <th className="n">Entitlement</th>
              <th className="n">Taken</th>
              <th className="n">Booked</th>
              <th className="n">Requested</th>
              <th className="n">Sick days</th>
            </tr>
          </thead>
          <tbody>
            {team.map((s) => {
              const b = balanceOf(s.id, day)
              const ill = illIn(leave.filter((l) => l.staff_id === s.id), b.year.from, b.year.to)
              return (
                <tr key={s.id} className="press" onClick={() => go('person', { id: s.id, tab: 'leave' })}>
                  <th>
                    <button type="button" className="cp-row">
                      <Face who={s.id} size="s" />
                      {s.name}
                    </button>
                  </th>
                  <td className="n"><b>{half(b.left)}</b></td>
                  <td className="n">{half(b.whole)}</td>
                  <td className="n">{half(b.taken + b.banks)}</td>
                  <td className="n">{half(b.booked)}</td>
                  <td className="n">{b.asked ? half(b.asked) : ''}</td>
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
