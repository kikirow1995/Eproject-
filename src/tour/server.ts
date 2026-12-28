// The account system that the demos play in. It answers all that the app asks of the real one, and by the same rules, from
// lists that are only in the page: nothing is sent anywhere, and when the demo is over it has never been.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { MadeUp } from '../account/api'
import { tidy } from '../account/contacts'
import { paidUp } from '../account/state'
import { today as localToday } from '../model/ops'
import type { ID } from '../model/types'
import { boardSaid } from './aBoard'

export type Row = Record<string, any>
export interface Tables {
  profiles: Row[]
  firms: Row[]
  memberships: Row[]
  prices: Row[]
  packages: Row[]
  jobs: Row[]
  copies: Row[]
  papers: Row[]
  requests: Row[]
  handed: Row[]
  shown: Row[]
  feedback: Row[]
  settings: Row[]
  board_reader: Row[]
  board_reads: Row[]
  film_card: Row[]
}
type Table = keyof Tables
/** What is kept beside the lists: photos, and the PDFs of quotes. One of these can be left to be made when it is first asked for. */
export type Files = Map<string, Blob | (() => Promise<Blob>)>

let t: Tables
let files: Files
let me: Row

const now = () => new Date().toISOString()
const boss = () => me.role === 'creator'
const ours = (r: Row) => boss() || (!!me.firm_id && r.firm_id === me.firm_id)
const mine = (r: Row) => r.customer_email === me.email
const by = (of: Row[], id: unknown) => of.find((r) => r.id === id)
const person = (email: string) => t.profiles.find((p) => p.email === email)
/** The creator's own company: the one that anybody can ask. */
const creators = (): ID | undefined => t.profiles.find((p) => p.role === 'creator')?.firm_id
/** A job that has not been deleted. What was sent of one that has is out of a customer's sight. */
const there = (r: Row) => t.jobs.some((j) => j.firm_id === r.firm_id && j.id === r.job_id && !j.deleted_at)
const shownToMe = (r: Row) => !!r.ready && r.to_email === me.email && !!me.firm_id
const memberOf = (p: Row) => t.memberships.find((m) => (p.role === 'customer' ? m.customer_id === p.id : m.firm_id === p.firm_id))
const canSee = (p: Row | undefined) => !!p && p.status === 'active' && (p.free || paidUp(memberOf(p)?.status))
const no = (words: string): never => {
  throw new Error(words)
}

// ───────────────────────── who may see what, and what is filled in for them ─────────────────────────

const SEES: Record<Table, (r: Row) => boolean> = {
  profiles: (r) => r.id === me.id || ours(r),
  firms: (r) => boss() || r.id === me.firm_id,
  memberships: (r) => r.customer_id === me.id || ours(r),
  prices: () => true,
  packages: (r) => boss() || mine(r),
  jobs: ours,
  copies: (r) => ours(r) || (mine(r) && there(r)),
  papers: (r) => ours(r) || (r.ready && mine(r) && there(r)),
  requests: (r) => r.customer_id === me.id || (r.status !== 'draft' && ours(r)),
  handed: (r) => r.from_firm === me.firm_id || (r.ready && r.to_email === me.email),
  shown: (r) => ours({ firm_id: r.from_firm }) || shownToMe(r),
  feedback: (r) => boss() || r.user_id === me.id,
  settings: (r) => r.user_id === me.id,
  board_reader: boss,
  board_reads: (r) => r.owner_id === me.id,
  film_card: boss,
}
const NEW: Partial<Record<Table, (r: Row) => Row>> = {
  jobs: () => ({ rev: 1, deleted_at: null, saved_at: now() }),
  copies: () => ({ shared_at: now(), by_name: me.name, to_name: '' }),
  papers: () => ({ ready: false, sent_at: now(), seen_at: null, answer: null, answered_at: null, paid_pence: 0 }),
  handed: () => ({ status: 'waiting', ready: false, sent_at: now(), by_name: me.name, by_email: me.email, by_firm: by(t.firms, me.firm_id)?.name ?? '' }),
  shown: () => ({ ready: false, sent_at: now(), seen_at: null, to_name: '', title: '', place: '', by_id: me.id, by_name: me.name, by_email: me.email, by_firm: by(t.firms, me.firm_id)?.name ?? '' }),
  feedback: () => ({ user_id: me.id, status: 'new', talk: [], sent_at: now(), new_to_creator: true, new_to_them: false }),
  requests: (r) => {
    const c = by(t.copies, r.copy_id)
    const kind = r.kind ?? 'add'
    const has = { kind, copy_id: null, title: '', details: '', place: '', done_by: '', done_on: null, files: [], wants: [], explain: null, answer: '', visit_pence: null, visited_on: null, day: null, half: '', days: [], offers: [], priority: false, picked_at: null, move_at: null, done_at: null, answered_by: null, answered_at: null, paid_at: null }
    // about somebody else's job, it can still be asked of the creator
    const other = !!c && kind !== 'add' && r.firm_id !== c.firm_id && r.firm_id === creators()
    return { ...has, firm_id: other ? r.firm_id : (c?.firm_id ?? r.firm_id), job_firm: other ? c.firm_id : null, job_id: c?.job_id ?? null, job_name: c?.name ?? '', customer_id: me.id, fee_pence: kind === 'add' ? t.prices[0].request : 0, status: 'draft', created_at: now(), changed_at: now() }
  },
}
/** What changes by itself when something else on the line does. */
const SAVED: Partial<Record<Table, (r: Row, was: Row) => Row>> = {
  jobs: (r) => ({ rev: r.rev + 1, saved_at: now() }),
  copies: () => ({ shared_at: now() }),
  requests: (r, was) => ({ changed_at: now(), ...(JSON.stringify(r.days) !== JSON.stringify(was.days) ? { offers: [] } : {}) }),
  shown: (r, was) => (r.data !== was.data ? { sent_at: now(), seen_at: null } : {}),
  papers: (r, was) => ({ ...(r.ready && !was.ready ? { sent_at: now(), seen_at: null } : {}), ...(r.total_pence !== was.total_pence ? { answer: null, answered_at: null } : {}) }),
}

