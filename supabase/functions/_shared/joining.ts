// Asking people to join, letting them in without paying, and closing accounts.

import { Fail, type Firm, firmBy, isEmail, type Kit, needId, type Person, personBy, tidyEmail } from './kit.ts'
import { membershipOf, type Package, packageFor, requestPaid, syncCustomer, syncFirm } from './money.ts'
import { paid } from './kit.ts'

const anyone = async (k: Kit, email: string) => (await k.db<Person[]>(`profiles?email=eq.${encodeURIComponent(email)}&select=*`))[0] as Person | undefined

/** The email itself. For somebody asked before who has not followed the link yet, it is sent again with a fresh one. */
async function sendLink(k: Kit, email: string, said: { name?: string; company?: string } = {}): Promise<void> {
  try {
    await k.auth(`invite?redirect_to=${encodeURIComponent(`${k.home}/`)}`, { method: 'POST', body: { email, data: { name: said.name ?? '', company: said.company ?? '' } } })
  } catch (e) {
    if ((e as { http?: number }).http === 429) throw new Fail('Too many emails have been sent in the last hour. Please try again later.', 429)
    throw e
  }
}

/** Send somebody an email with a link to join. What they will be is written down first, so their account is right from the moment it is made. */
async function ask(k: Kit, by: Person, email: string, as: { role: 'engineer' | 'customer'; firm_id?: string; free?: boolean }, said: { name?: string; company?: string } = {}): Promise<void> {
  await k.db(`invites?email=eq.${encodeURIComponent(email)}&used_at=is.null`, { method: 'DELETE' })
  await k.db('invites', { method: 'POST', body: { email, role: as.role, firm_id: as.firm_id ?? null, free: !!as.free, invited_by: by.id } })
  try {
    await sendLink(k, email, said)
  } catch (e) {
    await k.db(`invites?email=eq.${encodeURIComponent(email)}&used_at=is.null`, { method: 'DELETE' })
    throw e
  }
}

/** A handful is plenty for one day: it stops the app being used to send emails to strangers. */
async function notTooMany(k: Kit, by: Person) {
  const since = new Date(Date.now() - 86400000).toISOString()
  const n = (await k.db<unknown[]>(`invites?invited_by=eq.${by.id}&created_at=gte.${encodeURIComponent(since)}&select=id`)).length
  if (n >= 40) throw new Fail('That is a lot of invitations for one day. Please carry on tomorrow.', 429)
}

/** An engineer asking a customer to join, so that they can see what has been shared with them. */
export async function inviteCustomer(k: Kit, by: Person, body: { email?: unknown; name?: unknown }): Promise<{ already?: boolean }> {
  const email = tidyEmail(body.email)
  if (by.role === 'customer') throw new Fail('Only an electrician can do that.', 403)
  if (by.role === 'engineer') {
    const [firm, m] = [await firmBy(k, by.firm_id), by.firm_id ? await membershipOf(k, { firm: by.firm_id }) : undefined]
    if (!firm?.free && !paid(m?.status)) throw new Fail('Your membership has stopped. Start it again to invite customers.', 403)
    await notTooMany(k, by)
  }
  const there = await anyone(k, email)
  if (there) {
    if (there.role !== 'customer') throw new Fail('That address belongs to an electrician’s account, so it cannot be a customer’s as well.')
    if (there.agreed_at) return { already: true }
    await sendLink(k, email)
    return {}
  }
  await ask(k, by, email, { role: 'customer' }, { name: String(body.name ?? '').slice(0, 200) })
  return {}
}

