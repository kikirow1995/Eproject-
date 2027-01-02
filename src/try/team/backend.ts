// The account system for the made-up company, played by the page itself. What somebody may do and see, and what comes of it, is worked
// out by the section's own rules, which are the ones that the database goes by: so what is refused here is refused for real, in the
// same words. All of it is in memory, and gone with the page.

import { type Account, type Backend, type Invited, NotOnTeam, type Pulled, Refused } from '../../certiphase/data/backend'
import { mayDo } from '../../certiphase/data/rights'
import { carry, refusal, visibleTo } from '../../certiphase/data/rules'
import type { Somebody } from '../../certiphase/model/access'
import type { Feedback } from '../../certiphase/model/feedback'
import { measure } from '../../certiphase/model/measure'
import { isThere } from '../../certiphase/model/scenes'
import { type All, type Bonus, type ID, type Metric, type Row, SINCE, type Table, TABLES } from '../../certiphase/model/types'
import { range } from '../../certiphase/model/when'
import { MADE_UP } from '../../account/state'

/** What somebody has in the rest of the app: kept when it is taken away, to be given back as it was. */
export interface There extends Omit<Somebody, 'certiphase' | 'eproject'> {
  open: boolean
}
export interface World {
  all: All
  /** Who can use the rest of the app as well, or only that. */
  there: Map<ID, There>
  /** Who has been added and has not joined yet. */
  waiting: Set<ID>
  files: Map<string, Blob>
  /** What has been said about the app, the newest first. */
  feedback: Feedback[]
  /** The lessons that have been gone through since it was made. */
  completed?: { who: ID; lesson: string; v: number; at: string }[]
}

/** It leads nowhere, and says so to anybody who is sent it. */
const NO_LINK = 'https://made-up.example/this-link-does-not-open'
const NOT_YOURS = 'You do not have permission to make that change, so it has been undone.'
const BOSS_IS = { id: '', boss: true }
const goesBy = (b: Bonus, m: Metric) => b.metric === m || b.checks.some((c) => c.metric === m)

/** Everybody but the creator, and which of the two they have. */
export function everybody(world: World): Account[] {
  const { staff, people } = world.all
  const ids = new Set([...Object.values(staff).filter((s) => !s.boss).map((s) => s.id), ...world.there.keys()])
  return [...ids]
    .map((id): Account => {
      const { open = false, ...t } = world.there.get(id) ?? { kind: 'engineer' as const, ours: true, company: '', name: '', email: '' }
      const joined = !world.waiting.has(id)
      return { ...t, id, name: staff[id]?.name || t.name, email: people[id]?.email || t.email, certiphase: !!staff[id]?.active, eproject: open, staff: !!staff[id], joined, seen_at: joined ? new Date().toISOString() : null }
    })
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email))
}

/** Let somebody into either, or take it away. The one that is not named stays as it was. */
function give(world: World, id: ID, what: { certiphase?: boolean; eproject?: boolean }): void {
  const a = everybody(world).find((x) => x.id === id)
  if (!a) throw new Refused('That person could not be found.')
  const op = (t: Table, row: Record<string, unknown>, how: 'add' | 'set' = 'add') => (world.all = carry(world.all, { id: '', do: how, t, key: id, row }, BOSS_IS))
  if (what.certiphase !== undefined && what.certiphase !== a.certiphase) {
    if (a.staff) op('staff', { active: what.certiphase }, 'set')
    else {
      op('staff', { name: a.name, colour: Object.keys(world.all.staff).length % 8 })
      op('people', { email: a.email, started_on: new Date().toISOString().slice(0, 10) })
      op('pay', {})
    }
  }
  if (what.eproject !== undefined && what.eproject !== a.eproject) world.there.set(id, { name: a.name, email: a.email, kind: 'engineer', ours: true, company: '', ...world.there.get(id), open: what.eproject })
}

/** Somebody new. No email goes to them: there is nobody there. */
function invite(world: World, x: { email: string; name: string; link: boolean; eproject?: boolean; sure?: boolean }): Invited {
  const email = x.email.trim().toLowerCase()
  const link = x.link ? NO_LINK : undefined
  const had = everybody(world).find((a) => a.email.toLowerCase() === email)
  if (had) {
    if (had.certiphase) throw new Refused('This person is already an employee.')
    if (!had.ours && !x.sure) return { there: { name: had.name, email: had.email, kind: had.kind, company: had.company, open: had.eproject } }
    give(world, had.id, { certiphase: true, ...(x.eproject ? { eproject: true } : {}) })
    return had.joined ? { id: had.id, already: true } : { id: had.id, link }
  }
  // numbered as whatever is made up is: twelve more, after what they all begin with
  const id = `${MADE_UP}${crypto.randomUUID().slice(-12)}`
  world.waiting.add(id)
  world.there.set(id, { kind: 'engineer', ours: true, company: '', name: x.name, email, open: !!x.eproject })
  give(world, id, { certiphase: true })
  return { id, link }
}

