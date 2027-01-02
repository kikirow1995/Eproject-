// The account system that the demos play in, and that everything is tried out in. It answers all that the app asks of the
// real one, and by the same rules, from lists that are only in the page: nothing is sent anywhere, and when it is over it
// has never been. What it will not do it says in the words of the real one: server.test.ts holds all of it to the database
// and to the server's own functions, and to what the app asks for.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { paidWords, shut as whyNot, type Why } from '../../supabase/functions/_shared/chatSay'
import { choices, type Effort, EFFORTS, type Open } from '../../supabase/functions/_shared/models'
import { type Side, SKILLS } from '../../supabase/functions/_shared/skills'
import type { MadeUp } from '../account/api'
import { goodEmail, tidy } from '../account/contacts'
import { cardName } from '../account/card'
import { MADE_UP, paidUp, type PayCard } from '../account/state'
import { addDays, today as localToday } from '../model/basics'
import type { ID } from '../model/types'
import type { AtTheirPage, GiveCard, TheirPage, ToPay } from '../try/state'
import { boardSaid } from './aBoard'
import { CARDS } from './cards'

export type Row = Record<string, any>
export interface Tables {
  profiles: Row[]
  firms: Row[]
  memberships: Row[]
  invites: Row[]
  prices: Row[]
  packages: Row[]
  jobs: Row[]
  copies: Row[]
  papers: Row[]
  requests: Row[]
  handed: Row[]
  shown: Row[]
  feedback: Row[]
  feedback_key: Row[]
  settings: Row[]
  board_reader: Row[]
  board_reads: Row[]
  library: Row[]
  film_card: Row[]
  ai_settings: Row[]
  ai_people: Row[]
  ai_credit: Row[]
  ai_tabs: Row[]
  ai_payments: Row[]
  ai_chats: Row[]
  ai_said: Row[]
  lessons: Row[]
  lessons_done: Row[]
  /** Where everything is tried out, what has been asked for, in order, and by whom: letting somebody off and having them pay again leaves nothing else behind. */
  did?: Row[]
}
export type Table = Exclude<keyof Tables, 'did'>
/** What is kept beside the lists: photos, and the PDFs of quotes. One of these can be left to be made when it is first asked for. */
export type Files = Map<string, Blob | (() => Promise<Blob>)>

/** What is different where everything is tried out, and no demo is playing. What is not known here is then refused, and says what it was. */
export interface Ways {
  /** What is on the device goes in the lists before anything is asked of them, as the app puts it in an account. A demo keeps what is made in it to itself, so there it is taken to have gone. */
  up: () => Promise<void>
  /** A page that stands in for the card company's, to pay on: whether they did. In a demo everything is taken as paid. */
  pay: (x: Omit<ToPay, 'done'>) => Promise<boolean>
  /** The one with their receipts, where they can stop: what happened there. */
  card: (x: Omit<TheirPage, 'done'>) => Promise<AtTheirPage | undefined>
  /** The one where they give a card: which, if they did. */
  give: (x: Omit<GiveCard, 'done'>) => Promise<PayCard | undefined>
  /** The app is opened again after somebody has been on a page of another's, and asks where they stand. */
  back: () => void
  /** What is asked of the AI, once it is known that it is there for them. */
  ai: { ask(body: Row): unknown; live(body: Row, hear: (line: Record<string, unknown>) => void, stop: AbortController): Promise<void> }
  /** Signing out. */
  leave: () => Promise<void>
}

let t: Tables
let files: Files
let me: Row
let ways: Ways | undefined
/** Nobody is being answered. */
let over = true
/** Another number for each person that it is opened for. */
let turn = 0

const no = (words: string): never => {
  throw new Error(words)
}
/** What the database will not have at all is said in words of its own, which nobody should ever come to read. */
class Denied extends Error {}
const denied = (words: string): never => {
  throw new Denied(words)
}
/** What has been waited for may have been for somebody who has gone by the time it comes. Then nothing is done for whoever is here instead. */
async function still<T>(x: T | Promise<T>): Promise<T> {
  const was = turn
  const got = await x
  if (was !== turn || over) no('That has been left.')
  return got
}
/** Before anything is asked. */
async function ready(): Promise<void> {
  if (over) no('That has been left.')
  if (ways) await still(ways.up())
}

// ───────────────────────── who they are, and what is theirs ─────────────────────────

const now = () => new Date().toISOString()
let last = 0
/** Now, and never the same twice: whether something is as it was is told by it. */
const stamp = () => new Date((last = Math.max(Date.now(), last + 1))).toISOString()
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString()
const thisMonth = (at: string) => at.slice(0, 7) === now().slice(0, 7)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const by = (of: Row[], id: unknown) => of.find((r) => r.id === id)
const person = (email: string) => t.profiles.find((p) => p.email === email)
const live = (p: Row | undefined) => p?.status === 'active'
const works = (p: Row) => p.role === 'creator' || p.role === 'engineer'

const boss = () => me.role === 'creator' && live(me)
/** The company that whoever is asking works for. A customer has none, and neither has anybody who has been taken off. */
const myFirm = (): ID | undefined => (live(me) && works(me) && me.firm_id) || undefined
const ours = (firm: unknown) => boss() || (!!firm && firm === myFirm())
const owns = (firm: unknown) => !!firm && firm === myFirm() && by(t.firms, firm)?.owner_id === me.id
const mine = (r: Row) => live(me) && r.customer_email === me.email
const sentToMe = (r: Row) => !!r.ready && r.to_email === me.email && !!myFirm()
/** The creator's own company: the one that anybody can ask. */
const creators = (): ID | undefined => t.profiles.find((p) => p.role === 'creator')?.firm_id
/** A job that has not been deleted. What was sent of one that has is out of a customer's sight. */
const there = (r: Row) => t.jobs.some((j) => j.firm_id === r.firm_id && j.id === r.job_id && !j.deleted_at)
/** Nothing is shared out of a job before the job itself is in the account. */
const inAccount = (firm: ID, job: ID) => !ways || there({ firm_id: firm, job_id: job })
const memberOf = (p: Row) => t.memberships.find((m) => (p.role === 'customer' ? m.customer_id === p.id : !!p.firm_id && m.firm_id === p.firm_id))
/** A customer who has paid, or is let off. */
const canSee = (p: Row | undefined) => p?.role === 'customer' && live(p) && (p.free || paidUp(memberOf(p)?.status))

/** Whether a company has room for one of its engineers: it is free, or it pays for enough of them, whoever set it up first and then in the order they came. */
function hasPlace(p: Row): boolean {
  const f = by(t.firms, p.firm_id)
  if (!live(p) || !works(p) || !f) return false
  if (p.role === 'creator' || f.free) return true
  const m = memberOf(p)
  const first = (x: Row) => `${x.id === f.owner_id ? 0 : 1}${x.created_at}${x.id}`
  const all = t.profiles.filter((x) => x.firm_id === f.id && live(x)).sort((a, b) => (first(a) < first(b) ? -1 : 1))
  return paidUp(m?.status) && m!.seats > all.indexOf(p)
}
const worksFor = (firm: unknown) => boss() || (ours(firm) && hasPlace(me))
/** The lessons are for the creator's own people. */
const learns = () => boss() || (live(me) && me.role === 'employee') || (!!myFirm() && myFirm() === creators())
/** A copy of a lesson, which is what is learned from, and not something that anybody has written. */
const isCopy = (r: Row) => r.state === 'used' || r.state === 'away'

const SEES: Record<Table, (r: Row) => boolean> = {
  profiles: (r) => r.id === me.id || ours(r.firm_id),
  firms: (r) => ours(r.id),
  memberships: (r) => boss() || r.customer_id === me.id || owns(r.firm_id),
  invites: (r) => ours(r.firm_id),
  prices: () => true,
  packages: (r) => boss() || mine(r),
  jobs: (r) => ours(r.firm_id),
  copies: (r) => ours(r.firm_id) || (mine(r) && canSee(me) && there(r)),
  papers: (r) => ours(r.firm_id) || (!!r.ready && mine(r) && there(r)),
  requests: (r) => boss() || r.customer_id === me.id || (r.status !== 'draft' && ours(r.firm_id)),
  handed: (r) => ours(r.from_firm) || sentToMe(r),
  shown: (r) => ours(r.from_firm) || sentToMe(r),
  feedback: (r) => boss() || r.user_id === me.id,
  feedback_key: () => false,
  settings: (r) => r.user_id === me.id,
  board_reader: boss,
  board_reads: (r) => r.owner_id === me.id && !!myFirm(),
  library: (r) => (!!myFirm() && (r.firm_id === myFirm() || r.state === 'shared')) || (boss() && r.state !== 'mine'),
  film_card: boss,
  ai_settings: boss,
  ai_people: boss,
  ai_credit: (r) => ours(r.firm_id) || r.customer_id === me.id,
  // how it is paid for is asked about, and never read as it is kept
  ai_tabs: () => false,
  ai_payments: () => false,
  // a chat is between somebody and the AI: not even the creator reads another's
  ai_chats: (r) => r.owner_id === me.id,
  ai_said: (r) => by(t.ai_chats, r.chat_id)?.owner_id === me.id,
  lessons: (r) => r.by_id === me.id || (r.state === 'used' && learns()) || (r.state !== 'draft' && boss()),
  lessons_done: (r) => r.who === me.id || boss(),
}
/** What may be read of a line, where that is not the whole of it: what the AI really cost is for the creator to know. */
export const READS: Partial<Record<Table, string>> = {
  board_reads: 'id,owner_id,job_id,cert_id,about,pics,status,found,why,cents,made_at,started_at,ended_at,taken_at',
  ai_credit: 'id,at,firm_id,customer_id,what,pence,by_id,said',
  ai_chats: 'id,owner_id,title,job_id,job_name,model,effort,status,device,pence,made_at,last_at,side',
}

// ───────────────────────── who may write what ─────────────────────────

export interface Rule {
  /** What may be filled in on a new line, and what may be changed on one. The rest is not theirs to say, whoever they are. */
  add?: string
  change?: string
  /** Whose line it may be: a new one as it would be, one to be changed both as it was and as it would be, and one to be taken away. */
  adds?: (r: Row) => boolean
  changes?: (r: Row) => boolean
  drops?: (r: Row) => boolean
}
const own = (r: Row) => r.user_id === me.id && live(me)
/** One that is theirs to change. What everybody has is only the creator's to. */
const inLibrary = (r: Row) => !!myFirm() && r.firm_id === myFirm() && hasPlace(me) && (r.state !== 'shared' || boss())
const OPEN = ['draft', 'sent', 'visit']
export const RULES: Partial<Record<Table, Rule>> = {
  prices: { change: 'engineer_first,engineer_extra,customer,request,trial_days', changes: boss },
  profiles: { change: 'name,phone', changes: (r) => r.id === me.id },
  firms: { change: 'name,company', changes: (r) => boss() || owns(r.id) },
  jobs: { add: 'firm_id,id,meta,data,updated,deleted_at', change: 'meta,data,updated,deleted_at', adds: (r) => worksFor(r.firm_id), changes: (r) => worksFor(r.firm_id) },
  copies: { add: 'firm_id,job_id,customer_email,name,by_name,data,to_name', change: 'name,by_name,data,to_name', adds: (r) => worksFor(r.firm_id) && inAccount(r.firm_id, r.job_id), changes: (r) => worksFor(r.firm_id), drops: (r) => ours(r.firm_id) },
  papers: {
    add: 'firm_id,job_id,paper_id,kind,number,title,total_pence,until,paid,paid_pence,customer_email,by_name',
    change: 'number,title,total_pence,until,paid,paid_pence,by_name,ready',
    adds: (r) => worksFor(r.firm_id) && inAccount(r.firm_id, r.job_id),
    changes: (r) => worksFor(r.firm_id),
    drops: (r) => ours(r.firm_id),
  },
  requests: {
    add: 'copy_id,firm_id,kind,title,details,place,done_by,done_on,wants,days,priority,explain',
    change: 'title,details,place,done_by,done_on,files,wants,days,priority,explain',
    adds: (r) => live(me) && (r.kind !== 'add' || canSee(me)),
    changes: (r) => r.customer_id === me.id && OPEN.includes(r.status),
    drops: (r) => r.customer_id === me.id && (r.status === 'draft' || (r.kind !== 'add' && r.status === 'sent')),
  },
  handed: { add: 'from_firm,job_id,to_email,to_name,name,data', change: 'ready', adds: (r) => worksFor(r.from_firm) && inAccount(r.from_firm, r.job_id), changes: (r) => ours(r.from_firm), drops: (r) => ours(r.from_firm) },
  shown: { add: 'kind,from_firm,job_id,item_id,to_email,to_name,job_name,title,place,data', change: 'to_name,job_name,title,place,data,ready', adds: (r) => worksFor(r.from_firm) && inAccount(r.from_firm, r.job_id), changes: (r) => worksFor(r.from_firm), drops: (r) => ours(r.from_firm) },
  feedback: { add: 'id,kind,words,place,device,trouble,pictures,made_at', change: 'kind,words,place,pictures', adds: own, changes: (r) => own(r) && r.status === 'new', drops: (r) => boss() || r.user_id === me.id },
  settings: { add: '*', change: '*', adds: own, changes: own },
  board_reader: { change: 'who,most', changes: boss },
  library: { add: 'id,kind,name,words,filed,spec,made,v', change: 'kind,name,words,filed,spec,made,v', adds: (r) => inLibrary(r), changes: (r) => inLibrary(r), drops: (r) => inLibrary(r) && r.from_v === null },
  film_card: { change: 'shown', changes: boss },
  ai_settings: { change: 'company,engineers,customers,staff,fee,rate,models,effort,open,cp_open,turn_cents,month_cents,put_in_cents,put_in_at', changes: boss },
  ai_people: { add: '*', change: '*', adds: boss, changes: boss, drops: boss },
  ai_chats: { change: 'title', changes: (r) => r.owner_id === me.id },
  lessons: { add: 'id,data', change: 'id,data', adds: (r) => r.by_id === me.id && worksFor(me.firm_id) && learns(), changes: (r) => r.by_id === me.id && !isCopy(r) && worksFor(me.firm_id), drops: (r) => r.by_id === me.id && !isCopy(r) },
  lessons_done: { add: 'lesson,v,at', change: 'lesson,v,at', adds: (r) => r.who === me.id && learns(), changes: (r) => r.who === me.id, drops: (r) => r.who === me.id },
}
/** What there can only be one of. */
const ONE: Partial<Record<Table, (r: Row) => unknown[]>> = {
  jobs: (r) => [r.firm_id, r.id],
  copies: (r) => [r.firm_id, r.job_id, r.customer_email],
  papers: (r) => [r.firm_id, r.job_id, r.paper_id, r.kind, r.customer_email],
  packages: (r) => [r.customer_email, r.status === 'ended' ? r.id : ''],
  handed: (r) => [r.from_firm, r.job_id, r.to_email, r.status === 'waiting' ? '' : r.id],
  shown: (r) => [r.from_firm, r.job_id, r.item_id, r.to_email],
  feedback: (r) => [r.id],
  library: (r) => [r.id],
  settings: (r) => [r.user_id],
  ai_people: (r) => [r.id],
  lessons: (r) => [r.id],
  lessons_done: (r) => [r.who, r.lesson],
}
/** What may never be in what is sent of a job, and what the database calls that: whoever has it from them would read it. */
export const NEVER: Partial<Record<Table, [string, string[]]>> = {
  copies: ['no_prices', ['quote', 'quotes']],
  handed: ['no_prices', ['quote', 'quotes']],
  shown: ['only_the_drawing', ['quote', 'quotes', 'client', 'certificates', 'extras', 'booked']],
}
/** Whether there is another like it. `was`: the line itself, where it is there already. */
const taken = (table: Table, r: Row, was?: Row) => t[table].some((x) => x !== was && same(ONE[table]!(x), ONE[table]!(r)))

