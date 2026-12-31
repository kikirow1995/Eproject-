// Tasks: what the creator asks people to do, once or again and again. Whoever is asked says whether it is done,
// with photos to show for it, and only the creator can sign it off or send it back. The creator can ask things of
// themselves too: those are over with once they say so, and nobody else sees them.

import { CalendarClock, Camera, ChevronRight, CircleAlert, CircleCheck, CircleDashed, CircleX, Clock3, ListTodo, Pencil, Plus, Repeat, RotateCcw, Send, Trash2 } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { add, change, del, set, useCp, useLatest, useMe, useNewest, useRows, useTeam } from '../data/store'
import { paidBy } from '../model/bonus'
import { onlyChanged } from '../model/jobs'
import { pounds } from '../model/money'
import { dueWords, EVERY, howOften, isOver, isPressing, nextDue, pastOf, peopleFor, tasksOf, toSignOff, TURN, type Turn, turnId, turnOn, turnsBetween, turnsNow } from '../model/todos'
import type { All, Bonus, Every, ID, PaidBy, Todo } from '../model/types'
import { addDays, addMonths, brief, dayOf, DAYS, full, long, saying, timeOf, today, weekday } from '../model/when'
import { Area, Btn, Card, Choose, Chip, cls, Empty, Face, firstName, Head, Item, Name, Named, Note, oneOf, Pill, Pounds, Seg, Sheet, sure, Text, Toggle, useSome, Who, WorkDays } from '../ui/kit'
import { dropLater, useDropped } from '../ui/dropped'
import { close, go, open, say, turn, useNav } from '../ui/nav'
import { AddPhotos, Shots } from '../ui/photos'
import { HowPaid } from './HowPaid'

const ICON: Record<Turn['state'], ReactNode> = {
  todo: <CircleDashed size={18} />, late: <CircleAlert size={18} />, missed: <CircleX size={18} />, said: <Clock3 size={18} />, not: <CircleX size={18} />, back: <RotateCcw size={18} />, met: <CircleCheck size={18} />,
}
const LOOK: Record<Turn['state'], string | undefined> = { todo: undefined, late: 'var(--bad)', missed: 'var(--bad)', said: undefined, not: 'var(--warn)', back: 'var(--bad)', met: 'var(--good)' }
const usePhotos = (id: ID | undefined) => useRows('files').filter((f) => !!id && f.for_id === id).sort((x, y) => (x.created_at < y.created_at ? -1 : 1))
/** What it is worth, in a few words: nothing, a bonus that waits for it, or an amount of its own. */
const worthOf = (all: Pick<All, 'bonuses'>, t: Todo): string => (t.pence > 0 ? `Pays ${pounds(t.pence)}` : t.bonus_id && all.bonuses[t.bonus_id] ? `Required for bonus: ${all.bonuses[t.bonus_id].name}` : '')
/** Nobody signs off what the creator does. */
const State = ({ of: t }: { of: Turn }) => {
  const own = useCp((s) => s.all.staff[t.who]?.boss)
  return <Pill look={TURN[t.state].look}>{own && t.state === 'met' ? 'Completed' : TURN[t.state].name}</Pill>
}
const called = (all: Pick<All, 'staff'>, who: ID, me: ID): string => (who === me ? 'You' : firstName(all.staff[who]))

/** Shown until the account system has been brought up to date for something. */
export const Later = ({ what, title }: { what: string; title: string }) => {
  const me = useMe()
  return <Card><Empty icon={<ListTodo />} title={me.boss ? 'Account update required' : `${title} not available yet`}>{me.boss ? `${what} one update to your account system. In GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and select “Run workflow”. Existing data is not changed.` : 'This will appear once your manager has updated the app.'}</Empty></Card>
}

export function TasksPage() {
  const me = useMe()
  const ready = useNewest()
  if (!ready) return <div className="cp-page"><Head title="Tasks" /><Later what="Tasks need" title="Tasks are" /></div>
  return me.boss ? <Manage /> : <Mine />
}

/** One task on one day it is due, in a list. */
function TurnRow({ t, who, more }: { t: Turn; /** Say who it is for, or that alone, where the task itself is named above. */ who?: boolean | 'alone'; more?: ReactNode }) {
  const all = useCp((s) => s.all)
  const photos = usePhotos(t.done?.id).length
  const me = useMe()
  const words = t.state === 'back' ? t.pass?.reply || 'Returned by your manager' : t.state !== 'met' ? '' : t.pass ? `Signed off ${brief(dayOf(t.pass.ticked_at))}` : t.done ? `Completed ${brief(dayOf(t.done.said_at))}` : ''
  return (
    <div className="cp-item press">
      {who ? <Face who={t.who} /> : <span className="cp-turn" style={{ color: LOOK[t.state] }}>{ICON[t.state]}</span>}
      <button type="button" className="cp-grow cp-stretch" onClick={() => open(<TurnSheet todo={t.todo.id} who={t.who} due={t.due} />)}>
        <span className="cp-b">{who === 'alone' ? <Name who={t.who} me={false} /> : t.todo.title}</span>
        <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[who === true && called(all, t.who, me.id), words || dueWords(t), who !== 'alone' && t.todo.every !== 'once' && !words && howOften(t.todo), !all.staff[t.who]?.boss && worthOf(all, t.todo)].filter(Boolean).join(' · ')}</span>
        {t.who === me.id && t.todo.photo && (t.state === 'todo' || t.state === 'late') && <span className="cp-2 cp-sm cp-row tight"><Camera size={14} />Photo required</span>}
      </button>
      {photos > 0 && <span className="cp-row tight cp-2 cp-sm" title={`${photos} ${photos === 1 ? 'photo' : 'photos'}`}><Camera size={15} />{photos}</span>}
      {more || <State of={t} />}
    </div>
  )
}

