// Keeping the jobs on this device and the ones in the account the same. The device always comes
// first: work is saved here as it is done, with or without a signal, and sent on when there is one.

import { DEMO_ID } from '../model/demoid'
import { pictureIds } from '../model/photos'
import { nowIso } from '../model/ops'
import { tookIn } from '../model/settle'
import { takeFromAccount, useStore } from '../model/store'
import type { ID, Project, ProjectMeta, Settings } from '../model/types'
import { lookElsewhere } from '../platform/pictures'
import { storage } from '../platform/storage'
import { check, db } from './api'
import { type Base, decide, type There } from './decide'
import { type Offer, useAccount } from './state'

export const FILES = 'files'
const BASE = 'sync:'
const SENT = 'sync-pictures'

/** Whose job it is, and what it goes by in the account. */
export const addressOf = (m: Pick<ProjectMeta, 'id' | 'from'>, firm: ID) => (m.from ? { firm: m.from.firm, id: m.from.id } : { firm, id: m.id })
const forAccount = (p: Project, id: ID): Project => {
  const { from: _from, ...rest } = p
  return { ...rest, id }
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
async function fetchJob(firm: ID, id: ID): Promise<{ data: Project; rev: number; updated: string } | undefined> {
  const { data, error } = await db.from('jobs').select('data,rev,updated').eq('firm_id', firm).eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return (data as never) ?? undefined
}

async function syncJobs(firm: ID, may: boolean): Promise<void> {
  const kv = await storage()
  await useStore.getState().save()
  const lines = await everything<Line>((a, b) => db.from('jobs').select('firm_id,id,rev,updated,deleted_at').eq('firm_id', firm).order('id').range(a, b))
  const there = new Map(lines.map((x) => [x.id, x]))
  const list = () => useStore.getState().index.filter((m) => !m.sharedBy && m.id !== DEMO_ID)
  const guests = list().filter((m) => m.from)
  for (const m of guests) {
    const { data } = await db.from('jobs').select('firm_id,id,rev,updated,deleted_at').eq('firm_id', m.from!.firm).eq('id', m.from!.id).maybeSingle()
    if (data) there.set(m.id, data as Line)
  }
  const bases = (await kv.keys(BASE)).map((x) => x.slice(BASE.length))
  const ids = new Set([...list().map((m) => m.id), ...there.keys(), ...bases])
  for (const id of ids) {
    const m = list().find((x) => x.id === id)
    const base = await kv.get<Base>(BASE + id)
    const line = there.get(id)
    const other: There | undefined = line && { rev: line.rev, updated: line.updated, deleted: !!line.deleted_at }
    const at = m ? addressOf(m, firm) : { firm, id }
    const note = (rev: number, updated: string) => kv.set(BASE + id, { rev, updated } satisfies Base)
    let step = decide(m, base, other)
    if (step === 'both') {
      // worked on here and on another device at once. Nobody's work is thrown away: this one carries on under a name of its own
      const to = await useStore.getState().moveProject(id, `${m!.name} (second version)`)
      if (!to) continue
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
    } else if (!may) continue
    else if (step === 'delete') {
      const { data } = await db.from('jobs').update({ deleted_at: nowIso() }).eq('firm_id', firm).eq('id', id).eq('rev', base!.rev).select('rev')
      if (data?.length) await kv.del(BASE + id)
    } else if (step === 'add' || step === 'push') {
      const open = useStore.getState()
      const cur = open.own ?? open.project
      const p = cur?.id === id ? cur : await kv.get<Project>(`project:${id}`)
      if (!p) continue
      const row = { meta: useStore.getState().index.find((x) => x.id === id) ?? {}, data: forAccount(p, at.id), updated: p.updated, deleted_at: null }
      const { data, error } =
        step === 'add'
          ? await db.from('jobs').insert({ ...row, firm_id: at.firm, id: at.id }).select('rev')
          : await db.from('jobs').update(row).eq('firm_id', at.firm).eq('id', at.id).eq('rev', other!.rev).select('rev')
      if (error) throw new Error(error.message)
      // nothing taken: somebody else got in first, which is looked at next time round
      if (data?.[0]) await note((data[0] as { rev: number }).rev, p.updated)
    }
  }
  // another firm's job that was looked at, is finished with, and is safely back where it belongs
  for (const m of guests) {
    if (openId() === m.id) continue
    const [now, base] = [list().find((x) => x.id === m.id), await kv.get<Base>(BASE + m.id)]
    if (now && base?.updated === now.updated) {
      await useStore.getState().deleteProject(m.id)
      await kv.del(BASE + m.id)
    }
  }
}

export const blobOf = async (data: string) => (await fetch(data)).blob()

/** Send the pictures the account has not got yet. */
async function syncPictures(firm: ID): Promise<void> {
  const kv = await storage()
  const sent = new Set((await kv.get<string[]>(SENT)) ?? [])
  const before = sent.size
  for (const m of useStore.getState().index) {
    if (m.sharedBy || m.id === DEMO_ID) continue
    for (const id of m.pictures ?? []) {
      const path = `jobs/${addressOf(m, firm).firm}/${id}`
      if (sent.has(path)) continue
      const data = await kv.get<string>(`photo:${id}`).catch(() => undefined)
      // not on this device: it came from the account in the first place
      if (!data) continue
      const { error } = await db.storage.from(FILES).upload(path, await blobOf(data), { upsert: true })
      if (error) throw new Error(error.message)
      sent.add(path)
    }
  }
  if (sent.size !== before) await kv.set(SENT, [...sent])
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
  const m = s.index.find((x) => x.pictures?.includes(id)) ?? (s.project && pictureIds(s.project).includes(id) ? s.index.find((x) => x.id === openId()) : undefined)
  if (!m) return undefined
  const { data } = await db.storage.from(FILES).download(me.role === 'customer' ? `copies/${m.id}/${id}` : `jobs/${addressOf(m, me.firm?.id ?? '').firm}/${id}`)
  return data ? asText(data) : undefined
}

// ───────────────────────── a customer's copies ─────────────────────────

async function syncCopies(): Promise<void> {
  const kv = await storage()
  const { data, error } = await db.from('copies').select('id,name,by_name,shared_at').order('shared_at', { ascending: false })
  if (error) throw new Error(error.message)
  const lines = data as { id: ID; name: string; by_name: string; shared_at: string }[]
  for (const c of lines) {
    const had = await kv.get<{ at: string }>(BASE + c.id)
    if (had?.at === c.shared_at && useStore.getState().index.some((m) => m.id === c.id)) continue
    const { data: one } = await db.from('copies').select('data').eq('id', c.id).maybeSingle()
    const p = (one as { data: Project } | null)?.data
    if (!p) continue
    const blank = { name: c.by_name, phone: '', email: '', website: '', logo: '' }
    await takeFromAccount({ ...p, id: c.id, shared: { ...(p.shared ?? { by: blank }), at: c.shared_at } })
    await kv.set(BASE + c.id, { at: c.shared_at })
  }
  // no longer shared
  for (const m of useStore.getState().index) {
    if (lines.some((c) => c.id === m.id)) continue
    if (openId() === m.id) useStore.getState().toast('That build is no longer shared with you.', 6000)
    await useStore.getState().deleteProject(m.id)
    await kv.del(BASE + m.id)
  }
}

// ───────────────────────── settings ─────────────────────────

/** The same words for the same thing, whatever order its parts are kept in: the account keeps them in an order of its own. */
export const words = (x: unknown): string =>
  JSON.stringify(x, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v))

