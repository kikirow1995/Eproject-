// Keeping the jobs on this device and the ones in the account the same. The device always comes
// first: work is saved here as it is done, with or without a signal, and sent on when there is one.

import { DEMO_ID } from '../model/demoid'
import { pictureIds } from '../model/photos'
import { nowIso } from '../model/ops'
import { bothChanged, threeWays, tookIn, words } from '../model/settle'
import { takeFromAccount, useStore } from '../model/store'
import type { ID, Project, ProjectMeta, Settings } from '../model/types'
import { LENT, lookElsewhere } from '../platform/pictures'
import { storage } from '../platform/storage'
import { check, db } from './api'
import { type Base, clean, decide, noSignal, onlyAnswered, type There } from './decide'
import { type Offer, useAccount } from './state'

export const FILES = 'files'
const BASE = 'sync:'
const SENT = 'sync-pictures'

/** Whose job it is, and what it goes by in the account. */
export const addressOf = (m: Pick<ProjectMeta, 'id' | 'from'>, firm: ID) => (m.from ? { firm: m.from.firm, id: m.from.id } : { firm, id: m.id })
const forAccount = (p: Project, id: ID): Project => {
  const { from: _from, ...rest } = p
  return clean({ ...rest, id })
}

interface Line {
  firm_id: ID
  id: ID
  rev: number
  updated: string
  deleted_at: string | null
}

/** Every line of a list, however long: the account gives a thousand at a time. */
export async function everything<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let at = 0; ; at += 1000) {
    const { data, error } = await page(at, at + 999)
    if (error) throw new Error(error.message)
    const rows = data as T[]
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}

const openId = () => (useStore.getState().own ?? useStore.getState().project)?.id

/** One job, from the account. */
async function fetchJob(firm: ID, id: ID): Promise<{ data: Project; rev: number; updated: string; deleted: boolean } | undefined> {
  const { data, error } = await db.from('jobs').select('data,rev,updated,deleted_at').eq('firm_id', firm).eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  const got = data as { data: Project; rev: number; updated: string; deleted_at: string | null } | null
  return got ? { data: got.data, rev: got.rev, updated: got.updated, deleted: !!got.deleted_at } : undefined
}

/** Another company's job is open in some window for as long as that window has hold of this. */
const heldAs = (id: ID) => `eproject-open:${id}`
const locks = () => (typeof navigator === 'undefined' ? undefined : navigator.locks)
/** Take hold of a job, and give back how to let go of it. */
function hold(id: ID): () => void {
  let letGo = (): void => {}
  const until = new Promise<void>((done) => (letGo = done))
  void locks()?.request(heldAs(id), { mode: 'shared' }, () => until).catch(() => {})
  return letGo
}

/** What the account has of a customer's answers to the quotes on this job. */
async function answersTo(at: { firm: ID; id: ID }): Promise<string[]> {
  const { data, error } = await db.from('papers').select('answered_at').eq('firm_id', at.firm).eq('job_id', at.id).eq('kind', 'quote')
  if (error) throw new Error(error.message)
  return (data as { answered_at: string | null }[]).map((x) => x.answered_at ?? '')
}