// ───────────────────────── asking for lines ─────────────────────────

const WAYS = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'])
/** What a line has under a name such as `data->shared->o`. */
const at = (r: Row, path: string): any => path.split(/->>?/).reduce<any>((x, k) => x?.[k], r) ?? null

const TESTS: Record<string, (has: any, v: string) => boolean> = {
  is: (has, v) => String(has) === v,
  eq: (has, v) => String(has) === v,
  neq: (has, v) => has !== null && String(has) !== v,
  gt: (has, v) => has !== null && has > v,
  gte: (has, v) => has !== null && has >= v,
  lt: (has, v) => has !== null && has < v,
  lte: (has, v) => has !== null && has <= v,
  in: (has, v) => (v.slice(1, -1).match(/"(?:[^"\\]|\\.)*"|[^,]+/g) ?? []).some((x) => String(has) === x.replace(/^"|"$/g, '').replace(/\\(.)/g, '$1')),
}
function fits(r: Row, q: URLSearchParams): boolean {
  for (const [col, test] of q) {
    if (WAYS.has(col)) continue
    const [, not, op, v] = /^(not\.)?(\w+)\.([^]*)$/.exec(test)!
    if (TESTS[op](at(r, col), v) === !!not) return false
  }
  return true
}
function inOrder(rows: Row[], order: string | null): Row[] {
  const ways = (order ?? '').split(',').filter(Boolean).map((x) => x.split('.'))
  const cmp = (a: any, b: any) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1)
  return ways.length ? [...rows].sort((a, b) => ways.reduce((d, [col, way]) => d || cmp(at(a, col), at(b, col)) * (way === 'desc' ? -1 : 1), 0)) : rows
}
/** Only what was asked for on each line, by the names it was asked for under. */
const only = (r: Row, cols: string): Row => (cols === '*' ? r : Object.fromEntries(cols.split(',').map((c) => c.split(':')).map(([name, path = name]) => [name, at(r, path)])))

const json = (body: unknown, status = 200, more: Record<string, string> = {}) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...more } })
function reply(rows: Row[], q: URLSearchParams, h: Headers, status = 200): Response {
  const from = Number(q.get('offset') ?? 0)
  const some = inOrder(rows, q.get('order')).slice(from, from + Number(q.get('limit') ?? 1000)).map((r) => only(r, q.get('select') ?? '*'))
  if (!h.get('accept')?.includes('pgrst.object')) return json(some, status, { 'content-range': `${from}-${from + some.length - 1}/${rows.length}` })
  return some.length === 1 ? json(some[0], status) : json({ code: 'PGRST116', message: 'There is not one of them.', details: `The result contains ${some.length} rows`, hint: null }, 406)
}