/** A new line as it is before anything is known of it. */
const BLANK: Partial<Record<Table, Row>> = {
  jobs: { deleted_at: null },
  copies: { by_name: '', to_name: '' },
  papers: { ready: false, seen_at: null, answer: null, answered_at: null, paid_pence: 0 },
  handed: { status: 'waiting', ready: false, to_name: '', answered_at: null },
  shown: { ready: false, seen_at: null, to_name: '', job_name: '', title: '', place: '' },
  feedback: { status: 'new', talk: [], pictures: 0, device: '', trouble: '', new_to_them: false },
  library: { words: '', made: 'you', v: 1, state: 'mine', answer: '', new_to_them: false, from_id: null, from_v: null },
  lessons: { by_name: '', ready: null, v: 1, state: 'draft', answer: '', new_to_them: false, from_id: null, from_v: null, was: null },
  lessons_done: { v: 1 },
  ai_people: { eproject: null, certiphase: null, off: [], open: null, cp_open: null, free: false, month_cents: null },
  requests: { kind: 'add', copy_id: null, title: '', details: '', place: '', done_by: '', done_on: null, files: [], wants: [], explain: null, answer: '', visit_pence: null, visited_on: null, day: null, half: '', days: [], offers: [], priority: false, picked_at: null, move_at: null, done_at: null, answered_by: null, answered_at: null, paid_at: null, changed_at: null },
}
/** Whoever sends something is looked up, never taken at their word. */
const sender = () => ({ by_name: me.name, by_email: me.email, by_firm: by(t.firms, me.firm_id)?.name ?? '' })
/** What is filled in for them on a new one, whatever they said. */
const NEW: Partial<Record<Table, (r: Row) => Row>> = {
  jobs: () => ({ rev: 1, saved_by: me.id, saved_at: now() }),
  copies: () => ({ shared_at: now() }),
  papers: () => ({ sent_at: now() }),
  handed: (r) => {
    if (!boss() && t.handed.filter((h) => h.from_firm === r.from_firm && h.status === 'waiting').length >= 100) no('There are a lot of builds you have sent still waiting for an answer. Take some of them back first.')
    return { sent_at: now(), ...sender() }
  },
  shown: () => ({ sent_at: now(), by_id: me.id, ...sender() }),
  feedback: () => {
    if (!boss() && t.feedback.filter((f) => f.user_id === me.id && f.sent_at > daysAgo(1)).length >= 40) no('That is a lot in one day. The rest will go tomorrow.')
    return { user_id: me.id, sent_at: now(), new_to_creator: !boss() }
  },
  library: () => {
    if (!boss() && t.library.filter((x) => x.by_id === me.id && x.made_at > daysAgo(1)).length >= 60) no('That is a lot in one day. The rest will go tomorrow.')
    if (!boss() && t.library.filter((x) => x.firm_id === myFirm() && x.from_v === null).length >= 500) no('Your library is full: 500 is the most. Take out what you do not use.')
    return { firm_id: myFirm(), by_id: me.id, made_at: now(), changed_at: stamp() }
  },
  lessons: (r) => {
    if (!boss() && !by(t.lessons, r.id) && t.lessons.filter((l) => l.by_id === me.id && l.made_at > daysAgo(1)).length >= 40) no('That is a lot in one day. The rest will go tomorrow.')
    return { by_id: me.id, by_name: me.name, made_at: now(), changed_at: now() }
  },
  lessons_done: () => ({ who: me.id }),
  requests: (r) => {
    if (me.role !== 'customer' || !live(me)) no('Only a customer can ask for that.')
    if (t.requests.filter((x) => x.customer_id === me.id && x.created_at > daysAgo(1)).length >= 30) no('That is a lot in one day. Please ring them instead.')
    const filled = { customer_id: me.id, fee_pence: r.kind === 'add' ? t.prices[0].request : 0, status: 'draft', created_at: now(), job_firm: null }
    if (!r.copy_id && r.kind !== 'add') {
      if (!myElectricians().some((e) => e.id === r.firm_id)) no('Choose which electrician to ask.')
      return { ...filled, job_id: null, job_name: '' }
    }
    const c = t.copies.find((x) => x.id === r.copy_id && mine(x)) ?? no('That build is not shared with you.')
    // about somebody else's job, it can still be asked of the creator. Work to be put on a build is always for whoever made it
    const other = r.kind !== 'add' && !!r.firm_id && r.firm_id !== c.firm_id && r.firm_id === creators()
    return { ...filled, firm_id: other ? r.firm_id : c.firm_id, job_firm: other ? c.firm_id : null, job_id: c.job_id, job_name: c.name }
  },
}
/** What a customer has said on a request. The electrician is told when any of it has been changed since it went. */
const ASKED = ['title', 'details', 'place', 'done_by', 'done_on', 'files', 'wants', 'days', 'priority', 'explain']
/** What changes by itself when something else on the line does. */
const SAVED: Partial<Record<Table, (r: Row, was: Row) => Row>> = {
  jobs: (r) => ({ rev: r.rev + 1, saved_by: me.id, saved_at: now() }),
  copies: () => ({ shared_at: now() }),
  papers: (r, was) => ({ ...(r.ready && !was.ready ? { sent_at: now(), seen_at: null } : {}), ...(r.total_pence !== was.total_pence ? { answer: null, answered_at: null } : {}) }),
  shown: (r, was) => (same(r.data, was.data) ? {} : { ...sender(), by_id: me.id, sent_at: now(), seen_at: null }),
  library: (r, was) => {
    const other = ['kind', 'name', 'words', 'filed', 'spec'].some((k) => !same(r[k], was[k]))
    // what the creator says yes to is what was looked at, so one that is changed after it was offered has to be offered again
    return { changed_at: stamp(), v: other ? Math.max(was.v + 1, r.v) : was.v, ...(other && ['offered', 'taken', 'no'].includes(was.state) ? { state: 'mine', answer: '', new_to_them: false } : {}) }
  },
  // which Claude is said in two ways, an older one among them, and the two always say the same
  ai_settings: (r, was) => (!same(r.open, was.open) ? (opened(r.open).length ? { models: opened(r.open), effort: hardest(r.open) } : {}) : !same([r.models, r.effort], [was.models, was.effort]) ? { open: gridOf(r.models, r.effort) } : {}),
  // changed after it was sent, it has to be sent again
  lessons: (r, was) => ({ changed_at: now(), ...(same(r.data, was.data) ? {} : { v: was.v + 1, ...(['sent', 'taken', 'no'].includes(was.state) ? { state: 'draft', answer: '', new_to_them: false } : {}) }) }),
  requests: (r, was) => ({
    ...(was.status !== 'draft' && ASKED.some((k) => !same(r[k], was[k])) ? { changed_at: now() } : {}),
    // other days have been given in place of the ones on offer: it is for the electrician to say again
    ...(!same(r.days, was.days) && was.offers.length ? { offers: [], answer: '' } : {}),
    // put on a job of their own, it is about that one from then on
    ...(r.job_id !== was.job_id ? { job_firm: null } : {}),
  }),
}
/** Change one as the database does, with all that follows from it. */
const change = (table: Table, r: Row, x: Row): void => {
  const was = { ...r }
  Object.assign(r, x)
  Object.assign(r, SAVED[table]?.(r, was))
}

// ───────────────────────── asking for lines ─────────────────────────

const WAYS = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'])
/** What a line has under a name such as `data->shared->o`. */
const at = (r: Row, path: string): any => path.split(/->>?/).reduce<any>((x, k) => x?.[k], r) ?? null
/** Whether these may all be read of a line, by the names they are asked for, looked for and put in order by. */
const readable = (table: Table, q: URLSearchParams, cols: string): void => {
  const may = READS[table]?.split(',')
  const asked = [...cols.split(',').map((c) => c.split(':').at(-1)!), ...[...q.keys()].filter((k) => !WAYS.has(k)), ...(q.get('order') ?? '').split(',').filter(Boolean).map((x) => x.split('.')[0])]
  if (may && asked.some((c) => !may.includes(c.split('->')[0]))) denied(`permission denied for table ${table}`)
}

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
    if (col === 'or') {
      // any one of them will do: (firm_id.eq.…,state.eq.shared)
      if (!test.slice(1, -1).split(',').some((x) => fits(r, new URLSearchParams([[x.slice(0, x.indexOf('.')), x.slice(x.indexOf('.') + 1)]])))) return false
      continue
    }
    const [, not, op, v] = /^(not\.)?(\w+)\.([^]*)$/.exec(test)!
    if (TESTS[op](at(r, col), v) === !!not) return false
  }
  return true
}
function inOrder(rows: Row[], order: string | null): Row[] {
  const by = (order ?? '').split(',').filter(Boolean).map((x) => x.split('.'))
  const cmp = (a: any, b: any) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1)
  return by.length ? [...rows].sort((a, b) => by.reduce((d, [col, way]) => d || cmp(at(a, col), at(b, col)) * (way === 'desc' ? -1 : 1), 0)) : rows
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

/** Nothing real is ever given a number like one of these. */
const newId = (): ID => MADE_UP + crypto.randomUUID().slice(-12)
/** Put a line in a list. */
function put(table: Table, r: Row): Row {
  const row = { id: newId(), ...r }
  t[table].push(row)
  return row
}

/** Whether these are all things that anybody may write there. */
const granted = (table: Table, cols: string | undefined, r: Row): void => {
  if (!cols || (cols !== '*' && Object.keys(r).some((k) => !cols.split(',').includes(k)))) denied(`permission denied for table ${table}`)
}
/** Whether it may be there, by whose it is and by what is there already. */
const allowed = (table: Table, r: Row, may: ((r: Row) => boolean) | undefined, was?: Row): void => {
  if (!may?.(r)) denied(`new row violates row-level security policy for table "${table}"`)
  const [rule, keys] = NEVER[table] ?? []
  if (keys?.some((k) => k in (r.data ?? {}))) denied(`new row for relation "${table}" violates check constraint "${rule}"`)
  if (ONE[table] && taken(table, r, was)) denied(`duplicate key value violates unique constraint "${table}_one"`)
}

/** How a copy of a lesson stands, to be gone back to. */
const wasLesson = ({ data, state, answer }: Row): Row => ({ data, state, answer })

const noted = (did: string, b: Row = {}): void => void t.did?.push({ ...b, did, by: me.id })

/** What nothing here answers yet. While a demo plays there is nobody to tell. */
const unknown = (what: string): undefined => (ways ? no(`Not in the try-out yet: ${what}`) : undefined)

