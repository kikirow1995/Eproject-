// What goes between the creator and the people who work for them: the tasks that are given out and answered, announcements, and the vehicles
// and equipment that they have.

import { answer, pass, unpass } from '../data/acts'
import { addFile } from '../data/files'
import { add, change, del, listOf, set, useCp } from '../data/store'
import { KIT_KIND } from '../model/choices'
import { matches, onlyChanged } from '../model/jobs'
import { theirs } from '../model/ranks'
import { canChange, canSign, EVERY, howOften, isAlone, isOpen, isOver, isPressing, nextDue, peopleFor, toSignOff, type Turn, turnId, turnOn, turnsNow, wants } from '../model/todos'
import type { All, Every, ID, Kit, KitKind, Post, Todo } from '../model/types'
import { addDays, DAYS, today, weekday } from '../model/when'
import type { Did, Doing } from './doing'
import { bits, clip, flat, keptSaid, kitLine, many, on, postLine, turnLine, wantSaid } from './lines'
import { shows } from './made'
import { pictures } from './pics'
import { found, nameOf, namesOf, people, ref, the } from './refs'
import { type Bag, bagOf, box, day, listOf as listSaid, named, need, no, oneOf, text, textsOf, yes } from './said'
import { SAME } from './time'

const me = () => useCp.getState().me

// ── tasks ──