/** Bring the jobs here and in the account together, and give back the names of any that would not go. */
async function syncJobs(firm: ID, may: boolean): Promise<string[]> {
  const kv = await storage()
  await useStore.getState().save()
  const lines = await everything<Line>((a, b) => db.from('jobs').select('firm_id,id,rev,updated,deleted_at').eq('firm_id', firm).order('id').range(a, b))
  const there = new Map(lines.map((x) => [x.id, x]))
  const list = () => useStore.getState().index.filter((m) => !m.sharedBy && m.id !== DEMO_ID)
  for (const m of list()) {
    if (!m.from) continue
    const { data, error } = await db.from('jobs').select('firm_id,id,rev,updated,deleted_at').eq('firm_id', m.from.firm).eq('id', m.from.id).maybeSingle()
    if (error) throw new Error(error.message)
    if (data) there.set(m.id, data as Line)
  }
  const bases = (await kv.keys(BASE)).map((x) => x.slice(BASE.length))
  const one = async (id: ID): Promise<void> => {
    const m = list().find((x) => x.id === id)
    const base = await kv.get<Base>(BASE + id)
    const line = there.get(id)
    const other: There | undefined = line && { rev: line.rev, updated: line.updated, deleted: !!line.deleted_at }
    const at = m ? addressOf(m, firm) : { firm, id }
    const note = (rev: number, updated: string) => kv.set(BASE + id, { rev, updated } satisfies Base)
    let step = decide(m, base, other)
    // all that has happened to it there is that a customer's answer was put on it, which is put on this one as well
    if (step === 'both' && base && onlyAnswered(base, other!, await answersTo(at))) step = 'push'
    if (step === 'both') {
      // worked on here and on another device at once. Nobody's work is thrown away: this one carries on under a name of its own
      const to = await useStore.getState().moveProject(id, `${m!.name} (second version)`)
      if (!to) return
      await kv.del(BASE + id)
      // the one that has just been given a name of its own goes up next time round
      again = true
      useStore.getState().toast(`${m!.name} was changed on another device as well. Both are kept: the one from here now has “(second version)” after its name.`, 9000)
      step = m!.from ? 'forget' : 'pull'
    }
    if (step === 'note') await note(other!.rev, other!.updated)
    else if (step === 'forget') await kv.del(BASE + id)
    else if (step === 'drop') {
      if (openId() === id) useStore.getState().toast(`${m!.name} was deleted on another device.`, 6000)
      await useStore.getState().deleteProject(id)
      await kv.del(BASE + id)
    } else if (step === 'pull') {
      const got = await fetchJob(at.firm, at.id)
      if (got && (await takeFromAccount({ ...got.data, id, ...(m?.from ? { from: (await kv.get<Project>(`project:${id}`))?.from ?? m.from } : {}) }))) await note(got.rev, got.data.updated ?? got.updated)
    } else if (!may) return
    else if (step === 'delete') {
      const { data, error } = await db.from('jobs').update({ deleted_at: nowIso() }).eq('firm_id', firm).eq('id', id).eq('rev', base!.rev).select('rev')
      if (error) throw new Error(error.message)
      if (data?.length) await kv.del(BASE + id)
    } else if (step === 'add' || step === 'push') {
      const open = useStore.getState()
      const cur = open.own ?? open.project
      const p = cur?.id === id ? cur : await kv.get<Project>(`project:${id}`)
      if (!p) return
      const row = { meta: clean(useStore.getState().index.find((x) => x.id === id) ?? {}), data: forAccount(p, at.id), updated: p.updated, deleted_at: null }
      const { data, error } =
        step === 'add'
          ? await db.from('jobs').insert({ ...row, firm_id: at.firm, id: at.id }).select('rev')
          : await db.from('jobs').update(row).eq('firm_id', at.firm).eq('id', at.id).eq('rev', other!.rev).select('rev')
      if (error) throw new Error(error.message)
      // nothing taken: somebody else got in first, which is looked at next time round
      if (data?.[0]) await note((data[0] as { rev: number }).rev, p.updated)
    }
  }
  const stuck: string[] = []
  for (const id of new Set([...list().map((m) => m.id), ...there.keys(), ...bases])) {
    try {
      await one(id)
    } catch (e) {
      if (noSignal(e)) throw e
      // one that the account will not take is no reason to keep the others waiting
      const name = list().find((m) => m.id === id)?.name ?? 'A job'
      console.warn(`${name} is not in step with the account:`, e)
      stuck.push(name)
    }
  }
  return stuck
}

/** Another company's jobs that were looked at, are finished with, and are safely back where they belong, photos and all. */
async function clearGuests(): Promise<void> {
  const kv = await storage()
  const sent = new Set((await kv.get<string[]>(SENT)) ?? [])
  for (const m of useStore.getState().index) {
    if (!m.from || openId() === m.id) continue
    const clear = async () => {
      const now = useStore.getState().index.find((x) => x.id === m.id)
      if (!now || openId() === m.id || (await kv.get<Base>(BASE + m.id))?.updated !== now.updated) return
      for (const id of now.pictures ?? []) if (!sent.has(`jobs/${m.from!.firm}/${id}`) && (await kv.get(`photo:${id}`).catch(() => undefined))) return
      await useStore.getState().deleteProject(m.id)
      await kv.del(BASE + m.id)
    }
    // not out from under another window that has it open
    const lock = locks()
    if (lock) await lock.request(heldAs(m.id), { ifAvailable: true }, (got) => (got ? clear() : undefined))
    else await clear()
  }
}

