// Tasks: what people are asked to do, once or again and again. Whoever is asked says whether it is done, in words or with
// photos to show for it, and whoever asked signs it off or sends it back. The creator can ask anybody, and somebody with
// people below them can ask those. And anybody can put down something for themselves that nobody else sees, the creator
// included, and share it with whoever they choose.

import { CalendarClock, Camera, ChevronRight, CircleAlert, CircleCheck, CircleDashed, CircleX, Clock3, History, ListTodo, Lock, Pencil, Plus, Repeat, RotateCcw, Send, Trash2, UserPlus, Users } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { answer, pass, unpass } from '../data/acts'
import { add, change, del, set, useCp, useHas, useLatest, useMe, useNewest, useRows, useTeam } from '../data/store'
import { paidBy } from '../model/bonus'
import { onlyChanged } from '../model/jobs'
import { pounds } from '../model/money'
import { theirs } from '../model/ranks'
import { canChange, canSign, dueWords, EVERY, howOften, isAlone, isFor, isOver, isPressing, isTheirsToSign, nextDue, pastOf, peopleFor, stands, tasksOf, toSignOff, TURN, type Turn, turnId, turnOn, turnsBetween, turnsNow, wants } from '../model/todos'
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
const State = ({ of: t }: { of: Turn }) => <Pill look={TURN[t.state].look}>{stands(t)}</Pill>
const called = (all: Pick<All, 'staff'>, who: ID | null, me: ID): string => (who === me ? 'You' : all.staff[who ?? ''] ? firstName(all.staff[who!]) : 'Somebody who has left')
/** Whether somebody other than the creator asked for it. */
const fromOther = (all: Pick<All, 'staff'>, t: Todo): boolean => !!t.by_id && !!all.staff[t.by_id] && !all.staff[t.by_id].boss
/** Who is waiting to hear of it, as it is said in the middle of a sentence. */
const asker = (all: Pick<All, 'staff'>, t: Todo): string => (t.private || fromOther(all, t) ? firstName(all.staff[t.by_id ?? '']) : 'your manager')
/** Who is in on a private one, and for what was asked by somebody other than the creator, who that was. */
function between(all: All, t: Todo, me: ID): string {
  if (!t.private) return fromOther(all, t) && t.by_id !== me ? `From ${firstName(all.staff[t.by_id!])}` : ''
  if (t.by_id !== me) return `Shared by ${firstName(all.staff[t.by_id ?? ''])}`
  const names = t.staff.filter((s) => all.staff[s]).map((s) => firstName(all.staff[s]))
  return !names.length ? 'Private' : `Shared with ${names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ')}`
}
/** What somebody has done that they asked of themselves, or that the creator has: there is nobody else to sign it off. */
const isSelf = (all: All, t: Turn, me: ID): boolean => t.todo.by_id === me ? t.todo.private || t.who === me : !t.todo.private && t.who === me && !!all.staff[me]?.boss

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
  const words = t.state === 'back' ? t.pass?.reply || 'Returned to you' : t.state !== 'met' ? '' : t.pass ? `Signed off ${brief(dayOf(t.pass.ticked_at))}` : t.done ? `Completed ${brief(dayOf(t.done.said_at))}` : ''
  const kept = who === 'alone' ? '' : between(all, t.todo, me.id)
  const did = t.todo.private && !!t.done && t.who !== me.id && !who && `${firstName(all.staff[t.who])} ${t.done.said === 'done' ? 'completed this' : 'could not complete this'}`
  return (
    <div className="cp-item press">
      {who ? <Face who={t.who} /> : <span className="cp-turn" style={{ color: LOOK[t.state] }}>{ICON[t.state]}</span>}
      <button type="button" className="cp-grow cp-stretch" onClick={() => open(<TurnSheet todo={t.todo.id} who={t.who} due={t.due} />)}>
        <span className="cp-b">{who === 'alone' ? <Name who={t.who} me={false} /> : t.todo.title}</span>
        <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[who === true && called(all, t.who, me.id), did, words || dueWords(t), who !== 'alone' && t.todo.every !== 'once' && !words && howOften(t.todo), !all.staff[t.who]?.boss && worthOf(all, t.todo)].filter(Boolean).join(' · ')}</span>
        {kept && <span className="cp-2 cp-sm cp-row tight">{t.todo.private && (isAlone(t.todo) ? <Lock size={13} /> : <Users size={13} />)}{kept}</span>}
        {t.who === me.id && t.todo.photo && (t.state === 'todo' || t.state === 'late') && <span className="cp-2 cp-sm cp-row tight"><Camera size={14} />Photo required</span>}
      </button>
      {photos > 0 && <span className="cp-row tight cp-2 cp-sm" title={`${photos} ${photos === 1 ? 'photo' : 'photos'}`}><Camera size={15} />{photos}</span>}
      {more || <State of={t} />}
    </div>
  )
}
/** Their own, which can be ticked off where it stands unless there has to be something to show for it. */
const Mark = ({ t }: { t: Turn }) => {
  const all = useCp((s) => s.all)
  const me = useMe()
  return isSelf(all, t, me.id) && !wants(t.todo) && t.state !== 'met' && t.state !== 'said' ? <Btn small onClick={() => finish(t, t.done?.note)}><CircleCheck size={16} />Complete</Btn> : undefined
}

