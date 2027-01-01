// Asking people to join, letting them in without paying, and closing accounts.

import { Fail, fingerprint, type Firm, firmBy, isEmail, type Kit, needId, type Person, personBy, type Row, tidyEmail } from './kit.ts'
import { membershipOf } from './cards.ts'
import { type Package, packageFor, requestPaid, syncCustomer, syncFirm } from './money.ts'
import { paid } from './kit.ts'

const anyone = async (k: Kit, email: string) => (await k.db<Person[]>(`profiles?email=eq.${encodeURIComponent(email)}&select=*`))[0] as Person | undefined

/** The email itself. For somebody asked before who has not followed the link yet, it is sent again with a fresh one. */
async function sendLink(k: Kit, email: string, said: { name?: string; company?: string } = {}): Promise<void> {
  try {
    await k.auth(`invite?redirect_to=${encodeURIComponent(`${k.home}/`)}`, { method: 'POST', body: { email, data: { name: said.name ?? '', company: said.company ?? '' } } })
  } catch (e) {
    const { http, code } = e as { http?: number; code?: unknown }
    if (code === 'email_address_not_authorized') throw new Fail(NO_EMAILS, 503)
    if (http === 429) throw new Fail('Too many emails have been sent in the last hour. Try again later.', 429)
    throw e
  }
}
const NO_EMAILS = 'Emails to other people have not been set up yet, so it could not be sent. The creator of the app can give them a link instead.'

// ───────────────────────── links handed over by the creator ─────────────────────────

export interface Handed {
  link: string
  kind: 'join' | 'password'
}
/** What the page for a link needs to say whose it is. `team`: they work for the creator, so it looks like the company's own page. */
export interface Whose {
  name: string
  email: string
  kind: string
  team?: true
}

/**
 * A link for the creator to send on themselves. It opens the app, not the sign-in service, and nothing is
 * used up until a button there is pressed: phones open every link in a message to make a picture of it.
 * Making another stops the one before. To join it lasts two weeks; to choose a new password, a day.
 */
async function linkFor(k: Kit, by: Person, who: Person | undefined): Promise<Handed> {
  if (by.role !== 'creator') throw new Fail('Only the creator can do that.', 403)
  if (!who) throw new Fail('That person could not be found.', 404)
  if (who.role === 'creator') throw new Fail('That is your own account. Use “Forgotten your password?” on the sign-in page.')
  if (who.status !== 'active') throw new Fail('Their account is closed. Let them back in first.')
  const kind = who.agreed_at ? 'password' : 'join'
  const code = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_')
  await k.db(`links?user_id=eq.${who.id}`, { method: 'DELETE' })
  await k.db('links', { method: 'POST', body: { code_hash: await fingerprint(code), user_id: who.id, kind, made_by: by.id, until: new Date(Date.now() + (kind === 'join' ? 14 : 1) * 86400000).toISOString() } })
  return { link: `${k.home}/#join=${code}`, kind }
}

/** Somebody with a link: first to see whose it is, then, once they press the button, a pass to sign in with. */
export async function follow(k: Kit, body: { code?: unknown; go?: unknown }): Promise<Whose | { token_hash: string; type: string }> {
  const old = new Fail('This link has been used, or is too old. Ask whoever sent it to you for a new one.', 410)
  if (typeof body.code !== 'string' || !/^[\w-]{32}$/.test(body.code)) throw old
  const hash = await fingerprint(body.code)
  const row = (await k.db<{ user_id: string; kind: string; until: string; used_at: string | null }[]>(`links?code_hash=eq.${hash}&select=*`))[0]
  if (!row || row.used_at || Date.parse(row.until) < Date.now()) throw old
  const who = await personBy(k, row.user_id)
  if (!who || who.status !== 'active') throw old
  if (row.kind === 'join' && who.agreed_at) throw new Fail('You have joined already. Sign in with your email address and the password you chose.', 410)
  if (!body.go) return { name: who.name, email: who.email, kind: row.kind, ...(who.role === 'employee' ? { team: true as const } : {}) }
  // one to choose a password works once. One to join can be opened again until they have finished
  if (row.kind === 'password' && !(await k.db<unknown[]>(`links?code_hash=eq.${hash}&used_at=is.null`, { method: 'PATCH', body: { used_at: new Date().toISOString() } })).length) throw old
  const user = await k.auth<{ email_confirmed_at?: string | null }>(`admin/users/${who.id}`)
  const type = user.email_confirmed_at ? 'recovery' : 'invite'
  const { hashed_token } = await k.auth<{ hashed_token: string }>('admin/generate_link', { method: 'POST', body: { type, email: who.email } })
  return { token_hash: hashed_token, type }
}

