// What goes between the creator and the people who work for them: the tasks that are given out and answered, announcements, and the vehicles
// and equipment that they have.

import { answer, pass, unpass } from '../data/acts'
import { addFile } from '../data/files'
import { add, change, del, listOf, set, useCp } from '../data/store'
import { KIT_KIND } from '../model/choices'
import { matches, onlyChanged } from '../model/jobs'
import { EVERY, howOften, isOpen, isOver, isPressing, nextDue, peopleFor, toSignOff, type Turn, turnId, turnOn, turnsNow } from '../model/todos'
import type { All, Every, ID, Kit, KitKind, Post, Todo } from '../model/types'
import { addDays, DAYS, today, weekday } from '../model/when'
import type { Did, Doing } from './doing'
import { clip, flat, kitLine, many, on, postLine, turnLine } from './lines'
import { shows } from './made'
import { pictures } from './pics'
import { found, nameOf, namesOf, people, ref, the } from './refs'
import { type Bag, bagOf, box, day, listOf as listSaid, named, need, no, oneOf, text, textsOf, yes } from './said'
import { SAME } from './time'

const me = () => useCp.getState().me

// ── tasks ──

const EACH = Object.keys(EVERY) as Every[]
const forWhom = (all: All, t: Todo): string => (t.staff.length ? (t.staff.join() === me().id ? 'themselves' : namesOf(all, t.staff)) : 'every employee')
const todoLine = (all: All, t: Todo): string => `${ref(all, 'todos', t.id)} ${flat(t.title, 200)} · for ${forWhom(all, t)} · ${howOften(t)}, ${t.every === 'once' ? 'due' : 'first due'} ${on(t.starts_on)}${t.ends_on && t.every !== 'once' ? ` until ${on(t.ends_on)}` : ''}${t.photo ? ' · asks for a photo' : ''}${t.about ? ` · "${flat(t.about, 300)}"` : ''}`
/** The time of it that is meant: the day that was said, or else whichever is waiting now. */
function turnMeant(all: All, t: Todo, who: ID, d: string | undefined): Turn {
  if (!peopleFor(all, t).some((s) => s.id === who)) no(`${t.title} is not for ${who === me().id ? 'them' : nameOf(all, who)}.`)
  if (d) return turnOn(all, t, who, d)
  const some = turnsNow(all, t, who).filter(isOpen)
  const now = some.filter((x) => isPressing(x))
  const fits = now.length ? now : some.slice(0, 1)
  if (fits.length > 1) no(`${t.title} is waiting for more than one day: ${fits.map((x) => on(x.due)).join(', ')}. Say which, with day.`)
  return fits[0] ?? no(`${t.title} has nothing waiting to be answered: it has been said already, or is not due yet.`)
}
async function answerIt(x: Bag, d: Doing, said: 'done' | 'not'): Promise<Did> {
  const all = d.all()
  const t = turnMeant(all, the(all, x.id, 'todos', 'task'), me().id, day(x.day, 'day'))
  if (t.state === 'met') no('That one is over and done with already.')
  const id = t.done?.id ?? turnId('done', t.todo, t.who, t.due)
  const pics = await pictures(d, x.photos)
  const had = listOf(all, 'files').filter((f) => f.for_id === id).length
  if (said === 'done' && t.todo.photo && !had && !pics.length) no('That task asks for a photo of what was done. Ask them to send one here, and give it in photos.')
  for (const p of pics) {
    const f = await addFile(p.blob, { staff_id: t.who }, 'photo', { for_id: id, name: t.todo.title.slice(0, 200), caption: p.of.note || p.of.label })
    d.back(() => del('files', f))
  }
  d.back(answer(t, said, text(x.note) ?? ''))
  const now = d.all()
  const { boss } = me()
  return { text: `${said === 'done' ? (boss ? 'Done' : 'Sent to their manager, to check and sign off') : boss ? 'Put down as not done' : 'Their manager has been told that it is not done'}: ${turnLine(now, turnOn(now, t.todo, t.who, t.due))}${pics.length ? `, with ${many(pics.length, 'photo')}` : ''}.`, did: `${said === 'done' ? 'Completed' : 'Not completed'}: ${t.todo.title}`, made: shows('tasks') }
}
function judge(x: Bag, d: Doing, right: boolean): Did {
  const all = d.all()
  const t = the(all, x.id, 'todos', 'task')
  const who = people(all, x.who)
  const on_ = day(x.day, 'day')
  const words = text(x.note) ?? ''
  if (!right && !words) no('Say what is not right, with note: they are told.')
  const some = [...toSignOff(all, me().id), ...toSignOff(all, me().id, today(), true)].filter((y) => y.todo.id === t.id && (!who.length || who.includes(y.who)) && (!on_ || y.due === on_))
  if (!some.length) no(`Nobody${who.length ? ` of ${namesOf(all, who)}` : ''} is waiting for ${t.title} to be signed off${on_ ? ` for ${on(on_)}` : ''}.`)
  if (some.length > 1 && !who.length) no(`More than one is waiting: ${some.map((y) => `${nameOf(all, y.who)}, ${on(y.due)}`).join('; ')}. Say whose, with who.`)
  for (const y of some) {
    pass(y, right, words)
    d.back(unpass(y))
  }
  const now = d.all()
  return { text: `${right ? 'Signed off' : 'Sent back, with what was said'}:\n${some.map((y) => `- ${turnLine(now, turnOn(now, y.todo, y.who, y.due), true)}`).join('\n')}`, did: `${right ? 'Signed off' : 'Returned'}: ${t.title}, ${namesOf(all, [...new Set(some.map((y) => y.who))])}`, made: shows('tasks') }
}
const WEEK = (v: unknown): number[] =>
  [...new Set(listSaid(v).flatMap((d) => {
    const n = Number(d)
    const named_ = DAYS.findIndex((y) => y.slice(0, 3).toLowerCase() === String(d).slice(0, 3).toLowerCase()) + 1
    return n >= 1 && n <= 7 ? n : named_ || no(`days is of 1 to 7, from Monday, and "${String(d)}" is not one.`)
  }))].sort()