/** Put a line in a list, with all that is filled in for it. */
export function put(table: Table, r: Row): Row {
  const row = { id: crypto.randomUUID(), ...NEW[table]?.(r), ...r }
  t[table].push(row)
  return row
}

/** Stands in for the way out to the internet: whatever the library asks for is answered here. */
async function answer(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const u = new URL(input instanceof Request ? input.url : String(input))
  const q = u.searchParams
  const h = new Headers(init.headers)
  const name = u.pathname.replace('/rest/v1/', '')
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
  try {
    if (name.startsWith('rpc/')) {
      const got = CALLS[name.slice(4)]?.(body ?? {})
      return got === undefined ? json(null, 204) : Array.isArray(got) ? reply(got, q, h) : json(got)
    }
    const table = name as Table
    const seen = t[table].filter((r) => SEES[table](r) && fits(r, q))
    const back = (rows: Row[], status: number) => (h.get('prefer')?.includes('return=representation') ? reply(rows, new URLSearchParams({ select: q.get('select') ?? '*' }), h, status) : json(null, 204))
    switch (init.method) {
      case 'POST':
        return back((Array.isArray(body) ? body : [body]).map((r: Row) => put(table, r)), 201)
      case 'PATCH':
        for (const r of seen) {
          const was = { ...r }
          Object.assign(r, body)
          Object.assign(r, SAVED[table]?.(r, was))
        }
        return back(seen, 200)
      case 'DELETE':
        t[table] = t[table].filter((r) => !seen.includes(r))
        return back(seen, 200)
      default:
        return reply(seen, q, h)
    }
  } catch (e) {
    return json({ code: 'P0001', message: e instanceof Error ? e.message : String(e), details: null, hint: null }, 400)
  }
}

// ───────────────────────── what the database does for them ─────────────────────────

/** A request that whoever is asking may answer. */
const requestFor = (id: ID): Row => {
  const r = by(t.requests, id)
  return r && r.status !== 'draft' && ours(r) ? r : no('That request is not yours to answer.')
}
const answered = (r: Row, x: Row) => void Object.assign(r, x, { changed_at: now() })
const feedbackFor = (id: ID): Row => by(t.feedback, id) ?? no('That has been taken away.')
/** One of the customer's own, which has not been taken back. */
const paperFor = (id: ID): Row | undefined => t.papers.find((x) => x.id === id && x.ready && mine(x) && there(x))

const standing = (): Row => {
  const f = by(t.firms, me.firm_id)
  const m = memberOf(me)
  const customer = me.role === 'customer'
  const free = customer ? !!me.free : boss() || !!f?.free
  return {
    ...{ id: me.id, role: me.role, email: me.email, name: me.name, phone: me.phone, status: me.status, agreed: !!me.agreed_at, madeUp: true, free, may: free || paidUp(m?.status) },
    firm: f ? { id: f.id, name: f.name, owner: f.owner_id === me.id, company: f.company, badge: '' } : null,
    membership: m && (customer || f?.owner_id === me.id) ? { status: m.status, seats: m.seats, monthly: m.monthly_pence, until: m.period_end, ending: m.ending } : null,
  }
}