/** Stands in for the way out to the internet: whatever the library asks for is answered here. */
async function answer(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const u = new URL(input instanceof Request ? input.url : String(input))
  const q = u.searchParams
  const h = new Headers(init.headers)
  const name = u.pathname.replace('/rest/v1/', '')
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
  try {
    await ready()
    if (name.startsWith('rpc/')) {
      const call = CALLS[name.slice(4)]
      const got = call ? call(body ?? {}) : unknown(name.slice(4))
      noted(name.slice(4), body)
      return got === undefined ? json(null, 204) : Array.isArray(got) ? reply(got, q, h) : json(got)
    }
    const table = name as Table
    if (!SEES[table]) unknown(`the list ${name}`)
    const rule = RULES[table]
    const seen = t[table].filter((r) => SEES[table](r) && fits(r, q))
    const back = (rows: Row[], status: number) => (h.get('prefer')?.includes('return=representation') ? reply(rows, new URLSearchParams({ select: q.get('select') ?? '*' }), h, status) : json(null, 204))
    switch (init.method) {
      case 'POST': {
        // one that is there already is changed instead, where that is how it was asked for
        const orChange = !!h.get('prefer')?.includes('resolution=merge-duplicates')
        const made = ([body].flat() as Row[]).flatMap((r) => {
          granted(table, rule?.add, r)
          const row: Row = { id: newId(), ...BLANK[table], ...r }
          Object.assign(row, NEW[table]?.(row))
          const had = orChange && t[table].find((x) => same(ONE[table]!(x), ONE[table]!(row)))
          if (had) {
            granted(table, rule?.change, r)
            for (const x of [had, { ...had, ...r }]) allowed(table, x, rule?.changes, had)
            change(table, had, r)
            return []
          }
          allowed(table, row, rule?.adds)
          return [row]
        })
        t[table].push(...made)
        noted(table, { do: 'add', ids: made.map((r) => r.id) })
        return back(made, 201)
      }
      case 'PATCH': {
        granted(table, rule?.change, body)
        const those = seen.filter((r) => rule?.changes?.(r))
        for (const r of those) allowed(table, { ...r, ...body }, rule?.changes, r)
        for (const r of those) change(table, r, body)
        noted(table, { do: 'change', ids: those.map((r) => r.id) })
        return back(those, 200)
      }
      case 'DELETE': {
        if (!rule?.drops) denied(`permission denied for table ${table}`)
        const those = seen.filter((r) => rule?.drops?.(r))
        t[table] = t[table].filter((r) => !those.includes(r))
        noted(table, { do: 'take away', ids: those.map((r) => r.id) })
        return back(those, 200)
      }
      default:
        readable(table, q, q.get('select') ?? '*')
        return reply(seen, q, h)
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    const [code, status] = !(e instanceof Denied) ? ['P0001', 400] : message.startsWith('duplicate') ? ['23505', 409] : message.includes('check constraint') ? ['23514', 400] : ['42501', 403]
    return json({ code, message, details: null, hint: null }, status as number)
  }
}

// ───────────────────────── what the database does for them ─────────────────────────

/** Another one for every other picture, as nobody is sent the badge itself before it has changed. */
const markOf = (badge: string): string => {
  let n = 0
  for (let i = 0; i < badge.length; i++) n = (Math.imul(n, 31) + badge.charCodeAt(i)) | 0
  return String(n)
}
const standing = (): Row => {
  const f = by(t.firms, me.firm_id)
  const m = memberOf(me)
  const customer = me.role === 'customer'
  return {
    ...{ id: me.id, role: me.role, email: me.email, name: me.name, phone: me.phone, status: me.status, agreed: !!me.agreed_at, madeUp: true },
    free: customer ? !!me.free : me.role === 'creator' || !!f?.free,
    may: customer ? canSee(me) : hasPlace(me),
    ours: !!f && f.id === creators(),
    firm: f ? { id: f.id, name: f.name, owner: f.owner_id === me.id, company: { ...f.company, logo: undefined }, badge: markOf(f.company?.logo ?? '') } : null,
    membership: m && (customer || f?.owner_id === me.id) ? { status: m.status, seats: m.seats, monthly: m.monthly_pence, until: m.period_end, ending: m.ending, card: m.card ?? null } : null,
    ai: { eproject: aiMay(me, 'eproject'), certiphase: aiMay(me, 'certiphase'), mark: markOf(JSON.stringify([t.ai_settings[0].open, t.ai_settings[0].cp_open, boss() && [t.ai_settings[0].fee, t.ai_settings[0].rate], saidOf(me)])) },
  }
}

/**
 * Everybody that whoever is asking has had to do with, each of them once. Whether somebody has joined is only said of those who
 * have had something from them or have asked them for something, and a number only where it was given.
 */
function contacts(): Row[] {
  const firm = myFirm()
  const out = new Map<string, Row>()
  const add = (rank: number, email: string | undefined, kind: 'customer' | 'engineer', name = '', company = '', same = false) => {
    if (!email || email === me.email) return
    const had = out.get(email)
    if (had) Object.assign(had, { name: had.name || name, company: had.company || company, ours: had.ours || same })
    else out.set(email, { rank, email, kind, name, company, ours: same })
  }
  for (const p of t.profiles) if (live(p) && p.role !== 'employee' && ours(p.firm_id)) add(1, p.email, p.role === 'customer' ? 'customer' : 'engineer', p.name, by(t.firms, p.firm_id)?.name, p.role !== 'customer' && p.firm_id === firm)
  for (const x of [...t.copies, ...t.papers]) if (ours(x.firm_id)) add(2, x.customer_email, 'customer', x.to_name)
  for (const i of t.invites) if (i.role === 'customer' && firm && by(t.profiles, i.invited_by)?.firm_id === firm) add(2, i.email, 'customer')
  for (const r of t.requests) if (r.status !== 'draft' && firm && r.firm_id === firm) add(2, by(t.profiles, r.customer_id)?.email, 'customer')
  for (const x of [...t.handed, ...t.shown]) {
    if (firm && x.from_firm === firm) add(3, x.to_email, 'engineer', x.to_name)
    else if (sentToMe(x)) add(3, x.by_email, 'engineer', x.by_name, x.by_firm)
  }
  for (const j of t.jobs) if (firm && j.firm_id === firm && !j.deleted_at && goodEmail(j.meta.client?.email ?? '')) add(4, tidy(j.meta.client.email), 'customer', j.meta.client.name)
  return [...out.values()]
    .flatMap(({ rank, ...x }): Row[] => {
      const known = rank <= 2 || boss()
      const customer = x.kind === 'customer'
      const found = known ? person(x.email) : undefined
      const p = found && found.role !== 'employee' && (found.role === 'customer') === customer ? found : undefined
      if (p && !live(p)) return []
      const given = boss() || x.ours || t.requests.some((r) => p && r.customer_id === p.id && r.firm_id === firm && r.status !== 'draft')
      return [{ ...x, name: p?.name || x.name, joined: known ? !!p?.agreed_at : null, can_see: customer && known ? canSee(p) : null, free: customer && known ? !!p?.free : boss() ? !!by(t.firms, p?.firm_id)?.free : null, id: boss() ? (p?.id ?? null) : null, phone: given ? (p?.phone ?? '') : '' }]
    })
    .sort((a, b) => (a.email < b.email ? -1 : 1))
}

/** Who a customer can ask: whoever sent them something last, then the others, whoever asked them to join, and the creator's company. */
function myElectricians(): Row[] {
  if (!live(me)) return []
  const last = new Map<ID, string>()
  const add = (firm: ID | undefined | null, when: string) => void (firm && when >= (last.get(firm) ?? '') && last.set(firm, when))
  add(creators(), '')
  for (const c of t.copies) if (mine(c) && there(c)) add(c.firm_id, c.shared_at)
  for (const x of t.papers) if (x.ready && mine(x) && there(x)) add(x.firm_id, x.sent_at)
  for (const i of t.invites) if (i.role === 'customer' && i.email === me.email) add(by(t.profiles, i.invited_by)?.firm_id, i.created_at)
  return [...last]
    .sort(([, a], [, b]) => (a > b ? -1 : 1))
    .map(([id]) => by(t.firms, id)!)
    .map((f) => ({ id: f.id, name: f.company.name?.trim() || f.name, phone: f.company.phone ?? '', email: f.company.email ?? '', website: f.company.website ?? '', creator: f.id === creators() }))
}

/** Every note and job on everybody's builds, the newest first: for the creator only. */
const everyNote = (most = 500): Row[] =>
  !boss()
    ? []
    : t.jobs
        .filter((j) => !j.deleted_at)
        .flatMap((j) => [
          ...((j.data.notebook ?? []) as Row[]).filter((n) => n.text?.trim()).map((item) => ({ kind: 'note', j, item })),
          ...((j.data.explains ?? []) as Row[]).filter((e) => e.steps.length).map((e) => ({ kind: 'steps', j, item: { ...e, steps: e.steps.map(({ name, words, done }: Row) => ({ name, words, done })) } })),
        ])
        .map(({ kind, j, item }: { kind: string; j: Row; item: Row }) => ({ kind, firm_id: j.firm_id, firm: by(t.firms, j.firm_id)?.name ?? '', of_mine: j.firm_id === me.firm_id, job_id: j.id, job: j.data.name ?? '', item, made: item.created ?? '' }))
        .sort((a, b) => b.made.localeCompare(a.made))
        .slice(0, Math.max(1, Math.min(most, 2000)))

/** Whether the AI is switched on for them in each of the two, and whether anything else has been said of them by name. */
const aiOf = (p: Row) => {
  const x = saidOf(p)
  return { ai_eproject: aiSwitch(p, 'eproject'), ai_certiphase: aiSwitch(p, 'certiphase'), ai_own: !!x.off.length || !!x.open || !!x.cp_open || x.free || x.month_cents !== null }
}
/** The same, for the company's own side of the app, which has a list of its own of who there is. Nothing, where nobody made up is there to be told. */
export const aiKnown = (id: ID): Partial<ReturnType<typeof aiOf>> => {
  const p = over || !boss() ? undefined : by(t.profiles, id)
  return p ? aiOf(p) : {}
}
/** Which of the two apps each person has. The creator has both, and is not in the list. */
const accessList = (): Row[] =>
  !boss()
    ? []
    : t.profiles
        .filter((p) => p.role !== 'creator')
        .map((p) => ({
          ...{ id: p.id, name: p.name, email: p.email, kind: p.role === 'employee' ? (p.was_role ?? 'engineer') : p.role, ours: (p.role === 'employee' && !p.was_role) || (p.firm_id ?? p.was_firm) === myFirm(), company: by(t.firms, p.firm_id ?? p.was_firm)?.name ?? '' },
          ...{ certiphase: hasNow(p).certiphase, eproject: hasNow(p).eproject, staff: p.staff !== undefined, joined: !!p.agreed_at, seen_at: p.agreed_at ?? null },
          ...aiOf(p),
        }))
        .sort((a, b) => ((a.name || a.email).toLowerCase() < (b.name || b.email).toLowerCase() ? -1 : 1))

/** A request that whoever is asking may answer. */
const requestFor = (id: ID): Row => {
  const r = by(t.requests, id)
  if (!r || !worksFor(r.firm_id)) return no('That request is not yours to answer.')
  return r.status === 'draft' ? no('That request has not been sent yet.') : r
}
/** One of a customer's own, for as long as there is still something to agree about it. */
const askedFor = (id: ID): Row | undefined => (live(me) ? t.requests.find((r) => r.id === id && r.customer_id === me.id && !r.done_at && ['sent', 'visit', 'accepted'].includes(r.status)) : undefined)
const daysOk = (x: unknown): boolean => Array.isArray(x) && x.every((d: Row) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d?.day ?? '') && ['', 'am', 'pm'].includes(d.half ?? ''))
const feedbackFor = (id: ID): Row => {
  const f = by(t.feedback, id)
  return f && live(me) && (boss() || f.user_id === me.id) ? f : no('That has been taken away.')
}
/** What the creator says to something for the library. The creator's own is everybody's as it stands, and of anybody else's they have a copy, as it was when it was looked at. */
function giveOut(x: Row, yes: boolean, said = ''): ID | null {
  if (yes && x.by_id === me.id) {
    change('library', x, { state: 'shared', answer: '', new_to_them: false })
    return x.id
  }
  const { kind, name, words, filed, spec, made } = structuredClone(x)
  const is = { kind, name, words, filed, spec, made, from_v: x.v }
  let given = yes ? t.library.find((y) => y.from_id === x.id && y.state === 'shared') : undefined
  if (given) change('library', given, is)
  else if (yes) given = put('library', { ...BLANK.library, ...is, firm_id: myFirm(), by_id: me.id, state: 'shared', from_id: x.id, made_at: now(), changed_at: stamp() })
  change('library', x, { state: yes ? 'taken' : 'no', answer: brief(said, 300), new_to_them: x.by_id !== me.id })
  return given?.id ?? null
}
/** One of the customer's own, which has not been taken back. */
const paperFor = (id: ID): Row | undefined => t.papers.find((x) => x.id === id && x.ready && mine(x) && there(x))
const inWords = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

