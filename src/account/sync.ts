// Keeping the jobs on this device and the ones in the account the same. The device always comes
// first: work is saved here as it is done, with or without a signal, and sent on when there is one.

import { DEMO_ID, isExample } from '../model/demoid'
import { nowIso, uid, workOf } from '../model/basics'
import { pictureIds, placeOfNote, withJob } from '../model/job'
import { bothChanged, threeWays, tookIn, words } from '../model/settle'
import { isAside, nextVersion, takeFromAccount, useStore } from '../model/store'
import type { ID, Project, ProjectMeta, Settings } from '../model/types'
import { kept } from '../platform/kept'
import { writer } from '../platform/me'
import { LENT, lookElsewhere } from '../platform/pictures'
import { storage } from '../platform/storage'
import { check, db } from './api'
import { type Request, toAnswer } from './asks'
import { type Base, clean, decide, type Here, landed, noSignal, onlyAnswered, standsAt, type There } from './decide'
import { type Offer, onTeam, type Standing, useAccount } from './state'

export const FILES = 'files'
const BASE = 'sync:'
const SENT = 'sync-pictures'

/** Whose job it is, and what it goes by in the account. */
const homeOf = (m: Pick<ProjectMeta, 'id' | 'from'>, firm: ID) => (m.from ? { firm: m.from.firm, id: m.from.id } : { firm, id: m.id })
/** The same, to send something of it to somebody. Nothing goes to anybody from one of the app's own examples: it is all made up, and it is not in the account. */
export const addressOf = (m: Pick<ProjectMeta, 'id' | 'from' | 'example'>, firm: ID) => {
  if (m.example) throw new Error('This is an example, so nothing on it goes to anybody. To send something, start a build of your own.')
  return homeOf(m, firm)
}
const forAccount = (p: Project, id: ID): Project => {
  const { from: _from, ...rest } = p
  // the creator has a list of everybody's notes, made without opening the jobs: each says where it is
  const notebook = p.notebook?.map((n) => ({ ...n, place: placeOfNote(p, n) || undefined }))
  return clean({ ...rest, ...(notebook ? { notebook } : {}), id })
}