// ── for whoever is doing them ──

const MINE = ['todo', 'sent', 'past'] as const
function Mine() {
  const me = useMe()
  const all = useCp((s) => s.all)
  const at = useNav((s) => s.at)
  const tab = oneOf(at.tab, MINE)
  const day = today()
  const now = useMemo(() => tasksOf(all, me.id, day), [all, me.id, day])
  const sent = now.filter((t) => t.state === 'said')
  const open_ = now.filter((t) => t.state !== 'said')
  const past = useMemo(() => (tab === 'past' ? pastOf(all, me.id, addMonths(day, -12), day) : []), [all, me.id, day, tab])
  const [shown, more] = useSome(past, 30)
  const parts: [string, Turn[]][] = [['Overdue or returned', open_.filter((t) => isPressing(t, day) && (t.state !== 'todo') && !(t.state === 'not' && t.due === day))], ['Due today', open_.filter((t) => t.due === day && (t.state === 'todo' || t.state === 'not'))], ['Coming up', open_.filter((t) => !isPressing(t, day))]]
  return (
    <div className="cp-page cp-narrow">
      <Head title="Tasks" under="Tasks set by your manager. Each one is complete when your manager has signed it off." />
      <Seg full label="Tasks shown" value={tab} set={(t) => turn({ tab: t })} options={[['todo', <>To do{open_.length > 0 && <span className="cp-count">{open_.length}</span>}</>], ['sent', <>Awaiting sign-off{sent.length > 0 && <span className="cp-count">{sent.length}</span>}</>], ['past', 'History']]} />
      {tab === 'todo' && (open_.length ? parts.filter(([, some]) => some.length).map(([name, some]) => <Card key={name} className="none" title={name}><div className="cp-list">{some.map((t) => <TurnRow key={t.todo.id + t.due} t={t} />)}</div></Card>) : <Card><Empty icon={<CircleCheck />} title="No tasks to do">You will be notified when your manager sends you a task.</Empty></Card>)}
      {tab === 'sent' && <Card className="none">{sent.length ? <div className="cp-list">{sent.map((t) => <TurnRow key={t.todo.id + t.due} t={t} />)}</div> : <Empty icon={<Clock3 />} title="Nothing awaiting sign-off">Tasks that you have marked as completed are listed here until your manager signs them off.</Empty>}</Card>}
      {tab === 'past' && <Card className="none">{past.length ? <><div className="cp-list">{shown.map((t) => <TurnRow key={t.todo.id + t.due} t={t} />)}</div>{more}</> : <Empty icon={<ListTodo />} title="No completed tasks">Tasks from the last 12 months are listed here once they have been signed off.</Empty>}</Card>}
    </div>
  )
}
/** The same, in short, for the dashboard. The creator's own can be ticked off where they stand, unless there has to be a photo. */
export function MyTasks({ always }: { /** Shown with nothing in it as well, and somewhere to add to it. */ always?: boolean }) {
  const me = useMe()
  const all = useCp((s) => s.all)
  const ready = useNewest()
  const gone = useDropped()
  const day = today()
  const list = useMemo(() => tasksOf(all, me.id, day).filter((t) => t.state !== 'said' && !gone.has(t.todo.id)), [all, me.id, gone, day])
  if (!ready || (!list.length && !always)) return null
  const now = list.filter((t) => isPressing(t)).length
  const some = list.slice(0, Math.max(4, Math.min(8, now)))
  const view = <Btn small as="plain" onClick={() => go('tasks', me.boss ? { id: me.id } : {})}>View all<ChevronRight size={15} /></Btn>
  return (
    <Card className="none" title={<>{me.boss ? 'My tasks' : 'Tasks'} {now > 0 && <span className="cp-count">{now}</span>}</>} more={!me.boss ? view : always && <Btn small onClick={() => open(<TodoForm staff={[me.id]} />)}><Plus size={16} />New task</Btn>}>
      {list.length ? <div className="cp-list">{some.map((t) => <TurnRow key={t.todo.id + t.due} t={t} more={me.boss && !t.todo.photo && <Btn small onClick={() => finish(t, t.done?.note)}><CircleCheck size={16} />Complete</Btn>} />)}</div> : <p className="cp-nothing">You have no tasks to do.</p>}
      {me.boss && list.length > some.length && <div className="cp-foot-more">{view}</div>}
    </Card>
  )
}