/** A picture or a PDF as it is kept, as a file. */
export async function blobOf(data: string): Promise<Blob> {
  const at = data.indexOf(',')
  const type = /^data:([^;,]+);base64$/.exec(data.slice(0, at))?.[1]
  if (!type) return (await fetch(data)).blob()
  return new Blob([Uint8Array.from(atob(data.slice(at + 1)), (c) => c.charCodeAt(0))], { type })
}

/** Ones that would not go the last time: they are left until after the others. */
const hard = new Set<string>()

/** Send the pictures the account has not got yet, and give back the names of the jobs with any that would not go. */
async function syncPictures(firm: ID): Promise<string[]> {
  const kv = await storage()
  const sent = new Set((await kv.get<string[]>(SENT)) ?? [])
  const stuck = new Set<string>()
  const waiting = useStore
    .getState()
    .index.filter((m) => !m.sharedBy && m.id !== DEMO_ID)
    .flatMap((m) => (m.pictures ?? []).map((id) => ({ id, path: `jobs/${addressOf(m, firm).firm}/${id}`, name: m.name })))
    .filter((x) => !sent.has(x.path))
    .sort((a, b) => Number(hard.has(a.path)) - Number(hard.has(b.path)))
  for (const { id, path, name } of waiting) {
    if (sent.has(path)) continue
    const data = await kv.get<string>(`photo:${id}`).catch(() => undefined)
    // not on this device: it came from the account in the first place
    if (!data) continue
    let file: Blob
    try {
      file = await blobOf(data)
    } catch (e) {
      console.warn('A photo here is damaged, and cannot be sent:', e)
      continue
    }
    const { error } = await db.storage.from(FILES).upload(path, file, { upsert: true })
    if (!error) {
      hard.delete(path)
      sent.add(path)
      await kv.set(SENT, [...sent])
      continue
    }
    hard.add(path)
    if (noSignal(error)) throw new Error(error.message)
    console.warn(`A photo on ${name} would not go:`, error.message)
    stuck.add(name)
  }
  return [...stuck]
}

/** Asked for on this visit, and not there to be had. */
const missing = new Set<ID>()

/** A copy was made of another company's job. Its photos are with that company, and one of each is put with ours. */
async function syncLent(firm: ID): Promise<void> {
  const kv = await storage()
  const lent = await kv.get<Record<ID, ID>>(LENT)
  if (!lent) return
  const left = { ...lent }
  for (const [id, from] of Object.entries(lent)) {
    if (missing.has(id)) continue
    const { error } = await db.storage.from(FILES).copy(`jobs/${from}/${id}`, `jobs/${firm}/${id}`)
    if (error && noSignal(error)) throw new Error(error.message)
    // not sent up yet by whoever took it: it is looked for again another day
    if (error && !/exist/i.test(error.message)) missing.add(id)
    else delete left[id]
  }
  if (Object.keys(left).length) await kv.set(LENT, left)
  else await kv.del(LENT)
}

export const asText = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })

/** A picture that is not on this device: found by the build it is in. */
async function pictureFrom(id: string): Promise<string | undefined> {
  const me = useAccount.getState().me
  if (!me) return undefined
  const s = useStore.getState()
  // one just added is on the open build, and not in the list yet
  const on = s.index.filter((x) => x.pictures?.includes(id) || (x.id === openId() && s.project && pictureIds(s.project).includes(id)))
  const from = (await (await storage()).get<Record<ID, ID>>(LENT))?.[id]
  // the same photo may be on several: a copy of a job, and the one that it was made from
  for (const path of new Set([...on.map((m) => (me.role === 'customer' ? `copies/${m.id}/${id}` : `jobs/${addressOf(m, me.firm?.id ?? '').firm}/${id}`)), ...(from ? [`jobs/${from}/${id}`] : [])])) {
    const { data } = await db.storage.from(FILES).download(path)
    if (data) return asText(data)
  }
  return undefined
}