/** Another engineer for the firm. They are paid for from now, whether or not they have opened the email yet. */
export async function addEngineer(k: Kit, by: Person, body: { email?: unknown; name?: unknown }): Promise<void> {
  const email = tidyEmail(body.email)
  const firm = await ownFirm(k, by)
  if (by.role !== 'creator' && !firm.free && !paid((await membershipOf(k, { firm: firm.id }))?.status)) throw new Fail('Start your own membership first, then add the other engineers.')
  if (by.role !== 'creator') await notTooMany(k, by)
  const there = await anyone(k, email)
  if (there && !there.agreed_at && there.firm_id === firm.id) return sendLink(k, email)
  if (there) throw new Fail('There is already an account with that address.')
  await ask(k, by, email, { role: 'engineer', firm_id: firm.id }, { name: String(body.name ?? '').slice(0, 200) })
  await syncFirm(k, firm.id)
}

async function ownFirm(k: Kit, by: Person): Promise<Firm> {
  const firm = by.role === 'customer' ? undefined : await firmBy(k, by.firm_id)
  if (!firm || (firm.owner_id !== by.id && by.role !== 'creator')) throw new Fail('Only whoever set up your company’s account can do that.', 403)
  return firm
}

/** Let one of the firm's engineers in or out. */
export async function setEngineer(k: Kit, by: Person, body: { id?: unknown; on?: unknown }): Promise<void> {
  const firm = await ownFirm(k, by)
  const who = await personBy(k, needId(body.id))
  if (!who || who.firm_id !== firm.id || who.role !== 'engineer') throw new Fail('That engineer is not in your company.', 404)
  if (who.id === firm.owner_id) throw new Fail('That is whoever set up the account, who cannot be taken off it.')
  await shut(k, who, !body.on)
  await syncFirm(k, firm.id)
}

/** Close an account, or open it again. The database stops answering them at once; this stops them signing in as well. */
async function shut(k: Kit, who: Person, closed: boolean): Promise<void> {
  await k.db(`profiles?id=eq.${who.id}`, { method: 'PATCH', body: { status: closed ? 'removed' : 'active' } })
  await k.auth(`admin/users/${who.id}`, { method: 'PUT', body: { ban_duration: closed ? '876000h' : 'none' } })
}

// ───────────────────────── the creator ─────────────────────────