/** One task, for one day it is due: what was said about it, the photos, and what is to be done next. */
export function TurnSheet({ todo, who, due }: { todo: ID; who: ID; due: string }) {
  const me = useMe()
  const all = useCp((x) => x.all)
  const t = all.todos[todo]
  if (!t) return <Sheet mid title="Task"><p className="cp-2">This task is no longer available.</p></Sheet>
  const x = turnOn(all, t, who, t.every === 'once' ? t.starts_on : due)
  return !me.boss ? <Say t={x} /> : who === me.id ? <Own t={x} /> : <Judge t={x} />
}
const Top = ({ t }: { t: Turn }) => {
  const all = useCp((s) => s.all)
  const { todo } = t
  return (
    <div>
      <p className="cp-2 cp-sm">{[`${t.due < today() ? 'Due' : 'Due by'} ${long(t.due)}`, todo.every !== 'once' && howOften(todo), !all.staff[t.who]?.boss && worthOf(all, todo)].filter(Boolean).join(' · ')}</p>
      {todo.about && <p className="cp-words" style={{ marginTop: 6 }}>{todo.about}</p>}
    </div>
  )
}

/** What there is to show for it. */
function Evidence({ t, id }: { t: Turn; id: ID }) {
  const photos = usePhotos(id)
  const where = { staff_id: t.who }
  const named = { for_id: id, name: t.todo.title.slice(0, 200) }
  return (
    <Named label="Photos" optional={!t.todo.photo}>
      <Shots files={photos}>
        <AddPhotos className="cp-shot-add" where={where} kind="photo" more={named} camera><Camera size={20} />Take photo</AddPhotos>
        <AddPhotos className="cp-shot-add" where={where} kind="photo" more={named} />
      </Shots>
      {t.todo.photo && <p className="cp-hint">{photos.length ? 'At least one photo is needed for this task.' : 'Add at least one photo before you mark this as completed.'}</p>}
    </Named>
  )
}
/** What was said about it, and shown for it, once it is over with. */
const Kept = ({ note, photos }: { note?: string; photos: ReturnType<typeof usePhotos> }) => (
  <>
    {note && <Named label="Notes"><p className="cp-words">{note}</p></Named>}
    {photos.length > 0 && <Named label="Photos"><Shots files={photos} /></Named>}
  </>
)

/** The creator has done one of their own. */
function finish(t: Turn, note = ''): void {
  const id = t.done?.id ?? turnId('done', t.todo, t.who, t.due)
  if (t.done) set('dones', id, { said: 'done', note })
  else add('dones', { id, todo_id: t.todo.id, staff_id: t.who, due_on: t.due, said: 'done', note })
  say('Task completed', { name: 'Undo', act: () => (t.done ? set('dones', id, { said: t.done.said, note: t.done.note }) : del('dones', id)) })
}
/** One of the creator's own. */
function Own({ t }: { t: Turn }) {
  const { todo, done } = t
  const id = done?.id ?? turnId('done', todo, t.who, t.due)
  const [note, setNote] = useState(done?.note ?? '')
  const photos = usePhotos(id)
  const met = t.state === 'met'
  const again = () => {
    if (t.pass) del('passes', t.pass.id)
    if (done) del('dones', id)
    say('Task reopened', { name: 'Undo', act: () => (done && add('dones', done), t.pass && add('passes', t.pass)) })
  }
  return (
    <Sheet
      mid
      title={todo.title}
      more={<Btn small onClick={() => open(<TodoForm was={todo} />)}><Pencil size={16} />Edit</Btn>}
      foot={met ? <><Btn big onClick={again}><RotateCcw size={17} />Reopen</Btn><Btn as="lead" big onClick={close}>Done</Btn></> : <Btn as="lead" big disabled={todo.photo && !photos.length} onClick={() => (finish(t, note.trim()), close())}><CircleCheck size={18} />Mark as completed</Btn>}
    >
      <Top t={t} />
      {met ? (
        <>
          <Note as="good"><b className="cp-b">Completed {full(dayOf(done?.said_at ?? t.pass!.ticked_at))}</b></Note>
          <Kept note={done?.note} photos={photos} />
        </>
      ) : (
        <>
          <Evidence t={t} id={id} />
          <Area label="Notes" optional rows={3} value={note} set={(v) => setNote(v.slice(0, 2000))} />
        </>
      )}
    </Sheet>
  )
}

/** For whoever is doing it. */
function Say({ t }: { t: Turn }) {
  const me = useMe()
  const latest = useLatest()
  const { todo, done, pass } = t
  const id = done?.id ?? turnId('done', todo, me.id, t.due)
  const [said, setSaid] = useState<'done' | 'not' | undefined>(t.state === 'back' ? undefined : done?.said)
  const [note, setNote] = useState(done?.note ?? '')
  const photos = usePhotos(id)
  const locked = t.state === 'met'
  /** What was said about it not being done is no help once it is. */
  const answer = (k: 'done' | 'not') => {
    setSaid(k)
    if (done && note === (k === done.said ? '' : done.note)) setNote(k === done.said ? done.note : '')
  }
  const short = said === 'done' && todo.photo && !photos.length
  const send = () => {
    if (done) set('dones', id, { said, note: note.trim() })
    else add('dones', { id, todo_id: todo.id, staff_id: me.id, due_on: t.due, said, note: note.trim() })
    close()
    // in an account that has not been brought up to date a first answer is there for good, and can only be changed
    say(said === 'done' ? 'Sent to your manager to check and sign off' : 'Your manager has been told that this is not completed', done || latest ? { name: 'Undo', act: () => (done ? set('dones', id, { said: done.said, note: done.note }) : del('dones', id)) } : undefined)
  }
  return (
    <Sheet mid title={todo.title} foot={locked ? <Btn as="lead" big onClick={close}>Done</Btn> : <Btn as="lead" big disabled={!said || short} onClick={send}><Send size={17} />{done ? 'Update' : 'Send to manager'}</Btn>}>
      <Top t={t} />
      {t.state === 'back' && <Note><b className="cp-b">Returned by your manager</b>{pass?.reply && <div>{pass.reply}</div>}</Note>}
      {locked && <Note as="good"><b className="cp-b">Signed off {pass && full(dayOf(pass.ticked_at))}</b>{pass?.reply && <div>{pass.reply}</div>}</Note>}
      {locked ? (
        <Kept note={done?.note} photos={photos} />
      ) : (
        <>
          <Evidence t={t} id={id} />
          <Named label="Is it completed?">
            <div className="cp-two half" role="radiogroup" aria-label="Is it completed?">
              {([['done', 'Completed', <CircleCheck key="i" size={18} />], ['not', 'Not completed', <CircleX key="i" size={18} />]] as const).map(([k, name, icon]) => (
                <button key={k} type="button" role="radio" aria-checked={said === k} className={cls('cp-answer', k)} onClick={() => answer(k)}>{icon}{name}</button>
              ))}
            </div>
          </Named>
          <Area label={said === 'not' ? 'Reason' : 'Notes'} optional rows={3} value={note} set={(v) => setNote(v.slice(0, 2000))} placeholder={said === 'not' ? 'What stopped it from being completed?' : 'Anything your manager should know'} />
          <p className="cp-hint">Only your manager can sign this off. You can change your answer until they do.</p>
        </>
      )}
    </Sheet>
  )
}