// ───────────────────────── a customer's copies ─────────────────────────

async function syncCopies(): Promise<void> {
  const kv = await storage()
  const { data, error } = await db.from('copies').select('id,name,by_name,shared_at').order('shared_at', { ascending: false })
  if (error) throw new Error(error.message)
  const lines = data as { id: ID; name: string; by_name: string; shared_at: string }[]
  let failed: Error | undefined
  for (const c of lines) {
    const had = await kv.get<{ at: string }>(BASE + c.id)
    if (had?.at === c.shared_at && useStore.getState().index.some((m) => m.id === c.id)) continue
    const { data: one, error: no } = await db.from('copies').select('data').eq('id', c.id).maybeSingle()
    if (no) failed = new Error(no.message)
    const p = (one as { data: Project } | null)?.data
    if (!p) continue
    const blank = { name: c.by_name, phone: '', email: '', website: '', logo: '' }
    try {
      await takeFromAccount({ ...p, id: c.id, shared: { ...(p.shared ?? { by: blank }), at: c.shared_at } })
      await kv.set(BASE + c.id, { at: c.shared_at })
    } catch (e) {
      // the others are still to come
      failed = e instanceof Error ? e : new Error(String(e))
    }
  }
  // no longer shared
  for (const m of useStore.getState().index) {
    if (!m.sharedBy || lines.some((c) => c.id === m.id)) continue
    if (openId() === m.id) useStore.getState().toast('That build is no longer shared with you.', 6000)
    await useStore.getState().deleteProject(m.id)
    await kv.del(BASE + m.id)
  }
  if (failed) throw failed
}

// ───────────────────────── settings ─────────────────────────

/** What the settings were when they were last the same as in the account. */
let inStep: Settings | undefined

interface Kept {
  at: string
  text: string
  /** The company's details as the account had them then. The creator may put them right from the People page. */
  company?: string
}

async function syncSettings(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  const kv = await storage()
  const { data, error } = await db.from('settings').select('data,updated_at').eq('user_id', me.id).maybeSingle()
  // not to be had just now is not the same as not there: what is in the account would be written over
  if (error) throw new Error(error.message)
  const row = data as { data: Settings; updated_at: string } | null
  const base = await kv.get<Kept>('sync-settings')
  const mine = useStore.getState().settings
  const text = words(mine)
  let next = mine
  if (row && row.updated_at !== base?.at) {
    // theirs as it is, if nothing was changed here; put together with ours if something was
    if (!base) next = tookIn(mine, row.data)
    else if (base.text === text) next = { ...row.data, certSeq: Math.max(row.data.certSeq ?? 1, mine.certSeq) }
    else next = bothChanged(JSON.parse(base.text) as Settings, mine, row.data)
  }
  const co = me.firm?.company
  // the badge and details go by the firm: whoever set it up keeps them, and everybody else has the same
  if (co && Object.keys(co).length) {
    const was = base?.company ? (JSON.parse(base.company) as Settings['company']) : undefined
    if (!me.firm!.owner) next = { ...next, company: { ...next.company, ...co } }
    // theirs to change, and the creator's to put right: whichever of them has since
    else if (was) next = { ...next, company: threeWays(was, next.company, { ...was, ...co }) }
    else if (!next.company.name && !next.company.logo) next = { ...next, company: { ...next.company, ...co } }
  }
  // a phone new to the app has not been shown round, but whoever is holding it has
  if (row?.data.welcomed && !next.welcomed) next = { ...next, welcomed: true }
  if (words(next) !== text)
    useStore.getState().setSettings((s) => {
      for (const k of Object.keys(s)) if (!(k in next)) delete (s as unknown as Record<string, unknown>)[k]
      Object.assign(s, next)
    })
  const now = useStore.getState().settings
  inStep = now
  const nowText = words(now)
  let at = row?.updated_at ?? ''
  if (!row || words(row.data) !== nowText) {
    const put = { data: clean(now), updated_at: nowIso() }
    const sent = await (row ? db.from('settings').update(put).eq('user_id', me.id).eq('updated_at', row.updated_at).select('updated_at') : db.from('settings').insert({ ...put, user_id: me.id }).select('updated_at'))
    if (sent.error && sent.error.code !== '23505') throw new Error(sent.error.message)
    const got = (sent.data as { updated_at: string }[] | null)?.[0]
    // another device got in first: what it said is put together with this next time round
    if (!got) return void (again = true)
    at = got.updated_at
  }
  const company = words(now.company)
  const kept: Kept = { at, text: nowText, ...(words(co) === company ? { company } : base?.company ? { company: base.company } : {}) }
  await kv.set('sync-settings', kept)
  if (me.firm?.owner && me.may && words(co) !== company) {
    const name = now.company.name.trim() || me.firm.name
    const { data: done, error: no } = await db.from('firms').update({ company: clean(now.company), name }).eq('id', me.firm.id).select('id')
    if (no) throw new Error(no.message)
    if (!done?.length) return
    useAccount.setState((s) => ({ me: s.me && { ...s.me, firm: s.me.firm && { ...s.me.firm, company: now.company, name } } }))
    await kv.set('sync-settings', { ...kept, company })
  }
}