function setTask(x: Bag, d: Doing): Did {
  const all = d.all()
  const was = oneOf(x.do, ['new', 'change', 'end', 'done', 'not_done', 'sign_off', 'return'] as const, 'do') === 'change' ? the(all, x.id, 'todos', 'task') : undefined
  const title = box(x, 'title') ?? was?.title ?? ''
  if (!title) no('A task needs a title.')
  // one that was for everybody is so still, unless somebody is named. With nobody else there it is for themselves
  const others = listOf(all, 'staff').some((s) => s.active && !s.boss)
  if (!was && others && !named(x, 'who')) no('Say who it is for, with who: names, "me", or "everybody". Everybody that it is for is told.')
  const staff = named(x, 'who') ? (textsOf(x.who).some((w) => /^(all|everybody|everyone|all employees|every employee)$/i.test(w)) ? [] : people(all, x.who)) : (was?.staff ?? (others ? [] : [me().id]))
  if (!staff.length && !others) no('There are no employees for it to be for.')
  const mine = staff.join() === me().id
  const days = named(x, 'days') ? WEEK(x.days) : undefined
  const every = oneOf(x.every, EACH, 'every') ?? (days?.length ? 'days' : (was?.every ?? 'once'))
  const on_ = every === 'days' ? (days?.length ? days : was?.every === 'days' ? was.days : []) : []
  const starts = day(x.starts, 'starts') ?? day(x.day, 'day')
  if (every === 'days' && !on_.length) no('Say which days of the week, with days: 1 is Monday and 7 is Sunday.')
  const again = every !== 'once'
  // one that has come round before goes on from the next time, as what is past stays as it was
  const same = was && was.every === every && JSON.stringify(was.days) === JSON.stringify(on_) && !starts
  const from = starts ?? (same ? was.starts_on : ((was && nextDue(all, was)) ?? today()))
  const ends = again ? (named(x, 'ends') ? (day(x.ends, 'ends') ?? null) : (was?.ends_on ?? null)) : null
  if (ends && ends < from) no('It would end before it starts.')
  const row = { title, about: box(x, 'about') ?? was?.about ?? '', staff, every, days: on_, starts_on: from, ends_on: ends, photo: yes(x.photo) ?? was?.photo ?? !mine }
  if (was) {
    const to = onlyChanged(row, was, ['every', 'days', 'starts_on', 'ends_on'])
    if (!Object.keys(to).length) return { text: SAME }
    d.back(change('todos', was.id, to))
    const now = d.all()
    return { text: `Changed. It was: ${todoLine(all, was)}\nIt is now: ${todoLine(now, now.todos[was.id])}`, did: `Changed the task ${title}`, made: shows('tasks', { id: was.id }) }
  }
  const id = add('todos', { ...row, bonus_id: null, pence: 0 })
  d.back(() => del('todos', id))
  const now = d.all()
  const past = from < today() && !again ? ' That day has gone.' : every === 'days' && !on_.includes(weekday(from)) ? ` It is first due on ${on(nextDue(now, now.todos[id]) ?? from)}.` : ''
  return { text: `${mine ? 'On their own list' : 'Given out, and whoever it is for has been told'}: ${todoLine(now, now.todos[id])}.${past}`, did: `Task for ${mine ? 'yourself' : forWhom(now, now.todos[id])}: ${title}`, made: shows('tasks', { id }) }
}
export async function task(x: Bag, d: Doing): Promise<Did> {
  const { boss } = me()
  const todo = need(oneOf(x.do, boss ? (['new', 'change', 'end', 'done', 'not_done', 'sign_off', 'return'] as const) : (['done', 'not_done'] as const), 'do'), 'Say what to do.')
  if (todo === 'done' || todo === 'not_done') return answerIt(x, d, todo === 'done' ? 'done' : 'not')
  if (todo === 'sign_off' || todo === 'return') return judge(x, d, todo === 'sign_off')
  if (todo !== 'end') return setTask(x, d)
  const all = d.all()
  const t = the(all, x.id, 'todos', 'task')
  if (isOver(t)) return { text: `${t.title} has ended already.` }
  if (t.every === 'once') no('That is only done once, so there is no next time to end. Take it out on its page if it is not wanted.')
  set('todos', t.id, { ends_on: addDays(today(), -1) })
  d.back(() => set('todos', t.id, { ends_on: t.ends_on }))
  return { text: `${t.title} does not come round again. What was answered before is kept.`, did: `Ended the task ${t.title}`, made: shows('tasks', { id: t.id }) }
}