const CALLS: Record<string, (b: Row) => unknown> = {
  standing,
  contacts,
  agree: () => void (me.agreed_at ??= now()),
  waiting: () => inOrder(t.copies.filter((c) => mine(c) && there(c)), 'shared_at.desc').map(({ id, name, by_name, shared_at }) => ({ id, name, by_name, shared_at })),
  asking: () => t.profiles.filter((p) => t.requests.some((r) => r.customer_id === p.id && (boss() || (r.status !== 'draft' && ours(r.firm_id))))).map(({ id, name, email, phone }) => ({ id, name, email, phone })),
  my_customers: () =>
    [...new Set(t.copies.filter((c) => c.firm_id === myFirm()).map((c) => c.customer_email as string))].map((email) => {
      const p = t.profiles.find((x) => x.email === email && x.role === 'customer')
      return { email, name: p?.name ?? '', joined: !!p?.agreed_at, can_see: canSee(p), free: !!p?.free }
    }),
  my_electricians: myElectricians,

  send_request: ({ request }) => {
    const r = t.requests.find((x) => x.id === request && x.customer_id === me.id && live(me) && x.status === 'draft' && x.kind !== 'add')
    change('requests', r ?? no('That has been sent already, or taken away.'), { status: 'sent' })
  },
  answer_request: ({ request, outcome, words, visit, visited }) => {
    const r = requestFor(request)
    if (!['sent', 'accepted', 'declined'].includes(outcome) && (outcome !== 'visit' || r.kind !== 'add')) no('There is no such answer.')
    if (outcome === 'accepted' && r.kind === 'add' && !r.files.length && !visited) no('It has no certificate, so an electrician has to check it first.')
    const settled = { offers: [], picked_at: null, move_at: null, done_at: null }
    if (outcome === 'sent') return change('requests', r, { ...settled, status: 'sent', answer: '', visit_pence: null, visited_on: null, day: null, half: '', answered_by: null, answered_at: null })
    const off = outcome === 'declined' ? { day: null, half: '' } : {}
    change('requests', r, { ...settled, ...off, status: outcome, answer: words ?? '', visit_pence: visit ?? r.visit_pence, visited_on: outcome === 'visit' ? null : (visited ?? r.visited_on), answered_by: me.id, answered_at: now() })
  },
  move_request: ({ request, what }) => {
    const r = requestFor(request)
    const says = (...any: string[]) => any.some((k) => k in what)
    const offered = !!what.offers?.length
    const yes = !offered && r.kind !== 'add' && r.status !== 'accepted' && (!!what.day || !!what.done)
    // work by somebody else is looked at before it is said yes to
    const look = !offered && r.kind === 'add' && r.status === 'sent' && !!what.day
    // something the customer has not been told before
    const news = yes || look || offered || (r.status !== 'sent' && says('day', 'half', 'stay', 'words', 'done'))
    if (what.job && ways && !t.jobs.some((j) => j.firm_id === r.firm_id && j.id === what.job)) no('That build is not in the account yet. Try again when you have signal.')
    if (offered && !daysOk(what.offers)) no('Those are not days.')
    // a day that has been agreed stands until the customer has chosen another
    const between = offered && r.status !== 'accepted'
    change('requests', r, {
      ...(says('day') ? { day: what.day } : between ? { day: null } : {}),
      ...(says('half') ? { half: what.half ?? '' } : says('day') || between ? { half: '' } : {}),
      ...(offered ? { offers: what.offers } : says('offers', 'day', 'stay') || what.done ? { offers: [] } : {}),
      ...(says('day', 'offers', 'seen', 'done') ? { picked_at: null } : {}),
      ...(says('day', 'offers', 'stay', 'done') ? { move_at: null } : {}),
      ...(says('words') ? { answer: what.words ?? '' } : {}),
      ...(says('done') ? { done_at: what.done ? now() : null } : {}),
      ...(says('job') ? { job_id: what.job, job_name: what.name ?? '' } : {}),
      ...(yes ? { status: 'accepted' } : look ? { status: 'visit' } : {}),
      ...(news ? { answered_by: me.id, answered_at: now() } : {}),
    })
  },
  choose_day: ({ request, chosen, which }) => {
    const r = askedFor(request)
    if (!r?.offers.some((x: Row) => x.day === chosen && (x.half ?? '') === (which ?? ''))) return no('That day is not on offer any more. Look again at the days they have given.')
    if (chosen < localToday()) no('That day has gone. Choose another, or say which would suit you.')
    change('requests', r, { day: chosen, half: which ?? '', offers: [], picked_at: now(), move_at: null, status: r.kind !== 'add' ? 'accepted' : r.status === 'sent' ? 'visit' : r.status })
  },
  other_days: ({ request, suit, words }) => {
    if (!daysOk(suit)) no('Those are not days.')
    const r = askedFor(request) ?? no('That has been dealt with, so it cannot be moved. Ask for something more, or ring them.')
    const more = (words ?? '').trim()
    change('requests', r, { days: suit, offers: [], answer: r.offers.length ? '' : r.answer, move_at: r.day || r.status === 'accepted' ? now() : null, ...(more ? { details: [r.details, more].filter(Boolean).join('\n') } : {}) })
    r.changed_at = now()
  },

  see_paper: ({ paper }) => {
    const x = paperFor(paper)
    if (x) x.seen_at ??= now()
  },
  answer_paper: ({ paper, said }) => {
    if (said != null && said !== 'yes' && said !== 'no') no('Say yes or no.')
    const x = paperFor(paper)
    if (x?.kind !== 'quote') return no('That quote has been taken back.')
    if (said === 'yes' && x.until && x.until < localToday()) no(`That price stood until ${inWords(x.until)}. Ask them whether it still does.`)
    Object.assign(x, { answer: said ?? null, answered_at: said ? now() : null, seen_at: x.seen_at ?? now() })
  },
  answer_handed: ({ sent, take }) => {
    if (take && !hasPlace(me)) no('Start your membership first, then you can add it to your builds.')
    const h = t.handed.find((x) => x.id === sent && sentToMe(x) && x.status === 'waiting') ?? no('That has been answered already, or taken back.')
    // what was sent is not kept once there is an answer to it
    Object.assign(h, { status: take ? 'taken' : 'declined', answered_at: now(), data: null })
  },

  see_shown: ({ item }) => {
    const x = by(t.shown, item)
    if (x && sentToMe(x)) x.seen_at ??= now()
  },
  drop_shown: ({ item }) => void (t.shown = t.shown.filter((x) => x.id !== item || !sentToMe(x))),
  every_note: ({ most }) => everyNote(most),
  new_notes: ({ mine }) => everyNote(2000).filter((n) => n.made > (me.notes_seen ?? daysAgo(14)) && !n.item.ask && (!n.of_mine || !['', (mine ?? '').trim()].includes((n.item.by ?? '').trim()))).length,
  /** The number that a build has, or the next one for a build that has none. */
  job_numbers: ({ builds }) => {
    const used = t.jobs.map((j) => String(j.meta?.ref ?? ''))
    const year = new Date().getFullYear() % 100
    let next = Math.max(0, ...used.map((n) => Number(new RegExp(`^CP-${year}-(\\d+)$`).exec(n)?.[1] ?? 0)))
    return Object.fromEntries(((builds ?? []) as string[]).map((id) => [id, String(t.jobs.find((j) => j.id === id)?.meta?.ref ?? '').trim() || `CP-${year}-${String(++next).padStart(4, '0')}`]))
  },
  seen_notes: () => void (boss() && (me.notes_seen = now())),

  say_feedback: ({ item, said }) => {
    const f = feedbackFor(item)
    const words = (said ?? '').trim()
    if (!words || words.length > 4000) no('Write something first, and keep it under 4,000 letters.')
    if (f.talk.length >= 200) no('There is a lot on this one already. Start another.')
    Object.assign(f, { talk: [...f.talk, { by: boss() ? 'creator' : 'them', at: now(), words }], new_to_creator: f.new_to_creator || !boss(), new_to_them: f.new_to_them || (boss() && f.user_id !== me.id) })
  },
  unsay_feedback: ({ item, nth }) => {
    const f = feedbackFor(item)
    if (f.talk[nth]?.by !== (boss() ? 'creator' : 'them')) no('That is not yours to take back.')
    f.talk = f.talk.filter((_: unknown, i: number) => i !== nth)
  },
  mark_feedback: ({ item, step }) => {
    const f = feedbackFor(item)
    if (!boss()) no('Only the creator can change that.')
    if (!['new', 'looking', 'done', 'no'].includes(step)) no('There is no such step.')
    Object.assign(f, { status: step, new_to_creator: false, new_to_them: f.new_to_them || (step !== f.status && step !== 'new' && f.user_id !== me.id) })
  },
  seen_feedback: ({ item }) => {
    const f = by(t.feedback, item)
    if (f && boss()) f.new_to_creator = false
    if (f?.user_id === me.id) f!.new_to_them = false
  },
  send_lesson: ({ item }) => {
    const l = t.lessons.find((x) => x.id === item && x.by_id === me.id && ['draft', 'no'].includes(x.state) && worksFor(me.firm_id) && learns())
    change('lessons', l ?? no('That is not one of yours, or it has been sent already.'), { state: 'sent', answer: '', new_to_them: false })
  },
  decide_lesson: ({ item, seen, yes, said }) => {
    if (!boss()) no('Only the creator can change that.')
    const l = t.lessons.find((x) => x.id === item && !isCopy(x) && (x.state !== 'draft' || x.by_id === me.id)) ?? no('That is not waiting any more.')
    if (l.v !== seen) no('It has been changed since you looked at it. Have another look first.')
    let copy = t.lessons.find((x) => x.from_id === l.id)
    if (yes && copy) change('lessons', copy, { was: wasLesson(copy), data: l.data, from_v: l.v, state: 'used', answer: '' })
    else if (yes) copy = put('lessons', { ...BLANK.lessons, by_id: me.id, data: l.data, state: 'used', from_id: l.id, from_v: l.v, made_at: now(), changed_at: now() })
    change('lessons', l, { state: yes ? 'taken' : 'no', answer: (said ?? '').trim().slice(0, 500), new_to_them: l.by_id !== me.id })
    return yes ? copy!.id : null
  },
  use_lessons: ({ items, yes, said }) => {
    if (!boss()) no('Only the creator can change that.')
    if (!Array.isArray(items) || !items.length || items.length > 100) no('There is nothing there to say yes or no to.')
    for (const x of items as Row[]) {
      const had = t.lessons.find((l) => l.ready === x.ready)
      const copy = { data: x.data, state: yes ? 'used' : 'away', answer: (said ?? '').trim().slice(0, 500) }
      if (had) change('lessons', had, { was: wasLesson(had), ...copy })
      else put('lessons', { ...BLANK.lessons, by_id: me.id, ready: x.ready, ...copy, made_at: now(), changed_at: now() })
    }
  },
  turn_lesson: ({ item, yes }) => {
    if (!boss()) no('Only the creator can change that.')
    const l = t.lessons.find((x) => x.id === item && isCopy(x)) ?? no('That is not there any more.')
    change('lessons', l, { was: wasLesson(l), state: yes ? 'used' : 'away' })
  },
  undo_lessons: ({ items }) => {
    if (!boss()) no('Only the creator can change that.')
    const those: ID[] = items ?? []
    const copies = t.lessons.filter((l) => isCopy(l) && (those.includes(l.id) || (those.includes(l.from_id) && by(t.lessons, l.from_id)?.state === 'taken')))
    for (const l of t.lessons) if (those.includes(l.id) && ['taken', 'no'].includes(l.state)) change('lessons', l, { state: 'sent', answer: '', new_to_them: false })
    t.lessons = t.lessons.filter((l) => !copies.includes(l) || l.was)
    for (const l of copies) if (l.was) change('lessons', l, { ...l.was, was: null })
  },
  seen_lessons: () => {
    for (const l of t.lessons) if (l.by_id === me.id) l.new_to_them = false
  },
  feedback_key_state: () => (boss() ? (t.feedback_key[0] ? { on: true, made_at: t.feedback_key[0].made_at, used_at: null } : { on: false }) : null),
  make_feedback_key: () => {
    if (!boss()) no('Only the creator can do that.')
    t.feedback_key = [{ made_at: now() }]
    // as long as a real one, and nothing at all opens to it
    return `fb_${'0'.repeat(52)}${newId().slice(-12)}`
  },
  stop_feedback_key: () => {
    if (!boss()) no('Only the creator can do that.')
    t.feedback_key = []
  },

  offer_library: ({ item, ask = true }) => {
    const x = by(t.library, item)
    const ours = !!x && x.firm_id === myFirm() && hasPlace(me)
    if (boss() && ask) return void giveOut(ours && x.state !== 'shared' ? x : no('That is not one of yours, or everybody has it already.'), true)
    if (ask && !(ours && ['mine', 'no'].includes(x.state))) no('That is not one of yours, or it has been offered already.')
    if (!ask && !(ours && x.state === 'offered')) no('That has been looked at already.')
    change('library', x!, { state: ask ? 'offered' : 'mine', answer: '', new_to_them: false })
  },
  decide_library: ({ item, seen, yes, said }) => {
    if (!boss()) no('Only the creator can change that.')
    const x = by(t.library, item)
    if (!x || !(x.state === 'offered' || (x.firm_id === myFirm() && x.state !== 'shared'))) return no('That is not waiting any more.')
    if (x.changed_at !== seen) no('It has been changed since you looked at it. Have another look first.')
    return giveOut(x, yes, said)
  },
  unshare_library: ({ item, said }) => {
    if (!boss()) no('Only the creator can change that.')
    const x = by(t.library, item)
    if (x?.state !== 'shared') return no('Nobody else has that any more.')
    // the creator's own is then only the creator's, and whoever made one of the others is told
    if (x.from_v === null) return change('library', x, { state: 'mine' })
    t.library = t.library.filter((y) => y !== x)
    const from = t.library.find((y) => y.id === x.from_id && ['taken', 'mine', 'no'].includes(y.state))
    if (from) change('library', from, { state: 'no', answer: brief(said, 300) || (from.state === 'no' ? from.answer : ''), new_to_them: from.by_id !== me.id })
  },
  seen_library: () => {
    for (const x of t.library) if (x.by_id === me.id && x.new_to_them) change('library', x, { new_to_them: false })
  },

  access_list: accessList,
  begin_board_read: ({ job, cert, about, pics }) => {
    const left = boardsLeft()
    if (left === null) no('Reading a board from a photo has not been switched on for you.')
    if (left === 0) no('You have had as many boards read as you can this month.')
    const a = aiAllowed(me)
    // a board comes to more than a question does
    if (a.why || (a.pays && a.room < 25)) no(NO_BOARD[(a.why as Why) ?? 'week'][a.owner ? 0 : 1])
    return put('board_reads', { owner_id: me.id, job_id: job, cert_id: cert, about, pics, status: 'sending', found: null, why: null, cents: 0, made_at: now(), started_at: null, ended_at: null, taken_at: null }).id
  },
  put_away_board_read: ({ read }) => {
    const r = by(t.board_reads, read)
    if (r?.owner_id === me.id && !r?.taken_at && ['done', 'failed', 'stopped'].includes(r?.status)) r!.taken_at = now()
  },
  give_ai_credit: ({ firm, customer, pence, how, note }) => {
    if (!boss()) no('That is for whoever runs the app.')
    if (!pence || Math.abs(pence) > 1000000) no('That is not an amount that can be put in.')
    putIn({ firm_id: firm ?? null, customer_id: customer ?? null }, how === 'paid' ? 'paid' : 'given', pence, note ?? '')
  },
  ai_money: () => {
    if (!boss()) return null
    const used = t.ai_credit.filter((x) => x.what === 'used')
    const purses = new Map<ID, Purse>()
    for (const x of [...t.ai_credit, ...t.ai_tabs.filter((y) => y.agreed_at)]) if (!ofOurs(x.firm_id)) purses.set(x.firm_id ?? x.customer_id, { firm_id: x.firm_id, customer_id: x.customer_id, pays: true })
    const taken = t.ai_payments.filter((x) => x.status === 'paid' && thisMonth(x.ended_at))
    return {
      month: [...new Set(used.filter((x) => thisMonth(x.at)).map((x) => x.by_id as ID))]
        .map((id) => ({ p: by(t.profiles, id)!, of: used.filter((x) => x.by_id === id && thisMonth(x.at)) }))
        .map(({ p, of }) => ({ id: p.id, name: p.name, firm: by(t.firms, p.firm_id)?.name ?? '', role: p.role, cents: sum(of, 'cents'), pence: -sum(of, 'pence'), boards: of.filter((x) => x.board_id).length, certiphase: sum(of.filter((x) => by(t.ai_chats, x.chat_id)?.side === 'certiphase'), 'cents') }))
        .sort((a, b) => b.cents - a.cents),
      purses: [...purses.values()]
        .map((u) => ({ u, of: t.ai_credit.filter(goesOn(u)), tab: tabOf(u) }))
        .map(({ u, of, tab }) => ({ firm: u.firm_id, customer: u.customer_id, name: (by(t.firms, u.firm_id) ?? by(t.profiles, u.customer_id))?.name ?? '', pence: sum(of, 'pence'), paid: sum(of.filter((x) => x.what === 'paid' || x.what === 'bought'), 'pence'), card: !!tab?.agreed_at && !!cardOf(u), week: tab?.week_pence ?? 1000, stuck: stuckOf(u)?.why ?? null, in: of.some((x) => x.what !== 'used') }))
        .filter((x) => x.pence || x.paid || x.card || x.in)
        .sort((a, b) => a.name.localeCompare(b.name)),
      gone: sum(used.filter((x) => x.at >= (t.ai_settings[0].put_in_at ?? '')), 'cents'),
      share: Math.round(shareNow() * 10000) / 10000,
      taken: { pence: sum(taken, 'pence'), fee: sum(taken.filter((x) => x.fee !== null), 'fee'), times: taken.length },
    }
  },
  ai_spending: () => spending(),
  set_ai_week: ({ pence }) => {
    const u = purseOf(me)
    if (!live(me) || !u.pays || !paysItself(me)) no('Only whoever pays for it can say that.')
    if (!Number.isInteger(pence) || pence < 100 || pence > 100000) no('Say between £1 and £1,000 a week.')
    tabFor(u).week_pence = pence
  },
}