const EACH = Object.keys(EVERY) as Every[]
const EVERYBODY = /^(all|everybody|everyone|all employees|every employee)$/i
const everyone = (x: Bag) => textsOf(x.who).some((w) => EVERYBODY.test(w))
/** Private tasks, tasks from anybody but the creator, and what was done in words: an account that has not been brought up to date has none of it. */
const able = () => useCp.getState().has.includes('own_tasks')
const forWhom = (all: All, t: Todo): string => (isAlone(t) || t.staff.join() === me().id ? 'themselves' : t.private ? 'whoever is in on it' : t.staff.length ? namesOf(all, t.staff) : 'every employee')
const todoLine = (all: All, t: Todo): string => bits(`${ref(all, 'todos', t.id)} ${flat(t.title, 200)}`, `for ${forWhom(all, t)}`, `${howOften(t)}, ${t.every === 'once' ? 'due' : 'first due'} ${on(t.starts_on)}${t.ends_on && t.every !== 'once' ? ` until ${on(t.ends_on)}` : ''}`, keptSaid(all, t), wantSaid(t), t.about && `"${flat(t.about, 300)}"`)
/** One that they asked for themselves. The creator can change anybody's, other than one that is private. */
function ofTheirs(all: All, v: unknown): Todo {
  const t = the(all, v, 'todos', 'task')
  return canChange(all, t, me().id) ? t : no(`${nameOf(all, t.by_id)} asked for ${t.title}, so only ${nameOf(all, t.by_id)} can change it. What can be done is to answer it, with done or not_done.`)
}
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
  const self = me().id
  if (t.state === 'met') no('That one is over and done with already.')
  if (t.todo.private && t.state === 'said' && t.who !== self) no(`${nameOf(all, t.who)} has said that it is done already${canSign(all, t.todo, self) ? ': sign it off, or send it back' : ''}.`)
  const id = t.done?.id ?? turnId('done', t.todo, t.who, t.due)
  const pics = await pictures(d, x.photos)
  const had = listOf(all, 'files').filter((f) => f.for_id === id).length
  if (said === 'done' && t.todo.photo && !had && !pics.length) no('That task asks for a photo of what was done. Ask them to send one here, and give it in photos.')
  const words = text(x.note) ?? ''
  if (said === 'done' && wants(t.todo) === 'told' && !had && !pics.length && !words) no('Ask what was done, and give it in note, or a photo of it in photos. It is kept with the task, for whoever signs it off.')
  for (const p of pics) {
    const f = await addFile(p.blob, { staff_id: t.todo.private ? self : t.who, todo: t.todo }, 'photo', { for_id: id, name: t.todo.title.slice(0, 200), caption: p.of.note || p.of.label })
    d.back(() => del('files', f))
  }
  d.back(answer(t, said, words))
  const now = d.all()
  // what they asked of themselves is over with. Anything else waits for whoever asked
  const own = t.todo.by_id === self || (me().boss && !t.todo.private)
  const to = nameOf(all, t.todo.by_id && all.staff[t.todo.by_id]?.active ? t.todo.by_id : listOf(all, 'staff').find((s) => s.boss)?.id)
  return { text: `${said === 'done' ? (own ? 'Done' : `Sent to ${to}, to check and sign off`) : own ? 'Put down as not done' : `${to} has been told that it is not done`}: ${turnLine(now, turnOn(now, t.todo, t.who, t.due))}${pics.length ? `, with ${many(pics.length, 'photo')}` : ''}.`, did: `${said === 'done' ? 'Completed' : 'Not completed'}: ${t.todo.title}`, made: shows('tasks') }
}
function judge(x: Bag, d: Doing, right: boolean): Did {
  const all = d.all()
  const t = the(all, x.id, 'todos', 'task')
  if (!canSign(all, t, me().id)) no(`${nameOf(all, t.by_id)} asked for ${t.title}, so it is for ${nameOf(all, t.by_id)} or the creator to sign off.`)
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
function setTask(x: Bag, d: Doing, was?: Todo): Did {
  const all = d.all()
  const { id: self, boss } = me()
  const has = able()
  const title = box(x, 'title') ?? was?.title ?? ''
  if (!title) no('A task needs a title.')
  const team = boss ? listOf(all, 'staff').filter((s) => s.active && !s.boss) : theirs(all, self)
  // who is in on a private one, and who another is for
  const shared = named(x, 'share') ? (textsOf(x.share).some((w) => EVERYBODY.test(w)) ? listOf(all, 'staff').filter((s) => s.active).map((s) => s.id) : people(all, x.share)) : undefined
  const asked = named(x, 'who') ? (everyone(x) ? (boss ? [] : team.map((s) => s.id)) : people(all, x.who)) : undefined
  const self_ = asked?.length === 1 && asked[0] === self
  if (!has && (!boss || yes(x.private) || shared?.length)) no(boss ? 'A private task can be shared once their account system has been updated, with Set up accounts. Until then one for "me" alone is theirs.' : 'Tasks of their own can be made once the account system has been updated, which is for the creator to do.')
  // there is nobody else for it to be for
  const nobody = !team.length
  if (!was && !asked && !shared && !yes(x.private) && !nobody) no(`Say who it is for, with who: names${boss ? ', "me", or "everybody"' : ' of those below them, or "me"'}. One for "me" is private. Everybody that it is for is told.`)
  const hidden = has && (yes(x.private) ?? (shared ? true : asked ? self_ || (!!was?.private && !everyone(x)) : (was?.private ?? true)))
  const staff = hidden ? [...new Set([...(shared ?? (asked && !self_ ? [] : (was?.private ? was.staff : []))), ...(asked ?? [])])].filter((s) => s !== self) : (asked ?? (was && !was.private ? was.staff : nobody ? [self] : no('Say who it is for, with who, if it is not to be private any more.')))
  const mine = !hidden && staff.join() === self
  if (!hidden && !staff.length && nobody) no('There are no employees for it to be for.')
  if (!hidden && !boss) {
    const not = staff.filter((s) => s !== self && !team.some((y) => y.id === s) && !(was && !was.private && was.staff.includes(s)))
    if (not.length || !staff.length) no(`${not.length ? `${namesOf(all, not)} ${not.length === 1 ? 'does' : 'do'} not report to them` : 'Nobody reports to them'}, so they cannot give ${not.length === 1 ? 'that person' : 'anybody'} a task. ${team.length ? `They can give one to ${namesOf(all, team.map((s) => s.id))}. ` : ''}A private one can be shared with anybody, with share.`)
  }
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
  const alone = hidden && !staff.length
  const photo = !alone && (yes(x.photo) ?? was?.photo ?? (!has && !mine))
  const row = { title, about: box(x, 'about') ?? was?.about ?? '', staff, every, days: on_, starts_on: from, ends_on: ends, photo, ...(has ? { private: hidden, told: !photo && (alone || (was ? was.told || was.photo : true)) } : {}) }
  if (was) {
    const to = onlyChanged<Partial<Todo>>(row, was, ['every', 'days', 'starts_on', 'ends_on'])
    if (!Object.keys(to).length) return { text: SAME }
    d.back(change('todos', was.id, to))
    const now = d.all()
    return { text: `Changed. It was: ${todoLine(all, was)}\nIt is now: ${todoLine(now, now.todos[was.id])}`, did: `Changed the task ${title}`, made: shows('tasks', { id: was.id }) }
  }
  const id = add('todos', { ...row, bonus_id: null, pence: 0 })
  d.back(() => del('todos', id))
  const now = d.all()
  const past = from < today() && !again ? ' That day has gone.' : every === 'days' && !on_.includes(weekday(from)) ? ` It is first due on ${on(nextDue(now, now.todos[id]) ?? from)}.` : ''
  const how = alone || mine ? 'On their own list, where nobody else can see it' : hidden ? 'Shared, and whoever it is shared with has been told. Nobody else can see it' : 'Given out, and whoever it is for has been told'
  return { text: `${how}: ${todoLine(now, now.todos[id])}.${past}`, did: `${hidden ? 'Private task' : `Task for ${mine ? 'yourself' : forWhom(now, now.todos[id])}`}: ${title}${hidden && staff.length ? `, shared with ${namesOf(now, staff)}` : ''}`, made: shows('tasks', { id }) }
}
export async function task(x: Bag, d: Doing): Promise<Did> {
  const todo = need(oneOf(x.do, ['new', 'change', 'end', 'remove', 'done', 'not_done', 'sign_off', 'return'] as const, 'do'), 'Say what to do.')
  if (todo === 'done' || todo === 'not_done') return answerIt(x, d, todo === 'done' ? 'done' : 'not')
  if (todo === 'sign_off' || todo === 'return') return judge(x, d, todo === 'sign_off')
  if (todo === 'new') return setTask(x, d)
  const all = d.all()
  const t = ofTheirs(all, x.id)
  if (todo === 'change') return setTask(x, d, t)
  if (todo === 'remove') {
    // the answers and the photos go with one, and those could not be put back
    if ([...listOf(all, 'dones'), ...listOf(all, 'passes')].some((y) => y.todo_id === t.id)) no(`${t.title} has been answered, and what was said and shown for it would go as well. They can delete it themselves, on its page under Tasks${t.every === 'once' ? '' : ', or it can be ended, which keeps all of that'}.`)
    del('todos', t.id)
    d.back(() => void add('todos', t))
    return { text: `Taken out: ${todoLine(all, t)}`, did: `Took out the task ${t.title}`, made: shows('tasks') }
  }
  if (isOver(t)) return { text: `${t.title} has ended already.` }
  if (t.every === 'once') no('That is only done once, so there is no next time to end. Use remove if it is not wanted.')
  set('todos', t.id, { ends_on: addDays(today(), -1) })
  d.back(() => set('todos', t.id, { ends_on: t.ends_on }))
  return { text: `${t.title} does not come round again. What was answered before is kept.`, did: `Ended the task ${t.title}`, made: shows('tasks', { id: t.id }) }
}

// ── announcements ──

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
