// Measures: the things that a bonus can be made up of. The creator makes them, puts as many as they like in a
// bonus, and ticks each one off. Whoever is doing them says whether it is done, with photos to show for it, and
// can do no more than that: the database lets nobody but the creator write a tick.

import { Camera, CircleCheck, CircleDashed, CircleX, Clock3, Gauge, ListChecks, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { add, del, listOf, set, settingsNow, useChoices, useCp, useMe, useRows } from '../data/store'
import { newId } from '../data/rules'
import { METRICS, type Period, periodOf } from '../model/bonus'
import { keepMeasures, markOf, putRight, type Stand, STANDING, stands, waitingFor } from '../model/checks'
import { choicesOf } from '../model/choices'
import { pounds } from '../model/money'
import type { Bonus, Check, ID, Metric } from '../model/types'
import { brief, dayOf, full, timeOf } from '../model/when'
import { AddPhotos, Shots } from '../ui/photos'
import { Area, Btn, Card, Choose, cls, Empty, Face, firstName, Named, Note, Pill, Pounds, Seg, Sheet, Text, Toggle, useSome } from '../ui/kit'
import { close, open, say } from '../ui/nav'

type Bare = Omit<Check, 'pence'>
const COUNTED = (Object.keys(METRICS) as Metric[]).filter((k): k is NonNullable<Check['metric']> => k !== 'count')
/** What there is to reach, where it is counted: "16 jobs completed". */
export const levelOf = (c: Pick<Check, 'metric' | 'at'>, at = Number(c.at ?? 1)): string => {
  if (!c.metric) return ''
  const m = METRICS[c.metric]
  return m.money ? `£${at.toLocaleString('en-GB')} ${m.goal}` : m.percent ? `${at}% ${m.goal}` : `${at.toLocaleString('en-GB')} ${at === 1 ? m.goal.replace(m.many, m.one) : m.goal}`
}
const howOf = (c: Bare) => (c.metric ? `Counted automatically: ${levelOf(c)}` : c.photo ? 'Signed off by you, with a photo required' : 'Signed off by you')

/** Keep a measure for next time, and put it right wherever it is used. */
export function saveMeasures(now: Bare[], but?: ID): void {
  const s = settingsNow()
  if (!s) return
  set('settings', s.id, { data: { ...s.data, measures: keepMeasures(choicesOf(s).measures, now) } })
  for (const b of listOf(useCp.getState().all, 'bonuses')) {
    if (b.id === but || !b.checks.some((c) => now.some((n) => n.id === c.id))) continue
    const checks = putRight(b.checks, now)
    if (JSON.stringify(checks) !== JSON.stringify(b.checks)) set('bonuses', b.id, { checks })
  }
}

// ── making one ──

export function MeasureForm({ was, done, drop }: { was?: Bare; done: (m: Bare) => void; drop?: { name: string; act: () => void } }) {
  const [m, setM] = useState<Bare>(was ?? { id: newId(), name: '', about: '', photo: false })
  const [at, setAt] = useState(String(was?.at ?? ''))
  const put = (x: Partial<Bare>) => setM((y) => ({ ...y, ...x }))
  const auto = !!m.metric
  const n = Number(at)
  const good = auto ? at !== '' && n > 0 && (!METRICS[m.metric!].percent || n <= 100) : !!m.name.trim()
  const shown = auto ? levelOf({ metric: m.metric }, n || 0) : ''
  const name = m.name.trim() || (shown ? shown[0].toUpperCase() + shown.slice(1) : '')
  const save = () => {
    done({ id: m.id, name: name.slice(0, 120), about: auto ? '' : m.about.trim().slice(0, 1500), photo: !auto && m.photo, ...(auto ? { metric: m.metric, at: n } : {}) })
    close()
  }
  return (
    <Sheet mid title={was ? 'Edit measure' : 'New measure'} foot={<Btn as="lead" big disabled={!good} onClick={save}>{was ? 'Save measure' : 'Create measure'}</Btn>}>
      <Named label="How it is checked">
        <Seg full label="How it is checked" value={auto ? 'auto' : 'me'} set={(v) => (put({ metric: v === 'auto' ? 'jobs' : undefined }), setAt(v === 'auto' ? at || '12' : at))} options={[['me', 'Signed off by you'], ['auto', 'Counted automatically']]} />
        <p className="cp-hint">{auto ? 'Certiphase counts it from jobs, timesheets and certificates, and it is met once the level is reached.' : 'The employee says whether it is completed and can add photos. It only counts once you have signed it off.'}</p>
      </Named>
      {auto ? (
        <>
          <Choose label="What is counted" value={m.metric!} set={(metric) => put({ metric })} options={COUNTED.map((k) => [k, METRICS[k].name])} hint={METRICS[m.metric!].about} />
          <Text label={METRICS[m.metric!].money ? 'Level to reach (£)' : METRICS[m.metric!].percent ? 'Level to reach (%)' : `Number of ${METRICS[m.metric!].many} to reach`} inputMode="decimal" value={at} set={(v) => /^\d*\.?\d*$/.test(v) && setAt(v)} />
          <Text label="Name" optional value={m.name} set={(x) => put({ name: x.slice(0, 120) })} placeholder={name} />
        </>
      ) : (
        <>
          <Text label="Measure" value={m.name} set={(x) => put({ name: x.slice(0, 120) })} placeholder="For example, van stock checked and tidy" autoFocus={!was} />
          <Area label="Instructions for employees" optional rows={3} value={m.about} set={(about) => put({ about })} placeholder="What needs to be done, and what you will look for" />
          <Toggle on={m.photo} set={(photo) => put({ photo })} hint="The employee cannot mark it as completed without at least one photo.">Photo required</Toggle>
        </>
      )}
      {drop && <Btn as="bad" onClick={() => (drop.act(), close())}><Trash2 size={16} />{drop.name}</Btn>}
    </Sheet>
  )
}

/** The measures of a bonus, as it is being made. */
export function CheckList({ checks, set: to, each }: { checks: Check[]; set: (c: Check[]) => void; /** Each has an amount of its own. */ each: boolean }) {
  const kept = useChoices().measures.filter((m) => !checks.some((c) => c.id === m.id))
  const put = (m: Bare) => to(checks.some((c) => c.id === m.id) ? checks.map((c) => (c.id === m.id ? { ...m, pence: c.pence } : c)) : [...checks, { ...m, pence: 0 }])
  return (
    <div className="cp-col" style={{ gap: 10 }}>
      {checks.length > 0 && (
        <ul className="cp-measures edit">
          {checks.map((c) => (
            <li key={c.id}>
              <span className="cp-grow">
                <span className="cp-b">{c.name}</span>
                <span className="cp-2 cp-sm">{howOf(c)}</span>
              </span>
              {each && <span style={{ flex: '0 0 116px' }}><Pounds label={`Amount for ${c.name}`} value={c.pence || null} set={(v) => to(checks.map((x) => (x.id === c.id ? { ...x, pence: v ?? 0 } : x)))} /></span>}
              <Btn small as="plain" icon={`Edit ${c.name}`} onClick={() => open(<MeasureForm was={c} done={put} />)}><Pencil size={16} /></Btn>
              <Btn small as="plain" icon={`Remove ${c.name}`} onClick={() => to(checks.filter((x) => x.id !== c.id))}><Trash2 size={16} /></Btn>
            </li>
          ))}
        </ul>
      )}
      <div className="cp-btns">
        <Btn onClick={() => open(<MeasureForm done={put} />)}><Plus size={16} />{checks.length ? 'Add another measure' : 'Create a measure'}</Btn>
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
    const s = settingsNow()
    if (s) set('settings', s.id, { data: { ...s.data, measures: choicesOf(s).measures.filter((x) => x.id !== m.id) } })
    say('Measure removed from the list', { name: 'Undo', act: () => saveMeasures([m]) })
  }
  const create = () => open(<MeasureForm done={(m) => (saveMeasures([m]), say('Measure created'))} />)
  return (
    <Card className="none" title="Your measures" more={<Btn small onClick={create}><Plus size={16} />New measure</Btn>}>
      {kept.length ? (
        <div className="cp-list">
          {kept.map((m) => {
            const on = bonuses.filter((b) => b.checks.some((c) => c.id === m.id))
            return (
              <button key={m.id} type="button" className="cp-item" onClick={() => open(<MeasureForm was={m} done={(x) => (saveMeasures([x]), say('Measure updated'))} drop={on.length ? undefined : { name: 'Remove from list', act: () => remove(m) }} />)}>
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
const wordsFor = (s: Stand, boss: boolean): string => {
  const c = s.check
  if (c.metric) {
    if (s.tooFew) return 'Not enough completed jobs to count yet'
    const now = levelOf(c, Math.round(Number(s.value) * 10) / 10)
    return s.state === 'met' ? `Reached: ${now}` : `${now} so far, ${levelOf(c)} needed`
  }
  if (s.state === 'met') return s.tick ? `Signed off ${brief(dayOf(s.tick.ticked_at))}` : 'Signed off'
  if (s.state === 'back') return s.tick?.reply || (boss ? 'Returned to the employee' : 'Your manager has asked you to look at this again')
  if (s.state === 'said') return s.answer?.note || (boss ? 'Marked as completed' : 'Your manager will check it and sign it off')
  if (s.state === 'not') return s.answer?.note || 'Marked as not completed'
  return c.about || (boss ? 'No answer yet' : c.photo ? 'Mark as completed, with a photo' : 'Mark as completed when done')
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

/** The measures of a bonus, for one person or for the team. The creator has a box to tick beside each. */
export function Marks({ b, who, p, all }: { b: Bonus; who: ID; p: Period; all: Stand[] }) {
  const me = useMe()
  return (
    <ul className="cp-measures">
      {all.map((s) => {
        const c = s.check
        const look = STANDING[s.state]
        const met = s.state === 'met'
        return (
          <li key={c.id} className={s.state}>
            {me.boss && !c.metric ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={met}
                aria-label={`Sign off ${c.name}`}
                title={met ? 'Remove sign-off' : 'Sign off'}
                className="cp-mark"
                onClick={() => {
                  tick(b, c.id, who, p, s, met ? null : true)
                  say(met ? 'Sign-off removed' : 'Measure signed off', { name: 'Undo', act: () => (met ? add('ticks', s.tick!) : del('ticks', s.tick?.id ?? markOf('tick', b.id, c.id, s.answer?.staff_id ?? who, p.from))) })
                }}
              >
                <CircleCheck size={15} strokeWidth={2.6} />
              </button>
            ) : (
              <span className="cp-mark-i" title={c.metric ? 'Counted automatically' : look.name}>{c.metric && !met ? <Gauge size={18} /> : ICON[s.state]}</span>
            )}
            <button type="button" className="cp-grow" disabled={!!c.metric} onClick={() => open(<MeasureSheet bonus={b.id} check={c.id} who={who} p={p} />)}>
              <span className="cp-b">{c.name}{c.pence > 0 && <span className="cp-2 cp-sm"> {pounds(c.pence)}</span>}</span>
              <span className="cp-2 cp-sm">{wordsFor(s, me.boss)}</span>
            </button>
            {!c.metric && (s.state !== 'open' || !me.boss) && <Pill look={look.look}>{s.state === 'open' ? 'To do' : look.name}</Pill>}
            {c.metric && met && <Pill look="good">Reached</Pill>}
          </li>
        )
      })}
    </ul>
  )
}

/** One measure: what was said about it, the photos, and what is to be done next. */
export function MeasureSheet({ bonus, check, who, p }: { bonus: ID; check: ID; who: ID; p: Period }) {
  const me = useMe()
  const all = useCp((x) => x.all)
  const b = all.bonuses[bonus]
  const s = b && stands(b, who, p.from, [], listOf(all, 'answers'), listOf(all, 'ticks')).find((x) => x.check.id === check)
  if (!b || !s) return <Sheet mid title="Measure"><p className="cp-2">This measure is no longer part of the bonus scheme.</p></Sheet>
  return me.boss ? <Judge b={b} s={s} who={who} p={p} /> : <Say b={b} s={s} p={p} />
}
const Top = ({ b, s, p }: { b: Bonus; s: Stand; p: Period }) => (
  <div>
    <p className="cp-2 cp-sm">{b.name}, {p.name}{s.check.pence > 0 && `, ${pounds(s.check.pence)}`}</p>
    {s.check.about && <p style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{s.check.about}</p>}
  </div>
)
const usePhotos = (id: ID | undefined) => useRows('files').filter((f) => !!id && f.for_id === id).sort((x, y) => (x.created_at < y.created_at ? -1 : 1))

/** For whoever is doing it. */
function Say({ b, s, p }: { b: Bonus; s: Stand; p: Period }) {
  const me = useMe()
  // in a bonus that the whole team shares, somebody else may have done it
  const mine = s.answer?.staff_id === me.id ? s.answer : undefined
  const id = mine?.id ?? markOf('answer', b.id, s.check.id, me.id, p.from)
  const [said, setSaid] = useState<'done' | 'not' | undefined>(s.state === 'back' ? undefined : mine?.said)
  const [note, setNote] = useState(mine?.note ?? '')
  const photos = usePhotos(id)
  const locked = s.state === 'met'
  /** What was said about it not being done is no help once it is. */
  const answer = (k: 'done' | 'not') => {
    setSaid(k)
    if (mine && note === (k === mine.said ? '' : mine.note)) setNote(k === mine.said ? mine.note : '')
  }
  const early = p.from > new Date().toISOString().slice(0, 10)
  const send = () => {
    if (mine) set('answers', id, { said, note: note.trim() })
    else add('answers', { id, bonus_id: b.id, check_id: s.check.id, staff_id: me.id, from_on: p.from, said, note: note.trim() })
    close()
    say(said === 'done' ? 'Sent to your manager to check and sign off' : 'Your manager has been told that this is not completed')
  }
  const short = said === 'done' && s.check.photo && !photos.length
  return (
    <Sheet mid title={s.check.name} foot={locked ? <Btn as="lead" big onClick={close}>Done</Btn> : <Btn as="lead" big disabled={!said || short || early} onClick={send}>{mine ? 'Update' : 'Send to manager'}</Btn>}>
      <Top b={b} s={s} p={p} />
      {s.state === 'back' && <Note><b className="cp-b">Returned by your manager</b>{s.tick?.reply && <div>{s.tick.reply}</div>}</Note>}
      {locked && <Note as="good"><b className="cp-b">Signed off {s.tick && full(dayOf(s.tick.ticked_at))}</b>{s.tick?.reply && <div>{s.tick.reply}</div>}</Note>}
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
          <Area label={said === 'not' ? 'Reason' : 'Notes'} optional rows={3} value={note} set={(v) => setNote(v.slice(0, 2000))} placeholder={said === 'not' ? 'What stopped it from being completed?' : 'Anything your manager should know'} />
          <p className="cp-hint">Only your manager can sign this off. You can change your answer until they do.</p>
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
    say(passed ? 'Measure signed off' : passed === false ? `Returned to ${name}` : 'Sign-off removed')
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
      {s.answer && !photos.length && s.check.photo && <Note>A photo was asked for, and none has arrived yet. It may still be uploading.</Note>}
      <Area label="Message" optional rows={2} value={reply} set={(v) => setReply(v.slice(0, 1000))} placeholder="Shown to the employee, for example what still needs doing" />
    </Sheet>
  )
}

/** What people say they have done, for the creator to sign off. */
export function ToCheck() {
  const all = useCp((s) => s.all)
  const list = useMemo(() => waitingFor(all).map((x) => ({ ...x, p: periodOf(x.b.period, x.from) })), [all])
  const [shown, more] = useSome(list, 8)
  if (!list.length) return null
  return (
    <Card className="none" title="Measures to sign off" more={<span className="cp-count">{list.length}</span>}>
      <div className="cp-list">
        {shown.map(({ b, s, who, p }) => (
          <div key={s.answer!.id} className="cp-item press">
            <Face who={who} />
            <button type="button" className="cp-grow cp-stretch" onClick={() => open(<MeasureSheet bonus={b.id} check={s.check.id} who={who} p={p} />)}>
              <span className="cp-b">{s.check.name}</span>
              <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[firstName(all.staff[who]), b.name, p.name, s.answer!.note].filter(Boolean).join(' · ')}</span>
            </button>
            <Photos of={s.answer!.id} />
            <Btn small as="lead" onClick={() => (tick(b, s.check.id, who, p, s, true), say('Measure signed off', { name: 'Undo', act: () => del('ticks', s.tick?.id ?? markOf('tick', b.id, s.check.id, who, p.from)) }))}>Sign off</Btn>
          </div>
        ))}
        {more}
      </div>
    </Card>
  )
}
const Photos = ({ of }: { of: ID }) => {
  const n = usePhotos(of).length
  return n ? <span className="cp-row tight cp-2 cp-sm" title={`${n} ${n === 1 ? 'photo' : 'photos'}`}><Camera size={15} />{n}</span> : null
}