// ── for the creator ──

/** Sign one off, send it back, or take back whichever it was. */
export function pass(t: Turn, passed: boolean | null, reply = ''): void {
  const id = t.pass?.id ?? turnId('pass', t.todo, t.who, t.due)
  if (passed === null) return del('passes', id)
  if (t.pass) set('passes', id, { passed, reply })
  else add('passes', { id, todo_id: t.todo.id, staff_id: t.who, due_on: t.done?.due_on ?? t.due, passed, reply })
}
/** As it was before it was signed off just now. */
const undo = (t: Turn) => () => (t.pass ? set('passes', t.pass.id, { passed: t.pass.passed, reply: t.pass.reply }) : pass(t, null))

function Judge({ t }: { t: Turn }) {
  const s = useCp((x) => x.all.staff[t.who])
  const { todo, done } = t
  const photos = usePhotos(done?.id)
  const [reply, setReply] = useState(t.pass?.reply ?? '')
  const name = firstName(s)
  const met = t.state === 'met'
  const give = (passed: boolean | null) => {
    pass(t, passed, reply.trim())
    close()
    say(passed ? (met ? 'Message saved' : 'Task signed off') : passed === false ? `Returned to ${name}` : 'Sign-off removed', { name: 'Undo', act: passed === null ? () => add('passes', t.pass!) : undo(t) })
  }
  return (
    <Sheet
      mid
      title={todo.title}
      foot={
        met ? (
          <><Btn big onClick={() => give(null)}>Remove sign-off</Btn><Btn as="lead" big onClick={() => (reply.trim() !== (t.pass?.reply ?? '') ? give(true) : close())}>Done</Btn></>
        ) : (
          <>{(done || t.pass) && <Btn big onClick={() => give(false)}><RotateCcw size={17} />Return</Btn>}<Btn as="lead" big onClick={() => give(true)}><CircleCheck size={18} />Sign off</Btn></>
        )
      }
    >
      <div className="cp-row far wrap">
        <span className="cp-row"><Face who={t.who} /><b className="cp-b">{s?.name}</b></span>
        <State of={t} />
      </div>
      <Top t={t} />
      {done ? (
        <Named label="Answer">
          <p className="cp-row tight wrap"><b className="cp-b">{done.said === 'done' ? 'Completed' : 'Not completed'}</b><span className="cp-2 cp-sm">{full(dayOf(done.said_at))}, {timeOf(done.said_at)}</span></p>
          {done.note && <p className="cp-words" style={{ marginTop: 4 }}>{done.note}</p>}
        </Named>
      ) : (
        <p className="cp-2">{name} has not answered yet. You can still sign it off yourself.</p>
      )}
      {photos.length > 0 && <Named label={`Photos (${photos.length})`}><Shots files={photos} /></Named>}
      {done?.said === 'done' && !photos.length && todo.photo && <Note>A photo was asked for, and none has arrived yet. It may still be uploading.</Note>}
      {!met && todo.pence > 0 && <p className="cp-hint">Signing this off awards {name} {pounds(todo.pence)}. {paidBy(todo)}.</p>}
      <Area label="Message" optional rows={2} value={reply} set={(v) => setReply(v.slice(0, 1000))} placeholder="Shown to the employee, for example what still needs doing" />
    </Sheet>
  )
}

/** What people say they have done, for the creator to sign off. */
function ToCheck({ list }: { list: Turn[] }) {
  const [shown, more] = useSome(list, 8)
  if (!list.length) return null
  return (
    <Card className="none" title="To sign off" more={<span className="cp-count">{list.length}</span>}>
      <div className="cp-list">
        {shown.map((t) => <TurnRow key={t.done!.id} t={t} who more={<Btn small as="lead" onClick={() => (pass(t, true), say('Task signed off', { name: 'Undo', act: undo(t) }))}>Sign off</Btn>} />)}
        {more}
      </div>
    </Card>
  )
}

