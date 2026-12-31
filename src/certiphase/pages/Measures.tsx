// Measures: the things that a bonus can be made up of. The creator makes them, puts as many as they like in a
// bonus, and ticks each one off. Whoever is doing them says whether it is done, with photos to show for it, and
// can do no more than that: the database lets nobody but the creator write a tick. One can be due every day, and
// then each day is answered, and ticked off, by itself. The creator's own are ticked off as they say that they are done.

import { Camera, CheckCheck, ChevronLeft, ChevronRight, CircleCheck, CircleDashed, CircleX, Clock3, Gauge, ListChecks, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { add, change, del, listOf, set, settingsNow, useChoices, useCp, useLatest, useMe, useRows } from '../data/store'
import { newId } from '../data/rules'
import { isFor, isOwn, marksOf, METRICS, nextPeriod, type Period, periodOf, reached, SPANS } from '../model/bonus'
import { type Due, dueNow, isDaily, keepMeasures, markOf, oftenOf, type OnDay, onDay, putRight, spanOf, type Stand, STANDING, stands, standOn, waitingFor } from '../model/checks'
import { choicesOf } from '../model/choices'
import { pounds } from '../model/money'
import type { Bonus, Check, ID, Metric, Span } from '../model/types'
import { addDays, brief, dayOf, full, saying, timeOf, today } from '../model/when'
import { AddPhotos, Shots } from '../ui/photos'
import { Area, Btn, Card, Choose, cls, Empty, Face, firstName, isNumeral, Named, Note, numberIn, Pill, Pounds, Seg, Sheet, Text, Toggle, useSome, WorkDays } from '../ui/kit'
import { close, open, say } from '../ui/nav'

type Bare = Omit<Check, 'pence' | 'since'>
const COUNTED = (Object.keys(METRICS) as Metric[]).filter((k): k is NonNullable<Check['metric']> => k !== 'count')
/** What there is to reach, where it is counted: "16 jobs completed". */
export const levelOf = (c: Pick<Check, 'metric' | 'at'>, at = Number(c.at ?? 1)): string => {
  if (!c.metric) return ''
  const m = METRICS[c.metric]
  return m.money ? `£${at.toLocaleString('en-GB')} ${m.goal}` : m.percent ? `${at}% ${m.goal}` : `${at.toLocaleString('en-GB')} ${at === 1 ? m.goal.replace(m.many, m.one) : m.goal}`
}
const howOf = (c: Bare, mine = false) => (c.metric ? `Counted automatically: ${levelOf(c)}` : [isDaily(c) && `Daily: ${oftenOf(c)}`, `${mine ? 'Completed' : 'Signed off'} by you${c.photo ? ', with a photo required' : ''}`].filter(Boolean).join('. '))

/** The list that is kept, changed. What else there is to choose from is left as it is. */
function keep(to: (list: Bare[]) => Bare[]): void {
  const s = settingsNow()
  if (s) set('settings', s.id, { data: { ...s.data, measures: to(choicesOf(s).measures) } })
}
/** Keep a measure for next time, and put it right wherever it is used. What comes back puts all of that as it was. */
export function saveMeasures(now: Bare[], but?: ID): () => void {
  const isNow = (m: { id: ID }) => now.some((n) => n.id === m.id)
  const had = choicesOf(settingsNow()).measures.filter(isNow)
  keep((list) => keepMeasures(list, now))
  const back = listOf(useCp.getState().all, 'bonuses').filter((b) => b.id !== but && b.checks.some(isNow)).flatMap((b) => {
    const checks = putRight(b.checks, now)
    return JSON.stringify(checks) === JSON.stringify(b.checks) ? [] : [change('bonuses', b.id, { checks })]
  })
  return () => {
    keep((list) => list.flatMap((m) => (isNow(m) ? had.filter((h) => h.id === m.id) : [m])))
    for (const f of back) f()
  }
}

// ── making one ──

export function MeasureForm({ was, done, drop, daily, span, used, mine }: { was?: Bare; done: (m: Bare) => void; drop?: { name: string; act: () => void }; /** A new one is due every day unless it is changed. */ daily?: boolean; /** The period of the bonus that it is for. */ span?: Span; /** It is in a bonus already, which this does not change how often it is due in. */ used?: boolean; /** For the creator's own bonus. */ mine?: boolean }) {
  const works = useChoices().day.days
  const [m, setM] = useState<Bare>(was ?? { id: newId(), name: '', about: '', photo: false, ...(daily ? { days: works } : {}) })
  const [at, setAt] = useState(String(was?.at ?? ''))
  const put = (x: Partial<Bare>) => setM((y) => ({ ...y, ...x }))
  const auto = !!m.metric
  const n = numberIn(at) ?? 0
  const every = !!m.days
  const good = auto ? n > 0 && (!METRICS[m.metric!].percent || n <= 100) : !!m.name.trim() && (!every || m.days!.length > 0)
  const shown = auto ? levelOf({ metric: m.metric }, n || 0) : ''
  const name = m.name.trim() || (shown ? shown[0].toUpperCase() + shown.slice(1) : '')
  const save = () => {
    done({ id: m.id, name: name.slice(0, 120), about: auto ? '' : m.about.trim().slice(0, 1500), photo: !auto && m.photo, ...(auto ? { metric: m.metric, at: n } : every ? { days: m.days } : {}) })
    close()
  }
  return (
    <Sheet mid title={was ? 'Edit measure' : 'New measure'} foot={<Btn as="lead" big disabled={!good} onClick={save}>{was ? 'Save measure' : 'Create measure'}</Btn>}>
      <Named label="How it is checked">
        <Seg full label="How it is checked" value={auto ? 'auto' : 'me'} set={(v) => (put({ metric: v === 'auto' ? 'jobs' : undefined }), setAt(v === 'auto' ? at || '12' : at))} options={[['me', mine ? 'Completed by you' : 'Signed off by you'], ['auto', 'Counted automatically']]} />
        <p className="cp-hint">{auto ? 'Certiphase counts it from jobs, timesheets and certificates, and it is met once the level is reached.' : mine ? 'You mark it as completed yourself, and can add photos.' : 'The employee says whether it is completed and can add photos. It only counts once you have signed it off.'}</p>
      </Named>
      {auto ? (
        <>
          <Choose label="What is counted" value={m.metric!} set={(metric) => put({ metric })} options={COUNTED.map((k) => [k, METRICS[k].name])} hint={METRICS[m.metric!].about} />
          <Text label={METRICS[m.metric!].money ? 'Level to reach (£)' : METRICS[m.metric!].percent ? 'Level to reach (%)' : `Number of ${METRICS[m.metric!].many} to reach`} inputMode="decimal" value={at} set={(v) => isNumeral(v) && setAt(v)} />
          <Text label="Name" optional value={m.name} set={(x) => put({ name: x.slice(0, 120) })} placeholder={name} />
        </>
      ) : (
        <>
          <Text label="Measure" value={m.name} set={(x) => put({ name: x.slice(0, 120) })} placeholder="For example, van stock checked and tidy" autoFocus={!was} />
          <Named label="How often">
            <Seg full label="How often" value={every ? 'day' : 'once'} set={(v) => put({ days: v === 'day' ? (was?.days ?? works) : undefined })} options={[['once', span ? `Once ${SPANS[span].each}` : 'Once in each period'], ['day', 'Daily']]} />
            {every && <div style={{ marginTop: 10 }}><WorkDays value={m.days!} set={(days) => put({ days })} label="Days it is due" /></div>}
            <p className="cp-hint">{every ? `${mine ? 'Each day is completed separately. Days that you missed can be filled in afterwards.' : 'Each day is answered and signed off separately. You can sign days off whenever it suits you.'} Approved leave, bank holidays and company closures are left out.` : mine ? 'It is completed once in each bonus period.' : 'It is completed and signed off once in each bonus period.'}{used && ' Schemes that already use this measure keep how often it is due. Change that in the scheme itself.'}</p>
          </Named>
          <Area label="Instructions" optional rows={3} value={m.about} set={(about) => put({ about })} placeholder={mine ? 'What needs to be done' : 'What needs to be done, and what you will look for'} />
          <Toggle on={m.photo} set={(photo) => put({ photo })} hint={`${mine ? 'It' : 'The employee'} cannot ${mine ? 'be marked' : 'mark it'} as completed without at least one photo.`}>Photo required</Toggle>
        </>
      )}
      {drop && <Btn as="bad" onClick={() => (drop.act(), close())}><Trash2 size={16} />{drop.name}</Btn>}
    </Sheet>
  )
}

/** The measures of a bonus, as it is being made. */
export function CheckList({ checks, set: to, each, span, daily, mine }: { checks: Check[]; set: (c: Check[]) => void; /** Each has an amount of its own. */ each: boolean; span: Span; /** New ones are due every day. */ daily: boolean; /** For the creator's own bonus. */ mine: boolean }) {
  const choices = useChoices()
  const kept = choices.measures.filter((m) => !checks.some((c) => c.id === m.id))
  const put = (m: Bare) => to(checks.some((c) => c.id === m.id) ? checks.map((c) => (c.id === m.id ? { ...m, since: c.since, pence: c.pence } : c)) : [...checks, { ...m, pence: 0 }])
  const edit = (c: Check, days = c.days) => open(<MeasureForm was={{ ...c, days }} span={span} mine={mine} done={put} />)
  const often = (c: Check, v: string) => (v === 'pick' ? edit(c, c.days ?? choices.day.days) : put({ ...c, days: v === 'day' ? (c.days ?? choices.day.days) : undefined }))
  return (
    <div className="cp-col" style={{ gap: 10 }}>
      {checks.length > 0 && (
        <ul className={cls('cp-measures edit', each && 'priced')}>
          {checks.map((c) => (
            <li key={c.id}>
              <span className="cp-grow">
                <span className="cp-b">{c.name}</span>
                <span className="cp-2 cp-sm">{howOf({ ...c, days: undefined }, mine)}</span>
                {!c.metric && (
                  <select className="cp-input mini cp-often" aria-label={`How often: ${c.name}`} value={isDaily(c) ? 'day' : 'once'} onChange={(e) => often(c, e.target.value)}>
                    <option value="once">Once {SPANS[span].each}</option>
                    <option value="day">Daily: {isDaily(c) ? oftenOf(c) : oftenOf({ days: choices.day.days })}</option>
                    <option value="pick">Daily: choose the days</option>
                  </select>
                )}
              </span>
              {each && <span className="cp-price"><Pounds label={<>Amount<span className="cp-hide"> for {c.name}</span></>} value={c.pence || null} set={(v) => to(checks.map((x) => (x.id === c.id ? { ...x, pence: v ?? 0 } : x)))} />{isDaily(c) && <span className="cp-3 cp-xs" style={{ display: 'block', marginTop: 3 }}>for each day</span>}</span>}
              <Btn small as="plain" icon={`Edit ${c.name}`} onClick={() => edit(c)}><Pencil size={16} /></Btn>
              <Btn small as="plain" icon={`Remove ${c.name}`} onClick={() => to(checks.filter((x) => x.id !== c.id))}><Trash2 size={16} /></Btn>
            </li>
          ))}
        </ul>
      )}
      <div className="cp-btns">
        <Btn onClick={() => open(<MeasureForm span={span} daily={daily} mine={mine} done={put} />)}><Plus size={16} />{checks.length ? 'Add another measure' : 'Create a measure'}</Btn>
        {kept.length > 0 && <Btn onClick={() => open(<PickMeasures kept={kept} done={(some) => to([...checks, ...some.map((m) => ({ ...m, pence: 0 }))])} />)}><ListChecks size={16} />Choose from your measures</Btn>}
      </div>
    </div>
  )
}
function PickMeasures({ kept, done }: { kept: Bare[]; done: (some: Bare[]) => void }) {
  const [on, setOn] = useState<ID[]>([])
  return (
    <Sheet mid title="Your measures" foot={<Btn as="lead" big disabled={!on.length} onClick={() => (done(kept.filter((m) => on.includes(m.id))), close())}>{on.length > 1 ? `Add ${on.length} measures` : 'Add measure'}</Btn>}>
      <div className="cp-measures">
        {kept.map((m) => (
          <button key={m.id} type="button" role="checkbox" aria-checked={on.includes(m.id)} className="cp-check" onClick={() => setOn(on.includes(m.id) ? on.filter((x) => x !== m.id) : [...on, m.id])}>
            <i><CircleCheck size={14} strokeWidth={3} /></i>
            <span className="cp-grow"><span className="cp-b">{m.name}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{howOf(m)}</span></span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

/** The list of them, to add to, change, and see where each is used. */
export function Library() {
  const kept = useChoices().measures
  const bonuses = useRows('bonuses')
  const remove = (m: Bare) => {
    keep((list) => list.filter((x) => x.id !== m.id))
    say('Measure removed from the list', { name: 'Undo', act: () => keep(() => kept) })
  }
  const create = () => open(<MeasureForm done={(m) => say('Measure created', { name: 'Undo', act: saveMeasures([m]) })} />)
  return (
    <Card className="none" title="Your measures" more={<Btn small onClick={create}><Plus size={16} />New measure</Btn>}>
      {kept.length ? (
        <div className="cp-list">
          {kept.map((m) => {
            const on = bonuses.filter((b) => b.checks.some((c) => c.id === m.id))
            return (
              <button key={m.id} type="button" className="cp-item" onClick={() => open(<MeasureForm was={m} used={on.length > 0} done={(x) => say('Measure updated', { name: 'Undo', act: saveMeasures([x]) })} drop={on.length ? undefined : { name: 'Remove from list', act: () => remove(m) }} />)}>
                {m.metric ? <Gauge size={17} /> : <ListChecks size={17} />}
                <span className="cp-grow">
                  <span className="cp-b" style={{ display: 'block' }}>{m.name}</span>
                  <span className="cp-2 cp-sm" style={{ display: 'block' }}>{howOf(m)}</span>
                </span>
                <span className="cp-3 cp-sm cp-cut" style={{ maxWidth: '40%' }}>{on.length ? on.map((b) => b.name).join(', ') : 'Not in use'}</span>
              </button>
            )
          })}
        </div>
      ) : (
        <Empty icon={<ListChecks />} title="No measures" more={<Btn as="lead" onClick={create}>Create measure</Btn>}>Create the things you want your employees to achieve, then add as many as you like to a bonus scheme. You sign off each one.</Empty>
      )}
    </Card>
  )
}

// ── how they stand ──

const ICON: Record<Stand['state'], ReactNode> = {
  open: <CircleDashed size={18} />, said: <Clock3 size={18} />, not: <CircleX size={18} />, back: <RotateCcw size={18} />, met: <CircleCheck size={18} />,
}
const wordsFor = (s: Stand, boss: boolean, own = false): string => {
  const c = s.check
  if (s.days) {
    const n = (state: Stand['state']) => s.days!.filter((d) => d.state === state).length
    if (!s.days.length) return `${oftenOf(c)}. Not due in this period`
    const next = s.days.find((d) => d.day >= today())
    if (s.days[0].day > today()) return `${oftenOf(c)}. First due ${saying(next!.day)}`
    const passed = s.days.filter((d) => d.day < today() && d.state === 'open').length
    return [`${n('met')} of ${s.days.length} days ${own ? 'completed' : 'signed off'}`, n('said') && `${n('said')} ${boss ? 'to sign off' : 'awaiting sign-off'}`, n('back') && `${n('back')} returned`, passed && `${passed} not answered`].filter(Boolean).join(', ')
  }
  if (c.metric) {
    if (s.tooFew) return 'Not enough completed jobs to count yet'
    const now = levelOf(c, reached(Number(s.value), 10))
    return s.state === 'met' ? `Reached: ${now}` : `${now} so far, ${levelOf(c)} needed`
  }
  if (s.state === 'met') return own ? `Completed ${brief(dayOf(s.tick!.ticked_at))}` : s.tick ? `Signed off ${brief(dayOf(s.tick.ticked_at))}` : 'Signed off'
  if (s.state === 'back') return s.tick?.reply || (boss ? 'Returned to the employee' : 'Your manager has asked you to look at this again')
  if (s.state === 'said') return s.answer?.note || (boss ? 'Marked as completed' : 'Your manager will check it and sign it off')
  if (s.state === 'not') return s.answer?.note || 'Marked as not completed'
  return c.about || (own ? 'Mark as completed when done' : boss ? 'No answer yet' : c.photo ? 'Mark as completed, with a photo' : 'Mark as completed when done')
}

/** Sign one off, or take that back. */
export function tick(b: Bonus, check: ID, who: ID, p: Period, s: Stand, passed: boolean | null, reply = ''): void {
  // where the whole team shares it, the tick goes beside whoever said that they had done it
  const whose = s.tick?.staff_id ?? s.answer?.staff_id ?? who
  const id = s.tick?.id ?? markOf('tick', b.id, check, whose, p.from)
  if (passed === null) return del('ticks', id)
  if (s.tick) set('ticks', id, { passed, reply })
  else add('ticks', { id, bonus_id: b.id, check_id: check, staff_id: whose, from_on: p.from, passed, reply })
}

/** The creator's own: there is nobody else to sign it off. */
const isMine = (b: Bonus, s: Pick<Stand, 'answer' | 'tick'>, who: ID): boolean => {
  const me = useCp.getState().me
  return me.boss && who === me.id && (b.who === 'each' || isOwn(b, me)) && [s.answer, s.tick].every((x) => !x || x.staff_id === me.id)
}
/** Tick one off, or take the tick away again, with the way back. */
function turnTick(b: Bonus, s: Stand, who: ID, p: Period): void {
  const own = isMine(b, s, who)
  if (s.state === 'met') {
    tick(b, s.check.id, who, p, s, null)
    // with the tick gone, what they said about their own would be left waiting for them to sign off
    if (own && s.answer) del('answers', s.answer.id)
    return say(own ? 'Marked as not completed' : 'Sign-off removed', { name: 'Undo', act: () => (own && s.answer && add('answers', s.answer), add('ticks', s.tick!)) })
  }
  tick(b, s.check.id, who, p, s, true)
  say(own ? 'Marked as completed' : 'Measure signed off', { name: 'Undo', act: () => untick(b, s, who, p) })
}
/** Back to how it was before it was ticked off. */
const untick = (b: Bonus, s: Stand, who: ID, p: Period) => (s.tick ? set('ticks', s.tick.id, { passed: s.tick.passed, reply: s.tick.reply }) : del('ticks', markOf('tick', b.id, s.check.id, s.answer?.staff_id ?? who, p.from)))
/** Several at once. */
export function tickAll(list: { b: Bonus; s: Stand; who: ID; p: Period }[]): void {
  for (const x of list) tick(x.b, x.s.check.id, x.who, x.p, x.s, true)
  say(list.length === 1 ? 'Measure signed off' : `${list.length} signed off`, { name: 'Undo', act: () => list.forEach((x) => untick(x.b, x.s, x.who, x.p)) })
}

/** The measures of a bonus, for one person or for the team. The creator has a box to tick beside each, or for each day. */
export function Marks({ b, who, p, all }: { b: Bonus; who: ID; p: Period; all: Stand[] }) {
  const me = useMe()
  return (
    <ul className="cp-measures">
      {all.map((s) => {
        const c = s.check
        const look = STANDING[s.state]
        const met = s.state === 'met'
        const own = isMine(b, s, who)
        if (s.days)
          return (
            <li key={c.id} className="cp-daily">
              <button type="button" className="cp-grow" onClick={() => open(<DaysSheet bonus={b.id} check={c.id} who={who} from={p.from} />)}>
                <span className="cp-b">{c.name}{c.pence > 0 && <span className="cp-2 cp-sm"> {pounds(c.pence)} a day</span>}</span>
                <span className="cp-2 cp-sm">{wordsFor(s, me.boss, own)}</span>
              </button>
              <DayBoxes b={b} s={s} who={who} />
              <Btn small as="plain" onClick={() => open(<DaysSheet bonus={b.id} check={c.id} who={who} from={p.from} />)}>All days<ChevronRight size={15} /></Btn>
            </li>
          )
        return (
          <li key={c.id} className={s.state}>
            {me.boss && !c.metric ? <Box b={b} s={s} who={who} p={p} own={own} /> : <span className="cp-mark-i" title={c.metric ? 'Counted automatically' : look.name}>{c.metric && !met ? <Gauge size={18} /> : ICON[s.state]}</span>}
            <button type="button" className="cp-grow" disabled={!!c.metric} onClick={() => open(<MeasureSheet bonus={b.id} check={c.id} who={who} p={p} />)}>
              <span className="cp-b">{c.name}{c.pence > 0 && <span className="cp-2 cp-sm"> {pounds(c.pence)}</span>}</span>
              <span className="cp-2 cp-sm">{wordsFor(s, me.boss, own)}</span>
            </button>
            {!c.metric && (s.state !== 'open' || !me.boss) && <Pill look={look.look}>{s.state === 'open' ? 'To do' : own && met ? 'Completed' : look.name}</Pill>}
            {c.metric && met && <Pill look="good">Reached</Pill>}
          </li>
        )
      })}
    </ul>
  )
}
/** The creator's own box to tick. */
function Box({ b, s, who, p, own, name = s.check.name }: { b: Bonus; s: Stand; who: ID; p: Period; own: boolean; name?: string }) {
  const met = s.state === 'met'
  const does = own ? (met ? 'Mark as not completed' : 'Mark as completed') : met ? 'Remove sign-off' : 'Sign off'
  return (
    <button type="button" role="checkbox" aria-checked={met} aria-label={`${own ? 'Completed' : 'Sign off'}: ${name}`} title={does} className="cp-mark" onClick={() => turnTick(b, s, who, p)}>
      <CircleCheck size={15} strokeWidth={2.6} />
    </button>
  )
}
const SMALL: Record<Stand['state'], ReactNode> = {
  open: <CircleDashed size={14} />, said: <Clock3 size={14} />, not: <CircleX size={14} />, back: <RotateCcw size={14} />, met: <CircleCheck size={14} />,
}
/** The last week of the days that one is due: for the creator, each to tick off; for the rest, each to answer. */
function DayBoxes({ b, s, who }: { b: Bonus; s: Stand; who: ID }) {
  const me = useMe()
  const days = s.days!.filter((d) => d.day <= today()).slice(-7)
  if (!days.length) return null
  return (
    <div className="cp-days" role="group" aria-label={`${s.check.name}, day by day`}>
      {days.map((d) => {
        const words = `${onDay(d.day).name}: ${d.state === 'open' ? 'no answer yet' : STANDING[d.state].name.toLowerCase()}`
        const inside = <><b>{onDay(d.day).name.slice(0, 3)}</b><span>{Number(d.day.slice(8))}</span>{SMALL[d.state]}</>
        const looks = cls(`cp-is-${d.state}`, d.day === today() && 'now')
        return me.boss ? (
          <button key={d.day} type="button" role="checkbox" aria-checked={d.state === 'met'} aria-label={words} title={words} className={looks} onClick={() => turnTick(b, d, who, onDay(d.day))}>{inside}</button>
        ) : (
          <button key={d.day} type="button" aria-label={words} title={words} className={looks} onClick={() => open(<MeasureSheet bonus={b.id} check={s.check.id} who={who} p={onDay(d.day)} />)}>{inside}</button>
        )
      })}
    </div>
  )
}

/** One that is due every day, day by day, the latest first. The creator ticks off as many as they like, whenever they like. */
export function DaysSheet({ bonus, check, who, from }: { bonus: ID; check: ID; who: ID; from: string }) {
  const me = useMe()
  const all = useCp((x) => x.all)
  const files = useRows('files')
  const [day, setDay] = useState(from)
  const b = all.bonuses[bonus]
  const c = b?.checks.find((x) => x.id === check)
  if (!b || !c || !isDaily(c)) return <Sheet mid title="Measure"><p className="cp-2">This measure is no longer done every day.</p></Sheet>
  const p = periodOf(b.period, day)
  const s = stands({ ...b, checks: [c] }, who, p, [], marksOf(all))[0]
  const due = s.days!.filter((d) => d.day <= today()).reverse()
  const next = s.days!.find((d) => d.day > today())
  const own = isMine(b, s, who)
  const waiting = due.filter((d) => d.state === 'said')
  const list = waiting.map((d) => ({ b, s: d, who: d.answer!.staff_id, p: onDay(d.day) }))
  return (
    <Sheet mid title={c.name} foot={me.boss && waiting.length > 0 ? <Btn as="lead" big onClick={() => tickAll(list)}><CheckCheck size={18} />Sign off {waiting.length === 1 ? 'the day' : `all ${waiting.length} days`} marked as completed</Btn> : <Btn as="lead" big onClick={close}>Done</Btn>}>
      <div className="cp-row far wrap">
        {!me.boss ? <span className="cp-2 cp-sm">{b.name}</span> : b.who === 'team' ? <b className="cp-b">{own ? 'You' : 'Whole team'}</b> : <span className="cp-row"><Face who={who} /><b className="cp-b">{own ? 'You' : all.staff[who]?.name}</b></span>}
        <TurnTo span={b.period} p={p} set={setDay} />
      </div>
      <p className="cp-2 cp-sm">{[me.boss && b.name, c.pence > 0 && `${pounds(c.pence)} for each day`, wordsFor(s, me.boss, own)].filter(Boolean).join(' · ')}</p>
      {c.about && <p style={{ whiteSpace: 'pre-wrap' }}>{c.about}</p>}
      {due.length > 0 && (
        <ul className="cp-measures">
          {due.map((d) => {
            const at = onDay(d.day)
            const n = d.answer ? files.filter((f) => f.for_id === d.answer!.id).length : 0
            const look = STANDING[d.state]
            return (
              <li key={d.day} className={d.state}>
                {me.boss ? <Box b={b} s={d} who={who} p={at} own={own} name={at.name} /> : <span className="cp-mark-i">{ICON[d.state]}</span>}
                <button type="button" className="cp-grow" onClick={() => open(<MeasureSheet bonus={b.id} check={c.id} who={who} p={at} />)}>
                  <span className="cp-b">{at.name}{d.day === today() && <span className="cp-2 cp-sm"> Today</span>}</span>
                  <span className="cp-2 cp-sm">{dayWords(d, me.boss, own)}</span>
                </button>
                {n > 0 && <span className="cp-row tight cp-2 cp-sm" title={`${n} ${n === 1 ? 'photo' : 'photos'}`}><Camera size={15} />{n}</span>}
                <Pill look={look.look}>{d.state === 'open' ? (own || !me.boss ? 'To do' : 'No answer') : own && d.state === 'met' ? 'Completed' : look.name}</Pill>
              </li>
            )
          })}
        </ul>
      )}
      {!due.length && <p className="cp-2">{next ? `First due ${saying(next.day)}.` : 'Not due in this period.'}</p>}
      {due.length > 0 && next && <p className="cp-hint">Next due {saying(next.day)}.</p>}
    </Sheet>
  )
}
const dayWords = (d: OnDay, boss: boolean, own: boolean): string => (d.state === 'open' ? (own ? 'Tick when done' : boss ? 'You can still sign it off yourself' : d.day === today() ? 'Mark as completed when done' : 'Not answered') : wordsFor(d, boss, own))
/** From one week or month to the one before, or after. */
export const TurnTo = ({ span, p, set: to }: { span: Span; p: Period; set: (d: string) => void }) => (
  <div className="cp-row tight">
    <Btn small as="soft" icon="Previous period" onClick={() => to(nextPeriod(span, p, -1).from)}><ChevronLeft size={16} /></Btn>
    <span className="cp-sm cp-b" style={{ minWidth: 92, textAlign: 'center' }}>{p.name}</span>
    <Btn small as="soft" icon="Next period" disabled={p.to >= today()} onClick={() => to(nextPeriod(span, p, 1).from)}><ChevronRight size={16} /></Btn>
  </div>
)

/** One measure: what was said about it, the photos, and what is to be done next. */
/** `done` where they have pressed Complete already, so that they are not asked again. */
export function MeasureSheet({ bonus, check, who, p, done }: { bonus: ID; check: ID; who: ID; p: Period; done?: boolean }) {
  const me = useMe()
  const all = useCp((x) => x.all)
  const b = all.bonuses[bonus]
  const c = b?.checks.find((x) => x.id === check && !x.metric)
  if (!b || !c) return <Sheet mid title="Measure"><p className="cp-2">This measure is no longer part of the bonus scheme.</p></Sheet>
  const s = standOn(b, c, who, p.from, marksOf(all))
  return me.boss && !isMine(b, s, who) ? <Judge b={b} s={s} who={who} p={p} /> : <Say b={b} s={s} p={p} own={me.boss} done={done} />
}
const Top = ({ b, s, p }: { b: Bonus; s: Stand; p: Period }) => (
  <div>
    <p className="cp-2 cp-sm">{b.name}, {p.name}{s.check.pence > 0 && `, ${pounds(s.check.pence)}`}</p>
    {s.check.about && <p style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{s.check.about}</p>}
  </div>
)
const usePhotos = (id: ID | undefined) => useRows('files').filter((f) => !!id && f.for_id === id).sort((x, y) => (x.created_at < y.created_at ? -1 : 1))

/** For whoever is doing it. The creator's own is ticked off as they say that it is done. */
function Say({ b, s, p, own, done }: { b: Bonus; s: Stand; p: Period; own: boolean; done?: boolean }) {
  const me = useMe()
  const latest = useLatest()
  // in a bonus that the whole team shares, somebody else may have done it
  const mine = s.answer?.staff_id === me.id ? s.answer : undefined
  const id = mine?.id ?? markOf('answer', b.id, s.check.id, me.id, p.from)
  const [said, setSaid] = useState<'done' | 'not' | undefined>(done ? 'done' : s.state === 'back' ? undefined : mine?.said)
  const [note, setNote] = useState(mine?.note ?? '')
  const photos = usePhotos(id)
  const locked = s.state === 'met'
  /** What was said about it not being done is no help once it is. */
  const answer = (k: 'done' | 'not') => {
    setSaid(k)
    if (mine && note === (k === mine.said ? '' : mine.note)) setNote(k === mine.said ? mine.note : '')
  }
  const early = p.from > today()
  const send = () => {
    if (mine) set('answers', id, { said, note: note.trim() })
    else add('answers', { id, bonus_id: b.id, check_id: s.check.id, staff_id: me.id, from_on: p.from, said, note: note.trim() })
    if (own && said === 'done') tick(b, s.check.id, me.id, p, s, true)
    close()
    const back = () => {
      if (own && said === 'done') untick(b, s, me.id, p)
      if (mine) set('answers', id, { said: mine.said, note: mine.note })
      else del('answers', id)
    }
    // in an account that has not been brought up to date only the creator can take away a first answer: anybody else says something different instead
    say(own ? (said === 'done' ? 'Marked as completed' : 'Saved as not completed') : said === 'done' ? 'Sent to your manager to check and sign off' : 'Your manager has been told that this is not completed', own || mine || latest ? { name: 'Undo', act: back } : undefined)
  }
  const short = said === 'done' && s.check.photo && !photos.length
  return (
    <Sheet mid title={s.check.name} foot={locked ? <>{own && <Btn big onClick={() => (turnTick(b, s, me.id, p), close())}><RotateCcw size={17} />Reopen</Btn>}<Btn as="lead" big onClick={close}>Done</Btn></> : <Btn as="lead" big disabled={!said || short || early} onClick={send}>{own ? 'Save' : mine ? 'Update' : 'Send to manager'}</Btn>}>
      <Top b={b} s={s} p={p} />
      {s.state === 'back' && <Note><b className="cp-b">Returned by your manager</b>{s.tick?.reply && <div>{s.tick.reply}</div>}</Note>}
      {locked && <Note as="good"><b className="cp-b">{own ? 'Completed' : 'Signed off'} {s.tick && full(dayOf(s.tick.ticked_at))}</b>{s.tick?.reply && <div>{s.tick.reply}</div>}</Note>}
      {!locked && !mine && s.answer && <Note as="info">{firstName(useCp.getState().all.staff[s.answer.staff_id])} has already marked this as {s.answer.said === 'done' ? 'completed' : 'not completed'}.</Note>}
      {locked ? (
        <>
          {s.answer?.note && <Named label="Notes"><p style={{ whiteSpace: 'pre-wrap' }}>{s.answer.note}</p></Named>}
          {photos.length > 0 && <Named label="Photos"><Shots files={photos} /></Named>}
        </>
      ) : (
        <>
          <Named label="Is it completed?">
            <div className="cp-two half" role="radiogroup" aria-label="Is it completed?">
              {([['done', 'Completed', <CircleCheck key="i" size={18} />], ['not', 'Not completed', <CircleX key="i" size={18} />]] as const).map(([k, name, icon]) => (
                <button key={k} type="button" role="radio" aria-checked={said === k} className={cls('cp-answer', k)} onClick={() => answer(k)}>{icon}{name}</button>
              ))}
            </div>
          </Named>
          <Named label="Photos" optional={!s.check.photo}>
            <Shots files={photos}>
              <AddPhotos className="cp-shot-add" where={{ staff_id: me.id }} kind="photo" more={{ for_id: id, name: s.check.name }} camera><Camera size={20} />Take photo</AddPhotos>
              <AddPhotos className="cp-shot-add" where={{ staff_id: me.id }} kind="photo" more={{ for_id: id, name: s.check.name }} />
            </Shots>
            {s.check.photo && <p className="cp-hint">{short ? 'Add at least one photo before sending this as completed.' : 'At least one photo is needed for this measure.'}</p>}
          </Named>
          <Area label={said === 'not' ? 'Reason' : 'Notes'} optional rows={3} value={note} set={(v) => setNote(v.slice(0, 2000))} placeholder={said === 'not' ? 'What stopped it from being completed?' : own ? '' : 'Anything your manager should know'} />
          <p className="cp-hint">{own ? 'This one is your own, so it counts as soon as you mark it as completed.' : 'Only your manager can sign this off. You can change your answer until they do.'}</p>
        </>
      )}
    </Sheet>
  )
}

/** For the creator: what was said, and whether it will do. */
function Judge({ b, s, who, p }: { b: Bonus; s: Stand; who: ID; p: Period }) {
  const staff = useCp((x) => x.all.staff)
  const photos = usePhotos(s.answer?.id)
  const [reply, setReply] = useState(s.tick?.reply ?? '')
  const name = firstName(staff[s.answer?.staff_id ?? s.tick?.staff_id ?? who])
  const met = s.state === 'met'
  const give = (passed: boolean | null) => {
    tick(b, s.check.id, who, p, s, passed, reply.trim())
    close()
    say(passed ? (met ? 'Message saved' : 'Measure signed off') : passed === false ? `Returned to ${name}` : 'Sign-off removed', { name: 'Undo', act: () => (passed === null ? add('ticks', s.tick!) : untick(b, s, who, p)) })
  }
  return (
    <Sheet
      mid
      title={s.check.name}
      foot={
        met ? (
          <><Btn big onClick={() => give(null)}>Remove sign-off</Btn><Btn as="lead" big onClick={() => (reply.trim() !== (s.tick?.reply ?? '') ? give(true) : close())}>Done</Btn></>
        ) : (
          <>{(s.answer || s.tick) && <Btn big onClick={() => give(false)}><RotateCcw size={17} />Return</Btn>}<Btn as="lead" big onClick={() => give(true)}><CircleCheck size={18} />Sign off</Btn></>
        )
      }
    >
      <div className="cp-row far wrap">
        {b.who === 'team' && !s.answer ? <b className="cp-b">Whole team</b> : <span className="cp-row"><Face who={s.answer?.staff_id ?? who} /><b className="cp-b">{staff[s.answer?.staff_id ?? who]?.name}</b></span>}
        <Pill look={STANDING[s.state].look}>{s.state === 'open' ? 'No answer yet' : STANDING[s.state].name}</Pill>
      </div>
      <Top b={b} s={s} p={p} />
      {s.answer ? (
        <Named label="Answer">
          <p className="cp-row tight"><b className="cp-b">{s.answer.said === 'done' ? 'Completed' : 'Not completed'}</b><span className="cp-2 cp-sm">{full(dayOf(s.answer.said_at))}, {timeOf(s.answer.said_at)}</span></p>
          {s.answer.note && <p style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{s.answer.note}</p>}
        </Named>
      ) : (
        <p className="cp-2">{name} has not answered yet. You can still sign it off yourself.</p>
      )}
      {photos.length > 0 && <Named label={`Photos (${photos.length})`}><Shots files={photos} /></Named>}
      {s.answer?.said === 'done' && !photos.length && s.check.photo && <Note>A photo was asked for, and none has arrived yet. It may still be uploading.</Note>}
      <Area label="Message" optional rows={2} value={reply} set={(v) => setReply(v.slice(0, 1000))} placeholder="Shown to the employee, for example what still needs doing" />
    </Sheet>
  )
}

/** What people say they have done, for the creator to sign off. The days of one that is done every day are together, to go through one by one or all at once. */
export function ToCheck() {
  const all = useCp((s) => s.all)
  const list = useMemo(() => waitingFor(all).map((x) => ({ ...x, p: spanOf(x.b, x.s.check.id, x.from), whole: periodOf(x.b.period, x.from) })), [all])
  const groups = useMemo(() => {
    const by = new Map<string, typeof list>()
    for (const x of list) {
      const key = isDaily(x.s.check) ? [x.b.id, x.s.check.id, x.b.who === 'team' ? '' : x.who, x.whole.from].join() : x.s.answer!.id
      by.set(key, [...(by.get(key) ?? []), x])
    }
    return [...by].map(([key, xs]) => ({ key, xs: xs.sort((x, y) => (x.from < y.from ? -1 : 1)) }))
  }, [list])
  const [shown, more] = useSome(groups, 8)
  if (!list.length) return null
  return (
    <Card className="none" title="Measures to sign off" more={<span className="cp-row"><span className="cp-count">{list.length}</span>{list.length > 1 && <Btn small onClick={() => tickAll(list)}><CheckCheck size={16} />Sign off all</Btn>}</span>}>
      <div className="cp-list">
        {shown.map(({ key, xs }) => {
          const { b, s, who, p, whole } = xs[0]
          const days = isDaily(s.check)
          const when = !days ? p.name : xs.length === 1 ? p.name : `${xs.length} days, ${brief(xs[0].from)} to ${brief(xs.at(-1)!.from)}`
          return (
            <div key={key} className="cp-item press">
              <Face who={who} />
              <button type="button" className="cp-grow cp-stretch" onClick={() => open(xs.length > 1 ? <DaysSheet bonus={b.id} check={s.check.id} who={who} from={whole.from} /> : <MeasureSheet bonus={b.id} check={s.check.id} who={who} p={p} />)}>
                <span className="cp-b">{s.check.name}</span>
                <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[firstName(all.staff[who]), when, b.name, xs.length === 1 && s.answer!.note].filter(Boolean).join(' · ')}</span>
              </button>
              <Photos of={xs.map((x) => x.s.answer!.id)} />
              <Btn small as="lead" onClick={() => tickAll(xs)}>Sign off{xs.length > 1 && ` ${xs.length}`}</Btn>
            </div>
          )
        })}
        {more}
      </div>
    </Card>
  )
}
const Photos = ({ of }: { of: ID[] }) => {
  const n = useRows('files').filter((f) => !!f.for_id && of.includes(f.for_id)).length
  return n ? <span className="cp-row tight cp-2 cp-sm" title={`${n} ${n === 1 ? 'photo' : 'photos'}`}><Camera size={15} />{n}</span> : null
}

/** On the dashboard: the ones that are due every day, to answer with one press, and any day of the last week that was missed. */
export function DailyMeasures() {
  const me = useMe()
  const all = useCp((s) => s.all)
  const [earlier, setEarlier] = useState(false)
  const day = today()
  const due = useMemo(() => dueNow(all, listOf(all, 'bonuses').filter((b) => b.active && isFor(b, me)), me.id, addDays(day, -7), day), [all, me, day])
  if (!due.length) return null
  const now = due.filter((x) => x.s.day === day)
  // one that has been sent back is not left for them to find
  const back = due.filter((x) => x.s.day !== day && x.s.state === 'back')
  const missed = due.filter((x) => x.s.day !== day && x.s.state === 'open')
  const left = now.filter((x) => x.s.state === 'open' || x.s.state === 'back').length
  return (
    <Card className="none" title={me.boss ? 'Your daily measures' : 'Daily measures'} more={now.length > 0 && <span className="cp-2 cp-sm">{left ? `${left} to do today` : 'All done for today'}</span>}>
      <div className="cp-list">
        {[...now, ...back].map((x) => <DueRow key={x.b.id + x.s.check.id + x.s.day} x={x} />)}
        {missed.length > 0 && (earlier || !(now.length + back.length) ? missed.map((x) => <DueRow key={x.b.id + x.s.check.id + x.s.day} x={x} />) : <button type="button" className="cp-item" onClick={() => setEarlier(true)}><span className="cp-grow cp-2">{missed.length === 1 ? 'One from an earlier day is' : `${missed.length} from earlier days are`} not answered</span><ChevronRight size={16} /></button>)}
      </div>
    </Card>
  )
}
function DueRow({ x: { b, s } }: { x: Due }) {
  const me = useMe()
  const latest = useLatest()
  const p = onDay(s.day)
  const see = (done?: boolean) => open(<MeasureSheet bonus={b.id} check={s.check.id} who={me.id} p={p} done={done} />)
  const done = () => {
    // with a photo to add, or something to put right, there is more to it than one press
    if (s.check.photo || s.answer || s.state === 'back') return see(true)
    if (me.boss) return turnTick(b, s, me.id, p)
    const id = add('answers', { id: markOf('answer', b.id, s.check.id, me.id, p.from), bonus_id: b.id, check_id: s.check.id, staff_id: me.id, from_on: p.from, said: 'done', note: '' })
    say('Sent to your manager to check and sign off', latest ? { name: 'Undo', act: () => del('answers', id) } : undefined)
  }
  const open_ = s.state === 'open' || s.state === 'back'
  return (
    <div className={`cp-item press cp-is-${s.state}`}>
      <span className="cp-mark-i">{ICON[s.state]}</span>
      <button type="button" className="cp-grow cp-stretch" onClick={() => see()}>
        <span className="cp-b">{s.check.name}</span>
        <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[s.day !== today() && p.name, s.state === 'back' ? s.tick?.reply || 'Returned by your manager' : b.name, open_ && s.check.photo && 'photo required'].filter(Boolean).join(' · ')}</span>
      </button>
      {open_ ? <Btn small as="lead" onClick={done}>Complete</Btn> : <Pill look={STANDING[s.state].look}>{me.boss && s.state === 'met' ? 'Completed' : STANDING[s.state].name}</Pill>}
    </div>
  )
}
