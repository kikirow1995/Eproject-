// Sending a build to somebody. A customer gets a copy to look at, kept in the account under their email
// address, with nothing in it that is not theirs to see. An engineer in another company gets the job
// itself, without the prices, to carry on with as their own.

import { buildOf } from '../model/backup'
import { settingsOn } from '../model/company'
import { withJob } from '../model/job'
import { pictureIds } from '../model/photos'
import { clientCopy, guessShare, sharedBy, shareFor } from '../model/share'
import { migrate, takeFromAccount, useStore } from '../model/store'
import type { ID, Project, ShareOpts } from '../model/types'
import { gatherPictures } from '../platform/pictures'
import { ask, db } from './api'
import { type Contact, tidy } from './contacts'
import { clean } from './decide'
import type { LinkTo } from './SendLink'
import { type Offer, paidUp, useAccount } from './state'
import { addressOf, blobOf, everything, FILES, syncNow, unsentIds } from './sync'
import { linkFor } from './words'

export interface CopyLine {
  id: ID
  firm_id: ID
  job_id: ID
  customer_email: string
  /** What they were called by whoever shared it. */
  to_name: string
  name: string
  shared_at: string
  /** How the job stood when the copy was made, going by the clock of whoever changed it last. */
  was: string | null
  /** What was chosen to go in it. Null: made before that was kept with it. */
  o: ShareOpts | null
}
const COPY = 'id,firm_id,job_id,customer_email,to_name,name,shared_at,was:data->>updated,o:data->shared->o'
/** Whether the job has changed since the copy was made. Not by the times alone: the clock on this device may be wrong. */
export const behind = (c: Pick<CopyLine, 'was' | 'shared_at'>, job: { updated: string }): boolean => (c.was ? c.was !== job.updated : job.updated > c.shared_at)

/** A job sent to an engineer in another company, and what they said to it. */
export interface SentLine {
  id: ID
  to_email: string
  to_name: string
  status: 'waiting' | 'taken' | 'declined'
  sent_at: string
}
export interface Customer {
  email: string
  name: string
  joined: boolean
  can_see: boolean
  free: boolean
  /** Only the creator is told, to be able to change it. */
  id?: ID
}

const fine = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

export const placeOf = (id: ID) => {
  const m = useStore.getState().index.find((x) => x.id === id)
  const firm = useAccount.getState().me?.firm?.id
  if (!m || !firm) throw new Error('That build could not be found.')
  return addressOf(m, firm)
}

/** Who has a copy of this build. */
export async function copiesOf(id: ID): Promise<CopyLine[]> {
  const at = placeOf(id)
  return fine(await db.from('copies').select(COPY).eq('firm_id', at.firm).eq('job_id', at.id).order('customer_email')) as unknown as CopyLine[]
}

/** Every copy that these people have from the same company as this job: a landlord has one of each of their buildings. */
export async function theirCopies(id: ID, emails: string[]): Promise<CopyLine[]> {
  if (!emails.length) return []
  const at = placeOf(id)
  return everything<CopyLine>((a, b) => db.from('copies').select(COPY).eq('firm_id', at.firm).in('customer_email', emails).order('id').range(a, b))
}

/** The other engineers it has been sent to, the last time for each. */
export async function sentOf(id: ID): Promise<SentLine[]> {
  const at = placeOf(id)
  const all = fine(await db.from('handed').select('id,to_email,to_name,status,sent_at').eq('from_firm', at.firm).eq('job_id', at.id).order('sent_at', { ascending: false })) as SentLine[]
  return all.filter((x, i) => all.findIndex((y) => y.to_email === x.to_email) === i)
}

/** Everybody the person asking can choose from. */
export const contacts = (): Promise<Contact[]> => everything<Contact>((a, b) => db.rpc('contacts').range(a, b))

/** The people something has been shared with, and whether each of them can see it yet. */
export async function customers(emails: string[]): Promise<Customer[]> {
  if (useAccount.getState().me?.role !== 'creator') return (fine(await db.rpc('my_customers')) ?? []) as Customer[]
  if (!emails.length) return []
  const people = fine(await db.from('profiles').select('id,email,name,free,status,agreed_at').eq('role', 'customer').in('email', emails)) as { id: ID; email: string; name: string; free: boolean; status: string; agreed_at: string | null }[]
  const paying = people.length ? (fine(await db.from('memberships').select('customer_id,status').in('customer_id', people.map((x) => x.id))) as { customer_id: ID; status: string }[]) : []
  return people.map((x) => ({ id: x.id, email: x.email, name: x.name, free: x.free, joined: !!x.agreed_at, can_see: x.status === 'active' && (x.free || paidUp(paying.find((m) => m.customer_id === x.id)?.status)) }))
}

