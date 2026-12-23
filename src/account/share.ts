// Putting a build where a customer can see it: a copy made for them, kept in the account under their
// email address, with nothing in it that is not theirs to see.

import { buildOf } from '../model/backup'
import { settingsOn } from '../model/company'
import { pictureIds } from '../model/photos'
import { clientCopy, sharedBy, type ShareOpts } from '../model/share'
import { migrate, useStore } from '../model/store'
import type { ID } from '../model/types'
import { gatherPictures } from '../platform/pictures'
import { ask, db } from './api'
import type { Handed, LinkTo } from './SendLink'
import { paidUp, useAccount } from './state'
import { addressOf, blobOf, FILES, syncNow, unsentIds } from './sync'

export interface CopyLine {
  id: ID
  firm_id: ID
  job_id: ID
  customer_email: string
  name: string
  shared_at: string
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

const placeOf = (id: ID) => {
  const m = useStore.getState().index.find((x) => x.id === id)
  const firm = useAccount.getState().me?.firm?.id
  if (!m || !firm) throw new Error('That build could not be found.')
  return addressOf(m, firm)
}

/** Who has a copy of this build. */
export async function copiesOf(id: ID): Promise<CopyLine[]> {
  const at = placeOf(id)
  return fine(await db.from('copies').select('id,firm_id,job_id,customer_email,name,shared_at').eq('firm_id', at.firm).eq('job_id', at.id).order('customer_email')) as CopyLine[]
}

/** The people something has been shared with, and whether each of them can see it yet. */
export async function customers(emails: string[]): Promise<Customer[]> {
  if (useAccount.getState().me?.role !== 'creator') return (fine(await db.rpc('my_customers')) ?? []) as Customer[]
  if (!emails.length) return []
  const people = fine(await db.from('profiles').select('id,email,name,free,status,agreed_at').eq('role', 'customer').in('email', emails)) as { id: ID; email: string; name: string; free: boolean; status: string; agreed_at: string | null }[]
  const paying = people.length ? (fine(await db.from('memberships').select('customer_id,status').in('customer_id', people.map((x) => x.id))) as { customer_id: ID; status: string }[]) : []
  return people.map((x) => ({ id: x.id, email: x.email, name: x.name, free: x.free, joined: !!x.agreed_at, can_see: x.status === 'active' && (x.free || paidUp(paying.find((m) => m.customer_id === x.id)?.status)) }))
}

/** Make the customer's copy of each of these builds, or bring the one they have up to date. */
export async function give(ids: ID[], email: string, o: ShareOpts): Promise<void> {
  // the account has to have the job before it can have a copy of it
  await syncNow()
  const behind = await unsentIds()
  if (ids.some((id) => behind.includes(id))) throw new Error('There is no connection to your account just now, so nothing has been shared. Try again when you have signal.')
  const to = email.trim().toLowerCase()
  for (const id of ids) {
    const p = await buildOf(id)
    if (!p) throw new Error('One of the builds could not be read.')
    const at = placeOf(id)
    const by = sharedBy(settingsOn(p, useStore.getState().settings))
    const data = { ...clientCopy(migrate(p), by, o), id: at.id }
    const row = { name: p.name, by_name: by.name || useAccount.getState().me?.name || '', data }
    const had = fine(await db.from('copies').select('id').eq('firm_id', at.firm).eq('job_id', at.id).eq('customer_email', to).maybeSingle()) as { id: ID } | null
    // the pictures first: whoever is looking is told of the copy the moment it changes
    const send = async (copy: ID) => {
      const have = new Set((fine(await db.storage.from(FILES).list(`copies/${copy}`, { limit: 1000 })) ?? []).map((x) => x.name))
      const want = pictureIds(data)
      for (const pic of want) {
        if (have.has(pic)) continue
        const pics = await gatherPictures([pic])
        if (!pics[pic]) continue
        const { error } = await db.storage.from(FILES).upload(`copies/${copy}/${pic}`, await blobOf(pics[pic]), { upsert: true })
        if (error) throw new Error(error.message)
      }
      const over = [...have].filter((x) => !want.includes(x))
      if (over.length) await db.storage.from(FILES).remove(over.map((x) => `copies/${copy}/${x}`))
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

/** Ask somebody to join. For the creator, who chooses whether it is free, it makes a link for them to send on. */
export async function invite(email: string, name: string, free: boolean): Promise<{ already?: boolean; to?: LinkTo }> {
  const creator = useAccount.getState().me?.role === 'creator'
  if (creator && (await customers([email.trim().toLowerCase()]))[0]?.joined) return { already: true }
  if (!creator) return { already: !!(await ask<{ already?: boolean }>('billing', { do: 'invite-customer', email, name })).already }
  const who = { do: 'invite', role: 'customer', email, name, free }
  return { to: { ...(await ask<Handed>('people', { ...who, link: true })), name, role: 'customer', free, email: () => ask('people', who) } }
}

export async function stopSharing(c: CopyLine): Promise<void> {
  const files = fine(await db.storage.from(FILES).list(`copies/${c.id}`, { limit: 1000 })) ?? []
  if (files.length) await db.storage.from(FILES).remove(files.map((x) => `copies/${c.id}/${x.name}`))
  fine(await db.from('copies').delete().eq('id', c.id))
}
