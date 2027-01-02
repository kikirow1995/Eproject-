// What somebody who works for the company may put in, change and take out, one list at a time: the rules that the database goes by.
// The pages only offer what is allowed, so there it is never asked. What is asked for in words may not be, so the AI asks here before
// it does anything for them; and so does the company that is made up to try things in, where the database would let it come to nothing
// without a word.

import { below } from '../model/ranks'
import { isFor } from '../model/todos'
import type { All, ID, Table, Todo } from '../model/types'
import type { Op, Who } from './rules'

/** What the rules look at in a row, whichever list it is in. */
interface One {
  id?: ID
  staff_id?: ID | null
  by_id?: ID | null
  to_id?: ID
  job_id?: ID | null
  staff?: ID[]
  state?: string
  hidden?: boolean
  private?: boolean
  todo_id?: ID | null
  created_at?: string
}
interface Asked {
  all: All
  op: Op
  me: ID
  /** Whether they can make quotes and invoices. */
  papers: boolean
  /** What is to be different. */
  row: object
  /** The row as it is, where there is one, and as it is to be. */
  was: One
  now: One
  /** Whether it is on a job that they are on. */
  on: (r: One) => boolean
}
type Rule = (x: Asked) => boolean

const own: Rule = ({ was, now, me, op }) => (op.do === 'add' || was.staff_id === me) && now.staff_id === me
const self: Rule = ({ op, me }) => op.key === me
/** On one of their jobs, and put there by them. */
const byThem: Rule = ({ was, on, me }) => on(was) && was.by_id === me
/** On one of their jobs, or on none. */
const loose: Rule = ({ now, on }) => !now.job_id || on(now)
const alone = (r: One, me: ID) => r.staff?.length === 1 && r.staff[0] === me
const theirFile: Rule = ({ was, on, me }) => was.by_id === me && (on(was) || was.staff_id === me)

/** The task that something is said of. */
const taskOf = (x: Asked): Todo | undefined => x.all.todos[x.now.todo_id ?? '']
const shared = (x: Asked) => taskOf(x)?.private && isFor(x.all, taskOf(x)!, x.me)
const judged: Rule = (x) => taskOf(x)?.by_id === x.me
/** To somebody below them, or to nobody at all. Whoever has been moved since keeps what they were sent. */
const sendable: Rule = ({ all, was, now, me }) => now.by_id === me && (!!now.private || (!!now.staff?.length && now.staff.every((s) => s === me || below(all, me).has(s) || (!was.private && !!was.staff?.includes(s)))))

export const CREW: Partial<Record<Table, Partial<Record<Op['do'], Rule>>>> = {
  staff: { set: self },
  // what it says of these is for whoever can make quotes and invoices, and nobody else is asked about them
  quotes: { add: ({ papers, now, me }) => papers && now.by_id === me, set: ({ papers, was, me }) => papers && was.by_id === me, del: ({ papers, was, me }) => papers && was.by_id === me },
  clients: { add: ({ papers }) => papers },
  money: { add: ({ papers, all, op, me }) => papers && !!all.jobs[op.key]?.staff.includes(me), set: ({ papers, all, op, me }) => papers && !!all.jobs[op.key]?.staff.includes(me) },
  people: { set: self },
  jobs: { add: ({ papers, now, me }) => papers && alone(now, me), del: ({ papers, was, me }) => papers && was.by_id === me && alone(was, me) && Date.now() - Date.parse(was.created_at ?? '') < 3600000, set: ({ row, was, me }) => !!was.staff?.includes(me) && Object.keys(row).every((k) => k === 'status') },
  tasks: { add: ({ now, on }) => on(now), set: ({ was, on }) => on(was), del: byThem },
  scenes: { set: ({ was, on }) => on(was) },
  visits: { add: (x) => alone(x.now, x.me) && loose(x), set: ({ was, now, me }) => was.by_id === me && alone(was, me) && alone(now, me), del: ({ was, me }) => was.by_id === me && alone(was, me) },
  times: { add: (x) => own(x) && loose(x), set: (x) => own(x) && loose(x) && x.was.state !== 'agreed' && x.now.state !== 'agreed', del: (x) => own(x) && x.was.state !== 'agreed' },
  notes: { add: ({ now, on }) => on(now) && !now.hidden, set: (x) => byThem(x) && !x.now.hidden, del: byThem },
  files: { add: ({ now, on, me }) => (on(now) || now.staff_id === me) && !now.hidden, set: theirFile, del: theirFile },
  bills: { add: loose, set: (x) => x.was.by_id === x.me && x.was.state === 'new' && loose(x), del: ({ was, me }) => was.by_id === me && was.state === 'new' },
  materials: { add: ({ now, on }) => on(now), set: ({ was, on }) => on(was), del: byThem },
  certs: { add: ({ now, on }) => on(now), set: byThem, del: byThem },
  leave: { add: own, set: own },
  seen: { add: own, del: own },
  quals: { add: own, set: own, del: own },
  costs: { add: (x) => own(x) && loose(x), set: (x) => own(x) && loose(x) && open(x.was), del: (x) => own(x) && open(x.was) },
  answers: { add: own, set: own, del: own },
  // what they have asked for themselves, of those below them or of nobody, is theirs to change. Anybody who is in on a private one can do it
  todos: { add: sendable, set: (x) => x.was.by_id === x.me && sendable(x), del: ({ was, me }) => was.by_id === me },
  dones: { add: own, set: (x) => x.now.staff_id === x.me && (x.was.staff_id === x.me || !!shared(x)), del: own },
  passes: { add: judged, set: judged, del: judged },
  handovers: { set: own },
  alerts: { set: ({ was, me }) => was.to_id === me, del: ({ was, me }) => was.to_id === me },
  // anybody can say what is wrong with a van. The rest about it is not theirs to change
  kit: { set: ({ row }) => Object.keys(row).every((k) => k.startsWith('fault')) },
}
/** An expense that has not been decided. */
const open = (r: One) => r.state === 'asked' || r.state === 'declined'

/** Whether somebody who works there may do this. What has gone in the meantime can be asked for again: nothing comes of it. */
export function mayDo(all: All, op: Op, { id: me, papers = false }: Pick<Who, 'id' | 'papers'>): boolean {
  const had = all[op.t][op.key] as One | undefined
  if (!had && op.do !== 'add') return true
  const was: One = had ?? {}
  const row: One = op.do === 'del' ? {} : op.row
  const x: Asked = { all, op, me, papers, row, was, now: { by_id: me, ...was, ...row }, on: (r) => !!r.job_id && !!all.jobs[r.job_id]?.staff.includes(me) }
  // the same mark, put in on another device already
  const how = had && op.do === 'add' && CREW[op.t]?.set ? 'set' : op.do
  return !!CREW[op.t]?.[how]?.(x)
}