// ───────────────────────── when ─────────────────────────

/** How many requests are waiting: to be answered by an electrician, or for a customer to arrange a visit. */
export async function countAsks(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  const q = db.from('requests').select('id', { count: 'exact', head: true })
  const { count, error } = await (me.role === 'customer' ? q.eq('status', 'visit') : q.eq('firm_id', me.firm!.id).in('status', ['sent', 'visit']))
  if (!error) useAccount.setState({ asks: count ?? 0 })
}

/** Jobs sent by engineers in other companies. Never in the way of the rest: it is looked at again next time round. */
export async function lookForOffers(): Promise<void> {
  const me = useAccount.getState().me
  if (!me || me.role === 'customer') return
  const { data, error } = await db.from('handed').select('id,name,by_name,by_firm,by_email,sent_at').eq('to_email', me.email).eq('status', 'waiting').eq('ready', true).order('sent_at', { ascending: false })
  if (error) return console.warn('Jobs sent here could not be looked for:', error.message)
  const offers = data as Offer[]
  const known = useAccount.getState().offers
  const fresh = offers.filter((x) => !known?.some((y) => y.id === x.id))
  useAccount.setState({ offers })
  // on the projects page it is there to be seen
  if (fresh.length && useStore.getState().project) useStore.getState().toast(fresh.length > 1 ? `You have been sent ${fresh.length} jobs. They are on your Jobs page.` : `${fresh[0].by_name || fresh[0].by_firm} has sent you a job: ${fresh[0].name}. It is on your Jobs page.`, 8000)
}

/** Fetched when it is wanted: it has the quotes and invoices with it, which most of this does without. */
const lookForPapers = async () => (await import('./papers')).lookForPapers()
const lookForFeedback = async () => (await import('./feedback')).lookForFeedback()

let running: Promise<void> | undefined
let again = false
/** Something was changed while it was at it, which may or may not have gone up. */
let moved = false
let nudge = (_ms: number): void => {}

/** Bring this device and the account together now. Never two at once: asked again meanwhile, it goes round once more. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    useAccount.setState({ sync: 'busy' })
    /** What would not go, though there is a signal, and whether there turned out to be none. */
    let stuck: string[] = []
    let lost = false
    // each on its own: one that cannot be done keeps none of the others waiting
    const part = async (what: string, fn: () => Promise<string[] | void>) => {
      try {
        stuck.push(...((await fn()) ?? []))
      } catch (e) {
        console.warn(`Not in step with the account yet (${what}):`, e)
        if (noSignal(e)) lost = true
        else stuck.push(what)
      }
    }
    try {
      let go = 0
      do {
        again = false
        stuck = []
        lost = false
        const me = await check()
        if (!me || useAccount.getState().offline || useAccount.getState().phase !== 'in') throw new Error('out of reach')
        if (me.role === 'customer') {
          if (me.may) await part('your builds', syncCopies)
        } else {
          const firm = me.firm!.id
          await part('your settings', syncSettings)
          await part('your jobs', () => syncJobs(firm, me.may))
          if (me.may) {
            await part('photos', () => syncLent(firm))
            await part('photos', () => syncPictures(firm))
            await part('your jobs', clearGuests)
          }
        }
        await part('requests', countAsks)
        await part('jobs sent to you', lookForOffers)
        await part('quotes and invoices', lookForPapers)
        await part('feedback', lookForFeedback)
        // sooner or later it has to stop and say how it got on: there is another go in a minute
      } while (again && ++go < 5)
      useAccount.setState({ sync: lost || stuck.length ? 'waiting' : 'idle', stuck: stuck.length ? [...new Set(stuck)] : undefined, ...(lost ? {} : { synced: Date.now() }) })
    } catch (e) {
      if (!(e instanceof Error && e.message === 'out of reach')) console.warn('Not in step with the account yet:', e)
      useAccount.setState({ sync: 'waiting', stuck: undefined })
    } finally {
      running = undefined
      if (moved) nudge(3000)
      moved = false
    }
  })()
  return running
}