// ── announcements ──

const everyone = (x: Bag) => textsOf(x.who).some((w) => /^(all|everybody|everyone|all employees|every employee)$/i.test(w))
export function post(x: Bag, d: Doing): Did {
  const all = d.all()
  const todo = need(oneOf(x.do, ['new', 'change', 'remove'] as const, 'do'), 'Say what to do.')
  const line = (a: All, p: Post) => postLine(a, p, '')
  if (todo === 'new') {
    const title = need(text(x.title), 'An announcement needs a title.')
    const id = add('posts', { title, text: text(x.text) ?? '', staff: named(x, 'who') && !everyone(x) ? people(all, x.who).filter((w) => w !== me().id) : [], pinned: !!yes(x.pinned), must_read: !!yes(x.must_read), file_id: null })
    d.back(() => del('posts', id))
    const now = d.all()
    const p = now.posts[id]
    return { text: `Posted, and ${p.staff.length ? namesOf(now, p.staff) : 'everybody who works there'} ${p.staff.length > 1 ? 'have' : 'has'} been told: ${line(now, p)}`, did: `Announcement: ${title}`, made: shows('board') }
  }
  const p = the(all, x.id, 'posts', 'announcement')
  if (todo === 'remove') {
    del('posts', p.id)
    d.back(() => void add('posts', p))
    return { text: `Taken down: ${p.title}.`, did: `Took down ${p.title}`, made: shows('board') }
  }
  const to = onlyChanged({ ...(text(x.title) ? { title: text(x.title)! } : {}), ...(named(x, 'text') ? { text: box(x, 'text')! } : {}), ...(named(x, 'who') ? { staff: everyone(x) ? [] : people(all, x.who).filter((w) => w !== me().id) } : {}), ...(yes(x.pinned) === undefined ? {} : { pinned: yes(x.pinned)! }), ...(yes(x.must_read) === undefined ? {} : { must_read: yes(x.must_read)! }) }, p)
  if (!Object.keys(to).length) return { text: SAME }
  d.back(change('posts', p.id, to))
  return { text: `Changed: ${line(d.all(), d.all().posts[p.id])}`, did: `Changed ${p.title}`, made: shows('board') }
}