/** Make somebody's account, and send them an email with a link to join (or, by hand, make it and send nothing). What they will be is written down first, so their account is right from the moment it is made. */
async function ask(k: Kit, by: Person, email: string, as: { role: 'engineer' | 'customer' | 'employee'; firm_id?: string; free?: boolean }, said: { name?: string; company?: string } = {}, byHand = false): Promise<void> {
  await k.db(`invites?email=eq.${encodeURIComponent(email)}&used_at=is.null`, { method: 'DELETE' })
  await k.db('invites', { method: 'POST', body: { email, role: as.role, firm_id: as.firm_id ?? null, free: !!as.free, invited_by: by.id } })
  try {
    if (byHand) await k.auth('admin/generate_link', { method: 'POST', body: { type: 'invite', email, data: { name: said.name ?? '', company: said.company ?? '' } } })
    else await sendLink(k, email, said)
  } catch (e) {
    await k.db(`invites?email=eq.${encodeURIComponent(email)}&used_at=is.null`, { method: 'DELETE' })
    throw e
  }
}

/** A handful is plenty for one day: it stops the app being used to send emails to strangers. */
async function notTooMany(k: Kit, by: Person) {
  const since = new Date(Date.now() - 86400000).toISOString()
  const n = (await k.db<unknown[]>(`invites?invited_by=eq.${by.id}&created_at=gte.${encodeURIComponent(since)}&select=id`)).length
  if (n >= 40) throw new Fail('That is a lot of invitations for one day. Carry on tomorrow.', 429)
}

/**
 * An engineer asking a customer to join, so that they can see what has been shared with them. `unsent`: the app cannot
 * email them yet. It can be shared all the same, and is there for them once the creator has given them a link.
 */
export async function inviteCustomer(k: Kit, by: Person, body: { email?: unknown; name?: unknown }): Promise<{ already?: boolean; unsent?: boolean }> {
  const email = tidyEmail(body.email)
  if (by.role === 'customer' || by.role === 'employee') throw new Fail('Only an electrician can do that.', 403)
  if (by.role === 'engineer') {
    const [firm, m] = [await firmBy(k, by.firm_id), by.firm_id ? await membershipOf(k, { firm: by.firm_id }) : undefined]
    if (!firm?.free && !paid(m?.status)) throw new Fail('Your membership has stopped. Start it again to invite customers.', 403)
    await notTooMany(k, by)
  }
  const there = await anyone(k, email)
  if (there) {
    if (there.role !== 'customer') throw new Fail('That address belongs to an electrician’s account, so it cannot be a customer’s as well.')
    if (there.agreed_at) return { already: true }
  }
  try {
    if (there) await sendLink(k, email)
    else await ask(k, by, email, { role: 'customer' }, { name: String(body.name ?? '').slice(0, 200) })
    return {}
  } catch (e) {
    if (e instanceof Fail && e.message === NO_EMAILS) return { unsent: true }
    throw e
  }
}