export async function creatorDoes(k: Kit, by: Person, body: Record<string, unknown>): Promise<unknown> {
  if (by.role !== 'creator') throw new Fail('Only the creator can do that.', 403)
  switch (body.do) {
    case 'invite': {
      const email = tidyEmail(body.email)
      if (body.role !== 'engineer' && body.role !== 'customer') throw new Fail('Choose whether they are an engineer or a customer.')
      const there = await anyone(k, email)
      if (there && !there.agreed_at && there.role === body.role) {
        // asked before, and not joined yet: ask again, on whatever terms are chosen now
        if (there.role === 'customer') await k.db(`profiles?id=eq.${there.id}`, { method: 'PATCH', body: { free: !!body.free } })
        else if ((await firmBy(k, there.firm_id))?.owner_id === there.id) await k.db(`firms?id=eq.${there.firm_id}`, { method: 'PATCH', body: { free: !!body.free } })
        return sendLink(k, email)
      }
      const theirs = there?.role === 'engineer' ? await firmBy(k, there.firm_id) : undefined
      if (there && !there.agreed_at && (there.role === 'customer' || theirs?.owner_id === there.id)) {
        // a sign-up of the other kind that nobody ever finished: there is nothing in it
        await k.auth(`admin/users/${there.id}`, { method: 'DELETE' })
        if (theirs) await k.db(`firms?id=eq.${theirs.id}`, { method: 'DELETE' })
      } else if (there) throw new Fail('There is already an account with that address.')
      return ask(k, by, email, { role: body.role, free: !!body.free }, { name: String(body.name ?? '').slice(0, 200), company: String(body.company ?? '').slice(0, 200) })
    }
    case 'free': {
      const free = !!body.free
      if (body.firm) {
        const firm = await firmBy(k, needId(body.firm))
        if (!firm) throw new Fail('That company could not be found.', 404)
        if (firm.id === by.firm_id) throw new Fail('Your own account is always free.')
        await k.db(`firms?id=eq.${firm.id}`, { method: 'PATCH', body: { free } })
        // let in free: they are not charged again
        return syncFirm(k, firm.id)
      }
      const who = await personBy(k, needId(body.id))
      if (who?.role !== 'customer') throw new Fail('That customer could not be found.', 404)
      await k.db(`profiles?id=eq.${who.id}`, { method: 'PATCH', body: { free } })
      return syncCustomer(k, who.id)
    }
    case 'remove':
    case 'restore': {
      const closed = body.do === 'remove'
      if (body.firm) {
        const firm = await firmBy(k, needId(body.firm))
        if (!firm) throw new Fail('That company could not be found.', 404)
        if (firm.id === by.firm_id) throw new Fail('You cannot remove yourself.')
        for (const who of await k.db<Person[]>(`profiles?firm_id=eq.${firm.id}&select=*`)) if (closed || who.id === firm.owner_id) await shut(k, who, closed)
        return syncFirm(k, firm.id)
      }
      const who = await personBy(k, needId(body.id))
      if (!who) throw new Fail('That person could not be found.', 404)
      if (who.role === 'creator') throw new Fail('You cannot remove yourself.')
      await shut(k, who, closed)
      return who.role === 'customer' ? syncCustomer(k, who.id) : syncFirm(k, who.firm_id!)
    }
    case 'package': {
      const email = tidyEmail(body.email)
      const pence = Number(body.pence)
      const name = String(body.name ?? '').trim().slice(0, 120)
      if (!name) throw new Fail('Give the package a name, so they know what it is.')
      if (!Number.isInteger(pence) || pence < 100 || pence > 1000000) throw new Fail('Choose a price of £1 a month or more.')
      if (await packageFor(k, email, 'active')) throw new Fail('They already have a package. End that one first.')
      const months = Number(body.months)
      await k.db(`packages?customer_email=eq.${encodeURIComponent(email)}&status=eq.offered`, { method: 'PATCH', body: { status: 'ended' } })
      await k.db('packages', {
        method: 'POST',
        body: {
          customer_email: email,
          name,
          covers: String(body.covers ?? '').slice(0, 2000),
          monthly_pence: pence,
          includes_membership: !!body.includes,
          test_every_months: Number.isInteger(months) && months > 0 && months <= 240 ? months : null,
          next_test: /^\d{4}-\d\d-\d\d$/.test(String(body.next ?? '')) ? body.next : null,
        },
      })
      return undefined
    }
    case 'tested': {
      // the next one is due so many months after this one
      const p = (await k.db<(Package & { test_every_months: number | null })[]>(`packages?id=eq.${needId(body.id)}&select=*`))[0]
      if (!p) throw new Fail('That package could not be found.', 404)
      const on = String(body.on ?? '')
      if (!/^\d{4}-\d\d-\d\d$/.test(on)) throw new Fail('Choose the day it was tested.')
      await k.db(`packages?id=eq.${p.id}`, { method: 'PATCH', body: { next_test: p.test_every_months ? monthsOn(on, p.test_every_months) : null } })
      return undefined
    }
    case 'end-package': {
      const p = (await k.db<Package[]>(`packages?id=eq.${needId(body.id)}&select=*`))[0]
      if (!p) throw new Fail('That package could not be found.', 404)
      const who = p.status === 'active' ? await anyone(k, p.customer_email) : undefined
      if (who) await syncCustomer(k, who.id, p.id)
      await k.db(`packages?id=eq.${p.id}`, { method: 'PATCH', body: { status: 'ended' } })
      return undefined
    }
    case 'waive':
      return requestPaid(k, needId(body.request), { fee_pence: 0 })
    default:
      throw new Fail('There is no such thing to do.')
  }
}

/** So many months after a date, kept inside the month it lands in. */
export function monthsOn(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10)
}

export { isEmail }