// ───────────────────────── what the AI costs, and who has it ─────────────────────────

const sum = (of: Row[], what: string): number => Math.round(of.reduce((n, x) => n + x[what], 0) * 100) / 100

/** Which Claude, and how hard each can think, as it is said now; and what of that an app from before this is told. */
const gridOf = (models: string[], effort: Effort): Open => Object.fromEntries(models.map((m) => [m, EFFORTS.slice(0, EFFORTS.indexOf(effort) + 1)]))
const opened = (open: Open): string[] => Object.keys(open).filter((m) => open[m].length).sort()
const hardest = (open: Open): Effort | undefined => EFFORTS.filter((e) => Object.values(open).some((x) => x.includes(e))).at(-1)

/** What the creator has said of somebody by name. */
const saidOf = (p: Row): Row => by(t.ai_people, p.id) ?? BLANK.ai_people!
/** The creator's own company. */
const ofOurs = (firm: unknown) => !!firm && firm === creators()
/** Whether it is switched on for somebody: as it was put for them, or else as it is for everybody like them. One who is only in Certiphase is as they were before that. */
function aiSwitch(p: Row, side: Side): boolean {
  const [s] = t.ai_settings
  if (p.role === 'creator') return true
  if (side === 'certiphase') return saidOf(p).certiphase ?? s.staff
  const away = p.role === 'employee'
  const [kind, firm] = away ? [p.was_role, p.was_firm] : [p.role, p.firm_id]
  return saidOf(p).eproject ?? (kind === 'customer' ? s.customers : (away && !firm) || ofOurs(firm) ? s.company : s.engineers)
}
/** Whether they can have it there: it is switched on for them, and they are let in, and paid up. */
const aiMay = (p: Row, side: Side): boolean => live(p) && aiSwitch(p, side) && (p.role === 'creator' || (side === 'certiphase' ? !!p.staff : p.role === 'customer' ? !!canSee(p) : p.role === 'engineer' && hasPlace(p)))

/** Whose tab something goes on. A company has one between all of its engineers, and a customer has their own. */
interface Purse {
  firm_id: ID | null
  customer_id: ID | null
  /** They pay for it: neither the creator does, nor whoever the creator pays for. What is used in Certiphase is always the creator's. */
  pays: boolean
}
const purseOf = (p: Row, side: Side = 'eproject'): Purse => {
  const team = side === 'certiphase' || p.role === 'employee'
  const customer = !team && p.role === 'customer'
  return { firm_id: customer ? null : ((team ? creators() : p.firm_id) ?? null), customer_id: customer ? p.id : null, pays: !team && !ofOurs(p.firm_id) && !saidOf(p).free }
}
/** They are the one who pays: a customer, or whoever set the company up. */
const paysItself = (p: Row): boolean => p.role === 'customer' || by(t.firms, p.firm_id)?.owner_id === p.id
const goesOn = (u: Purse) => (x: Row) => (u.customer_id ? x.customer_id === u.customer_id : !!u.firm_id && x.firm_id === u.firm_id)
const creditOf = (u: Purse): number => sum(t.ai_credit.filter(goesOn(u)), 'pence')
const tabOf = (u: Purse): Row | undefined => t.ai_tabs.find(goesOn(u))
const tabFor = (u: Purse): Row => tabOf(u) ?? put('ai_tabs', { firm_id: u.firm_id, customer_id: u.customer_id, agreed_at: null, agreed_by: null, week_pence: 1000 })
const memberFor = (u: Purse): Row | undefined => t.memberships.find(goesOn(u))
const cardOf = (u: Purse): PayCard | undefined => memberFor(u)?.card ?? undefined
const putIn = ({ firm_id, customer_id }: Omit<Purse, 'pays'>, what: string, pence: number, said = '', more: Row = {}) =>
  void t.ai_credit.push({ id: Math.max(0, ...t.ai_credit.map((x) => x.id as number)) + 1, at: now(), firm_id, customer_id, what, pence, by_id: me.id, said, chat_id: null, board_id: null, cents: 0, ...more })

const newest = (of: Row[], when: string): Row[] => [...of].sort((a, b) => (a[when] > b[when] ? -1 : 1))
/** How much of each pound the card company keeps, going by what it has kept so far. While that is less than ten payments, the others of the ten are taken to be for £10. */
const shareNow = (): number => {
  const done = newest(t.ai_payments.filter((x) => x.status === 'paid' && x.fee !== null), 'ended_at').slice(0, 50)
  const more = Math.max(0, 10 - done.length)
  return Math.min(0.2, (sum(done, 'fee') + 35 * more) / (sum(done, 'pence') + 1000 * more))
}
/** What a US cent of Anthropic's is charged at, in pence: so that the creator's part is still there once the card company has had theirs. */
const priceNow = (): number => (t.ai_settings[0].rate * (1 + t.ai_settings[0].fee / 100)) / (1 - shareNow())