/** Another engineer for the firm. They are paid for from now, whether or not they have opened the email yet. */
export async function addEngineer(k: Kit, by: Person, body: { email?: unknown; name?: unknown; link?: unknown; certiphase?: unknown }): Promise<void | Handed | { already: true }> {
  const byHand = by.role === 'creator' && !!body.link
  const email = tidyEmail(body.email)
  const firm = await ownFirm(k, by)
  if (by.role !== 'creator' && !firm.free && !paid((await membershipOf(k, { firm: firm.id }))?.status)) throw new Fail('Start your own membership first, then add the other engineers.')
  if (by.role !== 'creator') await notTooMany(k, by)
  const there = await anyone(k, email)
  // somebody who works for the creator, and had only Certiphase: they have both now
  if (by.role === 'creator' && there?.role === 'employee' && there.status === 'active') {
    await setAccess(k, there, { eproject: true }, firm.id)
    return there.agreed_at ? { already: true } : byHand ? linkFor(k, by, there) : sendLink(k, email)
  }
  if (there && !there.agreed_at && there.firm_id === firm.id) return byHand ? linkFor(k, by, there) : sendLink(k, email)
  if (there) throw new Fail('There is already an account with that address.')
  await ask(k, by, email, { role: 'engineer', firm_id: firm.id }, { name: String(body.name ?? '').slice(0, 200) }, byHand)
  await syncFirm(k, firm.id)
  // only where the creator has said so: being added to EProject lets nobody into Certiphase
  if (by.role === 'creator' && body.certiphase === true) await setAccess(k, (await anyone(k, email))!, { certiphase: true }, firm.id)
  if (byHand) return linkFor(k, by, await anyone(k, email))
}

async function ownFirm(k: Kit, by: Person): Promise<Firm> {
  const firm = by.role === 'customer' ? undefined : await firmBy(k, by.firm_id)
  if (!firm || (firm.owner_id !== by.id && by.role !== 'creator')) throw new Fail('Only whoever set up your company’s account can do that.', 403)
  return firm
}

/**
 * Somebody who works for the creator, for the Certiphase section. Only the creator can add them, and nobody pays
 * for them. An engineer in the creator's own company has an account already, and only needs a place in it.
 */
async function addEmployee(k: Kit, by: Person, email: string, body: { name?: unknown; link?: unknown; eproject?: unknown; asks?: unknown; sure?: unknown }): Promise<{ id?: string; already?: true } | ({ id: string } & Handed) | { there: Known }> {
  const byHand = !!body.link
  const send = async (who: Person) => (byHand ? { id: who.id, ...(await linkFor(k, by, who)) } : (await sendLink(k, email), { id: who.id }))
  const there = await anyone(k, email)
  if (there?.role === 'creator') throw new Fail('This is a creator’s own account, which has access already.')
  if (there?.role === 'employee' && there.status !== 'active') throw new Fail('This person is a former employee. Restore their access from their page under Employees.')
  if (there && (await hasNow(k, there)).certiphase) {
    if (there.agreed_at) throw new Fail('This person is already an employee.')
    return send(there)
  }
  if (there) {
    // somebody who uses EProject, and may be a customer: the creator is told whose account it is, and says yes to that
    if (there.firm_id !== by.firm_id && body.sure !== true) {
      if (body.asks !== true) throw new Fail('This email address already has a separate account in the app. Ask the employee for a different address to use for work.')
      return { there: { name: there.name, email: there.email, kind: there.role === 'customer' ? 'customer' : 'engineer', company: (await firmBy(k, there.firm_id))?.name ?? '', open: there.status === 'active' } }
    }
    await setAccess(k, there, { certiphase: true, ...(body.eproject === true ? { eproject: true } : {}) }, by.firm_id)
    return there.agreed_at ? { id: there.id, already: true } : send((await anyone(k, email))!)
  }
  await ask(k, by, email, { role: 'employee' }, { name: String(body.name ?? '').slice(0, 200) }, byHand)
  const made = await anyone(k, email)
  // only where the creator has said so: being added to Certiphase lets nobody into EProject
  if (made && body.eproject === true) await setAccess(k, made, { eproject: true }, by.firm_id)
  return byHand && made ? { id: made.id, ...(await linkFor(k, by, made)) } : { id: made?.id }
}