/** Everybody that whoever is asking has had to do with, most known first, each of them once. */
function contacts(): Row[] {
  const out = new Map<string, Row>()
  const add = (email: string, kind: 'customer' | 'engineer', name = '', company = '') => {
    if (!email || email === me.email) return
    const had = out.get(email)
    if (had) Object.assign(had, { name: had.name || name, company: had.company || company })
    else out.set(email, { email, kind, name, company })
  }
  for (const p of t.profiles) if (p.status === 'active' && ours(p)) add(p.email, p.role === 'customer' ? 'customer' : 'engineer', p.name, by(t.firms, p.firm_id)?.name)
  for (const x of [...t.copies, ...t.papers]) if (ours(x)) add(x.customer_email, 'customer', x.to_name)
  for (const r of t.requests) if (r.status !== 'draft' && ours(r)) add(by(t.profiles, r.customer_id)?.email, 'customer')
  for (const x of t.handed) {
    if (x.from_firm === me.firm_id) add(x.to_email, 'engineer', x.to_name)
    else if (x.ready && x.to_email === me.email) add(x.by_email, 'engineer', x.by_name, x.by_firm)
  }
  for (const x of t.shown) {
    if (x.from_firm === me.firm_id) add(x.to_email, 'engineer', x.to_name)
    else if (shownToMe(x)) add(x.by_email, 'engineer', x.by_name, x.by_firm)
  }
  for (const j of t.jobs) if (!j.deleted_at && j.firm_id === me.firm_id) add(tidy(j.meta.client?.email ?? ''), 'customer', j.meta.client?.name)
  return [...out.values()].map((x) => {
    const p = person(x.email)
    const same = !!p && p.role !== 'customer' && p.firm_id === me.firm_id
    return { ...x, name: p?.name || x.name, joined: !!p?.agreed_at, can_see: x.kind === 'customer' && canSee(p), free: x.kind === 'customer' ? !!p?.free : !!by(t.firms, p?.firm_id)?.free, id: boss() ? (p?.id ?? null) : null, ours: same, phone: p?.phone ?? '' }
  })
}

/** Every note and explained job in everybody's jobs, the newest first: for the creator only. */
const everyNote = (): Row[] =>
  !boss()
    ? []
    : t.jobs
        .filter((j) => !j.deleted_at)
        .flatMap((j) => [
          ...((j.data.notebook ?? []) as Row[]).filter((n) => n.text?.trim()).map((item) => ({ kind: 'note', j, item })),
          ...((j.data.explains ?? []) as Row[]).filter((e) => e.steps.length).map((item) => ({ kind: 'steps', j, item })),
        ])
        .map(({ kind, j, item }) => ({ kind, firm_id: j.firm_id, firm: by(t.firms, j.firm_id)?.name ?? '', of_mine: j.firm_id === me.firm_id, job_id: j.id, job: j.data.name ?? '', item, made: item.created ?? '' }))
        .sort((a, b) => b.made.localeCompare(a.made))