/** The account has to have a job before it can be sent to anybody. Only these are waited for, and not every photo of every other job: the ones that go with these are put beside them as they are sent. */
export async function allUp(ids: ID[]): Promise<void> {
  await useStore.getState().save()
  const waiting = async () => {
    const behind = await unsentIds()
    return ids.some((id) => behind.includes(id))
  }
  if (!(await waiting())) return
  let over = false
  void syncNow().finally(() => (over = true))
  for (;;) {
    const ended = over
    if (!(await waiting())) return
    if (ended) throw new Error('There is no connection to your account just now, so nothing has been sent. Try again when you have signal.')
    await new Promise((r) => setTimeout(r, 150))
  }
}

/** Put the pictures that go with a copy beside it, leaving alone the ones that are there. Gives back the ones there that it no longer has. */
export async function putBeside(folder: string, want: ID[]): Promise<string[]> {
  const have = new Set((fine(await db.storage.from(FILES).list(folder, { limit: 1000 })) ?? []).map((x) => x.name))
  for (const pic of want) {
    if (have.has(pic)) continue
    const pics = await gatherPictures([pic])
    if (!pics[pic]) continue
    const { error } = await db.storage.from(FILES).upload(`${folder}/${pic}`, await blobOf(pics[pic]), { upsert: true })
    if (error) throw new Error(error.message)
  }
  return [...have].filter((x) => !want.includes(x)).map((x) => `${folder}/${x}`)
}
/** Everything kept beside a copy goes. */
export async function clearBeside(folder: string): Promise<void> {
  const files = fine(await db.storage.from(FILES).list(folder, { limit: 1000 })) ?? []
  if (files.length) await db.storage.from(FILES).remove(files.map((x) => `${folder}/${x.name}`))
}

/** Make the customer's copy of each of these builds, or bring the one they have up to date. With nothing chosen, it holds the same as the one they have. `called`: their name, where it was typed or is known. */
export async function give(ids: ID[], email: string, o?: ShareOpts, called = ''): Promise<void> {
  await withJob()
  await allUp(ids)
  const to = tidy(email)
  for (const id of ids) {
    const p = await buildOf(id)
    if (!p) throw new Error('One of the builds could not be read.')
    const at = placeOf(id)
    const by = sharedBy(settingsOn(p, useStore.getState().settings))
    const job = migrate(p)
    const had = fine(await db.from('copies').select('id,o:data->shared->o').eq('firm_id', at.firm).eq('job_id', at.id).eq('customer_email', to).maybeSingle()) as { id: ID; o: ShareOpts | null } | null
    const what = o ?? had?.o ?? (had ? guessShare(job, (fine(await db.from('copies').select('data').eq('id', had.id).single()) as { data: Project }).data) : shareFor(job))
    const data = clean({ ...clientCopy(job, by, what), id: at.id })
    const row = { name: p.name, by_name: by.name || useAccount.getState().me?.name || '', data, ...(called.trim() ? { to_name: called.trim().slice(0, 200) } : {}) }
    // the pictures first: whoever is looking is told of the copy the moment it changes
    const send = async (copy: ID) => {
      const over = await putBeside(`copies/${copy}`, pictureIds(data))
      if (over.length) await db.storage.from(FILES).remove(over)
    }
    if (had) {
      await send(had.id)
      fine(await db.from('copies').update(row).eq('id', had.id))
    } else {
      const made = fine(await db.from('copies').insert({ ...row, firm_id: at.firm, job_id: at.id, customer_email: to }).select('id').single()) as { id: ID }
      await send(made.id)
    }
  }
}

/** Send each of these jobs to an engineer in another company, whole but for the prices. It waits until they add it to theirs. */
export async function hand(ids: ID[], to: { email: string; name: string }): Promise<void> {
  await withJob()
  await allUp(ids)
  const email = tidy(to.email)
  for (const id of ids) {
    const p = await buildOf(id)
    if (!p) throw new Error('One of the builds could not be read.')
    const at = placeOf(id)
    const { quote: _quote, quotes: _quotes, from: _from, shared: _shared, share: _share, booked: _booked, status: _status, ...job } = migrate(p)
    const data = clean({ ...job, id: at.id })
    // one still waiting for them gives way to this one
    for (const x of fine(await db.from('handed').select('id').eq('from_firm', at.firm).eq('job_id', at.id).eq('to_email', email).eq('status', 'waiting')) as { id: ID }[]) await takeBack(x.id)
    const made = fine(await db.from('handed').insert({ from_firm: at.firm, job_id: at.id, to_email: email, to_name: to.name.trim().slice(0, 200), name: p.name.slice(0, 300), data }).select('id').single()) as { id: ID }
    await putBeside(`handed/${made.id}`, pictureIds(data))
    fine(await db.from('handed').update({ ready: true }).eq('id', made.id))
  }
}
/** One they have not answered yet. */
export async function takeBack(id: ID): Promise<void> {
  await clearBeside(`handed/${id}`)
  fine(await db.from('handed').delete().eq('id', id))
}