/** Let one of the firm's engineers in or out. */
export async function setEngineer(k: Kit, by: Person, body: { id?: unknown; on?: unknown }): Promise<void> {
  const firm = await ownFirm(k, by)
  const who = await personBy(k, needId(body.id))
  if (!who || who.firm_id !== firm.id || who.role !== 'engineer') throw new Fail('That engineer is not in your company.', 404)
  if (who.id === firm.owner_id) throw new Fail('That is whoever set up the account, who cannot be taken off it.')
  // one who has Certiphase as well keeps it: that is for the creator to say, on its own
  await setAccess(k, who, { eproject: !!body.on }, firm.id)
}

// ───────────────────────── which of the two apps ─────────────────────────

/** Whether somebody can use each of the two. */
export interface Has {
  certiphase: boolean
  eproject: boolean
}
/** Somebody with an account in EProject, for the creator to say whether they are who was meant. */
export interface Known {
  name: string
  email: string
  kind: 'customer' | 'engineer'
  company: string
  open: boolean
}
async function hasNow(k: Kit, who: Person): Promise<Has> {
  if (who.status !== 'active') return { certiphase: false, eproject: false }
  if (who.role === 'creator') return { certiphase: true, eproject: true }
  const [staff] = await k.db<{ active: boolean }[]>(`cp_staff?id=eq.${who.id}&select=active`)
  return { certiphase: !!staff?.active, eproject: who.role !== 'employee' }
}

/**
 * Let somebody into either of the two, or take it away. The one that is not spoken of stays as it was. With neither,
 * their account is closed. `into`: the company whose jobs they see in EProject, if they have never had an account there.
 */
async function setAccess(k: Kit, who: Person, want: Partial<Has>, into: string | null): Promise<Has> {
  const was = await hasNow(k, who)
  const to = { ...was, ...want }
  if (to.certiphase === was.certiphase && to.eproject === was.eproject) return to
  await k.db('rpc/give_access', { method: 'POST', body: { who: who.id, certiphase: to.certiphase, eproject: to.eproject, company: into } })
  const open = to.certiphase || to.eproject
  // the database stops answering them at once, and this stops them signing in as well
  if (open !== (who.status === 'active')) await k.auth(`admin/users/${who.id}`, { method: 'PUT', body: { ban_duration: open ? 'none' : '876000h' } })
  if (to.eproject !== was.eproject) {
    const now = await personBy(k, who.id)
    for (const firm of new Set([who.firm_id, now?.firm_id])) if (firm) await syncFirm(k, firm)
    if (who.role === 'customer' || now?.role === 'customer') await syncCustomer(k, who.id)
  }
  return to
}

/** Shut a whole company out of EProject, or let it back in. Anybody in it who has Certiphase as well keeps that. */
async function setCompany(k: Kit, firm: Firm, open: boolean): Promise<void> {
  type Mate = Person & { shut_with_firm: boolean }
  for (const who of await k.db<Mate[]>(`profiles?or=(firm_id.eq.${firm.id},was_firm.eq.${firm.id})&select=*`)) {
    const has = await hasNow(k, who)
    // everybody who was shut out with it comes back with it. Not somebody who had been taken off it before
    if (has.eproject === open || (open && !who.shut_with_firm && who.id !== firm.owner_id)) continue
    if (has.certiphase) {
      await setAccess(k, who, { eproject: open }, firm.id)
      if (!open) await k.db(`profiles?id=eq.${who.id}`, { method: 'PATCH', body: { shut_with_firm: true } })
    } else await shut(k, who, !open, true)
  }
  await syncFirm(k, firm.id)
}