const CALLS: Record<string, (b: Row) => unknown> = {
  standing,
  contacts,
  agree: () => void (me.agreed_at = now()),
  waiting: () => t.copies.filter((c) => mine(c) && there(c)),
  asking: () => t.profiles.filter((p) => t.requests.some((r) => r.customer_id === p.id && r.status !== 'draft' && ours(r))),
  my_customers: () =>
    [...new Set(t.copies.filter(ours).map((c) => c.customer_email as string))].map((email) => {
      const p = person(email)
      return { email, name: p?.name ?? '', joined: !!p?.agreed_at, can_see: canSee(p), free: !!p?.free }
    }),
  my_electricians: () =>
    [...new Set([...[...t.copies, ...t.papers].filter((x) => mine(x) && x.ready !== false && there(x)).map((x) => x.firm_id as ID), ...[creators()].flatMap((x) => x ?? [])])].map((id) => {
      const f = by(t.firms, id)!
      return { id, name: f.company.name || f.name, phone: f.company.phone ?? '', email: f.company.email ?? '', website: f.company.website ?? '', creator: id === creators() }
    }),

  send_request: ({ request }) => answered(by(t.requests, request)!, { status: 'sent' }),
  answer_request: ({ request, outcome, words, visit, visited }) => {
    const r = requestFor(request)
    const settled = { offers: [], picked_at: null, move_at: null }
    if (outcome === 'sent') return answered(r, { ...settled, status: 'sent', answer: '', visit_pence: null, visited_on: null, day: null, half: '', done_at: null, answered_by: null, answered_at: null })
    if (outcome === 'accepted' && r.kind === 'add' && !r.files.length && !visited) no('It has no certificate, so an electrician has to check it first.')
    return answered(r, { ...settled, status: outcome, answer: words ?? '', visit_pence: visit ?? r.visit_pence, visited_on: outcome === 'visit' ? null : (visited ?? r.visited_on), day: outcome === 'declined' ? null : r.day, done_at: null, answered_by: me.id, answered_at: now() })
  },
  move_request: ({ request, what }) => {
    const r = requestFor(request)
    const offered = !!what.offers?.length
    const yes = !offered && r.kind !== 'add' && r.status !== 'accepted' && (!!what.day || !!what.done)
    if (what.seen) return void (r.picked_at = null)
    answered(r, {
      ...('day' in what ? { day: what.day, half: what.half ?? '' } : offered && r.status !== 'accepted' ? { day: null, half: '' } : {}),
      ...(offered ? { offers: what.offers } : 'day' in what || 'stay' in what || what.done ? { offers: [] } : {}),
      ...('day' in what || offered || 'stay' in what || 'done' in what ? { picked_at: null, move_at: null } : {}),
      ...('words' in what ? { answer: what.words ?? '' } : {}),
      ...('done' in what ? { done_at: what.done ? now() : null } : {}),
      ...('job' in what ? { job_id: what.job, job_name: what.name ?? '' } : {}),
      ...(yes ? { status: 'accepted' } : {}),
      ...(yes || offered || (r.status !== 'sent' && ['day', 'stay', 'words', 'done'].some((k) => k in what)) ? { answered_by: me.id, answered_at: now() } : {}),
    })
  },
  choose_day: ({ request, chosen, which }) => void Object.assign(by(t.requests, request)!, { day: chosen, half: which ?? '', offers: [], picked_at: now(), move_at: null, status: 'accepted' }),
  other_days: ({ request, suit, words }) => {
    const r = by(t.requests, request)!
    answered(r, { days: suit, offers: [], ...(r.status === 'accepted' ? { move_at: now() } : {}), ...(words ? { details: [r.details, words].filter(Boolean).join('\n') } : {}) })
  },

  see_paper: ({ paper }) => {
    const x = paperFor(paper)
    if (x) x.seen_at ??= now()
  },
  answer_paper: ({ paper, said }) => {
    const x = paperFor(paper) ?? no('That quote has been taken back.')
    if (said === 'yes' && x.until < localToday()) no('That price no longer stands. Ask them whether it still does.')
    Object.assign(x, { answer: said, answered_at: said ? now() : null, seen_at: x.seen_at ?? now() })
  },
  answer_handed: ({ sent, take }) => void (by(t.handed, sent)!.status = take ? 'taken' : 'declined'),

  see_shown: ({ item }) => {
    const x = by(t.shown, item)
    if (x && shownToMe(x)) x.seen_at ??= now()
  },
  drop_shown: ({ item }) => void (t.shown = t.shown.filter((x) => x.id !== item || !shownToMe(x))),
  every_note: everyNote,
  new_notes: ({ mine }) => everyNote().filter((n) => n.made > (me.notes_seen ?? new Date(Date.now() - 14 * 86400000).toISOString()) && !n.item.ask && (!n.of_mine || !['', mine].includes(n.item.by ?? ''))).length,
  seen_notes: () => void (boss() && (me.notes_seen = now())),

  say_feedback: ({ item, said }) => {
    const f = feedbackFor(item)
    f.talk = [...f.talk, { by: boss() ? 'creator' : 'them', at: now(), words: said.trim() }]
    if (!boss()) f.new_to_creator = true
    else if (f.user_id !== me.id) f.new_to_them = true
  },
  unsay_feedback: ({ item, nth }) => {
    const f = feedbackFor(item)
    f.talk = f.talk.filter((_: unknown, i: number) => i !== nth)
  },
  mark_feedback: ({ item, step }) => {
    const f = feedbackFor(item)
    Object.assign(f, { status: step, new_to_creator: false, new_to_them: f.new_to_them || (step !== f.status && step !== 'new' && f.user_id !== me.id) })
  },
  begin_board_read: ({ job, cert, about, pics }) => put('board_reads', { owner_id: me.id, job_id: job, cert_id: cert, about, pics, status: 'sending', found: null, why: null, cents: 0, made_at: now(), started_at: null, ended_at: null, taken_at: null }).id,
  put_away_board_read: ({ read }) => void Object.assign(by(t.board_reads, read)!, { taken_at: now(), found: null }),
  boards_this_month: () => (t.board_reads.length ? [{ name: me.name, firm: by(t.firms, me.firm_id)?.name ?? '', boards: t.board_reads.length, cents: t.board_reads.reduce((n, r) => n + r.cents, 0) }] : []),

  seen_feedback: ({ item }) => {
    const f = feedbackFor(item)
    if (boss()) f.new_to_creator = false
    if (f.user_id === me.id) f.new_to_them = false
  },
}

// ───────────────────────── people and what they pay ─────────────────────────