/** What the settings were when they were last the same as in the account. */
let settled: Settings | undefined

async function syncSettings(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  const kv = await storage()
  const { data } = await db.from('settings').select('data,updated_at').maybeSingle()
  const row = data as { data: Settings; updated_at: string } | null
  const base = await kv.get<{ at: string; text: string }>('sync-settings')
  const mine = useStore.getState().settings
  const text = words(mine)
  const changed = base ? base.text !== text : true
  let next = mine
  if (row && row.updated_at !== base?.at) {
    // theirs as it is, if nothing was changed here; put together with ours if something was
    next = changed ? tookIn(mine, row.data) : { ...row.data, certSeq: Math.max(row.data.certSeq ?? 1, mine.certSeq) }
  }
  const co = me.firm?.company
  // the badge and details go by the firm: whoever set it up keeps them, and everybody else has the same
  if (co && Object.keys(co).length) {
    if (!me.firm!.owner) next = { ...next, company: { ...next.company, ...co } }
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
  settled = now
  const nowText = words(now)
  let at = row?.updated_at ?? ''
  if (!row || words(row.data) !== nowText) {
    at = nowIso()
    const { data: put } = await db.from('settings').upsert({ user_id: me.id, data: now, updated_at: at }).select('updated_at').single()
    at = (put as { updated_at: string } | null)?.updated_at ?? at
  }
  if (me.firm?.owner && me.may && words(me.firm.company) !== words(now.company)) {
    const { error } = await db.from('firms').update({ company: now.company, name: now.company.name.trim() || me.firm.name }).eq('id', me.firm.id)
    if (!error) useAccount.setState((s) => ({ me: s.me && { ...s.me, firm: s.me.firm && { ...s.me.firm, company: now.company, name: now.company.name.trim() || s.me.firm.name } } }))
  }
  await kv.set('sync-settings', { at, text: nowText })
}

// ───────────────────────── when ─────────────────────────

/** How many requests are waiting: to be answered by an electrician, or for a customer to arrange a visit. */
export async function countAsks(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  const q = db.from('requests').select('id', { count: 'exact', head: true })
  const { count } = await (me.role === 'customer' ? q.eq('status', 'visit') : q.eq('firm_id', me.firm!.id).in('status', ['sent', 'visit']))
  useAccount.setState({ asks: count ?? 0 })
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
  if (fresh.length && useStore.getState().project) useStore.getState().toast(fresh.length > 1 ? `You have been sent ${fresh.length} jobs. They are on your Projects page.` : `${fresh[0].by_name || fresh[0].by_firm} has sent you a job: ${fresh[0].name}. It is on your Projects page.`, 8000)
}

/** Fetched when it is wanted: it has the quotes and invoices with it, which most of this does without. */
const lookForPapers = async () => (await import('./papers')).lookForPapers()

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
    try {
      do {
        again = false
        const me = await check()
        if (!me || useAccount.getState().offline || useAccount.getState().phase !== 'in') throw new Error('out of reach')
        if (me.role === 'customer') {
          if (me.may) await syncCopies()
        } else {
          await syncSettings()
          await syncJobs(me.firm!.id, me.may)
          if (me.may) await syncPictures(me.firm!.id)
        }
        await countAsks()
        await lookForOffers()
        await lookForPapers()
      } while (again)
      useAccount.setState({ sync: 'idle', synced: Date.now() })
    } catch (e) {
      if (!(e instanceof Error && e.message === 'out of reach')) console.warn('Not in step with the account yet:', e)
      useAccount.setState({ sync: 'waiting' })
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
  // a few seconds after work stops, so that a run of changes goes as one
  useStore.subscribe((s, was) => {
    // finished with somebody else's: it can go back to them now
    if (was.project?.from && s.project?.id !== was.project.id) return nudge(300)
    if (s.index === was.index && (s.settings === was.settings || s.settings === settled)) return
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
  // one of your own, or one that is open already
  if (firm.id === useAccount.getState().me?.firm?.id) {
    await syncNow()
    return useStore.getState().openProject(id)
  }
  const kv = await storage()
  const got = await fetchJob(firm.id, id)
  if (!got) throw new Error('That job could not be found.')
  // it carries their name and badge, whoever opens it
  const { data: co } = await db.from('firms').select('company').eq('id', firm.id).maybeSingle()
  const company = (co as { company: Partial<Settings['company']> } | null)?.company ?? {}
  const local = `${firm.id.slice(0, 8)}-${id}`
  const have = useStore.getState().index.find((m) => m.id === local)
  // opened before, and something typed in it has not been sent back yet
  if (!have || (await kv.get<Base>(BASE + local))?.updated === have.updated) {
    await takeFromAccount({ ...got.data, id: local, from: { firm: firm.id, id, name: firm.name, company } })
    await kv.set(BASE + local, { rev: got.rev, updated: got.data.updated } satisfies Base)
  }
  await useStore.getState().openProject(local)
}