/** Close an account, or open it again. The database stops answering them at once; this stops them signing in as well. `withFirm`: only because the whole company is being shut out. */
async function shut(k: Kit, who: Person, closed: boolean, withFirm = false): Promise<void> {
  await k.db(`profiles?id=eq.${who.id}`, { method: 'PATCH', body: { status: closed ? 'removed' : 'active', shut_with_firm: closed && withFirm } })
  await k.auth(`admin/users/${who.id}`, { method: 'PUT', body: { ban_duration: closed ? '876000h' : 'none' } })
}

// ───────────────────────── the creator ─────────────────────────

export async function creatorDoes(k: Kit, by: Person, body: Record<string, unknown>): Promise<unknown> {
  if (by.role !== 'creator') throw new Fail('Only the creator can do that.', 403)
  switch (body.do) {
    case 'invite': {
      const email = tidyEmail(body.email)
      if (body.role === 'employee') return addEmployee(k, by, email, body)
      if (body.role !== 'engineer' && body.role !== 'customer') throw new Fail('Choose whether they are an engineer or a customer.')
      const byHand = !!body.link
      const there = await anyone(k, email)
      if (there && !there.agreed_at && there.role === body.role) {
        // asked before, and not joined yet: ask again, on whatever terms are chosen now
        if (there.role === 'customer') await k.db(`profiles?id=eq.${there.id}`, { method: 'PATCH', body: { free: !!body.free } })
        else if ((await firmBy(k, there.firm_id))?.owner_id === there.id) await k.db(`firms?id=eq.${there.firm_id}`, { method: 'PATCH', body: { free: !!body.free } })
        return byHand ? linkFor(k, by, there) : sendLink(k, email)
      }
      const theirs = there?.role === 'engineer' ? await firmBy(k, there.firm_id) : undefined
      if (there && !there.agreed_at && (there.role === 'customer' || theirs?.owner_id === there.id)) {
        // a sign-up of the other kind that nobody ever finished: there is nothing in it, unless AI credit has been put in for them already
        const credit = await k.db<{ pence: number }[]>(`ai_credit?${theirs ? `firm_id=eq.${theirs.id}` : `customer_id=eq.${there.id}`}&select=pence`)
        if (credit.reduce((n, x) => n + Number(x.pence), 0) > 0) throw new Fail(`They were already asked, as ${theirs ? 'an engineer' : 'a customer'}, and have AI credit. Change it on their own page, under Change details, and they keep it.`)
        await k.auth(`admin/users/${there.id}`, { method: 'DELETE' })
        if (theirs) await k.db(`firms?id=eq.${theirs.id}`, { method: 'DELETE' })
      } else if (there?.role === 'employee') throw new Fail('This person is a Certiphase employee. To let them use EProject as well, turn it on for them under Access.')
      else if (there) throw new Fail('There is already an account with that address.')
      await ask(k, by, email, { role: body.role, free: !!body.free }, { name: String(body.name ?? '').slice(0, 200), company: String(body.company ?? '').slice(0, 200) }, byHand)
      return byHand ? linkFor(k, by, await anyone(k, email)) : undefined
    }
    case 'link':
      return linkFor(k, by, await personBy(k, needId(body.id)))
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
        return setCompany(k, firm, !closed)
      }
      const who = await personBy(k, needId(body.id))
      if (!who) throw new Fail('That person could not be found.', 404)
      if (who.role === 'creator') throw new Fail('You cannot remove yourself.')
      await shut(k, who, closed)
      if (who.role === 'customer') return syncCustomer(k, who.id)
      // an employee is in nobody's firm, and nothing is paid for them
      return who.firm_id ? syncFirm(k, who.firm_id) : undefined
    }
    case 'access': {
      // one of the two apps, or both: whichever is not named stays as it was
      const who = await personBy(k, needId(body.id))
      if (!who) throw new Fail('That person could not be found.', 404)
      if (who.role === 'creator') throw new Fail('The creator always has access to both.')
      const want: Partial<Has> = {}
      for (const app of ['certiphase', 'eproject'] as const) if (typeof body[app] === 'boolean') want[app] = body[app]
      const firm = await firmBy(k, who.firm_id ?? who.was_firm ?? null)
      if (want.eproject !== undefined && firm && firm.owner_id === who.id && firm.id !== by.firm_id) {
        // whoever a company belongs to takes everybody in it along, as they do under People. Certiphase first, if they are to have that: it is kept
        if (want.certiphase) await setAccess(k, who, { certiphase: true }, by.firm_id)
        await setCompany(k, firm, want.eproject)
        return setAccess(k, (await personBy(k, who.id))!, want, by.firm_id)
      }
      return setAccess(k, who, want, by.firm_id)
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
    case 'edit-package': {
      // the words and the dates: what they pay is what they said yes to, so that is not changed under them
      const p = (await k.db<Package[]>(`packages?id=eq.${needId(body.id)}&select=*`))[0]
      if (!p) throw new Fail('That package could not be found.', 404)
      const name = String(body.name ?? '').trim().slice(0, 120)
      if (!name) throw new Fail('Give the package a name, so they know what it is.')
      const months = Number(body.months)
      await k.db(`packages?id=eq.${p.id}`, {
        method: 'PATCH',
        body: {
          name,
          covers: String(body.covers ?? '').slice(0, 2000),
          test_every_months: Number.isInteger(months) && months > 0 && months <= 240 ? months : null,
          next_test: /^\d{4}-\d\d-\d\d$/.test(String(body.next ?? '')) ? body.next : null,
        },
      })
      return undefined
    }
    case 'change': {
      const who = await personBy(k, needId(body.id))
      if (!who) throw new Fail('That person could not be found.', 404)
      // the creator's own is changed under Account
      if (who.role === 'creator' && who.id !== by.id) throw new Fail('That is another creator’s own account.', 403)
      if (who.role === 'employee' && body.role && body.role !== 'employee') throw new Fail('This person is a Certiphase employee. Change their access from their page in the Certiphase section.')
      const email = tidyEmail(body.email)
      if (email !== who.email) {
        if (await anyone(k, email)) throw new Fail('There is already an account with that address.')
        // for somebody who has joined, it is what they sign in with from now on. It counts at once: there may be nobody to email it to
        await k.auth(`admin/users/${who.id}`, { method: 'PUT', body: { email, ...(who.agreed_at ? { email_confirm: true } : {}) } })
        // what was shared with the address before was meant for this person
        await k.db('rpc/address_moved', { method: 'POST', body: { was: who.email, now_is: email } })
      }
      await k.db(`profiles?id=eq.${who.id}`, { method: 'PATCH', body: { name: String(body.name ?? '').trim().slice(0, 200), phone: String(body.phone ?? '').trim().slice(0, 60) } })
      if (who.role !== 'creator' && (body.role === 'engineer' || body.role === 'customer')) {
        const why = await k.db<string | null>('rpc/change_kind', { method: 'POST', body: { who: who.id, kind: body.role } })
        if (why) throw new Fail(why)
        if (who.role === 'engineer' && body.role === 'customer' && (await firmBy(k, who.firm_id))) await syncFirm(k, who.firm_id!)
      }
      const firm = await firmBy(k, (await personBy(k, who.id))?.firm_id ?? null)
      const company = String(body.company ?? '').trim().slice(0, 200)
      if (firm?.owner_id === who.id && company && company !== firm.name) {
        const had = (await k.db<{ company: Row }[]>(`firms?id=eq.${firm.id}&select=company`))[0]
        await k.db(`firms?id=eq.${firm.id}`, { method: 'PATCH', body: { name: company, company: { ...had?.company, name: company } } })
      }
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