let started = false
export function startSync(): void {
  if (started) return
  started = true
  lookElsewhere(pictureFrom)
  let soon: ReturnType<typeof setTimeout> | undefined
  nudge = (ms: number): void => {
    clearTimeout(soon)
    soon = setTimeout(() => void syncNow(), ms)
  }
  // another company's job is held on to while it is open, so that no other window clears it away
  let held: ID | undefined
  let letGo: (() => void) | undefined
  const holdOpen = () => {
    const s = useStore.getState()
    const p = s.own ?? s.project
    const id = p?.from && p.id
    if (id === held) return
    letGo?.()
    held = id
    letGo = id ? hold(id) : undefined
  }
  holdOpen()
  // a few seconds after work stops, so that a run of changes goes as one
  useStore.subscribe((s, was) => {
    if (s.project !== was.project || s.own !== was.own) holdOpen()
    // finished with somebody else's: it can go back to them now
    if (was.project?.from && s.project?.id !== was.project.id) return nudge(300)
    if (s.index === was.index && (s.settings === was.settings || s.settings === inStep)) return
    if (running) moved = true
    else nudge(3000)
  })
  window.addEventListener('online', () => nudge(200))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && nudge(200))
  setInterval(() => document.visibilityState === 'visible' && void syncNow(), 60000)
  void syncNow()
}

/** The jobs here that the account has not got as they stand. */
export async function unsentIds(): Promise<ID[]> {
  const kv = await storage()
  const out: ID[] = []
  for (const m of useStore.getState().index) if (!m.sharedBy && m.id !== DEMO_ID && (await kv.get<Base>(BASE + m.id))?.updated !== m.updated) out.push(m.id)
  return out
}

/** Another firm's job, opened by the creator: it is saved back to that firm. */
export async function openTheirs(firm: { id: ID; name: string }, id: ID): Promise<void> {
  const gone = () => new Error('That job could not be found. It may have been deleted.')
  // one of your own, or one that is open already
  if (firm.id === useAccount.getState().me?.firm?.id) {
    await syncNow()
    if (!useStore.getState().index.some((m) => m.id === id)) throw gone()
    await useStore.getState().openProject(id)
    if (openId() !== id) throw new Error('That job could not be opened.')
    return
  }
  const kv = await storage()
  const got = await fetchJob(firm.id, id)
  if (!got || got.deleted) throw gone()
  // it carries their name and badge, whoever opens it
  const { data: co } = await db.from('firms').select('company').eq('id', firm.id).maybeSingle()
  const company = (co as { company: Partial<Settings['company']> } | null)?.company ?? {}
  const local = `${firm.id.slice(0, 8)}-${id}`
  // nor is it cleared away before it has been opened
  const letGo = hold(local)
  try {
    const have = useStore.getState().index.find((m) => m.id === local)
    // opened before, and something typed in it has not been sent back yet
    if (!have || (await kv.get<Base>(BASE + local))?.updated === have.updated) {
      await takeFromAccount({ ...got.data, id: local, from: { firm: firm.id, id, name: firm.name, company } })
      await kv.set(BASE + local, { rev: got.rev, updated: got.data.updated } satisfies Base)
    }
    await useStore.getState().openProject(local)
    if (openId() !== local) throw new Error('That job could not be opened.')
  } finally {
    letGo()
  }
}