/** The day here that something was on, and the Monday of this week, or of one so many weeks from it. */
const dayOf = (when: string): string => new Date(Date.parse(when) - new Date(when).getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const monday = (weeks = 0): string => addDays(localToday(), weeks * 7 - ((new Date(`${localToday()}T12:00:00Z`).getUTCDay() + 6) % 7))

/** Below this, in US cents, there is no use in starting. */
const LEAST = 5
/** What somebody can have of it, how they stand, and the most that the next thing they ask for can come to. */
function aiAllowed(p: Row, side: Side = 'eproject'): Row {
  const [s] = t.ai_settings
  if (!aiMay(p, side)) return { may: false }
  if (p.role === 'creator') return { may: true, pays: false, owner: true, pence: 0, room: 2000, why: null, open: null, off: [] }
  const x = saidOf(p)
  const open: Open = side === 'certiphase' ? (x.cp_open ?? s.cp_open) : (x.open ?? s.open)
  if (!opened(open).length) return { may: false }
  const u = purseOf(p, side)
  const is = { may: true, pays: u.pays, owner: u.pays && paysItself(p), open, off: x.off }
  if (!u.pays) {
    const room = Math.min(s.turn_cents, (x.month_cents ?? s.month_cents) - usedIn(p))
    return { ...is, pence: 0, room: Math.max(0, room), why: room < LEAST ? 'month' : null }
  }
  const price = priceNow()
  const had = creditOf(u)
  const limit: number = tabOf(u)?.week_pence ?? 1000
  const week = 0 - sum(t.ai_credit.filter((c) => goesOn(u)(c) && c.what === 'used' && dayOf(c.at) >= monday()), 'pence')
  const card = !!tabOf(u)?.agreed_at && !!cardOf(u)
  let room = Math.min(s.turn_cents, Math.floor((limit - week) / price))
  let why: Why | null = room < LEAST ? 'week' : null
  if (!card) {
    // with no card to take it from, only what has been put in can be used
    const left = Math.floor(had / price)
    room = Math.min(room, left)
    if (left < LEAST) why = 'credit'
  } else if (stuckOf(u)) [room, why] = [0, 'card']
  return { ...is, pence: had, room: Math.max(0, room), why, week, limit, card }
}
/** What they have used this month, in US cents. */
const usedIn = (p: Row): number => sum(t.ai_credit.filter((x) => x.by_id === p.id && x.what === 'used' && thisMonth(x.at)), 'cents')

// ───────────────────────── taking it ─────────────────────────

/** What came of taking what is due. */
interface Took {
  how: 'nothing' | 'paid' | 'refused'
  pence?: number
  why?: string
}
const NOTHING: Took = { how: 'nothing' }
const lastOf = (u: Purse): Row | undefined => newest(t.ai_payments.filter(goesOn(u)), 'asked_at')[0]
/** The last time that it was to be taken it could not be, and £10 or more is still owed. */
const stuckOf = (u: Purse): Row | undefined => (lastOf(u)?.status === 'refused' && creditOf(u) <= -1000 ? lastOf(u) : undefined)
const REFUSED_CARD = CARDS.refused.last4
/** £10 is taken for each £10 that is owed. `rest`: all that is owed. `press`: they have asked for it themselves, so it is tried again after it was refused. */
function takeDue(u: Purse, o: { rest?: boolean; press?: boolean } = {}): Took {
  const owed = -creditOf(u)
  const last = lastOf(u)
  if (!u.pays || (!o.press && (!tabOf(u)?.agreed_at || (last?.status === 'refused' && owed >= last.pence)))) return { how: 'nothing' }
  const pence = o.rest ? Math.ceil(owed) : Math.floor(owed / 1000) * 1000
  // under £1 the card company would keep nearly all of it
  if (pence < (o.rest ? 100 : 1000)) return { how: 'nothing' }
  const card = cardOf(u)
  const why = !card ? 'There is no card to take it from.' : card.last4 === REFUSED_CARD ? 'Your card was declined.' : ''
  paidFor(u, pence, { why, card: card?.last4 ?? null })
  return why ? { how: 'refused', pence, why } : { how: 'paid', pence }
}
/** A payment for it, which the card company keeps 1.5% and 20p of. */
function paidFor(u: Purse, pence: number, { why = '', ...more }: Row = {}): void {
  put('ai_payments', { firm_id: u.firm_id, customer_id: u.customer_id, pence, status: why ? 'refused' : 'paid', why, fee: why ? null : Math.round(pence * 1.5 + 2000) / 100, card: null, asked_at: stamp(), ended_at: stamp(), ...more })
  if (!why) putIn(u, 'bought', pence)
}
/** They pay by this card from now on, and what the last one would not pay is asked of it. */
function newCard(u: Purse, card: PayCard): Took {
  const m = memberFor(u) ?? put('memberships', { firm_id: u.firm_id, customer_id: u.customer_id, ...NO_MEMBERSHIP })
  m.card = { ...card }
  if (m.status === 'past_due' && card.last4 !== REFUSED_CARD) Object.assign(m, { status: 'active', period_end: inAMonth() })
  const last = lastOf(u)
  return last?.status === 'refused' && last.card !== card.last4 ? takeDue(u, { press: true }) : { how: 'nothing' }
}
/** Their membership has stopped, and the AI with it: what is left on the tab is taken, and nothing more is after that. */
function tabClosed(m: Row): void {
  const u = { firm_id: m.firm_id, customer_id: m.customer_id, pays: true }
  const p = by(t.profiles, m.customer_id ?? by(t.firms, m.firm_id)?.owner_id)
  // let in free, they go on with it and go on paying for it
  if (running(m) || !p || !tabOf(u) || aiAllowed(p).may) return
  takeDue(u, { rest: true })
  Object.assign(tabOf(u)!, { agreed_at: null, agreed_by: null })
}
/** What something came to goes down against whoever pays for it, and £10 is taken each time that £10 is owed. */
function spend(cents: number, said: string, more: Row, side: Side = 'eproject'): { pence: number; took: Took } {
  const u = purseOf(me, side)
  const pence = u.pays ? Math.round(cents * priceNow() * 10000) / 10000 : 0
  putIn(u, 'used', pence && -pence, said, { cents, ...more })
  return { pence, took: takeDue(u) }
}
/** The same for an answer of the made-up AI, where everything is tried out. Gives back what the chat has come to by now, and what there is to say of it there in the words of the real one. */
export function aiUsed(chat: Row, cents: number): { pence: number; say: string[] } {
  const { pence, took } = cents ? spend(cents, '', { chat_id: chat.id }, chat.side) : { pence: 0, took: NOTHING }
  Object.assign(chat, { cents: (chat.cents ?? 0) + cents, pence: Math.round((chat.pence + pence) * 10000) / 10000 })
  const a = aiAllowed(me, chat.side)
  const told = paidWords(took, !!a.owner)
  // where it is the card, that has just been said
  const no = cents && a.may && a.why && !(told && a.why === 'card') ? whyNot(a) : undefined
  return { pence: Math.round((a.pays ? chat.pence : chat.cents * t.ai_settings[0].rate) * 100) / 100, say: [told, no].filter((x): x is string => !!x) }
}

/** What has been spent on it, by the day for two weeks and by the week for twelve. The creator is told what it cost, and whoever pays what they were charged. */
function spending(): Row | null {
  const [s] = t.ai_settings
  const own = aiAllowed(me)
  const a = own.may ? own : aiAllowed(me, 'certiphase')
  if (!a.may) return null
  if (!boss() && !a.pays) return { kind: 'ours', part: Math.min(1, usedIn(me) / Math.max(1, saidOf(me).month_cents ?? s.month_cents)) }
  const u = purseOf(me)
  const used = t.ai_credit
    .filter((x) => x.what === 'used' && (boss() || goesOn(u)(x)))
    .map((x) => ({ d: dayOf(x.at), who: x.by_id as ID, p: boss() ? x.cents * s.rate : -x.pence, theirs: boss() && x.pence < 0, charged: -x.pence }))
  const of = (from: string, to: string) => {
    const all = used.filter((x) => x.d >= from && x.d < to)
    const [mine, others] = [all.filter((x) => !x.theirs), all.filter((x) => x.theirs)]
    return { d: from, p: sum(mine, 'p'), me: sum(mine.filter((x) => x.who === me.id), 'p'), others: sum(others, 'p'), charged: sum(others, 'charged') }
  }
  const week = used.filter((x) => x.d >= monday() && !x.theirs)
  const tab = tabOf(u)
  const stuck = stuckOf(u)
  return {
    kind: boss() ? 'creator' : 'pays',
    monday: monday(),
    days: Array.from({ length: 14 }, (_, i) => addDays(monday(-1), i)).map((d) => of(d, addDays(d, 1))),
    weeks: Array.from({ length: 12 }, (_, i) => monday(i - 11)).map((d) => of(d, addDays(d, 7))),
    who: [...new Set(week.map((x) => x.who))].map((id) => ({ name: by(t.profiles, id)?.name ?? '', p: sum(week.filter((x) => x.who === id), 'p') })).sort((x, y) => y.p - x.p),
    ...(boss() ? {} : { owner: a.owner, used: a.week, limit: a.limit, left: a.pence, card_on: a.card, why: a.why, agreed: !!tab?.agreed_at }),
    ...(a.owner && !boss() ? { card: cardOf(u) ?? null, stuck: stuck ? { why: stuck.why, bank: false, at: stuck.ended_at } : null, paid: newest(t.ai_payments.filter((x) => x.status === 'paid' && goesOn(u)(x)), 'ended_at').slice(0, 24).map((x) => ({ at: x.ended_at, pence: x.pence })) } : {}),
  }
}

/** Why a board cannot be read just now: for whoever pays, and for the others. */
const NO_BOARD: Record<Why, [string, string]> = {
  month: ['You have used the AI as much as you can this month.', 'You have used the AI as much as you can this month.'],
  week: ['That is as much of the AI as you said could be used in a week. You can raise it on the Account page.', 'Your company has used as much of the AI as it can this week. Whoever set its account up can raise that.'],
  card: ['Your card was refused for what has been used of the AI. Put that right on the Account page, then try again.', 'The AI is stopped until your company’s card has been put right.'],
  busy: ['Somebody else in your company is using what is left for this week. Try again in a minute.', 'Somebody else in your company is using what is left for this week. Try again in a minute.'],
  credit: ['There is no AI credit left. Add a card on the Account page, then try again.', 'There is no AI credit left. Ask whoever set up your company’s account to add a card.'],
}
/** How many boards they can still have read this month. Null: none, as it has not been switched on for them. */
function boardsLeft(): number | null {
  if (boss()) return 1000000
  if (me.role !== 'engineer' || !aiMay(me, 'eproject') || saidOf(me).off.includes('board')) return null
  return Math.max(0, t.board_reader[0].most - t.board_reads.filter((b) => b.owner_id === me.id && thisMonth(b.made_at) && (['reading', 'done'].includes(b.status) || b.cents > 0)).length)
}

// ───────────────────────── people, and which of the two apps they have ─────────────────────────

/** The day so many months after another. */
const monthsOn = (day: string, n: number): string => {
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
const inAMonth = () => `${monthsOn(localToday(), 1)}T12:00:00Z`
const addressOf = (x: unknown): string => (goodEmail(String(x ?? '')) ? tidy(String(x)) : no('That does not look like an email address.'))
const brief = (x: unknown, most = 200): string => String(x ?? '').trim().slice(0, most)
const running = (m: Row | undefined): m is Row => paidUp(m?.status)
const STOPPED = { status: 'canceled', ending: false }
const NO_MEMBERSHIP = { status: 'none', seats: 1, monthly_pence: 0, period_end: null, ending: false, card: null }

const forFirm = (f: Row): { seats: number; monthly_pence: number } => {
  const seats = t.profiles.filter((p) => p.firm_id === f.id && live(p)).length
  return { seats, monthly_pence: t.prices[0].engineer_first + Math.max(0, seats - 1) * t.prices[0].engineer_extra }
}
const forCustomer = (p: Row, pack?: Row): number => (p.free || pack?.includes_membership ? 0 : t.prices[0].customer) + (pack?.monthly_pence ?? 0)
/** What a company pays goes by how many engineers it has, and stops when it is let in free. */
function counted(firm: ID | undefined | null): void {
  const f = by(t.firms, firm)
  const m = f && t.memberships.find((x) => x.firm_id === f.id)
  if (!running(m)) return
  const { seats, monthly_pence } = forFirm(f!)
  Object.assign(m, f!.free || !seats ? STOPPED : { seats, monthly_pence })
  tabClosed(m)
}
/** The same for a customer. `leaving`: a package that is coming to an end. When one took the place of the membership, they are not put on another price without being asked. */
function reckoned(p: Row, leaving?: Row): void {
  const m = t.memberships.find((x) => x.customer_id === p.id)
  if (!running(m)) return
  const pack = t.packages.find((x) => x.customer_email === p.email && x.status === 'active')
  const pence = forCustomer(p, pack === leaving ? undefined : pack)
  Object.assign(m, !live(p) || p.role !== 'customer' || (pack && pack === leaving && pack.includes_membership) || !pence ? STOPPED : { monthly_pence: pence })
  if (!running(m)) for (const x of t.packages) if (x.customer_email === p.email && x.status === 'active') x.status = 'ended'
  tabClosed(m)
}

interface Has {
  certiphase: boolean
  eproject: boolean
}
const hasNow = (p: Row): Has => ({ certiphase: live(p) && (p.role === 'creator' || !!p.staff), eproject: live(p) && p.role !== 'employee' })
/** Let somebody into either of the two, or take it away. The one that is not spoken of stays as it was, and with neither their account is closed. */
function access(p: Row, want: Partial<Has>, into: ID | undefined): void {
  const was = hasNow(p)
  const to = { ...was, ...want }
  if (same(to, was)) return
  const firm = p.firm_id
  Object.assign(p, { status: to.certiphase || to.eproject ? 'active' : 'removed', shut_with_firm: false })
  if (to.eproject && p.role === 'employee') {
    // a customer has no company, and an engineer always has one
    const before = p.was_role === 'customer' || (p.was_role === 'engineer' && !!p.was_firm)
    Object.assign(p, { role: before ? p.was_role : 'engineer', firm_id: before ? (p.was_firm ?? null) : into, was_role: null, was_firm: null })
  } else if (to.certiphase && !to.eproject && p.role !== 'employee') Object.assign(p, { was_role: p.role, was_firm: p.firm_id, role: 'employee', firm_id: null })
  if (to.certiphase || p.staff !== undefined) p.staff = to.certiphase
  if (to.eproject === was.eproject) return
  for (const f of new Set([firm, p.firm_id])) counted(f)
  reckoned(p)
}
/** Shut a whole company out, or let it back in. Everybody who was shut out with it comes back with it, and nobody who had been taken off it before. */
function wholeCompany(f: Row, open: boolean): void {
  for (const p of t.profiles.filter((x) => x.firm_id === f.id || x.was_firm === f.id)) {
    const has = hasNow(p)
    if (has.eproject === open || (open && !p.shut_with_firm && p.id !== f.owner_id)) continue
    if (has.certiphase) access(p, { eproject: open }, f.id)
    else p.status = open ? 'active' : 'removed'
    p.shut_with_firm = !open
  }
  counted(f.id)
}
/** Close an account, or open it again: one person's, or a whole company's. */
function shut(b: Row, closed: boolean): void {
  if (b.firm) {
    const f = by(t.firms, b.firm) ?? no('That company could not be found.')
    return f.id === me.firm_id ? no('You cannot remove yourself.') : wholeCompany(f, !closed)
  }
  const p = by(t.profiles, b.id) ?? no('That person could not be found.')
  if (p.role === 'creator') no('You cannot remove yourself.')
  Object.assign(p, { status: closed ? 'removed' : 'active', shut_with_firm: false })
  if (p.role === 'customer') reckoned(p)
  else counted(p.firm_id)
}

/** Plainly not one that goes anywhere. */
const linkFor = (p: Row | undefined): Row => {
  if (!boss()) no('Only the creator can do that.')
  if (!p) return no('That person could not be found.')
  if (p.role === 'creator') no('That is your own account. Use “Forgotten your password?” on the sign-in page.')
  if (!live(p)) no('Their account is closed. Let them back in first.')
  return { link: 'https://example.com/#join=only-a-demo', kind: p.agreed_at ? 'password' : 'join' }
}
/** Somebody new, who has been asked to join and has not yet. */
function asked(email: string, b: Row, role: 'engineer' | 'customer', firm?: ID): Row {
  const p = put('profiles', { role, email, name: brief(b.name), phone: '', status: 'active', free: role === 'customer' && !!b.free, firm_id: firm ?? null, agreed_at: null, created_at: now() })
  if (role === 'engineer' && !firm) p.firm_id = put('firms', { name: brief(b.company), owner_id: p.id, company: { name: brief(b.company) }, free: !!b.free, created_at: now() }).id
  put('invites', { email, role, firm_id: p.firm_id, free: !!b.free, invited_by: me.id, created_at: now() })
  return p
}

/** Everything that is meant for whoever has an address. */
const MEANT: [Table, string, (r: Row) => boolean][] = [
  ['copies', 'customer_email', () => true],
  ['papers', 'customer_email', () => true],
  ['packages', 'customer_email', (r) => r.status !== 'ended'],
  ['handed', 'to_email', (r) => r.status === 'waiting'],
  ['shown', 'to_email', () => true],
]
/** Somebody's address is another from now on, and what has been sent to them goes with it. */
function moved(p: Row, to: string): void {
  const was = p.email
  if (to === was) return
  if (person(to)) no('There is already an account with that address.')
  p.email = to
  for (const [table, col, goes] of MEANT) for (const r of t[table]) if (r[col] === was && goes(r) && !taken(table, { ...r, [col]: to }, r)) r[col] = to
}
/** An engineer who should have been a customer, or the other way about: only while nothing would be lost by it. */
function otherKind(p: Row, kind: 'engineer' | 'customer'): void {
  if (p.role === kind) return
  if (kind === 'engineer') {
    if (running(t.memberships.find((m) => m.customer_id === p.id))) no('They are paying as a customer. Choose Free for them first, which stops the payments, then change this.')
    for (const x of t.packages) if (x.customer_email === p.email && x.status === 'offered') x.status = 'ended'
    const f = put('firms', { name: p.name, owner_id: p.id, company: { name: p.name }, free: p.free, created_at: now() })
    for (const x of [...t.ai_credit, ...t.ai_payments]) if (x.customer_id === p.id) Object.assign(x, { firm_id: f.id, customer_id: null })
    // whoever it was that said yes to paying did so for a card that stays with what they were
    t.ai_tabs = t.ai_tabs.filter((x) => x.customer_id !== p.id)
    return void Object.assign(p, { role: 'engineer', firm_id: f.id, free: false })
  }
  const f = by(t.firms, p.firm_id)
  if (!f || f.owner_id !== p.id) return void Object.assign(p, { role: 'customer', firm_id: null, free: false })
  if (t.jobs.some((j) => j.firm_id === f.id && !j.deleted_at)) no('They have builds saved in their account, which a customer cannot have.')
  if (t.profiles.some((x) => x.firm_id === f.id && x !== p)) no('There are other engineers in their company.')
  if (t.requests.some((r) => r.firm_id === f.id)) no('Customers have asked them for work, and that would be lost.')
  if ([...t.copies, ...t.papers].some((x) => x.firm_id === f.id)) no('Customers have builds, quotes or invoices from them, which would be lost.')
  if (t.handed.some((h) => h.from_firm === f.id && h.status === 'waiting')) no('They have sent a build to another engineer, who has not answered yet.')
  if (t.shown.some((x) => x.from_firm === f.id)) no('They have shared notes with another engineer, which would be lost.')
  if (t.library.some((x) => x.firm_id === f.id)) no('They have made things for the library, which would be lost. They can throw them away first.')
  if (running(t.memberships.find((m) => m.firm_id === f.id))) no('They are paying as an engineer. Choose Free for them first, which stops the payments, then change this.')
  for (const x of [...t.ai_credit, ...t.ai_payments]) if (x.firm_id === f.id) Object.assign(x, { firm_id: null, customer_id: p.id })
  t.ai_tabs = t.ai_tabs.filter((x) => x.firm_id !== f.id)
  Object.assign(p, { role: 'customer', firm_id: null, free: f.free })
  t.firms = t.firms.filter((x) => x !== f)
}

const packOf = (b: Row): Row => ({
  name: brief(b.name, 120) || no('Give the package a name, so they know what it is.'),
  covers: String(b.covers ?? '').slice(0, 2000),
  test_every_months: Number.isInteger(Number(b.months)) && Number(b.months) > 0 && Number(b.months) <= 240 ? Number(b.months) : null,
  next_test: /^\d{4}-\d\d-\d\d$/.test(String(b.next ?? '')) ? b.next : null,
})
const packFor = (id: ID): Row => by(t.packages, id) ?? no('That package could not be found.')

/** What the creator can have done to people. */
const PEOPLE: Record<string, (b: Row) => unknown> = {
  invite: (b) => {
    const email = addressOf(b.email)
    if (b.role !== 'engineer' && b.role !== 'customer') return no('Choose whether they are an engineer or a customer.')
    const had = person(email)
    const f = by(t.firms, had?.firm_id)
    const whole = had?.role === 'customer' || (!!f && f.owner_id === had?.id)
    if (had && !had.agreed_at && had.role === b.role) {
      // asked before, and not joined yet: asked again, on whatever terms are chosen now
      if (had.role === 'customer') had.free = !!b.free
      else if (whole) f!.free = !!b.free
      return b.link ? linkFor(had) : undefined
    }
    if (had && (had.agreed_at || !whole)) no('There is already an account with that address.')
    // one of the other kind that nobody ever finished: there is nothing in it, unless AI credit has been put in for them already
    if (had && creditOf(purseOf(had)) > 0) no(`They were already asked, as ${f ? 'an engineer' : 'a customer'}, and have AI credit. Change it on their own page, under Change details, and they keep it.`)
    t.profiles = t.profiles.filter((p) => p !== had)
    if (had) t.firms = t.firms.filter((x) => x !== f)
    const p = asked(email, b, b.role)
    return b.link ? linkFor(p) : undefined
  },
  link: (b) => linkFor(by(t.profiles, b.id)),
  free: (b) => {
    if (b.firm) {
      const f = by(t.firms, b.firm) ?? no('That company could not be found.')
      if (f.id === me.firm_id) no('Your own account is always free.')
      f.free = !!b.free
      return counted(f.id)
    }
    const p = by(t.profiles, b.id)
    if (p?.role !== 'customer') return no('That customer could not be found.')
    p.free = !!b.free
    reckoned(p)
  },
  remove: (b) => shut(b, true),
  restore: (b) => shut(b, false),
  access: (b) => {
    const p = by(t.profiles, b.id) ?? no('That person could not be found.')
    if (p.role === 'creator') no('The creator always has access to both.')
    const want: Partial<Has> = {}
    for (const app of ['certiphase', 'eproject'] as const) if (typeof b[app] === 'boolean') want[app] = b[app]
    const f = by(t.firms, p.firm_id ?? p.was_firm)
    if (want.eproject !== undefined && f && f.owner_id === p.id && f.id !== me.firm_id) {
      // whoever a company belongs to takes everybody in it along
      if (want.certiphase) access(p, { certiphase: true }, me.firm_id)
      wholeCompany(f, want.eproject)
    }
    access(p, want, me.firm_id)
  },
  package: (b) => {
    const email = addressOf(b.email)
    const pack = packOf(b)
    if (!Number.isInteger(b.pence) || b.pence < 100 || b.pence > 1000000) no('Choose a price of £1 a month or more.')
    if (t.packages.some((p) => p.customer_email === email && p.status === 'active')) no('They already have a package. End that one first.')
    for (const p of t.packages) if (p.customer_email === email && p.status === 'offered') p.status = 'ended'
    put('packages', { ...pack, customer_email: email, monthly_pence: b.pence, includes_membership: !!b.includes, status: 'offered', created_at: now() })
  },
  'edit-package': (b) => void Object.assign(packFor(b.id), packOf(b)),
  'end-package': (b) => {
    const p = packFor(b.id)
    const who = p.status === 'active' ? person(p.customer_email) : undefined
    if (who) reckoned(who, p)
    p.status = 'ended'
  },
  tested: (b) => {
    const p = packFor(b.id)
    if (!/^\d{4}-\d\d-\d\d$/.test(String(b.on ?? ''))) no('Choose the day it was tested.')
    p.next_test = p.test_every_months ? monthsOn(b.on, p.test_every_months) : null
  },
  change: (b) => {
    const p = by(t.profiles, b.id) ?? no('That person could not be found.')
    if (p.role === 'creator' && p !== me) no('That is another creator’s own account.')
    moved(p, addressOf(b.email))
    Object.assign(p, { name: brief(b.name), phone: brief(b.phone, 60) })
    if (works(p) && p.role !== 'creator' ? b.role === 'customer' : p.role === 'customer' && b.role === 'engineer') otherKind(p, b.role)
    const f = by(t.firms, p.firm_id)
    const company = brief(b.company)
    if (f?.owner_id === p.id && company) Object.assign(f!, { name: company, company: { ...f!.company, name: company } })
  },
  waive: (b) => sent(by(t.requests, b.request), { fee_pence: 0 }),
}

// ───────────────────────── paying ─────────────────────────

/** One that has been paid for goes, once. */
const sent = (r: Row | undefined, x: Row = {}): void => void (r?.status === 'draft' && change('requests', r, { status: 'sent', paid_at: now(), ...x }))
/** In a demo nobody pays for anything: it is taken as paid. */
const paid = async (what: string, pence: number, monthly = false, free = 0): Promise<void> => {
  if (ways && !(await still(ways.pay({ what, pounds: pence / 100, monthly, ...(free && { free }) })))) no('Nothing has been paid.')
}
/** Start paying every month. `pack`: a package that a customer is taking. */
async function begin(pack?: Row): Promise<void> {
  const f = by(t.firms, myFirm())
  if (!live(me) || !['engineer', 'customer'].includes(me.role) || f?.free || (me.free && !pack)) no('There is nothing for you to pay.')
  if (f && f.owner_id !== me.id) no('Your membership is paid by whoever set up your company’s account.')
  const now_is = () => (f ? forFirm(f) : { seats: 1, monthly_pence: forCustomer(me, pack) })
  const m = memberOf(me)
  const never = !m || m.status === 'none'
  if (running(m)) return void (pack && Object.assign(m, now_is()))
  // the first days are free for an engineer who has never paid before, where the creator has said how many
  const free: number = f && never ? t.prices[0].trial_days : 0
  await paid(pack ? `${pack.name}${pack.includes_membership ? '' : ', and the membership'}` : 'The membership', now_is().monthly_pence, true, free)
  const row = m ?? put('memberships', { firm_id: f?.id ?? null, customer_id: f ? null : me.id })
  Object.assign(row, now_is(), { status: free ? 'trialing' : 'active', period_end: free ? daysAgo(-free) : inAMonth(), ending: false })
  // the card that it was paid with pays for everything from then on
  newCard(purseOf(me), CARDS.pays)
}
/** What whoever is asking pays as: their company, where they are the one who set it up, or themselves. */
const payer = (words = 'Only whoever set up your company’s account can do that.'): Purse => {
  if (me.role !== 'engineer' && me.role !== 'customer') no('There is nothing for you to pay.')
  return paysItself(me) ? { ...purseOf(me), pays: true } : no(words)
}
const WHOSE_AI = 'Whoever set up your company’s account pays for the AI.'
/** To where a card is given, and back. In a demo it is taken as given. */
const cardFrom = async (u: Purse, terms?: string): Promise<void> => {
  const was = cardOf(u)
  const card = ways ? await still(ways.give({ ...(was && { now: cardName(was) }), ...(terms && { terms }) })) : CARDS.pays
  if (!card) return no(was ? 'Your card has not been changed.' : 'No card has been added.')
  const { why } = newCard(u, card)
  noted('new card', { last4: card.last4 })
  if (why) no(why)
}
const ownFirm = (): Row => {
  const f = by(t.firms, myFirm())
  return f && (f.owner_id === me.id || boss()) ? f : no('Only whoever set up your company’s account can do that.')
}
const notTooMany = () => {
  if (t.invites.filter((i) => i.invited_by === me.id && i.created_at > daysAgo(1)).length >= 40) no('That is a lot of invitations for one day. Carry on tomorrow.')
}
/** What the membership is after each thing that can happen on the card company's page. */
const AFTER: Record<AtTheirPage, () => Row> = {
  stop: () => ({ ending: true }),
  'carry on': () => ({ ending: false }),
  stopped: () => STOPPED,
  refused: () => ({ status: 'past_due' }),
}
const TERMS = '£10 is taken from this card each time £10 of the AI has been used, and whatever is left when your membership stops. You can change the most that can be used in a week, or stop it, on your Account page.'

/** What anybody can have done about what they pay, and an owner about the engineers who are paid for. */
const BILLING: Record<string, (b: Row) => unknown> = {
  start: () => begin(),
  package: async () => {
    const p = t.packages.find((x) => mine(x) && x.status === 'offered') ?? no('There is no package waiting for you.')
    await begin(p)
    for (const x of t.packages) if (mine(x) && x.status === 'active') x.status = 'ended'
    p.status = 'active'
  },
  request: async (b) => {
    const r = t.requests.find((x) => x.id === b.id && x.customer_id === me.id) ?? no('That request could not be found.')
    if (r.status !== 'draft') return
    if (!canSee(me)) no('Your membership has stopped. Start it again to send a request.')
    if (r.fee_pence) await paid(`A request: ${r.title}`, r.fee_pence)
    sent(r)
  },
  // whatever there is to be found out there has been put down already
  look: () => ({}),
  card: () => cardFrom(payer()),
  'no-card': () => {
    const u = payer()
    const m = memberFor(u)
    if (!m?.card) return
    if (running(m) && !m.ending) no('Your membership is paid by this card. Put another in its place, or stop the membership first.')
    if (takeDue(u, { rest: true, press: true }).how === 'refused') no('What has been used of the AI has to be paid for first.')
    m.card = null
    Object.assign(tabOf(u) ?? {}, { agreed_at: null, agreed_by: null })
  },
  'ai-yes': async () => {
    const u = payer(WHOSE_AI)
    if (!aiAllowed(me).owner) no('There is nothing for you to pay for the AI.')
    // whoever goes back without giving one has said yes to nothing
    if (!cardOf(u)) await cardFrom(u, TERMS)
    Object.assign(tabFor(u), { agreed_at: now(), agreed_by: me.id })
  },
  'ai-no': () => {
    const u = payer(WHOSE_AI)
    if (takeDue(u, { rest: true, press: true }).how === 'refused') no('What has been used up to now has to be paid for first.')
    Object.assign(tabFor(u), { agreed_at: null, agreed_by: null })
  },
  'ai-pay': async () => {
    const u = payer(WHOSE_AI)
    const took = takeDue(u, { rest: true, press: true })
    if (took.how === 'paid') return { done: true, pence: took.pence }
    const owed = Math.ceil(-creditOf(u))
    if (owed < 100) return
    await paid('The AI, for what has been used', owed)
    paidFor(u, owed)
    newCard(u, CARDS.pays)
    return { done: true, pence: owed }
  },
  'ai-credit': async (b) => {
    const u = payer('Whoever set up your company’s account puts in the credit for the AI.')
    if (b.pounds === undefined) return
    if (!Number.isInteger(b.pounds) || b.pounds < 5 || b.pounds > 200) no('Put in between £5 and £200, in whole pounds.')
    await paid('Credit for the AI', b.pounds * 100)
    paidFor(u, b.pounds * 100)
    newCard(u, CARDS.pays)
  },
  cards: () => (boss() ? { state: 'real', takes: true, pays: true, told: true } : no('Only the creator can see that.')),
  portal: async () => {
    if (!ways) return no('In your own account this opens the card company’s page, where you can see what you have paid, or stop paying.')
    const f = by(t.firms, myFirm())
    if (f && f.owner_id !== me.id) no('Only whoever set up your company’s account can do that.')
    const m = memberOf(me) ?? no('There is no membership to manage yet.')
    const pack = f ? undefined : t.packages.find((x) => mine(x) && x.status === 'active')
    const what = pack?.name ?? (m.seats > 1 ? `The membership, for ${m.seats} engineers` : 'The membership')
    const done = await still(ways.card({ what, pounds: m.monthly_pence / 100, until: m.period_end?.slice(0, 10), ending: !!m.ending, refused: m.status === 'past_due' }))
    if (done) Object.assign(m, AFTER[done]())
    tabClosed(m)
    if (done) noted('card', { do: done })
    if (pack && !running(m)) pack.status = 'ended'
    ways.back()
    // whoever asked has left the app for that page. When they are back it is opened afresh, and nothing is waiting for an answer
    return new Promise(() => {})
  },
  'add-engineer': (b) => {
    const email = addressOf(b.email)
    const f = ownFirm()
    if (!boss() && !f.free && !running(memberOf(me))) no('Start your own membership first, then add the other engineers.')
    if (!boss()) notTooMany()
    const byHand = boss() && !!b.link
    const had = person(email)
    if (boss() && had?.role === 'employee' && live(had)) {
      access(had, { eproject: true }, f.id)
      return had.agreed_at ? { already: true } : byHand ? linkFor(had) : undefined
    }
    if (had && (had.agreed_at || had.firm_id !== f.id)) no('There is already an account with that address.')
    const p = had ?? asked(email, b, 'engineer', f.id)
    counted(f.id)
    if (boss() && b.certiphase === true) access(p, { certiphase: true }, f.id)
    return byHand ? linkFor(p) : undefined
  },
  engineer: (b) => {
    const f = ownFirm()
    const p = by(t.profiles, b.id)
    if (p?.firm_id !== f.id || p?.role !== 'engineer') return no('That engineer is not in your company.')
    if (p!.id === f.owner_id) no('That is whoever set up the account, who cannot be taken off it.')
    access(p!, { eproject: !!b.on }, f.id)
  },
  'invite-customer': (b) => {
    const email = addressOf(b.email)
    if (!works(me)) no('Only an electrician can do that.')
    if (!boss() && !by(t.firms, me.firm_id)?.free && !running(memberOf(me))) no('Your membership has stopped. Start it again to invite customers.')
    if (!boss()) notTooMany()
    const had = person(email)
    if (had && had.role !== 'customer') no('That address belongs to an electrician’s account, so it cannot be a customer’s as well.')
    if (had?.agreed_at) return { already: true }
    if (!had) asked(email, b, 'customer')
    return {}
  },
}

// ───────────────────────── boards from a photo, and the AI ─────────────────────────

const readOf = (id: ID): Row => t.board_reads.find((r) => r.id === id && r.owner_id === me.id) ?? no('That could not be found.')
/** Whatever is sent, the board that is drawn for the demos is the one that is read: what is on it is known, and nobody has to be asked. */
const BOARD: Record<string, (b: Row) => unknown> = {
  state: () => ({ on: true, may: boardsLeft() !== null, left: boardsLeft() }),
  start: (b) => {
    const r = readOf(b.id)
    return Object.assign(r, r.status === 'sending' ? { status: 'reading', started_at: now() } : {})
  },
  // long enough to be seen at it
  look: (b) => {
    const r = readOf(b.id)
    if (r.status !== 'reading' || Date.now() - Date.parse(r.started_at) < 2500) return r
    Object.assign(r, { status: 'done', found: boardSaid(), cents: ways ? 0 : 31, ended_at: now() })
    if (r.cents) spend(r.cents, 'A board read from a photo', { board_id: r.id })
    return r
  },
  stop: (b) => {
    const r = readOf(b.id)
    // its photos were still on their way, so there is nothing of it to keep
    if (r.status === 'sending') t.board_reads = t.board_reads.filter((x) => x !== r)
    return Object.assign(r, ['sending', 'reading'].includes(r.status) ? { status: 'stopped', ended_at: now() } : {})
  },
}
/** Whether the AI is there for whoever is asking, what they can choose between, what it does for them, and how they stand. */
const aiState = ({ side }: Row): Row => {
  const of: Side = side === 'certiphase' ? 'certiphase' : 'eproject'
  const on = SKILLS.some((s) => s.side === of)
  const a = aiAllowed(me, of)
  const which = of === 'certiphase' ? { side: of } : {}
  if (!a.may) return { on, may: false, ...which }
  const { models, efforts } = choices(a.open)
  const { pays, owner, pence, why, off } = a
  return { on, may: true, ...which, pays, owner, pence, why, said: why ? whyNot(a) : undefined, models: models.map((m) => m.id), efforts: EFFORTS.filter((e) => models.some((m) => efforts[m.id].includes(e))), open: efforts, off, ...(pays ? { week: a.week, limit: a.limit, card: a.card } : {}) }
}

/** What each part of the server can be asked for, by whom. */
const DOES: Record<string, Record<string, (b: Row) => unknown>> = {
  people: PEOPLE,
  billing: BILLING,
  board: BOARD,
  chat: { state: aiState },
}
async function does(fn: string, body: Row): Promise<unknown> {
  await ready()
  if (!live(me)) no('This account has been closed.')
  if (fn === 'people' && !boss()) no('Only the creator can do that.')
  if (fn === 'chat' && body.do !== 'state' && ways) return ways.ai.ask(body)
  const name = `${fn}/${String(body.do)}`
  const what = DOES[fn]?.[String(body.do)] ?? unknown(name)
  try {
    const got = await what?.(body)
    noted(name, body)
    return got === undefined ? { done: true } : structuredClone(got)
  } catch (e) {
    if (!over) noted(name, { ...body, no: e instanceof Error ? e.message : String(e) })
    throw e
  }
}

// ───────────────────────── files, and who is signed in ─────────────────────────

/** Whose each kind of file is, by the number of what it goes with. */
const KEPT: Record<string, (id: ID, writing: boolean) => boolean> = {
  jobs: (id, w) => (w ? worksFor(id) : ours(id)),
  copies: (id, w) => t.copies.some((c) => c.id === id && (w ? worksFor(c.firm_id) : SEES.copies(c))),
  requests: (id, w) => t.requests.some((r) => r.id === id && (w ? r.customer_id === me.id && OPEN.includes(r.status) : SEES.requests(r))),
  handed: (id, w) => t.handed.some((h) => h.id === id && (w ? worksFor(h.from_firm) : SEES.handed(h))),
  papers: (id, w) => t.papers.some((x) => x.id === id && (w ? worksFor(x.firm_id) : SEES.papers(x))),
  shown: (id, w) => t.shown.some((x) => x.id === id && (w ? worksFor(x.from_firm) : SEES.shown(x))),
  boards: (id, w) => t.board_reads.some((r) => r.id === id && r.owner_id === me.id && (!w || r.status === 'sending')),
  feedback: (id) => t.feedback.some((f) => f.id === id && f.user_id === me.id),
}
const fileOk = (path: string, writing: boolean): boolean => {
  const [kind, id, name, ...more] = path.split('/')
  return live(me) && !!name && !more.length && (boss() || !!KEPT[kind]?.(id, writing))
}
const NONE = { data: null, error: { message: 'Object not found' } }
const REFUSED = { data: null, error: { message: 'new row violates row-level security policy' } }
const fileAt = async (path: string): Promise<Blob | undefined> => {
  const f = fileOk(path, false) ? files.get(path) : undefined
  if (typeof f !== 'function') return f
  const kept = files
  const made = await f()
  kept.set(path, made)
  return made
}
/** What is asked of the files, once it is known that there is anybody to ask. */
const asking = <A extends unknown[], T>(fn: (...a: A) => T | Promise<T>) => async (...a: A): Promise<T | typeof NONE> => {
  try {
    await ready()
    return await still(fn(...a))
  } catch (e) {
    return { data: null, error: { message: e instanceof Error ? e.message : String(e) } }
  }
}
const bucket = {
  list: asking((folder: string) => ({ data: [...files.keys()].flatMap((k) => (k.startsWith(`${folder}/`) && fileOk(k, false) ? [{ name: k.slice(folder.length + 1) }] : [])), error: null })),
  upload: asking((path: string, file: Blob) => (fileOk(path, true) ? (files.set(path, file), { data: { path }, error: null }) : REFUSED)),
  // whoever was sent a job clears away what came with it
  remove: asking((paths: string[]) => (paths.forEach((p) => (fileOk(p, true) || (p.startsWith('handed/') && fileOk(p, false))) && files.delete(p)), { data: [], error: null })),
  download: asking(async (path: string) => {
    const data = await fileAt(path)
    return data ? { data, error: null } : NONE
  }),
  copy: asking((from: string, to: string) => {
    const f = fileOk(from, false) ? files.get(from) : undefined
    if (!f) return NONE
    if (!fileOk(to, true)) return REFUSED
    if (files.has(to)) return { data: null, error: { message: 'The resource already exists' } }
    files.set(to, f)
    return { data: { path: to }, error: null }
  }),
  createSignedUrl: asking(async (path: string) => {
    const data = await fileAt(path)
    return data ? { data: { signedUrl: URL.createObjectURL(data) }, error: null } : NONE
  }),
}

const session = async () => ({ data: { session: over ? null : { access_token: 'made-up', user: { id: me.id, email: me.email } } }, error: null })
const notHere = async () => ({ data: { user: null, session: null }, error: new Error('Signing in cannot be tried here.') })
const auth = {
  getSession: session,
  refreshSession: session,
  updateUser: async ({ email, password }: { email?: string; password?: string }) => {
    try {
      await ready()
      // that there is another one, and never what it is
      if (password) noted('password')
      // a link goes to the new address, to show that it is theirs. Nobody can press it here, so it is taken to have been pressed
      if (email) moved(me, addressOf(email))
      if (email) ways?.back()
      return { ...(await session()), error: null }
    } catch (e) {
      return { data: { user: null, session: null }, error: e as Error }
    }
  },
  signOut: async () => (await ways?.leave(), { error: null }),
  signInWithPassword: notHere,
  signUp: notHere,
  resetPasswordForEmail: notHere,
  verifyOtp: notHere,
}

let client: SupabaseClient | undefined
const theClient = () => (client ??= Object.assign(createClient('https://demo.invalid', 'demo', { global: { fetch: answer }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'eproject-demo' } }), { auth, storage: { from: () => bucket } } as object))
const knows = (id: string): boolean => !!t && (Object.values(t) as Row[][]).some((rows) => rows.some((r) => r.id === id))

/** The account system as it stands in these lists, for whoever this is. The next call takes the place of this one. */
export function openServer(tables: Tables, kept: Files, who: ID, x?: Ways): MadeUp {
  t = tables
  files = kept
  me = by(t.profiles, who)!
  ways = x
  over = false
  turn++
  return {
    db: theClient(),
    ask: does,
    knows,
    ...(x && {
      leave: x.leave,
      live: async (fn: string, body: Row, hear: (line: Record<string, unknown>) => void, stop: AbortController) => {
        await ready()
        return fn === 'chat' ? x.ai.live(body, hear, stop) : unknown(fn)
      },
    }),
  }
}
/** Nobody there to answer. For as long as it takes whatever was still going on for somebody to find that out and end, before another is asked instead. */
export function shutServer(): MadeUp {
  over = true
  turn++
  const gone = async () => no('That has been left.')
  return { db: theClient(), ask: gone, live: gone, leave: async () => {}, knows }
}