/** What is said about the app, by whoever is asking. None of it is for the people who make the app: it is for the creator of the made-up company. */
function feedbackFor(world: World, me: { id: ID; boss: boolean }): Backend['feedback'] {
  const one = (id: ID) => {
    const x = world.feedback.find((y) => y.id === id && (me.boss || y.user_id === me.id))
    if (!x) throw new Refused('That has been taken away.')
    return x
  }
  const change = (id: ID, how: Partial<Feedback>) => (world.feedback = world.feedback.map((y) => (y === one(id) ? { ...y, ...how } : y)))
  const tell = (to: ID, title: string, words: string, ref: ID) => (world.all = carry(world.all, { id: '', do: 'add', t: 'alerts', key: crypto.randomUUID(), row: { to_id: to, kind: 'feedback', title, text: words, page: 'feedback', ref } }, BOSS_IS, true))
  const boss = () => Object.values(world.all.staff).find((s) => s.boss)!.id
  const first = () => world.all.staff[me.id]?.name.split(' ')[0] ?? 'Somebody'
  return {
    list: async () => structuredClone(world.feedback.filter((x) => me.boss || x.user_id === me.id)),
    async send(x, pictures) {
      pictures.forEach((p, i) => world.files.set(`feedback/${x.id}/${i + 1}.jpg`, p))
      world.feedback = [{ ...x, user_id: me.id, pictures: pictures.length, status: 'new', talk: [], sent_at: new Date().toISOString(), new_to_creator: !me.boss, new_to_them: false }, ...world.feedback]
      if (!me.boss) tell(boss(), `${first()} ${{ problem: 'reported a problem with the app', idea: 'sent an idea for the app', improvement: 'suggested an improvement to the app', question: 'asked a question about the app' }[x.kind]}`, x.words, x.id)
    },
    async picture(id, n) {
      const file = world.files.get(`feedback/${id}/${n}.jpg`)
      if (!file) throw new Refused('This file is no longer available.')
      return file
    },
    async say(id, words) {
      const x = one(id)
      const theirs = x.user_id === me.id
      change(id, { talk: [...x.talk, { by: me.boss ? 'creator' : 'them', at: new Date().toISOString(), words }], new_to_creator: x.new_to_creator || !me.boss, new_to_them: x.new_to_them || (me.boss && !theirs) })
      if (me.boss !== theirs) tell(me.boss ? x.user_id : boss(), me.boss ? 'Reply to your feedback' : `${first()} replied about their feedback`, words, id)
    },
    async mark(id, step) {
      if (!me.boss) throw new Refused('Only the creator can change that.')
      const x = one(id)
      const theirs = x.user_id === me.id
      change(id, { status: step, new_to_creator: false, new_to_them: x.new_to_them || (step !== 'new' && !theirs) })
      if (step !== 'new' && step !== x.status && !theirs) tell(x.user_id, { looking: 'Your feedback is being looked at', done: 'Your feedback has been dealt with', no: 'Your feedback has been reviewed' }[step], x.words, id)
    },
    async seen(id) {
      change(id, me.boss ? { new_to_creator: false } : { new_to_them: false })
    },
    async remove(x) {
      world.feedback = world.feedback.filter((y) => y !== one(x.id))
    },
  }
}

/**
 * The way to it for one of them. `left`: whether they have been left since. Then nothing more is taken from them, and what is on the
 * device of theirs is put away, as it is for somebody who no longer works there.
 */
export function backendFor(world: World, me: { id: ID; boss: boolean }, left: () => boolean): Backend {
  const here = () => {
    if (left()) throw new NotOnTeam()
  }
  /** Whoever has both apps can make quotes and invoices, unless the creator has said not. */
  const as = () => ({ ...me, papers: me.boss || (!!world.there.get(me.id)?.open && !!world.there.get(me.id)?.ours && world.all.staff[me.id]?.papers !== false) })
  const bossOnly = () => {
    here()
    if (!me.boss) throw new Refused('Only the creator can do that.')
  }
  return {
    demo: true,
    async pull(since, only): Promise<Pulled> {
      here()
      const all = visibleTo(world.all, as())
      // a little before now, so that what is done as this is being read is in the next one
      const out: Pulled = { at: new Date(Date.now() - 1000).toISOString(), rows: {}, counts: {}, has: [...SINCE], papers: as().papers }
      for (const t of TABLES) {
        if (only && !only.includes(t)) continue
        const rows = Object.values(all[t]) as Row[]
        const fresh = since ? rows.filter((r) => r.updated_at > since) : rows
        if (fresh.length) (out.rows as Record<Table, Row[]>)[t] = fresh
        out.counts[t] = rows.length
      }
      return out
    },
    async send(op) {
      if (left()) throw new Refused('You have stopped being them, so that was not done.')
      const no = refusal(world.all, op, as()) ?? (me.boss || mayDo(world.all, op, as()) ? undefined : NOT_YOURS)
      if (no) throw new Refused(no)
      world.all = carry(world.all, op, as(), true)
    },
    async measures(from, to) {
      here()
      const all = measure(world.all, from, to)
      if (me.boss) return all
      const told = Object.values(world.all.bonuses).filter((b) => b.active && (!b.staff.length || b.staff.includes(me.id)))
      return all.filter((m) => told.some((b) => goesBy(b, m.metric) && (m.staff_id === me.id || (!m.staff_id && b.who === 'team'))))
    },
    async away(from, to) {
      here()
      const off = Object.values(world.all.leave).filter((l) => l.state === 'agreed' && l.staff_id !== me.id)
      return range(from, to).map((day) => ({ day, n: off.filter((l) => l.from_on <= day && l.to_on >= day).length })).filter((d) => d.n)
    },
    async putFile(path, file) {
      if (!left()) world.files.set(path, file)
    },
    async getFile(at) {
      // the pictures of a job that was made on a build are EProject's
      const path = isThere(at) ?? at
      const file = world.files.get(path) ?? (await (await import('./pictures')).madeUp(path, world.all))
      if (!file) throw new Refused('This file is no longer available.')
      return file
    },
    tidy: async () => {},
    async accounts() {
      bossOnly()
      return everybody(world)
    },
    async invite(who) {
      bossOnly()
      return invite(world, who)
    },
    async link() {
      bossOnly()
      return NO_LINK
    },
    async give(id, what) {
      bossOnly()
      give(world, id, what)
    },
    feedback: feedbackFor(world, me),
  }
}