// ── vehicles and equipment ──

/** Which of them is meant: by its reference, or by what it is called where only one is called that. */
function kitMeant(all: All, x: Bag): Kit {
  const said = text(x.id) ?? no('Say which, with its reference in id.')
  const got = found(all, said, ['kit'])
  if (got) return all.kit[got.id]
  const list = listOf(all, 'kit').filter((k) => !k.retired)
  const some = list.filter((k) => matches(said, k.name, k.ident))
  return some.length === 1 ? some[0] : no(some.length ? `More than one fits "${said}": ${some.map((k) => kitLine(all, k)).join('; ')}. Say which.` : `There is nothing called "${said}" among the vehicles and equipment.`)
}
export function kit(x: Bag, d: Doing): Did {
  const all = d.all()
  const { boss, id: mine } = me()
  const todo = need(oneOf(x.do, boss ? (['fault', 'repaired', 'new', 'change'] as const) : (['fault', 'repaired'] as const), 'do'), 'Say what to do.')
  const made = shows('kit')
  if (todo === 'fault' || todo === 'repaired') {
    const k = kitMeant(all, x)
    const words = todo === 'fault' ? need(text(x.fault) ?? text(x.note), 'Say what is wrong with it, with fault.') : ''
    if (todo === 'repaired') {
      if (!k.fault) return { text: `No fault is down for ${k.name}.` }
      if (!boss && k.staff_id !== mine) no(`${k.name} is not one that they have themselves, so their manager has to say that it is repaired.`)
    }
    // the creator puts it back as it was. Anybody else says it again
    const was = { fault: k.fault, fault_by: k.fault_by, fault_at: k.fault_at, retired: k.retired }
    const put = (fault: string) => set('kit', k.id, { fault, fault_by: fault ? mine : null, fault_at: fault ? new Date().toISOString() : null })
    put(words)
    d.back(() => (boss ? set('kit', k.id, was) : put(was.fault)))
    const now = d.all()
    return { text: `${words ? `The fault is down${boss ? '' : ', and their manager has been told'}` : 'It is down as repaired'}: ${kitLine(now, now.kit[k.id])}.${words && k.fault ? ` That took the place of what was there: "${clip(k.fault)}".` : ''}`, did: words ? `Fault with ${k.name}` : `${k.name} repaired`, made }
  }
  const was = todo === 'change' ? kitMeant(all, x) : undefined
  const name = box(x, 'name') ?? was?.name ?? ''
  if (!name) no('It needs a name.')
  const kind = oneOf(x.kind, Object.keys(KIT_KIND) as KitKind[], 'kind') ?? was?.kind ?? no('Say what sort of thing it is, with kind.')
  const nobody = /^(nobody|no one|none)$/i.test(text(x.who) ?? '')
  const staff_id = nobody ? null : text(x.who) ? people(all, x.who)[0] : (was?.staff_id ?? null)
  const dates = [...(was?.dates ?? [])]
  for (const v of listSaid(x.dates).map(bagOf)) {
    const [what, when] = [need(text(v.name), 'Each of the dates needs a name, such as MOT.'), need(day(v.on, 'on'), 'Each of the dates needs its day, in on.')]
    const at = dates.findIndex((y) => y.name.toLowerCase() === what.toLowerCase())
    if (at < 0) dates.push({ name: what, on: when })
    else dates[at] = { ...dates[at], on: when }
  }
  if (dates.length > 12) no('There can be up to 12 dates on one.')
  const ident = box(x, 'ident') ?? was?.ident ?? ''
  const row = { kind, name, ident: kind === 'van' ? ident.toUpperCase() : ident, staff_id, dates, note: box(x, 'note') ?? was?.note ?? '' }
  if (was) {
    const to = onlyChanged(row, was)
    if (!Object.keys(to).length) return { text: SAME }
    d.back(change('kit', was.id, to))
    const now = d.all()
    return { text: `Changed. It was: ${kitLine(all, was)}\nIt is now: ${kitLine(now, now.kit[was.id])}`, did: `Changed ${name}`, made }
  }
  const id = add('kit', row)
  d.back(() => del('kit', id))
  return { text: `Put in: ${kitLine(d.all(), d.all().kit[id])}.`, did: `Added ${name}`, made }
}