/** A job that was sent becomes one of one's own, under the number it was sent with: added on two devices at once, it is still one job. */
export async function takeOffer(o: Pick<Offer, 'id'>): Promise<void> {
  if (!useStore.getState().index.some((m) => m.id === o.id)) {
    const job = (fine(await db.from('handed').select('data').eq('id', o.id).eq('status', 'waiting').maybeSingle()) as { data: Project | null } | null)?.data
    if (!job) throw new Error('That build has been taken back, or added already.')
    // straight to where the photos of one's own jobs are kept: a full phone loses none of them, and they are fetched as they are looked at
    const firm = useAccount.getState().me!.firm!.id
    for (const f of fine(await db.storage.from(FILES).list(`handed/${o.id}`, { limit: 1000 })) ?? []) {
      const { error } = await db.storage.from(FILES).copy(`handed/${o.id}/${f.name}`, `jobs/${firm}/${f.name}`)
      // there from the last go, or from another device
      if (error && !/exist/i.test(error.message)) throw new Error('Its photos did not all come through. Try again when you have a better signal.')
    }
    // it is new to them today, however long ago it was last worked on: that puts it at the top of their list
    await takeFromAccount({ ...job, id: o.id, updated: new Date().toISOString() })
  }
  await answerOffer(o, true)
  void syncNow()
}
export async function answerOffer(o: Pick<Offer, 'id'>, take: boolean): Promise<void> {
  fine(await db.rpc('answer_handed', { sent: o.id, take }))
  await clearBeside(`handed/${o.id}`).catch((e: unknown) => console.warn('Its photos are still to be cleared away:', e))
}

/** What to tell a customer who has been given these to look at. */
export const sharedWords = (what: string): string => `I have shared ${what} with you on EProject, to look round in 3D, with the certificates.`

/** Who it is to go to. `free` and `company` are for somebody new that the creator is adding. */
export interface SendTo extends Pick<Contact, 'email' | 'name' | 'kind' | 'joined' | 'id'> {
  free?: boolean
  company?: string
}

/** Send it, and say in words what came of it. `link`: they have not joined yet, and this is theirs to join with. `tell`: they have, and this is what to tell them. */
export async function sendTo(ids: ID[], to: SendTo, o: ShareOpts): Promise<{ said: string; link?: LinkTo; tell?: string }> {
  // found out before anybody is asked to join: nothing on an example goes to anybody
  ids.forEach((id) => placeOf(id))
  const creator = useAccount.getState().me?.role === 'creator'
  const who = to.name.trim() || tidy(to.email)
  const it = ids.length > 1 ? `${ids.length} builds` : 'the build'
  const names = ids.map((id) => useStore.getState().index.find((m) => m.id === id)?.name).filter(Boolean)
  const what = names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? 'Your build')
  const look = `${what} ${ids.length > 1 ? 'are' : 'is'} in your account on EProject now, to look round, with the certificates.`
  /** For the creator: theirs to join with, saying what is waiting for them there. */
  const link = (about: string) => linkFor({ ...to, role: to.kind, free: !!to.free, about })
  if (to.kind === 'engineer') {
    // somebody new is added first: an address that will not do is found out before anything is sent to it
    const join = creator && !to.joined ? await link(`I have sent you ${what} on EProject, to carry on with as your own.`) : undefined
    await hand(ids, to)
    const tell = `I have sent you ${what} on EProject. ${ids.length > 1 ? 'They are' : 'It is'} at the top of your Home page, to add to your builds.`
    return { said: to.joined ? `Sent. ${who} will find ${it} at the top of their Home page.` : `Sent. If ${who} has an engineer’s account with that address, ${it} will be at the top of their Home page.`, link: join, tell }
  }
  if (creator && to.joined) {
    await give(ids, to.email, o, to.name)
    return { said: `Shared. ${who} will see ${it} when they next open the app.`, tell: look }
  }
  if (creator) {
    const join = await link(sharedWords(what))
    await give(ids, to.email, o, to.name)
    return { said: 'Shared.', link: join }
  }
  const { already, unsent } = await askToJoin(to.email, to.name)
  await give(ids, to.email, o, to.name)
  return { said: already ? `Shared. ${who} will see ${it} when they next open the app.` : unsent ? NOT_EMAILED : `Shared. An email is on its way to ${tidy(to.email)}, asking them to join.`, ...(already ? { tell: look } : {}) }
}
export const NOT_EMAILED = 'It is there for them. They have not joined yet and the app cannot email them, so ask whoever runs the app to send them their link.'

/** An electrician asking a customer to join, or asking them again: it is the app that writes to them. For the creator there is a link instead (see words.ts). */
export async function invite(email: string, name: string): Promise<string> {
  const { already, unsent } = await askToJoin(email, name)
  return already ? 'They have joined already.' : unsent ? NOT_EMAILED : `An email is on its way to ${tidy(email)}, asking them to join.`
}
export const askToJoin = (email: string, name: string) => ask<{ already?: boolean; unsent?: boolean }>('billing', { do: 'invite-customer', email: tidy(email), name })

export async function stopSharing(c: CopyLine): Promise<void> {
  await clearBeside(`copies/${c.id}`)
  fine(await db.from('copies').delete().eq('id', c.id))
}