interface Line {
  firm_id: ID
  id: ID
  rev: number
  updated: string
  /** When somebody last did something to it, where that is not what it was last changed by. */
  work?: string | null
  deleted_at: string | null
}
const LINE = 'firm_id,id,rev,updated,deleted_at,work:meta->>work'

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
async function fetchJob(firm: ID, id: ID): Promise<{ data: Project; look?: number; rev: number; updated: string; deleted: boolean } | undefined> {
  const { data, error } = await db.from('jobs').select('data,meta,rev,updated,deleted_at').eq('firm_id', firm).eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  const got = data as { data: Project; meta: Partial<ProjectMeta> | null; rev: number; updated: string; deleted_at: string | null } | null
  return got ? { data: got.data, look: got.meta?.look, rev: got.rev, updated: got.updated, deleted: !!got.deleted_at } : undefined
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

/** How big each job was when it was last sent, in letters. */
const sizes = new Map<ID, number>()
const BIG = 150_000
/** Until when the app is only just being put aside, which is when its last changes are saved. */
let leaving = 0
/**
 * How long after the last change the work is sent. All of a job goes each time, and somebody drawing stops for a few
 * seconds all day long: a big one waits for a longer pause, so that it does not use up what they have on their phone.
 * It still goes with the round that is made every minute, and at once when the app is put aside.
 */
const pause = (): number => {
  if (Date.now() < leaving) return 0
  const { own, project } = useStore.getState()
  const p = own ?? project
  return p && (sizes.get(p.id) ?? 0) > BIG ? 12_000 : 3000
}

/** How a job here and the one in the account stood when they were last the same, `there` being what the account has of it now. */
async function lastSame(id: ID, there: There | undefined): Promise<Base | undefined> {
  const kv = await storage()
  const had = await kv.get<Base>(BASE + id)
  const base = landed(had, there)
  if (base && base !== had) await kv.set(BASE + id, base)
  return base
}
/** Written down before a job goes: where nothing is heard back, what is there can then be told from another device's work. No room for that is no reason to keep the work here. */
async function onItsWay(id: ID, updated: string): Promise<void> {
  const kv = await storage()
  const base = await kv.get<Base>(BASE + id)
  await kv.set(BASE + id, { ...base, rev: base?.rev ?? 0, updated: base?.updated ?? '', sent: [...(base?.sent ?? []).filter((x) => x !== updated), updated].slice(-60) } satisfies Base).catch(() => {})
}

/** Put a job in the account as it stands here, over the version that was there when it was last looked at: `rev`, or none for a new one. False: that is not the version there now. */
async function send(m: ProjectMeta, firm: ID, rev: number | undefined): Promise<boolean> {
  const [kv] = await Promise.all([storage(), withJob()])
  const open = useStore.getState()
  const cur = open.own ?? open.project
  const p = cur?.id === m.id ? cur : await kv.get<Project>(`project:${m.id}`)
  if (p) await onItsWay(m.id, p.updated)
  if (!p) return true
  const at = homeOf(m, firm)
  const row = { meta: clean(useStore.getState().index.find((x) => x.id === m.id) ?? {}), data: forAccount(p, at.id), updated: p.updated, deleted_at: null }
  const { data, error } =
    rev === undefined
      ? await db.from('jobs').insert({ ...row, firm_id: at.firm, id: at.id }).select('rev')
      : await db.from('jobs').update(row).eq('firm_id', at.firm).eq('id', at.id).eq('rev', rev).select('rev')
  if (error) throw new Error(error.message)
  if (!data?.[0]) return false
  sizes.set(m.id, JSON.stringify(row.data).length)
  await kv.set(BASE + m.id, standsAt((data[0] as { rev: number }).rev, { updated: p.updated, work: workOf(p) }))
  return true
}

/**
 * The jobs here that belong in the account. An example that somebody has kept a copy of is made up, and stays on this device. If
 * one is up there all the same, `there` says so: it goes on being kept in step, as leaving it out would read as its having been
 * deleted here.
 */
const mine = (there: (id: ID) => boolean) => useStore.getState().index.filter((m) => !m.sharedBy && m.id !== DEMO_ID && (!m.example || there(m.id)))

/**
 * Only the jobs that have been changed here since they were last sent. That is nearly always all there is to do when somebody
 * stops for a moment. False: something is not as it was left (one is new, or has been deleted, or was changed on another
 * device), and everything has to be looked at.
 */
async function sendChanged(firm: ID): Promise<boolean> {
  const kv = await storage()
  await useStore.getState().save()
  const bases = await kv.all<Base>(BASE)
  const list = mine((id) => bases.has(BASE + id))
  if (bases.size !== list.length || !list.every((m) => bases.has(BASE + m.id))) return false
  for (const m of list) {
    const base = bases.get(BASE + m.id)!
    if (base.updated !== m.updated && !(base.rev && (await send(m, firm, base.rev)))) return false
  }
  return !(await syncPictures(firm)).length
}

/** Bring the jobs here and in the account together, and give back the names of any that would not go. */
async function syncJobs(firm: ID, may: boolean): Promise<string[]> {
  const kv = await storage()
  await useStore.getState().save()
  const lines = await everything<Line>((a, b) => db.from('jobs').select(LINE).eq('firm_id', firm).order('id').range(a, b))
  const there = new Map(lines.map((x) => [x.id, x]))
  const list = () => mine((id) => there.has(id))
  let of: readonly ProjectMeta[] | undefined
  let by = new Map<ID, ProjectMeta>()
  /** One of them as it is now. They are put in order once for each time that something has changed, and not once for each of them. */
  const here = (id: ID): ProjectMeta | undefined => {
    const { index } = useStore.getState()
    if (index !== of) [of, by] = [index, new Map(list().map((m) => [m.id, m]))]
    return by.get(id)
  }
  for (const m of list()) {
    if (!m.from) continue
    const { data, error } = await db.from('jobs').select(LINE).eq('firm_id', m.from.firm).eq('id', m.from.id).maybeSingle()
    if (error) throw new Error(error.message)
    if (data) there.set(m.id, data as Line)
  }
  const bases = await kv.all<Base>(BASE)
  /** The same here, there, and when it was last looked at: that is nearly all of them, nearly every time. */
  const settled = (id: ID): boolean => {
    const base = bases.get(BASE + id)
    const line = there.get(id)
    return !!base && !!line && !line.deleted_at && line.rev === base.rev && here(id)?.updated === base.updated
  }
  const one = async (id: ID): Promise<void> => {
    const m = here(id)
    const line = there.get(id)
    const other: There | undefined = line && { rev: line.rev, updated: line.updated, ...(line.work ? { work: line.work } : {}), deleted: !!line.deleted_at }
    const base = await lastSame(id, other)
    const at = m ? homeOf(m, firm) : { firm, id }
    const note = (rev: number, x: Here) => kv.set(BASE + id, standsAt(rev, x))
    let step = decide(m, base, other)
    // all that has happened to it there is that a customer's answer was put on it, which is put on this one as well
    if (step === 'both' && base && !other!.work && onlyAnswered(base, other!, await answersTo(at))) step = 'push'
    if (step === 'both') {
      // worked on here and on another device at once. Nobody's work is thrown away: this one carries on under a name of its own
      const name = nextVersion(m!.name)
      const to = await useStore.getState().moveProject(id, name)
      if (!to) return
      await kv.del(BASE + id)
      // the one that has just been given a name of its own goes up next time round
      again = true
      useStore.getState().toast(`${m!.name} was changed on another device as well. Both are kept: the one from here is now called ${name}.`, 9000)
      step = m!.from ? 'forget' : 'pull'
    }
    if (step === 'note') await note(other!.rev, other!)
    else if (step === 'forget') await kv.del(BASE + id)
    else if (step === 'drop') {
      if (openId() === id) useStore.getState().toast(`${m!.name} was deleted on another device.`, 6000)
      await useStore.getState().deleteProject(id)
      await kv.del(BASE + id)
    } else if (step === 'pull') {
      const got = await fetchJob(at.firm, at.id)
      if (got && (await takeFromAccount({ ...got.data, id, ...(m?.from ? { from: (await kv.get<Project>(`project:${id}`))?.from ?? m.from } : {}) }, got.look))) await note(got.rev, { updated: got.data.updated ?? got.updated, work: workOf(got.data) })
    } else if (!may) return
    else if (step === 'delete') {
      const { data, error } = await db.from('jobs').update({ deleted_at: nowIso() }).eq('firm_id', firm).eq('id', id).eq('rev', other!.rev).select('rev')
      if (error) throw new Error(error.message)
      if (data?.length) await kv.del(BASE + id)
    }
    // where nothing is taken somebody else got in first, which is looked at next time round
    else if (step === 'add' || step === 'push') await send(m!, firm, step === 'add' ? undefined : other!.rev)
  }
  const stuck: string[] = []
  // the ones worked on last come first: on a new phone those are what somebody is waiting for
  const when = new Map(lines.map((x) => [x.id, x.updated ?? '']))
  for (const m of list()) if (m.updated > (when.get(m.id) ?? '')) when.set(m.id, m.updated)
  const all = [...new Set([...when.keys(), ...there.keys(), ...[...bases.keys()].map((x) => x.slice(BASE.length))])]
  for (const id of all.sort((a, b) => (when.get(b) ?? '').localeCompare(when.get(a) ?? ''))) {
    if (settled(id)) continue
    try {
      await one(id)
    } catch (e) {
      if (noSignal(e)) throw e
      // one that the account will not take is no reason to keep the others waiting
      const name = here(id)?.name ?? 'A build'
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
    .index.filter((m) => !m.sharedBy && !isExample(m))
    .flatMap((m) => (m.pictures ?? []).map((id) => ({ id, path: `jobs/${homeOf(m, firm).firm}/${id}`, name: m.name })))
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

/** The pictures of the jobs that customers have shown, scene by scene, each with the request that it came with (see told.ts). */
const asked = new Map<ID, ID>()
export const withRequest = (request: ID, pictures: readonly ID[]): void => pictures.forEach((x) => void asked.set(x, request))

/** A picture that is not on this device: found by the build it is in. */
async function pictureFrom(id: string): Promise<string | undefined> {
  const me = useAccount.getState().me
  if (!me) return undefined
  const s = useStore.getState()
  // one just added is on the open build, and not in the list yet
  const on = s.index.filter((x) => !x.example && (x.pictures?.includes(id) || (x.id === openId() && s.project && pictureIds(s.project).includes(id))))
  const look = s.project?.shared?.look
  const from = (await (await storage()).get<Record<ID, ID>>(LENT))?.[id]
  // one that a customer took is with what they asked for, until the job that it has gone on is sent up with it
  const told = s.project?.explains?.find((e) => (e.ask ?? e.sent) && e.steps.some((x) => x.pic === id || x.photos?.some((y) => y.id === id)))
  const request = asked.get(id) ?? told?.ask ?? told?.sent
  // the same photo may be on several: a copy of a job, and the one that it was made from
  for (const path of new Set([...(look ? [`shown/${look}/${id}`] : []), ...(request && (me.role === 'customer' || asked.has(id)) ? [`requests/${request}/${id}.jpg`] : []), ...on.map((m) => (me.role === 'customer' ? `copies/${m.id}/${id}` : `jobs/${homeOf(m, me.firm?.id ?? '').firm}/${id}`)), ...(from ? [`jobs/${from}/${id}`] : []), ...(request ? [`requests/${request}/${id}.jpg`] : [])])) {
    const { data } = await db.storage.from(FILES).download(path)
    if (data) return asText(data)
  }
  return undefined
}

// ───────────────────────── a customer's copies ─────────────────────────

/** Bring what has been shared with a customer on to this device, and take off what no longer is. */
export async function syncCopies(): Promise<void> {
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
      // something they would like is just being put on the one that is open: next time
      if (await takeFromAccount({ ...p, id: c.id, shared: { ...(p.shared ?? { by: blank }), at: c.shared_at } })) await kv.set(BASE + c.id, { at: c.shared_at })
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
  /** The mark of the badge that is in them. */
  badge?: string
}

/** The company's details with its badge, which is a picture: it is only fetched when it is not the one that is here already. */
async function companyOf(firm: NonNullable<Standing['firm']>, base: Kept | undefined): Promise<Partial<Settings['company']>> {
  // it came with the rest
  if (firm.badge === undefined || firm.company.logo !== undefined) return firm.company
  if (base?.company && base.badge === firm.badge) return { ...firm.company, logo: (JSON.parse(base.company) as Settings['company']).logo ?? '' }
  const { data, error } = await db.from('firms').select('company').eq('id', firm.id).maybeSingle()
  if (error) throw new Error(error.message)
  return (data as { company: Partial<Settings['company']> } | null)?.company ?? firm.company
}

/** Only where nothing has been filled in: it is all in Settings, to change or to take out again. */
export function startWith(s: Settings, me: Pick<Standing, 'name' | 'phone' | 'email' | 'firm'>): Settings {
  const { company: co, engineers } = s
  return {
    ...s,
    ...(me.firm?.owner ? { company: { ...co, phone: co.phone || me.phone, email: co.email || me.email } } : {}),
    ...(!engineers.length && me.name.trim() ? { engineers: [{ id: uid(), name: me.name.trim(), position: 'Electrician', signature: '' }] } : {}),
  }
}

async function syncSettings(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  const kv = await storage()
  const base = await kv.get<Kept>('sync-settings')
  const look = (cols: string) => db.from('settings').select(cols).eq('user_id', me.id).maybeSingle()
  // when they were last changed is asked first: they are only fetched if that was not here
  let { data, error } = await look('updated_at')
  if (!error && data && (data as unknown as { updated_at: string }).updated_at !== base?.at) ({ data, error } = await look('data,updated_at'))
  // not to be had just now is not the same as not there: what is in the account would be written over
  if (error) throw new Error(error.message)
  const row = data as unknown as { data?: Settings; updated_at: string } | null
  const mine = useStore.getState().settings
  const text = words(mine)
  const inAccount = row?.data ? words(row.data) : row ? base!.text : undefined
  let next = mine
  if (row?.data) {
    // theirs as it is, if nothing was changed here; put together with ours if something was
    if (!base) next = tookIn(mine, row.data)
    else if (base.text === text) next = { ...row.data, certSeq: Math.max(row.data.certSeq ?? 1, mine.certSeq) }
    else next = bothChanged(JSON.parse(base.text) as Settings, mine, row.data)
  }
  const co = me.firm ? await companyOf(me.firm, base) : undefined
  // the badge and details go by the firm: whoever set it up keeps them, and everybody else has the same
  if (co && Object.keys(co).length) {
    const was = base?.company ? (JSON.parse(base.company) as Settings['company']) : undefined
    if (!me.firm!.owner) next = { ...next, company: { ...next.company, ...co } }
    // theirs to change, and the creator's to put right: whichever of them has since
    else if (was) next = { ...next, company: threeWays(was, next.company, { ...was, ...co }) }
    else if (!next.company.name && !next.company.logo) next = { ...next, company: { ...next.company, ...co } }
  }
  // the first time they sign in anywhere, what they said to join is what their company and their signature start with
  if (!row && me.role !== 'customer') next = startWith(next, me)
  // a phone new to the app has not been shown round, but whoever is holding it has
  if (row?.data?.welcomed && !next.welcomed) next = { ...next, welcomed: true }
  if (words(next) !== text)
    useStore.getState().setSettings((s) => {
      for (const k of Object.keys(s)) if (!(k in next)) delete (s as unknown as Record<string, unknown>)[k]
      Object.assign(s, next)
    })
  const now = useStore.getState().settings
  inStep = now
  const nowText = words(now)
  let at = row?.updated_at ?? ''
  if (!row || inAccount !== nowText) {
    const put = { data: clean(now), updated_at: nowIso() }
    const sent = await (row ? db.from('settings').update(put).eq('user_id', me.id).eq('updated_at', row.updated_at).select('updated_at') : db.from('settings').insert({ ...put, user_id: me.id }).select('updated_at'))
    if (sent.error && sent.error.code !== '23505') throw new Error(sent.error.message)
    const got = (sent.data as { updated_at: string }[] | null)?.[0]
    // another device got in first: what it said is put together with this next time round
    if (!got) return void (again = true)
    at = got.updated_at
  }
  const company = words(now.company)
  const same = words(co) === company
  const badge = me.firm?.badge
  const keeping: Kept = { at, text: nowText, ...(same ? { company, badge } : base?.company ? { company: base.company, badge: base.badge } : {}) }
  await kv.set('sync-settings', keeping)
  if (me.firm?.owner && me.may && !same) {
    const name = now.company.name.trim() || me.firm.name
    const { data: done, error: no } = await db.from('firms').update({ company: clean(now.company), name }).eq('id', me.firm.id).select('id')
    if (no) throw new Error(no.message)
    if (!done?.length) return
    useAccount.setState((s) => ({ me: s.me && { ...s.me, firm: s.me.firm && { ...s.me.firm, company: now.company, name } } }))
    // what mark the new badge has is not known until the account is next asked
    await kv.set('sync-settings', { ...keeping, company, badge: co?.logo === now.company.logo ? badge : undefined })
  }
}

// ───────────────────────── when ─────────────────────────

/** Where a customer's own requests were last looked at on this device, by when the last answer to any of them was given. */
export const SEEN = 'requests-seen:'

/** How many requests have something for whoever is signed in: one for an electrician to answer, or an answer that the customer has not seen. */
export async function countAsks(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  if (me.role !== 'customer') {
    // the same as is counted once they have all been fetched (see requests.ts)
    const { data, error } = await db.from('requests').select('status,offers,move_at,picked_at,done_at').eq('firm_id', me.firm!.id).in('status', ['sent', 'visit', 'accepted']).limit(500)
    if (!error) useAccount.setState({ asks: (data as Request[]).filter((r) => toAnswer(r) || r.picked_at).length })
    return
  }
  // on a device new to them, only the last few weeks can be news
  const since = kept<string>(SEEN + me.id) ?? new Date(Date.now() - 21 * 86400000).toISOString()
  const { count, error } = await db.from('requests').select('id', { count: 'exact', head: true }).gt('answered_at', since)
  if (!error) useAccount.setState({ asks: count ?? 0 })
}

/** What has happened in the Certiphase part that has not been read. It is no trouble if that cannot be counted: it may not have been set up yet. */
export async function countNews(): Promise<void> {
  if (!onTeam(useAccount.getState().me)) return
  const { count, error } = await db.from('cp_alerts').select('id', { count: 'exact', head: true }).is('read_at', null)
  if (!error) useAccount.setState({ news: count ?? 0 })
}

/** Jobs sent by engineers in other companies. Never in the way of the rest: it is looked at again next time round. */
export async function lookForOffers(): Promise<void> {
  const me = useAccount.getState().me
  if (!me || me.role === 'customer') return
  const { data, error } = await db.from('handed').select('id,name,by_name,by_firm,by_email,sent_at').eq('to_email', me.email).eq('status', 'waiting').eq('ready', true).order('sent_at', { ascending: false })
  if (error) return console.warn('Builds sent here could not be looked for:', error.message)
  const offers = data as Offer[]
  const known = useAccount.getState().offers
  const fresh = offers.filter((x) => !known?.some((y) => y.id === x.id))
  useAccount.setState({ offers })
  // on the front page it is there to be seen
  if (fresh.length && useStore.getState().project) useStore.getState().toast(fresh.length > 1 ? `You have been sent ${fresh.length} builds. They are at the top of Home.` : `${fresh[0].by_name || fresh[0].by_firm} has sent you a build: ${fresh[0].name}. It is at the top of Home.`, 8000)
}

/** What other engineers have shared since it was last looked at, and for the creator, what anybody has written. */
export async function countShown(): Promise<void> {
  const me = useAccount.getState().me
  if (!me || me.role === 'customer' || me.role === 'employee') return
  const { count, error } = await db.from('shown').select('id', { count: 'exact', head: true }).eq('to_email', me.email).eq('ready', true).is('seen_at', null)
  if (!error && count !== useAccount.getState().shown) useAccount.setState({ shown: count ?? 0 })
  if (me.role !== 'creator') return
  const { data, error: no } = await db.rpc('new_notes', { mine: writer(useStore.getState().settings) ?? '' })
  if (!no) useAccount.setState({ written: (data as number | null) ?? 0 })
}

/** Fetched when it is wanted: it has the quotes and invoices with it, which most of this does without. */
const lookForPapers = async () => (await import('./papers')).lookForPapers()
const lookForFeedback = async () => (await import('./feedback')).lookForFeedback()
const lookForBoards = async () => (await import('./boardPhoto')).lookForBoards()
const lookForLibrary = async () => (await import('./library')).lookForLibrary()
const lookForLessons = async () => (await import('./lessons')).lookForLessons()

let running: Promise<void> | undefined
let again = false
/** Something was changed while it was at it, which may or may not have gone up. */
let moved = false
let nudge = (_ms: number, _sent?: boolean): void => {}

/** When everything was last looked at, and nothing was wrong. */
let allRound = 0

/** A page has been opened that is to have what somebody else has only just made. Gone in and out of, it asks once. */
export const freshenHere = (): void => void (Date.now() - allRound > 5000 && syncNow())
/**
 * Bring this device and the account together now. Never two at once: asked again meanwhile, it goes round once more.
 * `sent`: somebody has only stopped for a moment, so what they changed is sent, and the rest is left for the round that is made every minute.
 */
export function syncNow(sent = false): Promise<void> {
  // a demo is on: what is on the screen is made up, and none of it is for the account
  if (isAside()) return Promise.resolve()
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
      const { me: known, offline, phase } = useAccount.getState()
      const quick = sent && Date.now() - allRound < 90_000 && known?.firm && known.may && known.role !== 'customer' && !offline && phase === 'in' && useStore.getState().settings === inStep
      if (quick && (await sendChanged(known.firm!.id).catch(() => false)) && !again) {
        // a certificate that has just been made their own is waited for on the other side. The rest is for the round that is made every minute
        if (known.role === 'creator') void import('./certiphaseLink').then((m) => m.linkTurned()).catch((e) => console.warn('The two sides could not be gone through:', e))
        return void useAccount.setState({ sync: 'idle', stuck: undefined, synced: Date.now() })
      }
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
          await part('your builds', () => syncJobs(firm, me.may))
          if (me.may) {
            await part('photos', () => syncLent(firm))
            await part('photos', () => syncPictures(firm))
            await part('your builds', clearGuests)
          }
          await part('your library', lookForLibrary)
        }
        await part('requests', countAsks)
        await part('builds sent to you', lookForOffers)
        await part('shared notes', countShown)
        await part('quotes and invoices', lookForPapers)
        await part('feedback', lookForFeedback)
        // whether boards can be read is something of its own: not being able to ask about it is no fault with saving
        if (me.role === 'creator' || me.role === 'engineer') await lookForBoards().catch(() => {})
        // and so it is with what there is to learn from
        if (me.role === 'creator' || me.role === 'engineer') await lookForLessons().catch(() => {})
        // nothing here waits for it: how that part is getting on is no reason to hold up saving
        void countNews().catch(() => {})
        // sooner or later it has to stop and say how it got on: there is another go in a minute
      } while (again && ++go < 5)
      if (!lost && !stuck.length) allRound = Date.now()
      if (!lost && useAccount.getState().me?.role === 'creator') {
        const all = !stuck.length
        // with everything as it is in the account, it can be told what the Certiphase part has not got. What is there already waits for nothing
        void import('./certiphaseLink').then((m) => (all ? m.linkUp() : m.redrawUp())).catch((e) => console.warn('The two sides could not be gone through:', e))
      }
      useAccount.setState({ sync: lost || stuck.length ? 'waiting' : 'idle', stuck: stuck.length ? [...new Set(stuck)] : undefined, ...(lost ? {} : { synced: Date.now() }) })
    } catch (e) {
      if (!(e instanceof Error && e.message === 'out of reach')) console.warn('Not in step with the account yet:', e)
      useAccount.setState({ sync: 'waiting', stuck: undefined })
    } finally {
      running = undefined
      if (moved) nudge(pause(), true)
      moved = false
    }
  })()
  return running
}

