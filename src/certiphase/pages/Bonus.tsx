// Bonuses. The creator says what to aim for and what it pays, for everybody, for some of them or for themselves,
// and can change it whenever they like. Everybody sees how close they are.

import { Award as AwardIcon, Banknote, CalendarCheck, CircleDollarSign, ListChecks, Pencil, Plus, Star, Target, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { add, change, choicesNow, del, listOf, set, settingsNow, useCp, useFull, useMe, useRow, useRows, useTeam } from '../data/store'
import { amount, isFor, isOwn, METRICS, nextPeriod, PAID_BY, paidBy, paidShort, type Period, periodOf, READY_MADE, type Result, resultFor, SPANS, tidy, worth } from '../model/bonus'
import { isDaily, isMany, oftenOf, perDay, spanOf, toLookAt, waitingFor } from '../model/checks'
import { byNewest, isDone, toPick, clientOf } from '../model/jobs'
import { measure } from '../model/measure'
import { pounds } from '../model/money'
import { type Earned, earnedIn, leaving, owedBonuses, pausesOf, periodsOf, switched } from '../model/owed'
import { daysIn } from '../model/todos'
import type { Award, Bonus, Choices, ID, Metric, PaidBy, Row, Span, Staff, Step } from '../model/types'
import { dated, dayOf, daysBetween, full, today } from '../model/when'
import { BonusTrack, type Doing, doingOf, iconOf, ICONS, scoreOf, Stars, toGo, useDoing, useMarks, useMeasures } from '../ui/bonusbits'
import { Area, Btn, Card, Chip, Choose, cls, Empty, Face, Field, firstName, Head, isNumeral, Item, Name, Named, Note, numberIn, oneOf, Pill, Pounds, Seg, Sheet, Stepper, sure, Text, Toggle, useAmount, useSome, Who } from '../ui/kit'
import { dropLater, useDropped } from '../ui/dropped'
import { close, go, open, say, turn, useNav } from '../ui/nav'
import { Figure } from './BossHome'
import { type How, HowPaid } from './HowPaid'
import { Linked, Needed } from './Tasks'
import { CheckList, Library, levelOf, Marks, saveMeasures, ToCheck, TurnTo } from './Measures'

const TABS = ['now', 'give', 'set', 'reviews'] as const
export function BonusPage() {
  const me = useMe()
  return me.boss ? <Manage /> : <MyBonus />
}

/** One bonus over one stretch of time, for one person. */
function useOne(b: Bonus, who: ID, p: Period): { r: Result; steps: Step[]; all: Doing['all'] } {
  const m = useMeasures([p]).get(`${p.from}/${p.to}`) ?? []
  const { result: r, steps, all } = doingOf(b, who, p, m, useMarks())
  return { r, steps, all }
}
const left = (p: Period) => {
  const n = daysBetween(today(), p.to)
  return p.from > today() ? '' : n < 0 ? 'Period ended' : n === 0 ? 'Last day' : `${n} ${n === 1 ? 'day' : 'days'} remaining`
}

// ── for whoever is earning it ──

function MyBonus() {
  const me = useMe()
  const doing = useDoing(me.id)
  const awards = useRows('awards').filter((a) => a.staff_id === me.id).sort(byNewest)
  const reviews = useRows('reviews').filter((r) => r.staff.includes(me.id)).sort((a, b) => (a.on_day < b.on_day ? 1 : -1))
  const [got, moreGot] = useSome(awards, 12)
  const [said, moreSaid] = useSome(reviews, 6)
  const sum = doing.reduce((n, d) => n + d.result.pence, 0)
  const year = today().slice(0, 4)
  const given = awards.filter((a) => dayOf(a.created_at).startsWith(year)).reduce((n, a) => n + Number(a.pence), 0)
  if (!doing.length && !awards.length)
    return (
      <div className="cp-page">
        <Head title="Bonus" />
        <Card><Empty icon={<Target />} title="No bonus schemes">Your targets and progress will be shown here when a bonus scheme is set up for you.</Empty></Card>
      </div>
    )
  return (
    <div className="cp-page">
      <Head title="Bonus" />
      <div className="cp-kpis three">
        <Figure name="Earned this period" value={pounds(sum)} than="Before approval" />
        <Figure name={`Awarded in ${year}`} value={pounds(given)} />
        <Figure name="Payment due" value={pounds(awards.filter((a) => !a.paid_on).reduce((n, a) => n + Number(a.pence), 0))} />
      </div>
      <div className="cp-cols even">
        {doing.map((d) => <MyOne key={d.bonus.id} b={d.bonus} />)}
      </div>
      <div className="cp-cols even">
        {awards.length > 0 && <Card className="none" title="Bonuses awarded"><div className="cp-list">{got.map((a) => <AwardRow key={a.id} a={a} />)}</div>{moreGot}</Card>}
        {reviews.length > 0 && (
          <Card title="Customer reviews">
            <div className="cp-col">
              {said.map((r) => (
                <div key={r.id}>
                  <Stars n={r.stars} />
                  {r.text && <p style={{ marginTop: 4 }}>{r.text}</p>}
                  <div className="cp-3 cp-sm" style={{ marginTop: 3 }}>{r.who}, {full(r.on_day)}</div>
                </div>
              ))}
              {moreSaid}
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}
/** How whoever is looking is doing at one of theirs. The creator can change their own from here. */
function MyOne({ b }: { b: Bonus }) {
  const me = useMe()
  const [day, setDay] = useState(today())
  const p = periodOf(b.period, day)
  const { r, steps, all } = useOne(b, me.id, p)
  const Icon = iconOf(b)
  const over = p.to < today()
  const many = isMany(b)
  return (
    <Card>
      <div className="cp-row far wrap" style={{ marginBottom: 14 }}>
        <h2 className="cp-h cp-row"><Icon size={17} />{b.name}</h2>
        <span className="cp-row tight"><TurnTo span={b.period} p={p} set={setDay} />{me.boss && <Btn small as="plain" icon={`Edit ${b.name}`} onClick={() => open(<BonusForm was={b} />)}><Pencil size={16} /></Btn>}</span>
      </div>
      <div className="cp-row far" style={{ alignItems: 'flex-end', marginBottom: 14 }}>
        <div>
          <div className="cp-2 cp-sm">{b.who === 'team' ? (me.boss ? 'Company result' : 'Team result') : 'Your result'}</div>
          <div className="cp-big">{scoreOf(b, r)}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="cp-2 cp-sm">{over ? 'Final bonus' : 'Earned to date'}</div>
          <div className="cp-big">{pounds(r.pence)}</div>
        </div>
      </div>
      <BonusTrack b={b} steps={steps} value={r.value} all={all} />
      <div className="cp-row far wrap" style={{ marginTop: 14 }}>
        <span className="cp-b">{over ? '' : toGo({ bonus: b, result: r, steps })}</span>
        <span className="cp-2 cp-sm">{left(p)}</span>
      </div>
      {many && <Marks b={b} who={me.id} p={p} all={all} />}
      {me.boss && b.metric === 'count' && !many && <Counter b={b} who={me.id} p={p} />}
      <Needed tasks={r.held?.tasks} />
      <p className="cp-2 cp-sm" style={{ marginTop: 4 }}>{b.note || (many ? (me.boss ? 'Your own measures count as soon as you mark them as completed.' : 'Your manager checks each measure before it counts towards your bonus.') : me.boss && b.metric === 'count' ? 'Add to it as you go.' : me.boss && b.who === 'team' ? METRICS[b.metric].about : METRICS[b.metric].mine)}</p>
      <p className="cp-row tight cp-sm" style={{ marginTop: 10 }}><Banknote size={16} /><span><span className="cp-2">Paid: </span><b className="cp-b">{paidBy(b)}</b></span></p>
    </Card>
  )
}
function AwardRow({ a, who }: { a: Award; who?: boolean }) {
  const me = useMe()
  // whoever it was given to has nothing to press for the rest of it, so all of it is here
  const whole = me.boss ? undefined : { WebkitLineClamp: 'none' }
  return (
    <Item press={me.boss ? () => open(<GiveAward was={a} />) : undefined}>
      {who ? <Face who={a.staff_id} /> : <AwardIcon size={18} />}
      <span className="cp-grow">
        <span className="cp-b cp-cut2" style={whole}>{who ? <Name who={a.staff_id} me={false} /> : a.title || 'Bonus'}</span>
        <span className="cp-2 cp-sm cp-cut2" style={whole}>{[who && (a.title || 'Bonus'), who && paidShort(a), a.note, !who && paidBy(a), !who && dated(dayOf(a.created_at))].filter(Boolean).join(' · ')}</span>
      </span>
      <Pill look={a.paid_on ? 'good' : 'warn'}>{a.paid_on ? 'Paid' : 'Payment due'}</Pill>
      <b className="cp-b cp-num">{pounds(a.pence)}</b>
    </Item>
  )
}

// ── for the creator ──

function Manage() {
  const at = useNav((s) => s.at)
  const bonuses = useRows('bonuses')
  const tab = oneOf(at.tab, TABS, bonuses.length ? 'now' : 'set')
  return (
    <div className="cp-page">
      <Head title="Bonuses">
        <Btn onClick={() => open(<GiveAward />)}><AwardIcon size={16} />Award one-off bonus</Btn>
        <Btn as="lead" onClick={() => open(<Start />)}><Plus size={17} />New bonus scheme</Btn>
      </Head>
      <Seg full label="Bonus sections" value={tab} set={(t) => turn({ tab: t })} options={[['now', 'Progress'], ['give', 'Payouts'], ['set', 'Schemes'], ['reviews', 'Reviews']]} />
      {tab === 'now' && <Now />}
      {tab === 'give' && <Give />}
      {tab === 'set' && <SetUp />}
      {tab === 'reviews' && <Reviews />}
    </div>
  )
}
/** Everybody but the creator. */
const useHands = (): Staff[] => useTeam().filter((s) => !s.boss)

function Now() {
  const me = useMe()
  const gone = useDropped()
  const bonuses = useRows('bonuses').filter((b) => b.active && !gone.has(b.id)).sort((a, b) => a.sort - b.sort || (a.created_at < b.created_at ? -1 : 1))
  if (!bonuses.length) return <Card><Empty icon={<Target />} title="No bonus schemes" more={<Btn as="lead" onClick={() => open(<Start />)}>Create bonus scheme</Btn>}>Set targets and payment amounts for your employees, or for yourself. Schemes can be changed at any time.</Empty></Card>
  const own = bonuses.filter((b) => isOwn(b, me))
  const rest = bonuses.filter((b) => !isOwn(b, me))
  return (
    <>
      <ToCheck />
      {own.length > 0 && <section className="cp-col"><h2 className="cp-h">Your targets</h2><div className="cp-cols even">{own.map((b) => <MyOne key={b.id} b={b} />)}</div></section>}
      {own.length > 0 && rest.length > 0 && <h2 className="cp-h">Employees</h2>}
      {rest.length > 0 && <div className="cp-cols even">{rest.map((b) => <Going key={b.id} b={b} />)}</div>}
    </>
  )
}
function Going({ b }: { b: Bonus }) {
  const [day, setDay] = useState(today())
  const p = periodOf(b.period, day)
  // whoever is the creator goes last, and nothing that the whole team did is put down to them
  const team = useTeam().filter((s) => isFor(b, s)).sort((x, y) => Number(x.boss) - Number(y.boss))
  const Icon = iconOf(b)
  return (
    <Card>
      <div className="cp-row far wrap" style={{ marginBottom: 4 }}>
        <h2 className="cp-h cp-row"><Icon size={17} />{b.name}</h2>
        <Btn small as="plain" icon="Edit scheme" onClick={() => open(<BonusForm was={b} />)}><Pencil size={16} /></Btn>
      </div>
      <div className="cp-row far wrap" style={{ marginBottom: 14 }}>
        <TurnTo span={b.period} p={p} set={setDay} />
        <span className="cp-2 cp-sm">{left(p)}</span>
      </div>
      {b.who === 'team' ? <Whole b={b} p={p} n={team.length} team={team[0]?.id ?? ''} /> : (
        <div className="cp-scores">
          {team.map((s) => <Score key={s.id} b={b} s={s} p={p} shut={team.length > 3} />)}
          {!team.length && <p className="cp-3">No employees included.</p>}
        </div>
      )}
    </Card>
  )
}
function Whole({ b, p, n, team }: { b: Bonus; p: Period; n: number; /** Whoever a tick is put beside, where nobody has said that they did it. */ team: ID }) {
  const { r, steps, all } = useOne(b, '', p)
  return (
    <>
      <div className="cp-row far" style={{ alignItems: 'flex-end', marginBottom: 12 }}>
        <div><div className="cp-2 cp-sm">Team result</div><div className="cp-big">{scoreOf(b, r)}</div></div>
        <div style={{ textAlign: 'right' }}><div className="cp-b">{r.pence ? `${pounds(r.pence)} each` : 'No bonus earned yet'}</div><div className="cp-2 cp-sm">{toGo({ bonus: b, result: r, steps })}</div></div>
      </div>
      <BonusTrack b={b} steps={steps} value={r.value} all={all} />
      {r.pence > 0 && <p className="cp-2 cp-sm" style={{ marginTop: 12 }}>{pounds(r.pence * n)} in total for {n} {n === 1 ? 'employee' : 'employees'}.</p>}
      {all.length > 0 && <Marks b={b} who={team} p={p} all={all} />}
      {b.metric === 'count' && !all.length && <Counter b={b} who={null} p={p} />}
    </>
  )
}
function Score({ b, s, p, shut }: { b: Bonus; s: Staff; p: Period; shut: boolean }) {
  const { r, steps, all } = useOne(b, s.id, p)
  const waiting = all.reduce((n, x) => n + toLookAt(x), 0)
  const [seen, setSeen] = useState<boolean>()
  const shown = seen ?? (!shut || waiting > 0)
  const own = useRows('targets').some((t) => t.bonus_id === b.id && t.staff_id === s.id && t.steps.length)
  return (
    <div>
      <div className="cp-row far" style={{ marginBottom: 8 }}>
        <button type="button" className="cp-row tight" onClick={() => go('person', { id: s.id })}>
          <Face who={s.id} size="s" />
          <span className="cp-b">{s.boss ? 'You' : s.name} <span className="cp-2 cp-sm">{scoreOf(b, r)}{own && ', individual targets'}</span></span>
        </button>
        <span className="cp-b cp-num" style={{ whiteSpace: 'nowrap' }}>{pounds(r.pence)}</span>
      </div>
      <BonusTrack b={b} steps={steps} value={r.value} all={all} />
      <div className="cp-row far wrap" style={{ marginTop: 5 }}>
        <span className="cp-2 cp-sm">{toGo({ bonus: b, result: r, steps })}{waiting > 0 && `, ${waiting} to sign off`}</span>
        {all.length > 0 && <Btn small as="plain" aria-expanded={shown} onClick={() => setSeen(!shown)}>{shown ? 'Hide measures' : 'Show measures'}</Btn>}
      </div>
      {all.length > 0 && shown && <Marks b={b} who={s.id} p={p} all={all} />}
      <Needed tasks={r.held?.tasks} />
      {b.metric === 'count' && !all.length && <Counter b={b} who={s.id} p={p} />}
    </div>
  )
}
/** Putting the numbers in, for something only the creator can count. */
function Counter({ b, who, p }: { b: Bonus; who: ID | null; p: Period }) {
  const team = useHands()
  const me = useMe()
  const counts = useRows('counts').filter((c) => c.bonus_id === b.id && (!who || c.staff_id === who) && c.on_day >= p.from && c.on_day <= p.to).sort(byNewest)
  const day = p.to < today() ? p.to : today()
  const put = (value: number) => {
    const id = add('counts', { bonus_id: b.id, staff_id: who ?? team[0]?.id ?? me.id, on_day: day, value })
    say(value > 0 ? 'One added' : 'One removed', { name: 'Undo', act: () => del('counts', id) })
  }
  return (
    <div className="cp-btns" style={{ marginTop: 10 }}>
      <Btn small onClick={() => put(1)}><Plus size={16} />Add one</Btn>
      {counts.length > 0 && <Btn small as="soft" onClick={() => put(-1)}>Remove one</Btn>}
    </div>
  )
}

/**
 * When a scheme was off, and in an account with no table for it what is not to be given: kept with how the company does things, so that it is the
 * same on every device. What is there for a scheme that has been deleted goes, and one that an older version of the app switched off has the day of that put down.
 */
function keep(x: Pick<Choices, 'left' | 'paused'>): void {
  const now = settingsNow()
  if (!now) return
  const { bonuses } = useCp.getState().all
  const { left = {}, paused } = { ...choicesNow(), ...x }
  const pauses = Object.values(bonuses).map((b) => [b.id, pausesOf(paused, b)] as const).filter(([, some]) => some.length)
  set('settings', now.id, { data: { ...now.data, left: Object.fromEntries(Object.entries(left).filter(([k]) => bonuses[k.split(' ')[0]])), paused: Object.fromEntries(pauses) } })
}
/** Say that some are not to be given, or that they may be after all. */
function leave(some: Earned[], out: boolean): void {
  const { latest, all } = useCp.getState()
  const { left } = choicesNow()
  if (!latest) return keep({ left: leaving(left, some, out) })
  for (const { b, s, p } of some) {
    const is = Object.values(all.withheld).find((w) => w.bonus_id === b.id && w.staff_id === s.id && w.from_on === p.from)
    if (is && !out) del('withheld', is.id)
    else if (!is && out) add('withheld', { bonus_id: b.id, staff_id: s.id, from_on: p.from })
  }
  // one that was left out by an older version of the app is there as well, and would go on counting
  if (!out && some.some(({ b, s, p }) => left?.[`${b.id} ${s.id}`]?.includes(p.from))) keep({ left: leaving(left, some, false) })
}
/** Switch a scheme on or off, with when that was. What comes back undoes it. */
function turnOn(b: Bonus, active: boolean): () => void {
  const was = pausesOf(choicesNow().paused, b)
  const put = (on: boolean, pauses: typeof was) => {
    // switched off again, it has been off since it was before
    set('bonuses', b.id, on ? { active: on } : { active: on, off_on: b.off_on })
    keep({ paused: { ...choicesNow().paused, [b.id]: pauses } })
  }
  put(active, switched(was, active))
  return () => put(b.active, was)
}
const leaveOut = (some: Earned[]) => (leave(some, true), say(some.length === 1 ? 'The bonus will not be awarded' : `${some.length} bonuses will not be awarded`, { name: 'Undo', act: () => leave(some, false) }))
function give(some: Earned[]): void {
  const ids = some.map((x) => add('awards', { staff_id: x.s.id, bonus_id: x.b.id, title: `${x.b.name}, ${x.p.name}`, note: scoreOf(x.b, x.r), pence: x.r.pence, from_on: x.p.from, to_on: x.p.to, paid_by: x.b.paid_by, paid_how: x.b.paid_how }))
  say(some.length > 1 ? `${some.length} bonuses awarded` : some[0].s.boss ? 'Bonus awarded to you' : `Bonus awarded to ${firstName(some[0].s)}`, { name: 'Undo', act: () => ids.forEach((id) => del('awards', id)) })
}
const sum = (a: { pence: number }[]) => a.reduce((n, x) => n + Number(x.pence), 0)

const key = (p: Period) => `${p.from} ${p.to}`
/** Stretches that have finished: what each person earned and has not been given, or everything there was in one of them. */
function Give() {
  const all = useCp((s) => s.all)
  const gone = useDropped()
  const awards = useRows('awards').slice().sort(byNewest)
  const day = today()
  const periods = useMemo(() => periodsOf(all, day), [all, day])
  const [when, setWhen] = useState('')
  const picked = periods.find((p) => key(p) === when)
  const list = useMemo(() => (picked ? earnedIn(all, picked, day) : owedBonuses(all, day)).filter((x) => !gone.has(x.b.id)), [all, picked, day, gone])
  const groups = useMemo(() => {
    const by = new Map<string, Earned[]>()
    for (const x of list) (by.get(key(x.p)) ?? by.set(key(x.p), []).get(key(x.p))!).push(x)
    return [...by.values()]
  }, [list])
  const [cards, moreCards] = useSome(groups, 8)
  const due = awards.filter((a) => !a.paid_on)
  // those paid with wages and those paid in cash are rarely settled on the same day, so they can be taken apart
  const ways = (Object.keys(PAID_BY) as PaidBy[]).filter((k) => due.some((a) => a.paid_by === k))
  const [way, setWay] = useState<PaidBy>()
  const by = way && ways.includes(way) ? way : undefined
  const unpaid = by ? due.filter((a) => a.paid_by === by) : due
  const [shown, more] = useSome(by ? unpaid : awards, 30)
  // one that is still to be looked at could change what somebody is due
  const late = waitingFor(all).filter((w) => periodOf(w.b.period, spanOf(w.b, w.s.check.id, w.from).from).to < today()).length
  return (
    <>
    {late > 0 && <Note more={<Btn small onClick={() => turn({ tab: 'now' })}>Review measures</Btn>}>{late === 1 ? 'One measure from a completed period is' : `${late} measures from completed periods are`} waiting for you to sign off. Do this before awarding the bonuses.</Note>}
    <div className="cp-cols even">
      <div className="cp-col">
        <div className="cp-row far wrap">
          <h2 className="cp-h">Earned in completed periods</h2>
          <select className="cp-input mini" style={{ width: 'auto', maxWidth: '100%' }} aria-label="Period shown" value={picked ? when : ''} onChange={(e) => setWhen(e.target.value)}>
            <option value="">Not yet awarded</option>
            {periods.map((p) => <option key={key(p)} value={key(p)}>{p.name}</option>)}
          </select>
        </div>
        {cards.map((some) => {
          const todo = some.filter((x) => !x.given && !x.left)
          const ready = todo.filter((x) => x.r.pence)
          return (
            <Card key={key(some[0].p)} className="none">
              <div className="cp-card-head" style={{ flexWrap: 'wrap' }}>
                <h2 className="cp-h" style={{ flex: '1 0 auto' }}>{some[0].p.name}</h2>
                {todo.length > 0 && (
                  <span className="cp-row tight">
                    <Btn small as="soft" onClick={() => leaveOut(todo)}>Do not award</Btn>
                    {ready.length > 1 && <Btn small as="lead" onClick={() => give(ready)}>Award all {pounds(sum(ready.map((x) => x.r)))}</Btn>}
                  </span>
                )}
              </div>
              <div className="cp-list">{some.map((x) => <EarnedRow key={x.b.id + x.s.id} x={x} />)}</div>
            </Card>
          )
        })}
        {!list.length && <Card className="none"><Empty icon={<Banknote />} title={picked ? 'No bonuses earned in this period' : 'No bonuses to award'} /></Card>}
        {moreCards}
        {!picked && groups.length > 1 && <p className="cp-hint">Earlier periods are worked out with the targets and amounts that each scheme has now.</p>}
        {!picked && groups.length > 2 && <div><Btn small as="soft" onClick={() => leaveOut(list)}>Do not award any of these</Btn></div>}
      </div>
      <Card className="none" title="Awarded" more={unpaid.length > 0 && <Btn small onClick={() => (unpaid.forEach((a) => set('awards', a.id, { paid_on: today() })), say(`${unpaid.length} ${unpaid.length === 1 ? 'bonus' : 'bonuses'} marked as paid`, { name: 'Undo', act: () => unpaid.forEach((a) => set('awards', a.id, { paid_on: null })) }))}>{by ? 'Mark these as paid' : 'Mark all as paid'}</Btn>}>
        {due.length > 0 && (
          <div className="cp-col tight" style={{ padding: '10px 16px', borderBottom: '1px solid var(--line)' }}>
            <p className="cp-2 cp-sm">{pounds(sum(unpaid))} outstanding</p>
            {ways.length > 1 && (
              <div className="cp-chips" role="group" aria-label="How it is paid">
                <Chip on={!by} press={() => setWay(undefined)}>All</Chip>
                {ways.map((k) => <Chip key={k} on={by === k} press={() => setWay(k)}>{PAID_BY[k]} {pounds(sum(due.filter((a) => a.paid_by === k)))}</Chip>)}
              </div>
            )}
          </div>
        )}
        {awards.length ? <div className="cp-list">{shown.map((a) => <AwardRow key={a.id} a={a} who />)}</div> : <Empty title="No bonuses awarded" />}
        {more}
      </Card>
    </div>
    </>
  )
}

/** What one person has earned from one scheme. */
function EarnedRow({ x }: { x: Earned }) {
  const { b, s, r, given } = x
  return (
    <Item press={() => open(given ? <GiveAward was={given} /> : <EarnedSheet x={x} />)} act={
      given ? undefined
        : !r.pence ? <Btn small onClick={() => open(<EarnedSheet x={x} />)}>{r.held!.left} {r.held!.left === 1 ? 'task' : 'tasks'} not signed off</Btn>
        : <Btn small as={x.left ? undefined : 'lead'} onClick={() => give([x])}>Award</Btn>
    }>
      <Face who={s.id} />
      <span className="cp-grow">
        <span className="cp-b">{s.boss ? 'You' : firstName(s)}</span>
        <span className="cp-2 cp-sm" style={{ display: 'block' }}>{b.name}: {scoreOf(b, r)}. {paidShort(given ?? b)}{!b.active && '. Scheme inactive'}{x.left && !given && '. Not to be awarded'}</span>
      </span>
      {given && <Pill look="good">Awarded</Pill>}
      <b className="cp-b cp-num">{pounds(given ? given.pence : r.pence || r.held?.pence)}</b>
    </Item>
  )
}
/** The same by itself, with anything that is holding it back: each task that has to be signed off first. */
function EarnedSheet({ x }: { x: Earned }) {
  const { b, p, s, r } = x
  return (
    <Sheet mid title={b.name} foot={
      <>
        {x.left ? <Btn onClick={() => (close(), leave([x], false), say('Back on the list to award', { name: 'Undo', act: () => leave([x], true) }))}>Put back on the list</Btn> : <Btn onClick={() => (close(), leaveOut([x]))}>Do not award</Btn>}
        {r.pence > 0 && <Btn as="lead" onClick={() => (close(), give([x]))}>Award {pounds(r.pence)}</Btn>}
      </>
    }>
      <div className="cp-row"><Face who={s.id} /><b className="cp-b">{s.name}</b></div>
      <dl className="cp-dl">
        <dt>Period</dt><dd>{p.name}</dd>
        <dt>Result</dt><dd>{scoreOf(b, r)}</dd>
        <dt>Bonus</dt><dd>{pounds(r.pence || r.held?.pence)}</dd>
        <dt>Paid</dt><dd>{paidBy(b)}</dd>
      </dl>
      {!r.pence && <p>It can be awarded once every required task for this period has been signed off.</p>}
      <Needed tasks={r.held?.tasks} />
      {!r.pence && <p className="cp-hint">To pay it anyway, award a one-off bonus, or change the task so that it no longer counts towards the scheme.</p>}
    </Sheet>
  )
}
/** Give somebody something for doing well, whatever the targets say. */
export function GiveAward({ staff, was }: { staff?: ID; was?: Award }) {
  const team = useHands()
  const [who, setWho] = useState<ID[]>(was ? [was.staff_id] : staff ? [staff] : [])
  const [title, setTitle] = useState(was?.title ?? '')
  const [note, setNote] = useState(was?.note ?? '')
  const [pence, setPence] = useState<number | null>(was?.pence ?? null)
  const [paid, setPaid] = useState(was?.paid_on ?? '')
  const [how, setHow] = useState<How>({ paid_by: was?.paid_by ?? 'wages', paid_how: was?.paid_how ?? '' })
  const save = () => {
    const row = { title: title.trim() || 'Discretionary bonus', note: note.trim(), pence: pence ?? 0, paid_on: paid || null, ...how, paid_how: how.paid_how.trim() }
    const back = was ? [change('awards', was.id, row)] : who.map((staff_id) => { const id = add('awards', { staff_id, ...row }); return () => del('awards', id) })
    close()
    say(was ? 'Bonus updated' : who.length > 1 ? `${who.length} bonuses awarded` : 'Bonus awarded', { name: 'Undo', act: () => back.forEach((f) => f()) })
  }
  return (
    <Sheet title={was ? was.title || 'Bonus' : 'Award bonus'} foot={<Btn as="lead" big disabled={!who.length || (!pence && !was)} onClick={save}>{was ? 'Save' : 'Award'}</Btn>}>
      {was ? <div className="cp-row"><Face who={was.staff_id} /><b className="cp-b"><Name who={was.staff_id} me={false} /></b></div> : <Named label="Employees"><Who value={who} set={setWho} among={team} /></Named>}
      <Pounds label="Amount" value={pence} set={setPence} />
      <Text label="Reason" value={title} set={setTitle} placeholder="For example, extra hours for a deadline" />
      {!was && <div className="cp-chips">{['Outstanding performance', 'Customer feedback', 'Supporting colleagues', 'Additional hours'].map((t) => <Chip key={t} on={title === t} press={() => setTitle(t)}>{t}</Chip>)}</div>}
      <HowPaid value={how} set={setHow} />
      <Text label="Message" optional value={note} set={setNote} />
      {was && <Text label="Date paid" type="date" value={paid} set={setPaid} />}
      {was && !paid && <Btn onClick={() => setPaid(today())}><CircleDollarSign size={16} />Mark as paid</Btn>}
      {was && <Btn as="bad" onClick={() => (del('awards', was.id), close(), say('Bonus removed', { name: 'Undo', act: () => add('awards', was) }))}><Trash2 size={16} />Remove bonus</Btn>}
    </Sheet>
  )
}

function SetUp() {
  const gone = useDropped()
  const bonuses = useRows('bonuses').filter((b) => !gone.has(b.id)).sort((a, b) => Number(b.active) - Number(a.active) || a.sort - b.sort || (a.created_at < b.created_at ? -1 : 1))
  const staff = useCp((s) => s.all.staff)
  const me = useMe()
  const targets = useRows('targets')
  const full = useFull()
  return (
    <>
      {bonuses.length > 0 && (
        <div className="cp-cards">
          {bonuses.map((b) => {
            const Icon = iconOf(b)
            const own = targets.filter((t) => t.bonus_id === b.id && t.steps.length)
            return (
              <article key={b.id} className={cls('cp-card cp-col', !b.active && 'cp-resting')}>
                <div className="cp-row">
                  <Icon size={18} />
                  <h2 className="cp-h cp-grow">{b.name}</h2>
                  <Btn small onClick={() => open(<BonusForm was={b} />)}><Pencil size={16} />Edit</Btn>
                </div>
                <p className="cp-2 cp-sm">{isOwn(b, me) ? 'You' : b.who === 'team' ? 'Whole team' : b.staff.length ? b.staff.map((s) => (s === me.id ? 'you' : firstName(staff[s]))).join(', ') : 'All employees'}, {SPANS[b.period].each}</p>
                <ul className="cp-steps">
                  {b.checks.map((c) => <li key={c.id}>{c.pence > 0 && <><b>{pounds(c.pence)}</b> </>}{c.name}{isDaily(c) && <span className="cp-2"> (each day, {oftenOf(c).replace(/^Every/, 'every')})</span>}{c.metric && c.name.toLowerCase() !== levelOf(c).toLowerCase() && <span className="cp-2"> ({levelOf(c)})</span>}</li>)}
                  {perDay(b) && <li><b>{pounds(b.per_pence)}</b> for each day that all daily measures are completed</li>}
                  {isMany(b) ? b.steps[0]?.pence > 0 && <li><b>{pounds(b.steps[0].pence)}</b> {b.checks.some((c) => c.pence) || perDay(b) ? 'extra ' : ''}when {b.checks.length === 1 ? 'completed' : `all ${b.checks.length} are completed`}</li> : null}
                  {isMany(b) ? null : b.pays === 'per' ? <li><b>{pounds(b.per_pence)}</b> per {b.metric === 'count' ? b.unit || 'unit' : METRICS[b.metric].one}{b.steps[0]?.at > 1 && `, from number ${b.steps[0].at}`}</li> : tidy(b.steps).map((s, i) => <li key={i}><b>{pounds(s.pence)}</b> at {amount(b, s.at)}</li>)}
                </ul>
                <p className="cp-2 cp-sm">Paid: {paidBy(b)}</p>
                <Linked b={b} />
                {own.length > 0 && <p className="cp-2 cp-sm">{own.map((t) => firstName(staff[t.staff_id])).join(', ')} {own.length === 1 ? 'has individual targets' : 'have individual targets'}</p>}
                <div style={{ marginTop: 'auto' }}><Toggle on={b.active} set={(active) => say(active ? `${b.name} activated` : isOwn(b, me) ? `${b.name} deactivated` : `${b.name} deactivated and hidden from employees`, { name: 'Undo', act: turnOn(b, active) })}>{b.active ? 'Active' : 'Inactive'}</Toggle></div>
              </article>
            )
          })}
        </div>
      )}
      {full && <Library />}
      <Ready />
    </>
  )
}
/** Some to begin with. */
function Ready({ pick }: { pick?: () => void }) {
  const full_ = useFull()
  return (
    <section className="cp-col">
      <h2 className="cp-h">Templates</h2>
      <div className="cp-cards">
        {full_ && (
          <button type="button" className="cp-card cp-col tight cp-ready" onClick={() => (pick?.(), open(<BonusForm many />))}>
            <ListChecks size={18} />
            <b className="cp-h">Several measures</b>
            <span className="cp-2 cp-sm">Create your own list of measures, and sign off each one when it is completed</span>
          </button>
        )}
        {full_ && (
          <button type="button" className="cp-card cp-col tight cp-ready" onClick={() => (pick?.(), open(<BonusForm many daily />))}>
            <CalendarCheck size={18} />
            <b className="cp-h">Daily measures</b>
            <span className="cp-2 cp-sm">Completed every working day. Sign off each day whenever it suits you</span>
          </button>
        )}
        {READY_MADE.map((r) => {
          const Icon = iconOf(r.bonus)
          return (
            <button key={r.name} type="button" className="cp-card cp-col tight cp-ready" onClick={() => (pick?.(), open(<BonusForm from={r.bonus} />))}>
              <Icon size={18} />
              <b className="cp-h">{r.name}</b>
              <span className="cp-2 cp-sm">{r.about}</span>
            </button>
          )
        })}
        <button type="button" className="cp-card cp-col tight cp-ready" onClick={() => (pick?.(), open(<BonusForm />))}>
          <Plus size={18} />
          <b className="cp-h">Custom scheme</b>
          <span className="cp-2 cp-sm">Choose one measure, with your own targets and payments</span>
        </button>
      </div>
    </section>
  )
}
const Start = () => <Sheet wide title="New bonus scheme"><Ready pick={close} /></Sheet>

/** The day that it was switched off is put down as that is done, and is not part of what is filled in. */
type Draft = Omit<Bonus, keyof Row | 'off_on'>
const BLANK: Draft = { name: '', metric: 'jobs', period: 'month', who: 'each', staff: [], steps: [{ at: 10, pence: 5000 }], pays: 'top', per_pence: 0, paid_by: 'wages', paid_how: '', unit: '', at_least: 0, note: '', icon: '', active: true, sort: 0, checks: [] }
const USUAL: Record<Metric, Step[]> = {
  jobs: [{ at: 12, pence: 5000 }, { at: 16, pence: 10000 }], value: [{ at: 8000, pence: 10000 }, { at: 12000, pence: 20000 }], hours: [{ at: 140, pence: 5000 }, { at: 160, pence: 10000 }], first_time: [{ at: 85, pence: 4000 }, { at: 95, pence: 8000 }],
  on_time: [{ at: 85, pence: 4000 }, { at: 95, pence: 8000 }], photos: [{ at: 80, pence: 2500 }, { at: 100, pence: 5000 }], certs: [{ at: 5, pence: 2500 }, { at: 10, pence: 6000 }], reviews: [{ at: 1, pence: 1500 }, { at: 3, pence: 6000 }], count: [{ at: 1, pence: 2500 }],
}

/** The steps up, each a number to reach and what it pays. */
function Steps({ b, steps, set: to }: { b: Pick<Draft, 'metric' | 'unit'>; steps: Step[]; set: (s: Step[]) => void }) {
  const m = METRICS[b.metric]
  const put = (i: number, x: Partial<Step>) => to(steps.map((s, k) => (k === i ? { ...s, ...x } : s)))
  const more = () => {
    const [a, z] = [steps.at(-2), steps.at(-1)]
    const at = z ? z.at + (a ? Math.max(1, z.at - a.at) : m.percent ? 5 : Math.max(1, Math.round(z.at / 3))) : 10
    to([...steps, { at: m.percent ? Math.min(100, at) : at, pence: z ? z.pence + (a ? Math.max(500, z.pence - a.pence) : z.pence) : 5000 }])
  }
  return (
    <div className="cp-col" style={{ gap: 10 }}>
      {steps.map((s, i) => (
        <div key={i} className="cp-step-row">
          <span className="cp-step-n">{i + 1}</span>
          <label className="cp-with cp-grow">
            <span className="cp-hide">Reach</span>
            {m.money && <span className="cp-before">£</span>}
            <Level value={s.at} set={(at) => put(i, { at })} money={m.money} />
            <span className="cp-after">{m.percent ? '%' : m.money ? '' : b.metric === 'count' ? b.unit : m.many}</span>
          </label>
          <span className="cp-2 cp-sm">pays</span>
          <label className="cp-with" style={{ flex: '0 1 118px' }}>
            <span className="cp-hide">Pays</span>
            <span className="cp-before">£</span>
            <Money value={s.pence} set={(pence) => put(i, { pence })} />
          </label>
          <Btn as="plain" small icon="Remove target" disabled={steps.length === 1} onClick={() => to(steps.filter((_, k) => k !== i))}><Trash2 size={16} /></Btn>
        </div>
      ))}
      <Btn small as="plain" onClick={more}><Plus size={16} />Add target</Btn>
    </div>
  )
}
function Money({ value, set: to }: { value: number; set: (p: number) => void }) {
  const [text, put] = useAmount(value || null, (v) => to(v ?? 0))
  return <input className="cp-input cp-num" inputMode="decimal" autoComplete="off" placeholder="0" value={text} onFocus={(e) => e.target.select()} onChange={(e) => put(e.target.value)} />
}
/** The number to reach. */
function Level({ value, set: to, money }: { value: number; set: (n: number) => void; money?: boolean }) {
  const is = Number(value) || 0
  const [text, setText] = useState(() => String(is))
  // changed from outside, as when the target above it is taken away
  if ((numberIn(text) ?? 0) !== is) setText(String(is))
  return <input className="cp-input cp-num" inputMode="decimal" autoComplete="off" value={text} style={money ? undefined : { paddingLeft: 14 }} onFocus={(e) => e.target.select()} onChange={(e) => isNumeral(e.target.value) && (setText(e.target.value), to(numberIn(e.target.value) ?? 0))} onBlur={() => setText(String(is))} />
}

const PERIODS = (Object.keys(SPANS) as Span[]).map((k): [Span, string] => [k, SPANS[k].each[0].toUpperCase() + SPANS[k].each.slice(1)])
const EACH: [Bonus['who'], string][] = [['each', 'Each employee individually'], ['team', 'The team as a whole']]
const OWN: [Bonus['who'], string][] = [['each', 'My own work'], ['team', 'Everybody’s work, across the company']]

export function BonusForm({ was, from, many: startMany, daily: startDaily }: { was?: Bonus; from?: Partial<Draft>; many?: boolean; /** Its measures are to be done every day. */ daily?: boolean }) {
  const all = useCp((s) => s.all)
  const team = useTeam()
  const me = useMe()
  const last_ = useRows('bonuses').length
  const full = useFull()
  const [many, setMany] = useState(was ? isMany(was) : !!startMany)
  const [pay, setPay] = useState<'all' | 'each' | 'day'>(was && perDay(was) ? 'day' : was?.checks.some((c) => c.pence > 0) ? 'each' : 'all')
  // what all of them pay together
  const [whole, setWhole] = useState<number | null>(was && isMany(was) ? Number(was.steps[0]?.pence ?? 0) || null : null)
  const [b, setB] = useState<Draft>(() => (was ? (({ id: _i, created_at: _c, updated_at: _u, off_on: _o, ...x }) => x)(was) : { ...BLANK, sort: last_, ...from }))
  const put = (x: Partial<Draft>) => setB((y) => ({ ...y, ...x }))
  const had = useRows('targets').filter((t) => t.bonus_id === was?.id)
  const [own, setOwn] = useState<Record<ID, Step[]>>(() => Object.fromEntries(had.filter((t) => t.steps.length).map((t) => [t.staff_id, t.steps])))
  const [whose, setWhose] = useState<'all' | 'some' | 'me'>(was && isOwn(was, me) ? 'me' : b.staff.length ? 'some' : 'all')
  const some = whose === 'some'
  const mine = whose === 'me'
  const pick = (v: typeof whose) => {
    setWhose(v)
    put({ staff: v === 'me' ? [me.id] : v === 'some' ? b.staff.filter((s) => !mine || s !== me.id) : [] })
    setOwn({})
  }
  // a payment for each day needs something that is done every day
  const daily = b.checks.some(isDaily)
  const each = pay === 'each'
  const byDay = pay === 'day' && daily
  const m = METRICS[b.metric]
  const steps = tidy(b.pays === 'per' ? b.steps.slice(0, 1) : b.steps)
  const top = steps.at(-1)?.at ?? 10
  const [try_, setTry] = useState<number>()
  const most = m.percent ? 100 : Math.max(2, b.pays === 'per' ? Math.max(8, top * 3) : Math.ceil(top * 1.15))
  const value = Math.min(most, try_ ?? (steps[Math.floor((steps.length - 1) / 2)]?.at ?? top))
  const shown = worth({ ...b, at_least: 0 }, steps, value, 99)
  // what it would have paid last time round, so that there are no surprises
  const last = nextPeriod(b.period, periodOf(b.period, today()), -1)
  const before = useMemo(() => {
    const ms = measure(all, last.from, last.to)
    const asBonus = { ...b, steps, id: was?.id ?? '', created_at: '', updated_at: '' } as Bonus
    const targets = Object.entries(own).map(([staff_id, x]) => ({ id: staff_id, bonus_id: asBonus.id, staff_id, steps: x, created_at: '', updated_at: '' }))
    return team.filter((s) => isFor(b, s)).map((s) => ({ s, r: resultFor(asBonus, s.id, ms, { targets, counts: listOf(all, 'counts'), answers: [], ticks: [] }, last) }))
  }, [all, b, own, last.from, last.to, team.length])
  const cost = before.reduce((n, x) => n + x.r.pence, 0)
  const paying = each ? b.checks.some((c) => c.pence > 0) : byDay ? b.per_pence > 0 : !!whole
  // what there is to be earned over a whole one, so that what so much a day comes to is no surprise
  const ahead = nextPeriod(b.period, periodOf(b.period, today()), 1)
  const daysFor = (days: number[]) => daysIn({ leave: {}, settings: all.settings }, days, '', ahead.from, ahead.to).length
  const could = (whole ?? 0) + (each ? b.checks.reduce((n, c) => n + c.pence * (isDaily(c) ? daysFor(c.days!) : 1), 0) : byDay ? b.per_pence * daysFor([...new Set(b.checks.flatMap((c) => (isDaily(c) ? c.days! : [])))]) : 0)
  const ready = b.name.trim() && (many ? b.checks.length > 0 && paying : steps.length > 0) && (!some || b.staff.length > 0) && (b.paid_by !== 'other' || !!b.paid_how.trim())
  const save = () => {
    if (!ready) return
    // one that is done every day is asked for from the day that it was put in, and from then on however else it is changed
    const from_ = (c: Bonus['checks'][number]) => was?.checks.find((x) => x.id === c.id && isDaily(x))?.since ?? today()
    const checks = many ? b.checks.map(({ days, since: _s, ...c }) => ({ ...c, pence: each ? c.pence : 0, ...(!c.metric && days?.length ? { days, since: from_({ ...c, days }) } : {}) })) : []
    // several measures are kept as something counted by hand, which is what an older version of the app takes them for
    const kind = many ? { metric: 'count' as const, unit: checks.length === 1 ? 'measure' : 'measures', pays: byDay ? ('per' as const) : ('top' as const), per_pence: byDay ? b.per_pence : 0, steps: [{ at: checks.length, pence: whole ?? 0 }] } : { steps }
    const row = { ...b, name: b.name.trim(), note: b.note.trim(), paid_how: b.paid_how.trim(), ...kind, checks, staff: whose === 'all' ? [] : b.staff }
    // changing one that is off says when that was, which until then may be only the day it was last changed
    if (was && !was.active) keep({})
    const id = was?.id ?? add('bonuses', row)
    const back = [was ? change('bonuses', was.id, row) : () => del('bonuses', id)]
    if (checks.length) back.push(saveMeasures(checks, id))
    for (const s of team) {
      const t = had.find((x) => x.staff_id === s.id)
      const theirs = !many && b.who === 'each' && own[s.id] ? tidy(own[s.id]) : []
      if (t && !theirs.length) {
        del('targets', t.id)
        back.push(() => add('targets', t))
      } else if (t && JSON.stringify(t.steps) !== JSON.stringify(theirs)) back.push(change('targets', t.id, { steps: theirs }))
      else if (!t && theirs.length) {
        const made = add('targets', { bonus_id: id, staff_id: s.id, steps: theirs })
        back.push(() => del('targets', made))
      }
    }
    close()
    go('bonus', { tab: 'now' })
    say(was ? 'Bonus scheme updated' : 'Bonus scheme created', { name: 'Undo', act: () => back.reverse().forEach((f) => f()) })
  }
  return (
    <Sheet wide title={was ? was.name : 'New bonus scheme'} foot={<Btn as="lead" big disabled={!ready} onClick={save}>{was ? 'Save' : 'Create scheme'}</Btn>}>
      <Text label="Scheme name" value={b.name} set={(name) => put({ name })} placeholder={many ? (startDaily || daily ? 'Daily standards' : 'Monthly standards') : 'Jobs completed'} />
      <Named label="Who is it for?">
        <Seg full label="Who is it for?" value={whose} set={pick} options={[['all', 'All employees'], ['some', 'Selected people'], ['me', 'Myself']]} />
        {some ? <Who value={b.staff} set={(staff) => put({ staff })} among={team} /> : <p className="cp-hint">{mine ? 'Only you can see it. Use it as a target of your own, or to try a scheme before giving it to your employees.' : 'Includes all current and future employees.'}</p>}
      </Named>
      {full && (
        <Named label="What it is based on">
          <Seg full label="What it is based on" value={many ? 'many' : 'one'} set={(v) => setMany(v === 'many')} options={[['one', 'One measure with targets'], ['many', 'Several measures']]} />
        </Named>
      )}
      {many && (
        <>
          <Named label={b.checks.length ? `Measures (${b.checks.length})` : 'Measures'}>
            <p className="cp-hint" style={{ marginBottom: 8 }}>{mine ? 'Add everything that you want to complete. You mark each one as completed yourself, once in the period or every day.' : 'Add everything that you want completed, once in the period or every day. Employees mark each one as completed or not and can add photos. Only you can sign them off, whenever it suits you.'}</p>
            <CheckList checks={b.checks} set={(checks) => put({ checks })} each={each} span={b.period} daily={!!startDaily || daily} mine={mine} />
          </Named>
          <div className="cp-two">
            <Choose label="Bonus worked out" value={b.period} set={(period: Span) => put({ period })} options={PERIODS} hint={daily ? 'Daily measures are added up over this period.' : undefined} />
            <Choose label={mine ? 'What counts' : 'Applies to'} value={b.who} set={(who) => put({ who })} options={mine ? OWN : EACH} />
          </div>
          <Named label="Amount payable">
            <Seg full label="Amount payable" value={byDay ? 'day' : each ? 'each' : 'all'} set={setPay} options={[['all', 'All together'], ['each', 'Each measure'], ...(daily ? ([['day', 'Each day']] as ['day', string][]) : [])]} />
            <p className="cp-hint">{each ? `Enter the amount beside each measure above.${daily ? ` A daily measure pays it for each day that is ${mine ? 'completed' : 'signed off'}.` : ''}` : byDay ? `Paid for each day on which every daily measure due is ${mine ? 'completed' : 'signed off'}.` : `Paid when ${daily ? 'everything' : 'every measure'} is ${mine ? 'completed' : 'signed off'}${daily ? `, with every day that is due.${mine ? '' : ' You can sign off a missed day yourself.'}` : '.'}`}</p>
          </Named>
          {byDay && <Pounds label="Amount for each day" value={b.per_pence || null} set={(v) => put({ per_pence: v ?? 0 })} />}
          <Pounds label={each || byDay ? `Extra when everything is completed, ${SPANS[b.period].each}` : 'Amount when all of them are completed'} optional={each || byDay} value={whole} set={setWhole} />
          <HowPaid value={b} set={({ paid_by, paid_how }) => put({ paid_by, paid_how })} />
          {paying && b.checks.length > 0 && <Note as="info">Up to {daily && (each || byDay) && 'about '}<b className="cp-b">{pounds(could)}</b>{mine ? '' : ' per employee'}, {SPANS[b.period].each}. {paidShort(b)}.</Note>}
        </>
      )}
      {!many && (<>
      <div className="cp-field">
        <span className="cp-label">Measure</span>
        <div className="cp-chips" role="group" aria-label="Measure">
          {(Object.keys(METRICS) as Metric[]).map((k) => {
            const Icon = iconOf({ icon: '', metric: k, who: 'each' })
            return (
              <Chip key={k} on={k === b.metric} press={() => (put({ metric: k, steps: k === b.metric ? b.steps : USUAL[k], at_least: METRICS[k].percent ? 5 : 0, pays: METRICS[k].percent && b.pays === 'per' ? 'top' : b.pays, icon: '', name: b.name === METRICS[b.metric].name || !b.name ? METRICS[k].name : b.name }), setTry(undefined), setOwn({}))}>
                <Icon size={16} />
                {METRICS[k].name}
              </Chip>
            )
          })}
        </div>
        <p className="cp-hint">{mine && b.who === 'each' && b.metric !== 'count' ? m.mine : m.about}</p>
      </div>
      {b.metric === 'count' && <Text label="Unit of measure" value={b.unit} set={(unit) => put({ unit })} placeholder="For example, toolbox talks" />}
      <div className="cp-two">
        <Choose label="Period" value={b.period} set={(period: Span) => put({ period })} options={PERIODS} />
        <Choose label={mine ? 'What counts' : 'Applies to'} value={b.who} set={(who) => put({ who })} options={mine ? OWN : EACH} />
      </div>
      <div className="cp-field">
        <span className="cp-label">Amount payable</span>
        <Seg full label="Amount payable" value={b.pays} set={(pays) => put({ pays, per_pence: pays === 'per' ? b.per_pence || b.steps[0]?.pence || 1000 : b.per_pence })} options={[['top', 'Highest target'], ['sum', 'Every target'], ...(m.percent ? [] : ([['per', 'Per unit']] as ['per', string][]))]} />
        <p className="cp-hint">{b.pays === 'top' ? 'Only the amount of the highest target reached is paid.' : b.pays === 'sum' ? 'The amounts of all the targets reached are added together.' : 'The same amount is paid for each one.'}</p>
      </div>
      {b.pays === 'per' ? (
        <div className="cp-two half">
          <Pounds label={`Amount per ${b.metric === 'count' ? 'unit' : m.one}`} value={b.per_pence} set={(v) => put({ per_pence: v ?? 0, steps: [{ at: b.steps[0]?.at || 1, pence: v ?? 0 }] })} />
          <Field label="Payable from unit">{() => <Stepper label="Payable from unit" value={Number(b.steps[0]?.at) || 1} min={1} max={500} set={(at) => put({ steps: [{ at, pence: b.per_pence }] })} />}</Field>
        </div>
      ) : (
        <Steps b={b} steps={b.steps} set={(s) => put({ steps: s })} />
      )}
      <HowPaid value={b} set={({ paid_by, paid_how }) => put({ paid_by, paid_how })} />
      <section className="cp-card cp-preview" aria-label="Preview">
        <div className="cp-row far" style={{ alignItems: 'flex-end', marginBottom: 14 }}>
          <div><div className="cp-2 cp-sm">Payment at {amount(b, value)}{b.who === 'team' && (mine ? ' across the company' : ' across the team')}</div><div className="cp-big">{pounds(shown.pence)}</div></div>
          <div className="cp-2 cp-sm" style={{ textAlign: 'right' }}>{mine ? 'For you' : 'Per employee'}, {SPANS[b.period].each}<br />{paidShort(b)}</div>
        </div>
        <BonusTrack b={b} steps={steps} value={value} />
        <input type="range" className="cp-range" min={0} max={most} step={m.money ? 100 : 1} value={value} onChange={(e) => setTry(Number(e.target.value))} aria-label="Preview result" style={{ '--at': `${(value / most) * 100}%` } as React.CSSProperties} />
        <p className="cp-2 cp-sm">Move the slider to preview the payment at each level.</p>
      </section>
      {m.percent && <div className="cp-row far"><div><div className="cp-b">Minimum number of jobs</div><div className="cp-hint">Percentages are only counted once this many jobs are completed.</div></div><Stepper label="At least" value={b.at_least} max={50} show={(v) => `${v} jobs`} set={(at_least) => put({ at_least })} /></div>}
      </>)}
      {!many && !mine && b.who === 'each' && b.pays !== 'per' && team.length > 0 && (
        <div className="cp-field">
          <span className="cp-label">Individual targets</span>
          <div className="cp-col">
            <p className="cp-2 cp-sm">Select an employee to set different targets, for example an apprentice or part-time employee.</p>
            <Who value={Object.keys(own)} among={team.filter((s) => isFor(b, s))} set={(ids) => setOwn(Object.fromEntries(ids.map((id) => [id, own[id] ?? b.steps.map((s) => ({ ...s }))])))} />
            {Object.entries(own).map(([id, theirs]) => (
              <div key={id} className="cp-col" style={{ gap: 10 }}>
                <div className="cp-row"><Face who={id} size="s" /><b className="cp-b"><Name who={id} first me={false} /></b></div>
                <Steps b={b} steps={theirs} set={(s) => setOwn({ ...own, [id]: s })} />
              </div>
            ))}
          </div>
        </div>
      )}
      <Area label={mine ? 'Notes' : 'Notes for employees'} optional rows={2} value={b.note} set={(note) => put({ note })} placeholder="For example, return visits within one month are excluded" />
      <div className="cp-field">
        <span className="cp-label">Icon</span>
        <div className="cp-chips">{Object.entries(ICONS).map(([k, Icon]) => <button key={k} type="button" className="cp-chip" aria-pressed={iconOf(b) === Icon} aria-label={k} onClick={() => put({ icon: k })}><Icon size={17} /></button>)}</div>
      </div>
      {!many && b.metric !== 'count' && before.length > 0 && (
        <Note as="info">
          <b className="cp-b">Based on {last.name}, this scheme would have paid {pounds(cost)} in total</b>
          <div className="cp-sm">{before.map((x) => `${x.s.boss ? 'You' : firstName(x.s)}: ${pounds(x.r.pence)} (${amount(b, x.r.value)})`).join(', ')}</div>
        </Note>
      )}
      {was && <Btn as="bad" onClick={() => sure({ title: `Delete ${was.name}?`, children: 'Bonuses already awarded are kept. To stop the scheme temporarily, deactivate it instead.', yes: 'Delete scheme', as: 'stop', act: () => (close(), dropLater('bonuses', [was.id], 'Bonus scheme deleted')) })}><Trash2 size={16} />Delete scheme</Btn>}
    </Sheet>
  )
}

function Reviews() {
  const reviews = useRows('reviews').slice().sort((a, b) => (a.on_day < b.on_day ? 1 : -1))
  const [shown, more] = useSome(reviews, 30)
  const mean = reviews.length ? reviews.reduce((n, r) => n + r.stars, 0) / reviews.length : 0
  return (
    <div className="cp-cols">
      <Card className="none" title="Reviews" more={<Btn small onClick={() => open(<AddReview />)}><Star size={16} />Add review</Btn>}>
        {reviews.length ? (
          <div className="cp-list">
            {shown.map((r) => (
              <Item key={r.id} press={() => open(<AddReview was={r} />)}>
                <span className="cp-grow">
                  <Stars n={r.stars} />
                  {r.text && <span style={{ display: 'block', marginTop: 4 }}>{r.text}</span>}
                  <span className="cp-3 cp-sm">{[r.who, full(r.on_day), r.place].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="cp-faces">{r.staff.map((s) => <Face key={s} who={s} size="s" />)}</span>
              </Item>
            ))}
            {more}
          </div>
        ) : (
          <Empty icon={<Star />} title="No reviews">Record customer reviews and the employees involved. Reviews can count towards a bonus scheme.</Empty>
        )}
      </Card>
      {reviews.length > 0 && <Card title="Average rating"><div className="cp-big">{mean.toFixed(1)} out of 5</div><div style={{ marginTop: 6 }}><Stars n={Math.round(mean)} /></div><p className="cp-2 cp-sm" style={{ marginTop: 6 }}>Based on {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</p></Card>}
    </div>
  )
}
export function AddReview({ job, was }: { job?: ID; was?: import('../model/types').Review }) {
  const jobs = useRows('jobs')
  const clients = useCp((s) => s.all.clients)
  const team = useTeam()
  const [on, setOn] = useState<ID | ''>(was?.job_id ?? job ?? '')
  const j = useRow('jobs', on)
  const [stars, setStars] = useState(was?.stars ?? 5)
  const [text, setText] = useState(was?.text ?? '')
  const [who, setWho] = useState(was?.who ?? clientOf(j, clients)?.name ?? '')
  const [place, setPlace] = useState(was?.place ?? '')
  const [staff, setStaff] = useState<ID[]>(was?.staff ?? j?.staff ?? [])
  const [day, setDay] = useState(was?.on_day ?? today())
  const pick = (id: ID | '') => {
    setOn(id)
    const x = jobs.find((y) => y.id === id)
    if (!x) return
    setStaff(x.staff)
    setWho(clientOf(x, clients)?.name ?? who)
  }
  const save = () => {
    const row = { job_id: on || null, stars, text: text.trim(), who: who.trim(), place: place.trim(), staff, on_day: day }
    const id = was?.id ?? add('reviews', row)
    const back = was ? change('reviews', was.id, row) : () => del('reviews', id)
    close()
    say(was ? 'Review updated' : 'Review added', { name: 'Undo', act: back })
  }
  return (
    <Sheet title={was ? 'Review' : 'Add review'} foot={<Btn as="lead" big onClick={save}>Save</Btn>}>
      <div className="cp-row" style={{ gap: 2 }} role="radiogroup" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} stars`} className="cp-star" onClick={() => setStars(n)}><Star size={26} fill={n <= stars ? 'var(--yellow)' : 'none'} stroke={n <= stars ? 'var(--yellow-edge)' : 'var(--line-2)'} /></button>)}
      </div>
      <Area label="Review" optional value={text} set={setText} />
      <div className="cp-two half"><Text label="Customer" value={who} set={setWho} /><Text label="Source" optional value={place} set={setPlace} placeholder="Google" /></div>
      <Choose label="Job" value={on} set={pick} options={[['', 'Not linked to a job'], ...toPick(jobs, on, isDone)]} />
      <div className="cp-field"><span className="cp-label">Employees</span><Who value={staff} set={setStaff} among={team} /></div>
      <Text label="Date" type="date" value={day} set={(v) => v && setDay(v)} />
      {was && <Btn as="bad" onClick={() => (del('reviews', was.id), close(), say('Review deleted', { name: 'Undo', act: () => add('reviews', was) }))}><Trash2 size={16} />Delete review</Btn>}
    </Sheet>
  )
}