// ── for whoever is doing them ──

const MINE = ['todo', 'sent', 'past', 'given'] as const
function Mine() {
  const me = useMe()
  const all = useCp((s) => s.all)
  const has = useHas('own_tasks')
  const gone = useDropped()
  const at = useNav((s) => s.at)
  const day = today()
  const given = useMemo(() => Object.values(all.todos).filter((t) => !t.private && t.by_id === me.id && !gone.has(t.id)), [all.todos, me.id, gone])
  // whoever has somebody below them can ask things of them
  const leads = useMemo(() => theirs(all, me.id).length > 0, [all, me.id]) || given.length > 0
  const tab = oneOf(at.tab, leads ? MINE : MINE.slice(0, 3))
  const now = useMemo(() => tasksOf(all, me.id, day).filter((t) => !gone.has(t.todo.id)), [all, me.id, day, gone])
  const check = useMemo(() => toSignOff(all, me.id, day).filter((t) => !gone.has(t.todo.id)), [all, me.id, day, gone])
  const sent = now.filter((t) => t.state === 'said' && !isTheirsToSign(all, t.todo, me.id))
  const open_ = now.filter((t) => t.state !== 'said')
  const past = useMemo(() => (tab === 'past' ? pastOf(all, me.id, addMonths(day, -12), day) : []), [all, me.id, day, tab])
  const [shown, more] = useSome(past, 30)
  const asked = useMemo(() => inOrder(given.map((t) => ({ t, ...standing(all, t, undefined, day) }))), [given, all, day])
  const parts: [string, Turn[]][] = [['Overdue or returned', open_.filter((t) => isPressing(t, day) && (t.state !== 'todo') && !(t.state === 'not' && t.due === day))], ['Due today', open_.filter((t) => t.due === day && (t.state === 'todo' || t.state === 'not'))], ['Coming up', open_.filter((t) => !isPressing(t, day))]]
  const rows = (some: Turn[]) => <div className="cp-list">{some.map((t) => <TurnRow key={t.todo.id + t.due} t={t} more={<Mark t={t} />} />)}</div>
  return (
    <div className="cp-page cp-narrow">
      <Head title="Tasks" under={has ? (leads ? 'Tasks you have been sent, your own private tasks, and those you have given to your team.' : 'Tasks you have been sent, and your own. Nobody can see a private task unless you share it with them.') : 'Tasks set by your manager. Each one is complete when your manager has signed it off.'}>
        {has && <Btn as="lead" onClick={() => open(<TodoForm />)}><Plus size={17} />New task</Btn>}
      </Head>
      <ToCheck list={check} />
      <Seg full label="Tasks shown" value={tab} set={(t) => turn({ tab: t })} options={[['todo', <>To do{open_.length > 0 && <span className="cp-count">{open_.length}</span>}</>], ['sent', <>Awaiting sign-off{sent.length > 0 && <span className="cp-count">{sent.length}</span>}</>], ...(leads ? [['given', 'Given out'] as [(typeof MINE)[number], ReactNode]] : []), ['past', 'History']]} />
      {tab === 'todo' && (open_.length ? parts.filter(([, some]) => some.length).map(([name, some]) => <Card key={name} className="none" title={name}>{rows(some)}</Card>) : <Card><Empty icon={<CircleCheck />} title="No tasks to do">{has ? 'You will be notified when somebody sends you a task. You can also add your own, which only you can see.' : 'You will be notified when your manager sends you a task.'}</Empty></Card>)}
      {tab === 'sent' && <Card className="none">{sent.length ? rows(sent) : <Empty icon={<Clock3 />} title="Nothing awaiting sign-off">Tasks that you have marked as completed are listed here until they are signed off.</Empty>}</Card>}
      {tab === 'given' && <Card className="none">{asked.length ? <div className="cp-list">{asked.map((x) => <TodoRow key={x.t.id} t={x.t} is={x} />)}</div> : <Empty icon={<ListTodo />} title="No tasks given out" more={<Btn as="lead" onClick={() => open(<TodoForm team />)}>New task</Btn>}>Send a task to anybody in your team. They tell you when it is done, and you sign it off.</Empty>}</Card>}
      {tab === 'past' && <Card className="none">{past.length ? <><div className="cp-list">{shown.map((t) => <TurnRow key={t.todo.id + t.due} t={t} />)}</div>{more}</> : <Empty icon={<ListTodo />} title="No completed tasks">Tasks from the last 12 months are listed here once they are complete.</Empty>}</Card>}
    </div>
  )
}
/** The same, in short, for the dashboard. */
export function MyTasks({ always }: { /** Shown with nothing in it as well, and somewhere to add to it. */ always?: boolean }) {
  const me = useMe()
  const all = useCp((s) => s.all)
  const ready = useNewest()
  const has = useHas('own_tasks')
  const gone = useDropped()
  const day = today()
  const list = useMemo(() => tasksOf(all, me.id, day).filter((t) => t.state !== 'said' && !gone.has(t.todo.id)), [all, me.id, gone, day])
  const adds = always && (me.boss || has)
  if (!ready || (!list.length && !adds)) return null
  const now = list.filter((t) => isPressing(t)).length
  const some = list.slice(0, Math.max(4, Math.min(8, now)))
  const view = <Btn small as="plain" onClick={() => go('tasks', me.boss ? { id: me.id } : {})}>View all<ChevronRight size={15} /></Btn>
  return (
    <Card className="none" title={<>{me.boss || has ? 'My tasks' : 'Tasks'} {now > 0 && <span className="cp-count">{now}</span>}</>} more={adds ? <Btn small onClick={() => open(<TodoForm own />)}><Plus size={16} />New task</Btn> : !me.boss && view}>
      {list.length ? <div className="cp-list">{some.map((t) => <TurnRow key={t.todo.id + t.due} t={t} more={<Mark t={t} />} />)}</div> : <p className="cp-nothing">You have no tasks to do.</p>}
      {(adds && !me.boss) || (me.boss && list.length > some.length) ? <div className="cp-foot-more">{view}</div> : null}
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
  // what somebody else has said, for whoever asked them
  if (canSign(all, t, me.id) && x.who !== me.id && (!t.private || x.done?.said === 'done' || x.state === 'met')) return <Judge t={x} />
  return isSelf(all, t.private ? { ...x, who: me.id } : x, me.id) ? <Own t={x} /> : <Say t={x} />
}
const Top = ({ t }: { t: Turn }) => {
  const all = useCp((s) => s.all)
  const me = useMe().id
  const { todo } = t
  const kept = between(all, todo, me)
  return (
    <div>
      <p className="cp-2 cp-sm">{[`${t.due < today() ? 'Due' : 'Due by'} ${long(t.due)}`, todo.every !== 'once' && howOften(todo), !all.staff[t.who]?.boss && worthOf(all, todo)].filter(Boolean).join(' · ')}</p>
      {kept && <p className="cp-2 cp-sm cp-row tight" style={{ marginTop: 3 }}>{todo.private && (isAlone(todo) ? <Lock size={14} /> : <Users size={14} />)}{kept}{todo.private && (isAlone(todo) ? ': only you can see it' : '. Nobody else can see it')}</p>}
      {todo.about && <p className="cp-words" style={{ marginTop: 6 }}>{todo.about}</p>}
    </div>
  )
}

/** What there is to show for it. */
function Evidence({ t, id }: { t: Turn; id: ID }) {
  const photos = usePhotos(id)
  const me = useMe().id
  const where = { staff_id: t.todo.private ? me : t.who, todo: t.todo }
  const named = { for_id: id, name: t.todo.title.slice(0, 200) }
  return (
    <Named label="Photos" optional={!t.todo.photo}>
      <Shots files={photos}>
        <AddPhotos className="cp-shot-add" where={where} kind="photo" more={named} camera><Camera size={20} />Take photo</AddPhotos>
        <AddPhotos className="cp-shot-add" where={where} kind="photo" more={named} />
      </Shots>
      {t.todo.photo && <p className="cp-hint">{photos.length ? 'At least one photo is needed for this task.' : 'Add at least one photo before you mark this as completed.'}</p>}
      {wants(t.todo) === 'told' && !photos.length && <p className="cp-hint">Add a photo, or say below what was done.</p>}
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

/** Whether what is wanted of whoever does it is still missing. */
const lacks = (t: Todo, photos: number, note: string): boolean => (wants(t) === 'photo' ? !photos : wants(t) === 'told' && !photos && !note.trim())
/** Somebody has done one of their own. */
const finish = (t: Turn, note = ''): void => say('Task completed', { name: 'Undo', act: answer(t, 'done', note) })
/** One of their own. */
function Own({ t }: { t: Turn }) {
  const { todo, done } = t
  const me = useMe().id
  const id = done?.id ?? turnId('done', todo, t.who, t.due)
  const met = t.state === 'met'
  // what somebody it is shared with has said of it is theirs
  const other = !met && !!done && t.who !== me
  const [note, setNote] = useState(other ? '' : (done?.note ?? ''))
  const photos = usePhotos(id)
  const name = useCp((s) => (other ? firstName(s.all.staff[t.who]) : ''))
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
      foot={met ? <><Btn big onClick={again}><RotateCcw size={17} />Reopen</Btn><Btn as="lead" big onClick={close}>Done</Btn></> : <Btn as="lead" big disabled={lacks(todo, photos.length, note)} onClick={() => (finish(t, note.trim()), close())}><CircleCheck size={18} />Mark as completed</Btn>}
    >
      <Top t={t} />
      {other && <Note><b className="cp-b">{name} could not complete this</b>{done.note && <div>{done.note}</div>}</Note>}
      {met ? (
        <>
          <Note as="good"><b className="cp-b">Completed {full(dayOf(done?.said_at ?? t.pass!.ticked_at))}</b></Note>
          <Kept note={done?.note} photos={photos} />
        </>
      ) : (
        <>
          <Evidence t={t} id={id} />
          <Area label={wants(todo) === 'told' ? 'What was done' : 'Notes'} optional={wants(todo) !== 'told'} rows={3} value={note} set={(v) => setNote(v.slice(0, 2000))} />
        </>
      )}
      <Ways t={todo} />
    </Sheet>
  )
}
/** What can be done with one of their own besides doing it. */
function Ways({ t }: { t: Todo }) {
  return (
    <div className="cp-btns">
      {t.private && <Btn onClick={() => open(<ShareSheet id={t.id} />)}><UserPlus size={16} />{t.staff.length ? 'Change who it is shared with' : 'Share'}</Btn>}
      {t.every !== 'once' && <Btn onClick={() => open(<TodoSheet id={t.id} />)}><History size={16} />All dates</Btn>}
      <Btn as="bad" onClick={() => (close(), dropLater('todos', [t.id], 'Task deleted'))}><Trash2 size={16} />Delete</Btn>
    </div>
  )
}
/** Who else can see a private one. It is saved as it is changed. */
function ShareSheet({ id }: { id: ID }) {
  const t = useCp((s) => s.all.todos[id])
  const [was] = useState(t?.staff ?? [])
  const [to, setTo] = useState<ID[]>(was)
  if (!t) return <Sheet mid title="Share task"><p className="cp-2">This task has been deleted.</p></Sheet>
  const same = to.length === was.length && to.every((x) => was.includes(x))
  const save = () => {
    const back = change('todos', id, { staff: to })
    close()
    say(!to.length ? 'Only you can see this task now' : was.length ? 'Sharing updated' : 'Task shared', { name: 'Undo', act: back })
  }
  return (
    <Sheet mid title="Share task" foot={<Btn as="lead" big disabled={same} onClick={save}>{to.length || !was.length ? 'Share' : 'Stop sharing'}</Btn>}>
      <p className="cp-b">{t.title}</p>
      <SharedWith value={to} set={setTo} />
    </Sheet>
  )
}
function SharedWith({ value, set }: { value: ID[]; set: (v: ID[]) => void }) {
  const { id: me, boss } = useMe()
  const team = useTeam(value).filter((s) => s.id !== me)
  return (
    <Named label="Share with" optional>
      <Who value={value} set={set} among={team} label="Share with" />
      <p className="cp-hint">{value.length ? 'They will be notified. Any one of you can complete it by saying what was done, or with a photo. If somebody else does, you sign it off. Nobody else can see it.' : `Only you can see it, unless you share it${boss ? '' : '. That goes for the creator as well'}.`}</p>
    </Named>
  )
}

/** For whoever is doing it. */
function Say({ t }: { t: Turn }) {
  const me = useMe()
  const all = useCp((s) => s.all)
  const latest = useLatest()
  const { todo, done, pass } = t
  const id = done?.id ?? turnId('done', todo, me.id, t.due)
  const to = asker(all, todo)
  const To = to[0].toUpperCase() + to.slice(1)
  /** On a private one, somebody else who is in on it has answered. */
  const other = !!done && t.who !== me.id
  const mine = other ? undefined : done
  const [said, setSaid] = useState<'done' | 'not' | undefined>(t.state === 'back' ? undefined : mine?.said)
  const [note, setNote] = useState(mine?.note ?? '')
  const photos = usePhotos(id)
  const locked = t.state === 'met' || (other && t.state === 'said')
  /** What was said about it not being done is no help once it is. */
  const pick = (k: 'done' | 'not') => {
    setSaid(k)
    if (mine && note === (k === mine.said ? '' : mine.note)) setNote(k === mine.said ? mine.note : '')
  }
  const short = said === 'done' && lacks(todo, photos.length, note)
  const send = () => {
    if (!said) return
    const back = answer(t, said, note.trim())
    close()
    // in an account that has not been brought up to date a first answer is there for good, and can only be changed
    say(said === 'done' ? `Sent to ${to} to check and sign off` : `${To} has been told that this is not completed`, done || latest ? { name: 'Undo', act: back } : undefined)
  }
  return (
    <Sheet mid title={todo.title} foot={locked ? <Btn as="lead" big onClick={close}>Done</Btn> : <Btn as="lead" big disabled={!said || short} onClick={send}><Send size={17} />{mine ? 'Update' : to === 'your manager' ? 'Send to manager' : `Send to ${to}`}</Btn>}>
      <Top t={t} />
      {t.state === 'back' && <Note><b className="cp-b">Returned by {pass?.by_id && !all.staff[pass.by_id]?.boss ? firstName(all.staff[pass.by_id]) : 'your manager'}{other && `. ${firstName(all.staff[t.who])} said it was done`}</b>{pass?.reply && <div>{pass.reply}</div>}</Note>}
      {other && t.state !== 'met' && t.state !== 'back' && <Note as="info"><b className="cp-b">{firstName(all.staff[t.who])} {done.said === 'done' ? `completed this. ${To} has still to sign it off` : 'could not complete this'}</b></Note>}
      {t.state === 'met' && <Note as="good"><b className="cp-b">Signed off {pass && full(dayOf(pass.ticked_at))}</b>{pass?.reply && <div>{pass.reply}</div>}</Note>}
      {locked ? (
        <Kept note={done?.note} photos={photos} />
      ) : (
        <>
          <Evidence t={t} id={id} />
          <Named label="Is it completed?">
            <div className="cp-two half" role="radiogroup" aria-label="Is it completed?">
              {([['done', 'Completed', <CircleCheck key="i" size={18} />], ['not', 'Not completed', <CircleX key="i" size={18} />]] as const).map(([k, name, icon]) => (
                <button key={k} type="button" role="radio" aria-checked={said === k} className={cls('cp-answer', k)} onClick={() => pick(k)}>{icon}{name}</button>
              ))}
            </div>
          </Named>
          <Area label={said === 'not' ? 'Reason' : wants(todo) === 'told' ? 'What was done' : 'Notes'} optional={said === 'not' || wants(todo) !== 'told'} rows={3} value={note} set={(v) => setNote(v.slice(0, 2000))} placeholder={said === 'not' ? 'What stopped it from being completed?' : wants(todo) === 'told' ? '' : `Anything ${to} should know`} />
          <p className="cp-hint">{To} signs this off. You can change your answer until then.</p>
        </>
      )}
    </Sheet>
  )
}

// ── for whoever asked ──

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
    say(passed ? (met ? 'Message saved' : 'Task signed off') : passed === false ? `Returned to ${name}` : 'Sign-off removed', { name: 'Undo', act: passed === null ? () => add('passes', t.pass!) : unpass(t) })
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
        <span className="cp-row"><Face who={t.who} /><b className="cp-b">{s?.name ?? 'Former employee'}</b></span>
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
      <Area label="Message" optional rows={2} value={reply} set={(v) => setReply(v.slice(0, 1000))} placeholder={`Shown to ${name}, for example what still needs doing`} />
    </Sheet>
  )
}