/** Wait for anything still going to or from the account, so that a demo does not start in the middle of it. */
export const syncDone = async (): Promise<void> => {
  while (running) await running
}

let started = false
export function startSync(): void {
  if (started) return
  started = true
  lookElsewhere(pictureFrom)
  // what they have made is to be had with no signal as well, and a round stops short of it where there is none
  if (useAccount.getState().me?.role !== 'customer') void import('./library').then((m) => m.libraryHere()).catch((e) => console.warn('The library could not be read on this device:', e))
  let soon: ReturnType<typeof setTimeout> | undefined
  let all = false
  const go = (): void => {
    clearTimeout(soon)
    soon = undefined
    const sent = !all
    all = false
    void syncNow(sent)
  }
  nudge = (ms, sent = false): void => {
    clearTimeout(soon)
    // one that wants everything looked at is not put off by one that does not
    all ||= !sent
    soon = setTimeout(go, ms)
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
    else nudge(all ? 3000 : pause(), true)
  })
  window.addEventListener('online', () => nudge(200))
  document.addEventListener('visibilitychange', () => {
    const back = document.visibilityState === 'visible'
    leaving = back ? 0 : Date.now() + 3000
    if (back) nudge(200)
    // put aside with something still to go: it goes while the browser lets it, and not when somebody next comes back
    else if (soon !== undefined || moved) go()
  })
  setInterval(() => document.visibilityState === 'visible' && void syncNow(), 60000)
  void syncNow()
}