const HAS = ['now', 'over'] as const
function Manage() {
  const all = useCp((s) => s.all)
  const at = useNav((s) => s.at)
  const me = useMe()
  const team = useTeam().filter((s) => !s.boss)
  const tab = oneOf(at.tab, HAS)
  const day = today()
  const who = at.id && all.staff[at.id] ? at.id : undefined
  const gone = useDropped()
  const list = useMemo(() => {
    const some = Object.values(all.todos).filter((t) => !gone.has(t.id)).map((t) => ({ t, ...standing(all, t, who, day) }))
    return { now: some.filter((x) => !x.over).sort((a, b) => b.late - a.late || b.said - a.said || ((a.next ?? '9999') < (b.next ?? '9999') ? -1 : 1)), over: some.filter((x) => x.over).sort((a, b) => (a.t.starts_on < b.t.starts_on ? 1 : -1)) }
  }, [all, who, day, gone])
  const waiting = useMemo(() => toSignOff(all, day).filter((t) => (!who || t.who === who) && !gone.has(t.todo.id)), [all, day, who, gone])
  const some = list[tab].filter((x) => !who || peopleFor(all, x.t).some((s) => s.id === who))
  const [shown, more] = useSome(some, 30)
  return (
    <div className="cp-page">
      <Head title="Tasks" under="Set tasks for your employees or yourself, once or on a schedule. Employees send photos as evidence, and you sign off each one.">
        <Btn as="lead" onClick={() => open(<TodoForm staff={who ? [who] : undefined} />)}><Plus size={17} />New task</Btn>
      </Head>
      <ToCheck list={waiting} />
      {(!who || who === me.id) && <MyTasks />}
      {Object.keys(all.todos).length > 0 && (
        <div className="cp-row far wrap">
          <Seg label="Tasks shown" value={tab} set={(t) => turn({ tab: t })} options={[['now', 'Current'], ['over', 'Finished']]} />
          {team.length > 0 && <select className="cp-input mini" style={{ width: 200 }} aria-label="Who it is for" value={who ?? ''} onChange={(e) => turn({ id: e.target.value || undefined })}><option value="">Everyone</option><option value={me.id}>My tasks</option>{team.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
        </div>
      )}
      <Card className="none">
        {some.length ? <div className="cp-list">{shown.map((x) => <TodoRow key={x.t.id} t={x.t} is={x} who={who} />)}{more}</div> : (
          <Empty icon={<ListTodo />} title={tab === 'now' ? 'No current tasks' : 'No finished tasks'} more={tab === 'now' && <Btn as="lead" onClick={() => open(<TodoForm staff={who ? [who] : undefined} />)}>New task</Btn>}>
            {tab === 'now' ? 'Send a one-off task, or one that repeats, such as a weekly van check, to your employees or yourself. You choose whether a photo is required and whether it counts towards a bonus.' : 'One-off tasks that are complete, and repeating tasks that have ended, are listed here.'}
          </Empty>
        )}
      </Card>
    </div>
  )
}
/** How a task stands across everybody it is for, or for one of them. */
function standing(all: All, t: Todo, who?: ID, day = today()) {
  const people = peopleFor(all, t).filter((s) => !who || s.id === who)
  const now = people.flatMap((s) => turnsNow(all, t, s.id, day))
  const met = t.every === 'once' ? people.filter((s) => turnOn(all, t, s.id, t.starts_on, day).state === 'met').length : 0
  return {
    people: people.length,
    met,
    late: now.filter((x) => x.state === 'late' || (x.state === 'not' && x.due < day)).length,
    not: now.filter((x) => x.state === 'not' && x.due >= day).length,
    said: now.filter((x) => x.state === 'said').length,
    next: now.filter((x) => x.due >= day).map((x) => x.due).sort()[0],
    over: t.every === 'once' ? people.length > 0 && met === people.length : isOver(t, day) && !now.length,
  }
}
/** It is for one creator and nobody else. */
const isOwn = (all: Pick<All, 'staff'>, t: Pick<Todo, 'staff'>): boolean => t.staff.length === 1 && !!all.staff[t.staff[0]]?.boss
const whoFor = (all: All, t: Todo, me: ID): string => {
  if (!t.staff.length) return 'All employees'
  const names = t.staff.filter((s) => all.staff[s]).sort((a, b) => Number(b === me) - Number(a === me)).map((s) => called(all, s, me))
  return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ') || 'No current employees'
}
function TodoRow({ t, is, who }: { t: Todo; is: ReturnType<typeof standing>; who?: ID }) {
  const me = useMe()
  const all = useCp((s) => s.all)
  return (
    <Item press={() => open(<TodoSheet id={t.id} />)}>
      {t.every === 'once' ? <CalendarClock size={18} /> : <Repeat size={18} />}
      <span className="cp-spread">
        <span className="cp-grow">
          <span className="cp-b" style={{ display: 'block' }}>{t.title}</span>
          <span className="cp-2 cp-sm">{[!who && whoFor(all, t, me.id), howOften(t), is.over ? '' : is.next ? `due ${saying(is.next)}` : t.every === 'once' ? dueWords({ due: t.starts_on, state: t.starts_on < today() ? 'late' : 'todo' }).toLowerCase() : '', worthOf(all, t)].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="cp-row tight wrap">
          {is.late > 0 && <Pill look="bad">{is.people > 1 ? `${is.late} overdue` : 'Overdue'}</Pill>}
          {is.not > 0 && <Pill look="warn">{is.people > 1 ? `${is.not} not completed` : 'Not completed'}</Pill>}
          {is.said > 0 && <Pill look="info">{is.people > 1 || is.said > 1 ? `${is.said} to sign off` : 'To sign off'}</Pill>}
          {t.every === 'once' && is.met > 0 && <Pill look="good">{is.people > 1 ? `${is.met} of ${is.people} ${t.staff.some((s) => all.staff[s]?.boss) ? 'complete' : 'signed off'}` : isOwn(all, t) ? 'Completed' : 'Signed off'}</Pill>}
          {t.every !== 'once' && is.over && <Pill>Ended</Pill>}
        </span>
      </span>
    </Item>
  )
}

/** One task, for the creator: what was asked for, how everybody stands with it, and how it has gone before. */
export function TodoSheet({ id }: { id: ID }) {
  const me = useMe().id
  const all = useCp((s) => s.all)
  const t = all.todos[id]
  const day = today()
  const past = useMemo(() => (!t || t.every === 'once' ? [] : peopleFor(all, t).flatMap((s) => turnsBetween(all, t, s.id, addMonths(day, -12), addDays(day, 400), day)).filter((x) => x.state === 'met' || x.state === 'missed' || (x.state === 'not' && x.due < day)).sort((a, b) => (a.due < b.due ? 1 : -1))), [all, t, day])
  const [shown, more] = useSome(past, 12)
  if (!t) return <Sheet title="Task"><p className="cp-2">This task has been deleted.</p></Sheet>
  const people = peopleFor(all, t)
  const over = isOver(t, day)
  const own = isOwn(all, t)
  const now = people.map((s) => ({ s, turns: t.every === 'once' ? [turnOn(all, t, s.id, t.starts_on, day)] : turnsNow(all, t, s.id, day) }))
  const met = past.filter((x) => x.state === 'met').length
  const end = () => {
    set('todos', t.id, { ends_on: addDays(day, -1) })
    say('Task ended', { name: 'Undo', act: () => set('todos', t.id, { ends_on: t.ends_on }) })
  }
  const remove = () => sure({ title: `Delete ${t.title}?`, children: `${own ? 'It is removed with its notes and photos.' : 'It is removed for everyone, with every answer, photo and sign-off.'}${t.every === 'once' ? '' : ' To keep the record and stop it repeating, end it instead.'}${own ? '' : ' Amounts already awarded are kept.'}`, yes: 'Delete task', as: 'stop', act: () => (close(), dropLater('todos', [t.id], 'Task deleted')) })
  return (
    <Sheet title={t.title} more={<Btn small onClick={() => open(<TodoForm was={t} />)}><Pencil size={16} />Edit</Btn>}>
      <dl className="cp-dl">
        <dt>For</dt><dd>{t.staff.length ? people.map((s) => (s.id === me ? 'You' : s.name)).join(', ') || 'No current employees' : 'All employees'}</dd>
        <dt>How often</dt><dd>{howOften(t)}</dd>
        <dt>{t.every === 'once' ? 'Due' : 'First due'}</dt><dd>{long(t.starts_on)}</dd>
        {t.every !== 'once' && t.ends_on && <><dt>{over ? 'Ended' : 'Ends'}</dt><dd>{full(t.ends_on)}</dd></>}
        <dt>Photo</dt><dd>{t.photo ? 'Required' : 'Optional'}</dd>
        {!own && <><dt>Bonus</dt><dd>{t.pence > 0 ? `Pays ${pounds(t.pence)} each time it is signed off. ${paidBy(t)}` : t.bonus_id && all.bonuses[t.bonus_id] ? `Required for bonus: ${all.bonuses[t.bonus_id].name}` : 'Not part of a bonus'}</dd></>}
      </dl>
      {t.about && <Named label="Instructions"><p className="cp-words">{t.about}</p></Named>}
      <Named label="Progress">
        <div className="cp-card none">
          <div className="cp-list">
            {now.flatMap(({ s, turns }) =>
              turns.length ? turns.map((x) => (
                <div key={s.id + x.due} className="cp-item press">
                  <Face who={s.id} />
                  <button type="button" className="cp-grow cp-stretch" onClick={() => open(<TurnSheet todo={t.id} who={s.id} due={x.due} />)}>
                    <span className="cp-b">{s.name}</span>
                    <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[dueWords(x, day), x.done?.note].filter(Boolean).join(' · ')}</span>
                  </button>
                  <State of={x} />
                </div>
              )) : [<div key={s.id} className="cp-item"><Face who={s.id} /><span className="cp-grow"><span className="cp-b">{s.name}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{over ? 'Ended' : 'Nothing due yet'}</span></span></div>],
            )}
            {!now.length && <Empty title="No current employees" />}
          </div>
        </div>
      </Named>
      {past.length > 0 && (
        <Named label={`History: ${met} of ${past.length} ${own ? 'completed' : 'signed off'} in the last 12 months`}>
          <div className="cp-card none"><div className="cp-list">{shown.map((x) => <TurnRow key={x.who + x.due} t={x} who="alone" />)}</div>{more}</div>
        </Named>
      )}
      <div className="cp-btns">
        {t.every !== 'once' && !over && <Btn onClick={end}><CircleX size={16} />End task</Btn>}
        <Btn as="bad" onClick={remove}><Trash2 size={16} />Delete task</Btn>
      </div>
    </Sheet>
  )
}

type Draft = Pick<Todo, 'title' | 'about' | 'staff' | 'every' | 'days' | 'starts_on' | 'ends_on' | 'photo' | 'bonus_id' | 'pence' | 'paid_by' | 'paid_how'>
/** Make one, or change it. */
export function TodoForm({ was, staff }: { was?: Todo; staff?: ID[] }) {
  const me = useMe()
  const all = useCp((s) => s.all)
  const team = useTeam()
  const bonuses = useRows('bonuses').filter((b) => b.active || b.id === was?.bonus_id)
  const day = today()
  // one that has come round before is put forward to the next time, as what is past stays as it was
  const next = was && (was.starts_on < day ? nextDue(all, was, day) : was.starts_on)
  const [x, setX] = useState<Draft>({ title: was?.title ?? '', about: was?.about ?? '', staff: was?.staff ?? staff ?? [], every: was?.every ?? 'once', days: was?.days ?? [], starts_on: next ?? day, ends_on: was?.ends_on ?? null, photo: was?.photo ?? true, bonus_id: was?.bonus_id ?? null, pence: was?.pence ?? 0, paid_by: was?.paid_by ?? 'wages', paid_how: was?.paid_how ?? '' })
  const [whose, setWhose] = useState<'all' | 'some' | 'me'>(() => {
    const s = was?.staff ?? staff ?? []
    return s.length ? (s.join() === me.id ? 'me' : 'some') : was || team.some((p) => !p.boss) ? 'all' : 'me'
  })
  const [some, mine] = [whose === 'some', whose === 'me']
  // there is nobody for the creator to prove it to, so a photo is only asked for if they say so
  const [shot, setShot] = useState(!!was)
  const photo = shot ? x.photo : !mine
  const [worth, setPays] = useState<'no' | 'need' | 'own'>(x.bonus_id ? 'need' : x.pence > 0 ? 'own' : 'no')
  const pays = mine ? 'no' : worth
  const put = (y: Partial<Draft>) => setX((z) => ({ ...z, ...y }))
  const pick = (v: typeof whose) => {
    setWhose(v)
    if (v === 'some' && x.staff.join() === me.id) put({ staff: [] })
  }
  const picked = bonuses.find((b) => b.id === x.bonus_id)
  const again = x.every !== 'once'
  const ready = !!x.title.trim() && (!some || x.staff.length > 0) && !!x.starts_on && (x.every !== 'days' || x.days.length > 0) && !(again && x.ends_on && x.ends_on < x.starts_on) && (pays !== 'need' || !!picked) && (pays !== 'own' || (x.pence > 0 && (x.paid_by !== 'other' || !!x.paid_how.trim())))
  const save = () => {
    const own = pays === 'own'
    // left as it was, it goes on from where it began
    const same = was && was.every === x.every && x.starts_on === next && JSON.stringify(was.days) === JSON.stringify(x.days)
    const row = { ...x, title: x.title.trim(), about: x.about.trim(), staff: mine ? [me.id] : some ? x.staff : [], photo, days: x.every === 'days' ? [...x.days].sort() : [], starts_on: same ? was.starts_on : x.starts_on, ends_on: again ? x.ends_on || null : null, bonus_id: pays === 'need' ? x.bonus_id : null, pence: own ? x.pence : 0, paid_by: own ? x.paid_by : ('wages' as PaidBy), paid_how: own ? x.paid_how.trim() : '' }
    const id = was?.id ?? add('todos', row)
    const back = was ? change('todos', was.id, onlyChanged(row, was, ['every', 'days', 'starts_on', 'ends_on', 'bonus_id', 'pence', 'paid_by', 'paid_how'])) : () => del('todos', id)
    close()
    say(was ? 'Task updated' : mine ? 'Added to your tasks' : `Task sent to ${!some ? 'all employees' : x.staff.length === 1 ? firstName(all.staff[x.staff[0]]) : `${x.staff.length} people`}`, { name: 'Undo', act: back })
  }
  return (
    <Sheet title={was ? 'Edit task' : 'New task'} foot={<Btn as="lead" big disabled={!ready} onClick={save}>{was ? 'Save task' : mine ? 'Add task' : 'Send task'}</Btn>}>
      <Text label="Task" value={x.title} set={(title) => put({ title: title.slice(0, 200) })} placeholder="For example, clean and restock the van" autoFocus={!was} />
      <Area label="Instructions" optional rows={3} value={x.about} set={(about) => put({ about: about.slice(0, 4000) })} placeholder={photo ? 'What needs to be done, and what the photos should show' : 'What needs to be done'} />
      <Named label="Who is it for?">
        <Seg full label="Who is it for?" value={whose} set={pick} options={[['all', 'All employees'], ['some', 'Selected people'], ['me', 'Myself']]} />
        {some ? <Who value={x.staff} set={(ids) => put({ staff: ids })} among={team} /> : <p className="cp-hint">{mine ? 'Only you can see it, and it is complete when you mark it as completed.' : 'Each employee completes it for themselves, including anyone who joins later.'}</p>}
      </Named>
      <Choose label="How often" value={x.every} set={(every: Every) => put({ every, ...(every === 'days' && !x.days.length ? { days: [weekday(x.starts_on)] } : {}) })} options={(Object.keys(EVERY) as Every[]).map((k) => [k, EVERY[k].name])} />
      {x.every === 'days' && <Named label="Days"><WorkDays value={x.days} set={(days) => put({ days })} label="Days it is due" /><p className="cp-hint">Not requested on days when {mine ? 'you are on leave' : 'the employee is on approved leave'} or the company is closed.</p></Named>}
      <div className="cp-two half">
        <Text label={x.every === 'once' ? 'Due date' : was ? 'Next due' : x.every === 'days' ? 'Starts' : 'First due'} type="date" value={x.starts_on} set={(starts_on) => put({ starts_on })} hint={x.starts_on && (x.every === 'week' || x.every === 'fortnight') ? `Then every ${x.every === 'week' ? '' : 'other '}${DAYS[weekday(x.starts_on) - 1]}` : undefined} />
        {again && <Text label="Last date" optional type="date" value={x.ends_on ?? ''} set={(v) => put({ ends_on: v || null })} hint={x.ends_on && x.ends_on < x.starts_on ? 'This is before the start date.' : 'Leave empty to continue until you end it.'} />}
      </div>
      <Toggle on={photo} set={(on) => (setShot(true), put({ photo: on }))} hint="The task cannot be marked as completed without at least one photo.">Photo evidence required</Toggle>
      {!mine && <Named label="Does it count towards a bonus?">
        <div className="cp-chips" role="group" aria-label="Does it count towards a bonus?">
          <Chip on={pays === 'no'} press={() => setPays('no')}>No</Chip>
          <Chip on={pays === 'need'} press={() => (setPays('need'), !x.bonus_id && bonuses.length === 1 && put({ bonus_id: bonuses[0].id }))}>Required for a bonus scheme</Chip>
          <Chip on={pays === 'own'} press={() => setPays('own')}>Pays its own amount</Chip>
        </div>
        <p className="cp-hint">{pays === 'no' ? 'No effect on pay or bonuses.' : pays === 'need' ? 'The scheme only pays an employee once every linked task due in that period has been signed off.' : 'The amount is awarded each time you sign the task off.'}{some && x.staff.some((s) => all.staff[s]?.boss) && (pays === 'own' || (pays === 'need' && !bonuses.some((b) => b.id === x.bonus_id && b.staff.some((s) => all.staff[s]?.boss)))) ? ' This applies to employees only, not to you.' : ''}</p>
      </Named>}
      {pays === 'need' && (bonuses.length ? <Choose label="Bonus scheme" value={x.bonus_id ?? ''} set={(id) => put({ bonus_id: id || null })} options={[['', 'Select a scheme'], ...bonuses.map((b): [string, string] => [b.id, b.name])]} /> : <Note as="info">You have not set up a bonus scheme yet. Create one under Bonuses, then link this task to it.</Note>)}
      {pays === 'own' && <><Pounds label="Amount" value={x.pence || null} set={(v) => put({ pence: v ?? 0 })} /><HowPaid value={x} set={(v) => put(v)} /></>}
    </Sheet>
  )
}

// ── elsewhere ──

/** Somebody's tasks, on their own page. */
export function TheirTasks({ who }: { who: ID }) {
  const all = useCp((s) => s.all)
  const ready = useNewest()
  const day = today()
  const list = useMemo(() => tasksOf(all, who, day), [all, who, day])
  if (!ready) return null
  return (
    <Card className="none" title="Tasks" more={<Btn small onClick={() => open(<TodoForm staff={[who]} />)}><Plus size={16} />New task</Btn>}>
      {list.length ? <div className="cp-list">{list.slice(0, 6).map((t) => <TurnRow key={t.todo.id + t.due} t={t} />)}</div> : <Empty icon={<ListTodo />} title="No tasks due" />}
      <div className="cp-foot-more"><Btn small as="plain" onClick={() => go('tasks', { id: who })}>{all.staff[who]?.boss ? 'View all' : 'All tasks for this employee'}<ChevronRight size={15} /></Btn></div>
    </Card>
  )
}
/** The tasks that have to be signed off before a bonus is paid. */
export function Needed({ tasks }: { tasks: Turn[] | undefined }) {
  if (!tasks?.length) return null
  return (
    <div style={{ marginTop: 14 }}>
      <p className="cp-label">Required tasks</p>
      <ul className="cp-measures">
        {tasks.map((t) => (
          <li key={t.todo.id + t.due} className={t.state}>
            <span className="cp-mark-i" style={{ color: LOOK[t.state] }}>{ICON[t.state]}</span>
            <button type="button" className="cp-grow" onClick={() => open(<TurnSheet todo={t.todo.id} who={t.who} due={t.due} />)}>
              <span className="cp-b">{t.todo.title}</span>
              <span className="cp-2 cp-sm">{dueWords(t)}</span>
            </button>
            <State of={t} />
          </li>
        ))}
      </ul>
    </div>
  )
}
/** The tasks that are linked to a scheme, for where it is set up. */
export function Linked({ b }: { b: Pick<Bonus, 'id'> }) {
  const some = useRows('todos').filter((t) => t.bonus_id === b.id && !isOver(t))
  return some.length ? <p className="cp-2 cp-sm">Required tasks: {some.map((t) => t.title).join(', ')}</p> : null
}