/** What people say they have done, for whoever asked them to sign off. `others`: somebody else asked for it, and the creator can sign it off all the same. */
function ToCheck({ list, others }: { list: Turn[]; others?: boolean }) {
  const all = useCp((s) => s.all)
  const [shown, more] = useSome(list, others ? 3 : 8)
  if (!list.length) return null
  return (
    <Card className="none" title={others ? 'Waiting for somebody else to sign off' : 'To sign off'} more={!others && <span className="cp-count">{list.length}</span>}>
      <div className="cp-list">
        {shown.map((t) => <TurnRow key={t.done!.id} t={t} who more={others ? <span className="cp-2 cp-sm">{firstName(all.staff[t.todo.by_id ?? ''])} to check</span> : <Btn small as="lead" onClick={() => (pass(t, true), say('Task signed off', { name: 'Undo', act: unpass(t) }))}>Sign off</Btn>} />)}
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
    return { now: inOrder(some.filter((x) => !x.over)), over: some.filter((x) => x.over).sort((a, b) => (a.t.starts_on < b.t.starts_on ? 1 : -1)) }
  }, [all, who, day, gone])
  const waiting = useMemo(() => toSignOff(all, me.id, day).filter((t) => (!who || t.who === who) && !gone.has(t.todo.id)), [all, me.id, day, who, gone])
  const others = useMemo(() => toSignOff(all, me.id, day, true).filter((t) => (!who || t.who === who) && !gone.has(t.todo.id)), [all, me.id, day, who, gone])
  const some = list[tab].filter((x) => !who || peopleFor(all, x.t).some((s) => s.id === who))
  const [shown, more] = useSome(some, 30)
  return (
    <div className="cp-page">
      <Head title="Tasks" under="Set tasks for your employees or yourself, once or on a schedule. They send words or photos to show what was done, and you sign each one off.">
        <Btn as="lead" onClick={() => open(<TodoForm own={who === me.id} staff={who && who !== me.id ? [who] : undefined} />)}><Plus size={17} />New task</Btn>
      </Head>
      <ToCheck list={waiting} />
      {(!who || who === me.id) && <MyTasks />}
      <ToCheck list={others} others />
      {Object.keys(all.todos).length > 0 && (
        <div className="cp-row far wrap">
          <Seg label="Tasks shown" value={tab} set={(t) => turn({ tab: t })} options={[['now', 'Current'], ['over', 'Finished']]} />
          {team.length > 0 && <select className="cp-input mini" style={{ width: 200 }} aria-label="Who it is for" value={who ?? ''} onChange={(e) => turn({ id: e.target.value || undefined })}><option value="">Everyone</option><option value={me.id}>My tasks</option>{team.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
        </div>
      )}
      <Card className="none">
        {some.length ? <div className="cp-list">{shown.map((x) => <TodoRow key={x.t.id} t={x.t} is={x} who={who} />)}{more}</div> : (
          <Empty icon={<ListTodo />} title={tab === 'now' ? 'No current tasks' : 'No finished tasks'} more={tab === 'now' && <Btn as="lead" onClick={() => open(<TodoForm own={who === me.id} staff={who && who !== me.id ? [who] : undefined} />)}>New task</Btn>}>
            {tab === 'now' ? 'Send a one-off task, or one that repeats, such as a weekly van check, to your employees or yourself. You choose whether a photo is required and whether it counts towards a bonus.' : 'One-off tasks that are complete, and repeating tasks that have ended, are listed here.'}
          </Empty>
        )}
      </Card>
    </div>
  )
}
type Standing = ReturnType<typeof standing>
const inOrder = <T extends Standing>(list: T[]): T[] => list.sort((a, b) => b.late - a.late || b.said - a.said || ((a.next ?? '9999') < (b.next ?? '9999') ? -1 : 1))
/** How a task stands across everybody it is for, or for one of them. A private one is one task, whoever is in on it. */
function standing(all: All, t: Todo, who?: ID, day = today()) {
  const people = t.private ? [t.by_id ?? ''] : peopleFor(all, t).filter((s) => !who || s.id === who).map((s) => s.id)
  const now = people.flatMap((s) => turnsNow(all, t, s, day))
  const met = t.every === 'once' ? people.filter((s) => turnOn(all, t, s, t.starts_on, day).state === 'met').length : 0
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
/** It is private, or is for one creator and nobody else. */
const isOwn = (all: Pick<All, 'staff'>, t: Pick<Todo, 'staff' | 'private'>): boolean => t.private || (t.staff.length === 1 && !!all.staff[t.staff[0]]?.boss)
const whoFor = (all: All, t: Todo, me: ID): string => {
  if (t.private) return between(all, t, me)
  if (!t.staff.length) return 'All employees'
  const names = t.staff.filter((s) => all.staff[s]).sort((a, b) => Number(b === me) - Number(a === me)).map((s) => called(all, s, me))
  const to = names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ') || 'No current employees'
  return fromOther(all, t) && t.by_id !== me ? `${to}, from ${firstName(all.staff[t.by_id!])}` : to
}
function TodoRow({ t, is, who }: { t: Todo; is: ReturnType<typeof standing>; who?: ID }) {
  const me = useMe()
  const all = useCp((s) => s.all)
  return (
    // one that is private and done once has no more to it than the one time
    <Item press={() => open(t.private && t.every === 'once' ? <TurnSheet todo={t.id} who={me.id} due={t.starts_on} /> : <TodoSheet id={t.id} />)}>
      {t.private ? t.staff.length ? <Users size={18} /> : <Lock size={18} /> : t.every === 'once' ? <CalendarClock size={18} /> : <Repeat size={18} />}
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

/** One task, for whoever asked for it: what that was, how everybody stands with it, and how it has gone before. */
export function TodoSheet({ id }: { id: ID }) {
  const me = useMe().id
  const all = useCp((s) => s.all)
  const t = all.todos[id]
  const day = today()
  const past = useMemo(() => (!t || t.every === 'once' ? [] : (t.private ? [me] : peopleFor(all, t).map((s) => s.id)).flatMap((s) => turnsBetween(all, t, s, addMonths(day, -12), addDays(day, 400), day)).filter((x) => x.state === 'met' || x.state === 'missed' || (x.state === 'not' && x.due < day)).sort((a, b) => (a.due < b.due ? 1 : -1))), [all, t, day, me])
  const [shown, more] = useSome(past, 12)
  if (!t) return <Sheet title="Task"><p className="cp-2">This task has been deleted.</p></Sheet>
  const people = peopleFor(all, t)
  const over = isOver(t, day)
  const own = isOwn(all, t)
  const now = (t.private ? people.filter((s) => s.id === me) : people).map((s) => ({ s, turns: t.every === 'once' ? [turnOn(all, t, s.id, t.starts_on, day)] : turnsNow(all, t, s.id, day) }))
  const mine = canChange(all, t, me)
  const met = past.filter((x) => x.state === 'met').length
  const end = () => {
    set('todos', t.id, { ends_on: addDays(day, -1) })
    say('Task ended', { name: 'Undo', act: () => set('todos', t.id, { ends_on: t.ends_on }) })
  }
  const remove = () => sure({ title: `Delete ${t.title}?`, children: `${own && !t.staff.some((s) => s !== me) ? 'It is removed with its notes and photos.' : 'It is removed for everyone, with every answer, photo and sign-off.'}${t.every === 'once' ? '' : ' To keep the record and stop it repeating, end it instead.'}${own ? '' : ' Amounts already awarded are kept.'}`, yes: 'Delete task', as: 'stop', act: () => (close(), dropLater('todos', [t.id], 'Task deleted')) })
  return (
    <Sheet title={t.title} more={mine && <Btn small onClick={() => open(<TodoForm was={t} />)}><Pencil size={16} />Edit</Btn>}>
      <dl className="cp-dl">
        {fromOther(all, t) && !t.private && <><dt>From</dt><dd>{t.by_id === me ? 'You' : all.staff[t.by_id!].name}</dd></>}
        <dt>{t.private ? 'Seen by' : 'For'}</dt><dd>{t.private ? (isAlone(t) ? 'Only you' : people.map((s) => (s.id === me ? 'You' : s.name)).join(', ')) : t.staff.length ? people.map((s) => (s.id === me ? 'You' : s.name)).join(', ') || 'No current employees' : 'All employees'}</dd>
        <dt>How often</dt><dd>{howOften(t)}</dd>
        <dt>{t.every === 'once' ? 'Due' : 'First due'}</dt><dd>{long(t.starts_on)}</dd>
        {t.every !== 'once' && t.ends_on && <><dt>{over ? 'Ended' : 'Ends'}</dt><dd>{full(t.ends_on)}</dd></>}
        {!isAlone(t) && <><dt>Evidence</dt><dd>{t.photo ? 'A photo' : t.told ? 'Words or a photo' : 'Not required'}</dd></>}
        {!own && <><dt>Bonus</dt><dd>{t.pence > 0 ? `Pays ${pounds(t.pence)} each time it is signed off. ${paidBy(t)}` : t.bonus_id && all.bonuses[t.bonus_id] ? `Required for bonus: ${all.bonuses[t.bonus_id].name}` : 'Not part of a bonus'}</dd></>}
      </dl>
      {t.about && <Named label="Instructions"><p className="cp-words">{t.about}</p></Named>}
      <Named label="Progress">
        <div className="cp-card none">
          <div className="cp-list">
            {now.flatMap(({ s, turns }) =>
              turns.length ? turns.map((x) => (
                <div key={s.id + x.due} className="cp-item press">
                  {t.private && !x.done ? <span className="cp-turn" style={{ color: LOOK[x.state] }}>{ICON[x.state]}</span> : <Face who={x.who} />}
                  <button type="button" className="cp-grow cp-stretch" onClick={() => open(<TurnSheet todo={t.id} who={x.who} due={x.due} />)}>
                    <span className="cp-b">{!t.private ? s.name : x.done ? called(all, x.who, me) : stands(x)}</span>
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
      {mine && <div className="cp-btns">
        {t.private && <Btn onClick={() => open(<ShareSheet id={t.id} />)}><UserPlus size={16} />{t.staff.length ? 'Change who it is shared with' : 'Share'}</Btn>}
        {t.every !== 'once' && !over && <Btn onClick={end}><CircleX size={16} />End task</Btn>}
        <Btn as="bad" onClick={remove}><Trash2 size={16} />Delete task</Btn>
      </div>}
    </Sheet>
  )
}

type Draft = Pick<Todo, 'title' | 'about' | 'staff' | 'every' | 'days' | 'starts_on' | 'ends_on' | 'photo' | 'bonus_id' | 'pence' | 'paid_by' | 'paid_how'>
type Proof = 'told' | 'photo' | 'none'
/** Make one, or change it. `own`: it starts as private. `team`: for somebody, to be chosen. */
export function TodoForm({ was, staff, own: toSelf, team: toTeam }: { was?: Todo; staff?: ID[]; own?: boolean; team?: boolean }) {
  const me = useMe()
  const all = useCp((s) => s.all)
  const has = useHas('own_tasks')
  const everybody = useTeam()
  // the creator can ask anybody, and somebody else whoever is below them. Somebody who has been moved since is still on what they were sent
  const team = me.boss ? everybody : [...theirs(all, me.id), ...everybody.filter((s) => s.id !== me.id && was && !was.private && was.staff.includes(s.id))].filter((s, i, list) => list.findIndex((y) => y.id === s.id) === i)
  const bonuses = useRows('bonuses').filter((b) => b.active || b.id === was?.bonus_id)
  const day = today()
  // one that has come round before is put forward to the next time, as what is past stays as it was
  const next = was && (was.starts_on < day ? nextDue(all, was, day) : was.starts_on)
  const [x, setX] = useState<Draft>({ title: was?.title ?? '', about: was?.about ?? '', staff: was?.staff ?? staff ?? [], every: was?.every ?? 'once', days: was?.days ?? [], starts_on: next ?? day, ends_on: was?.ends_on ?? null, photo: was?.photo ?? true, bonus_id: was?.bonus_id ?? null, pence: was?.pence ?? 0, paid_by: was?.paid_by ?? 'wages', paid_how: was?.paid_how ?? '' })
  const [whose, setWhose] = useState<'all' | 'some' | 'me'>(() => {
    const s = was?.staff ?? staff ?? []
    if (was?.private || (toSelf && !was)) return 'me'
    if (!me.boss) return s.length || (toTeam && team.length) ? 'some' : 'me'
    return s.length ? (s.join() === me.id ? 'me' : 'some') : was || team.some((p) => !p.boss) ? 'all' : 'me'
  })
  /** Who a private one is shared with. */
  const [shared, setShared] = useState<ID[]>(was?.private ? was.staff : [])
  const [some, mine] = [whose === 'some', whose === 'me']
  // there is nobody for the creator to prove it to, so a photo is only asked for if they say so
  const [shot, setShot] = useState(!!was)
  const [proof, setProof] = useState<Proof>(!was ? 'told' : was.photo ? 'photo' : was.told ? 'told' : 'none')
  // one that somebody else asked for stays as it is
  const hidden = has && mine && (!was || was.by_id === me.id)
  const alone = hidden && !shared.length
  const photo = has ? !alone && proof === 'photo' : shot ? x.photo : !mine
  const [worth, setPays] = useState<'no' | 'need' | 'own'>(x.bonus_id ? 'need' : x.pence > 0 ? 'own' : 'no')
  const pays = mine || !me.boss ? 'no' : worth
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
    const row = { ...x, title: x.title.trim(), about: x.about.trim(), staff: hidden ? shared : mine ? [me.id] : some ? x.staff : [], photo, private: hidden, told: has && (alone || proof === 'told'), days: x.every === 'days' ? [...x.days].sort() : [], starts_on: same ? was.starts_on : x.starts_on, ends_on: again ? x.ends_on || null : null, bonus_id: pays === 'need' ? x.bonus_id : null, pence: own ? x.pence : 0, paid_by: own ? x.paid_by : ('wages' as PaidBy), paid_how: own ? x.paid_how.trim() : '' }
    const id = was?.id ?? add('todos', row)
    const back = was ? change('todos', was.id, onlyChanged(row, was, ['private', 'told', 'every', 'days', 'starts_on', 'ends_on', 'bonus_id', 'pence', 'paid_by', 'paid_how'])) : () => del('todos', id)
    close()
    say(was ? 'Task updated' : mine ? (hidden && shared.length ? 'Task shared' : 'Added to your tasks') : `Task sent to ${!some ? 'all employees' : x.staff.length === 1 ? firstName(all.staff[x.staff[0]]) : `${x.staff.length} people`}`, { name: 'Undo', act: back })
  }
  return (
    <Sheet title={was ? 'Edit task' : 'New task'} foot={<Btn as="lead" big disabled={!ready} onClick={save}>{was ? 'Save task' : mine ? (shared.length ? 'Add and share' : 'Add task') : 'Send task'}</Btn>}>
      <Text label="Task" value={x.title} set={(title) => put({ title: title.slice(0, 200) })} placeholder="For example, clean and restock the van" autoFocus={!was} />
      <Area label="Instructions" optional rows={3} value={x.about} set={(about) => put({ about: about.slice(0, 4000) })} placeholder={photo ? 'What needs to be done, and what the photos should show' : 'What needs to be done'} />
      {(me.boss || team.length > 0) && <Named label="Who is it for?">
        <Seg full label="Who is it for?" value={whose} set={pick} options={[...(me.boss ? [['all', 'All employees'] as [typeof whose, ReactNode]] : []), ['some', me.boss ? 'Selected people' : 'My team'], ['me', has ? <><Lock size={14} />Private</> : 'Myself']]} />
        {some ? <Who value={x.staff} set={(ids) => put({ staff: ids })} among={team} /> : !hidden && <p className="cp-hint">{mine ? 'Only you can see it, and it is complete when you mark it as completed.' : 'Each employee completes it for themselves, including anyone who joins later.'}</p>}
      </Named>}
      {hidden && <SharedWith value={shared} set={setShared} />}
      <Choose label="How often" value={x.every} set={(every: Every) => put({ every, ...(every === 'days' && !x.days.length ? { days: [weekday(x.starts_on)] } : {}) })} options={(Object.keys(EVERY) as Every[]).map((k) => [k, EVERY[k].name])} />
      {x.every === 'days' && <Named label="Days"><WorkDays value={x.days} set={(days) => put({ days })} label="Days it is due" /><p className="cp-hint">Not requested on days when {mine ? 'you are on leave' : 'the employee is on approved leave'} or the company is closed.</p></Named>}
      <div className="cp-two half">
        <Text label={x.every === 'once' ? 'Due date' : was ? 'Next due' : x.every === 'days' ? 'Starts' : 'First due'} type="date" value={x.starts_on} set={(starts_on) => put({ starts_on })} hint={x.starts_on && (x.every === 'week' || x.every === 'fortnight') ? `Then every ${x.every === 'week' ? '' : 'other '}${DAYS[weekday(x.starts_on) - 1]}` : undefined} />
        {again && <Text label="Last date" optional type="date" value={x.ends_on ?? ''} set={(v) => put({ ends_on: v || null })} hint={x.ends_on && x.ends_on < x.starts_on ? 'This is before the start date.' : 'Leave empty to continue until you end it.'} />}
      </div>
      {!has ? <Toggle on={photo} set={(on) => (setShot(true), put({ photo: on }))} hint="The task cannot be marked as completed without at least one photo.">Photo evidence required</Toggle> : !alone && (
        <Named label="Evidence when it is done">
          <Seg full label="Evidence when it is done" value={proof} set={setProof} options={[['told', 'Words or a photo'], ['photo', 'A photo'], ['none', 'Not required']]} />
          <p className="cp-hint">{proof === 'told' ? 'Whoever completes it says what was done, or adds a photo.' : proof === 'photo' ? 'It cannot be marked as completed without at least one photo.' : 'It can be marked as completed with nothing added.'}</p>
        </Named>
      )}
      {!mine && me.boss && <Named label="Does it count towards a bonus?">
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
  const me = useMe().id
  const list = useMemo(() => tasksOf(all, who, day), [all, who, day])
  if (!ready) return null
  return (
    <Card className="none" title="Tasks" more={<Btn small onClick={() => open(<TodoForm own={who === me} staff={who === me ? undefined : [who]} />)}><Plus size={16} />New task</Btn>}>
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