/** The jobs here that the account has not got as they stand. An example is not meant to be there. */
export async function unsentIds(): Promise<ID[]> {
  if (isAside()) return []
  const bases = await (await storage()).all<Base>(BASE)
  return mine((id) => bases.has(BASE + id)).flatMap((m) => (bases.get(BASE + m.id)?.updated === m.updated ? [] : [m.id]))
}

/** Whether the account has one just as it is here. */
export async function isSent(id: ID): Promise<boolean> {
  const { own, project, index } = useStore.getState()
  const open = own ?? project
  const at = open?.id === id ? open.updated : index.find((m) => m.id === id)?.updated
  return !!at && (await (await storage()).get<Base>(BASE + id))?.updated === at
}

/** Another firm's job, opened by the creator: it is saved back to that firm. */
export async function openTheirs(firm: { id: ID; name: string }, id: ID): Promise<void> {
  const gone = () => new Error('That build could not be found. It may have been deleted.')
  // one of your own, or one that is open already
  if (firm.id === useAccount.getState().me?.firm?.id) {
    await syncNow()
    if (!useStore.getState().index.some((m) => m.id === id)) throw gone()
    await useStore.getState().openProject(id)
    if (openId() !== id) throw new Error('That build could not be opened.')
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
      await takeFromAccount({ ...got.data, id: local, from: { firm: firm.id, id, name: firm.name, company } }, got.look)
      await kv.set(BASE + local, { rev: got.rev, updated: got.data.updated } satisfies Base)
    }
    await useStore.getState().openProject(local)
    if (openId() !== local) throw new Error('That build could not be opened.')
  } finally {
    letGo()
  }
}