/** The day so many months after another. */
const monthsOn = (day: string, n: number): string => {
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
/** What a company pays goes by how many engineers it has. */
function counted(firm: ID | undefined): void {
  const m = t.memberships.find((x) => x.firm_id === firm && firm)
  const seats = t.profiles.filter((p) => p.firm_id === firm && p.status === 'active').length
  if (m) Object.assign(m, { seats, monthly_pence: t.prices[0].engineer_first + Math.max(0, seats - 1) * t.prices[0].engineer_extra })
}
/** Plainly not one that goes anywhere. */
const linkFor = (p: Row) => ({ link: 'https://example.com/#join=only-a-demo', kind: p.agreed_at ? 'password' : 'join' })
const addPerson = (b: Row, role: 'engineer' | 'customer', x: Row): Row => put('profiles', { role, email: tidy(b.email), name: (b.name ?? '').trim(), phone: '', status: 'active', free: false, firm_id: null, agreed_at: null, created_at: now(), ...x })
const packOf = (b: Row) => ({ name: b.name, covers: b.covers ?? '', test_every_months: Number(b.months) || null, next_test: b.next || null })
const joined = (kind: { firm_id: ID } | { customer_id: ID }, pence: number, seats: number) => put('memberships', { firm_id: null, customer_id: null, ...kind, status: 'active', seats, monthly_pence: pence, period_end: `${monthsOn(localToday(), 1)}T12:00:00Z`, ending: false })

const DOES: Record<string, (b: Row) => unknown> = {
  invite: (b) => {
    const had = person(tidy(b.email))
    if (had?.agreed_at) no('There is already an account with that address.')
    const p = had ?? addPerson(b, b.role, {})
    if (p.role === 'customer') p.free = !!b.free
    else {
      p.firm_id ??= put('firms', { name: b.company || p.name, owner_id: p.id, company: { name: b.company || p.name }, free: false, created_at: now() }).id
      by(t.firms, p.firm_id)!.free = !!b.free
    }
    return b.link ? linkFor(p) : {}
  },
  link: (b) => linkFor(by(t.profiles, b.id)!),
  free: (b) => {
    Object.assign((b.firm ? by(t.firms, b.firm) : by(t.profiles, b.id))!, { free: !!b.free })
    // let in free, they are not charged again
    if (b.free) t.memberships = t.memberships.filter((m) => (b.firm ? m.firm_id !== b.firm : m.customer_id !== b.id))
  },
  remove: (b) => shut(b, 'removed'),
  restore: (b) => shut(b, 'active'),
  package: (b) => {
    const email = tidy(b.email)
    if (t.packages.some((p) => p.customer_email === email && p.status === 'active')) no('They already have a package. End that one first.')
    for (const p of t.packages) if (p.customer_email === email && p.status === 'offered') p.status = 'ended'
    put('packages', { ...packOf(b), customer_email: email, monthly_pence: b.pence, includes_membership: !!b.includes, status: 'offered', created_at: now() })
  },
  'edit-package': (b) => void Object.assign(by(t.packages, b.id)!, packOf(b)),
  'end-package': (b) => void (by(t.packages, b.id)!.status = 'ended'),
  tested: (b) => {
    const p = by(t.packages, b.id)!
    p.next_test = p.test_every_months ? monthsOn(b.on, p.test_every_months) : null
  },
  change: (b) => {
    const p = by(t.profiles, b.id)!
    const email = tidy(b.email)
    if (email !== p.email && person(email)) no('There is already an account with that address.')
    for (const x of [...t.copies, ...t.papers, ...t.packages]) if (x.customer_email === p.email) x.customer_email = email
    Object.assign(p, { name: b.name ?? p.name, phone: b.phone ?? p.phone, email, ...(p.role !== 'creator' && b.role ? { role: b.role } : {}) })
    const f = by(t.firms, p.firm_id)
    if (f && f.owner_id === p.id && b.company) Object.assign(f, { name: b.company, company: { ...f.company, name: b.company } })
  },
  waive: (b) => answered(by(t.requests, b.request)!, { status: 'sent', fee_pence: 0, paid_at: now() }),

  // nobody pays for anything in a demo: it is taken as paid
  start: () => void (memberOf(me) ?? (me.role === 'customer' ? joined({ customer_id: me.id }, t.prices[0].customer, 1) : (joined({ firm_id: me.firm_id }, 0, 1), counted(me.firm_id)))),
  'pay-package': () => {
    const p = t.packages.find((x) => mine(x) && x.status === 'offered') ?? no('There is no package waiting for you.')
    p.status = 'active'
    if (!memberOf(me)) joined({ customer_id: me.id }, p.monthly_pence, 1)
  },
  request: (b) => answered(by(t.requests, b.id)!, { status: 'sent', paid_at: now() }),
  portal: () => no('In your own account this opens the card company’s page, where you can change your card, see what you have paid, or stop paying.'),
  'add-engineer': (b) => {
    const had = person(tidy(b.email))
    if (had?.agreed_at) no('There is already an account with that address.')
    const p = had ?? addPerson(b, 'engineer', { firm_id: me.firm_id })
    counted(me.firm_id)
    return b.link ? linkFor(p) : {}
  },
  engineer: (b) => {
    by(t.profiles, b.id)!.status = b.on ? 'active' : 'removed'
    counted(me.firm_id)
  },
  'invite-customer': (b) => {
    if (person(tidy(b.email))) return { already: true }
    addPerson(b, 'customer', {})
    return {}
  },
}
/** Boards read from photos. The one that is drawn for the demos is the only one that is ever sent, and what is on it is known. */
const READS: Record<string, (r: Row | undefined) => unknown> = {
  state: () => ({ on: true, may: !!me.firm_id, left: t.board_reader[0].most - t.board_reads.length }),
  start: (r) => Object.assign(r!, { status: 'reading', started_at: now() }),
  // long enough to be seen at it
  look: (r) => Object.assign(r!, r!.status === 'reading' && Date.now() - Date.parse(r!.started_at) > 2500 ? { status: 'done', found: boardSaid(), cents: 31, ended_at: now() } : {}),
  stop: (r) => Object.assign(r!, { status: 'stopped', ended_at: now() }),
}
function shut(b: Row, status: 'removed' | 'active'): void {
  if (b.firm === me.firm_id || b.id === me.id) no('You cannot remove yourself.')
  for (const p of t.profiles) if (b.firm ? p.firm_id === b.firm : p.id === b.id) p.status = status
  counted(b.firm ?? by(t.profiles, b.id)?.firm_id)
}

// ───────────────────────── files, and who is signed in ─────────────────────────

const none = { data: null, error: { message: 'Object not found' } }
const fileAt = async (path: string): Promise<Blob | undefined> => {
  const f = files.get(path)
  if (typeof f !== 'function') return f
  const made = await f()
  files.set(path, made)
  return made
}
const bucket = {
  list: async (folder: string) => ({ data: [...files.keys()].flatMap((k) => (k.startsWith(`${folder}/`) ? [{ name: k.slice(folder.length + 1) }] : [])), error: null }),
  upload: async (path: string, file: Blob) => (files.set(path, file), { data: { path }, error: null }),
  remove: async (paths: string[]) => (paths.forEach((p) => files.delete(p)), { data: [], error: null }),
  download: async (path: string) => {
    const data = await fileAt(path)
    return data ? { data, error: null } : none
  },
  copy: async (from: string, to: string) => {
    const f = files.get(from)
    if (f) files.set(to, f)
    return f ? { data: { path: to }, error: null } : none
  },
  createSignedUrl: async (path: string) => {
    const data = await fileAt(path)
    return data ? { data: { signedUrl: URL.createObjectURL(data) }, error: null } : none
  },
}
const session = async () => ({ data: { session: { access_token: 'demo', user: { id: me.id, email: me.email } } }, error: null })
const auth = { getSession: session, refreshSession: session, updateUser: session, signOut: async () => ({ error: null }) }

let client: SupabaseClient | undefined

/** The account system as it stands in these lists, for whoever this is. The next call takes the place of this one. */
export function openServer(tables: Tables, kept: Files, who: ID): MadeUp {
  t = tables
  files = kept
  me = by(t.profiles, who)!
  client ??= Object.assign(createClient('https://demo.invalid', 'demo', { global: { fetch: answer }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'eproject-demo' } }), { auth, storage: { from: () => bucket } } as object)
  return {
    db: client,
    ask: (fn, body) => {
      if (fn === 'board') return structuredClone(READS[String(body.do)](by(t.board_reads, body.id)))
      const what = fn === 'billing' && body.do === 'package' ? 'pay-package' : String(body.do)
      return DOES[what]?.(body) ?? { done: true }
    },
  }
}
