// The way to the account system: signing in and out, and asking the server for things.

import { createClient, isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js'
import { whatWentWrong } from '../features/feedback'
import { useStore } from '../model/store'
import { SERVER } from './config'
import { type Prices, type Standing, useAccount } from './state'

/** What the address said when the page was opened, before the sign-in library tidies it away. */
const opened = typeof location === 'undefined' ? '' : location.hash
const fromEmail = /[#&]type=(invite|recovery)\b/.test(opened)
/** The code in a link that the creator sent them. */
const code = /^#join=([\w-]+)$/.exec(opened)?.[1]
/** Set while somebody who followed one still has a password to choose, in case the page is opened again first. */
const CHOOSE = 'eproject-choose'
/** Why a link from an email did not work, if it did not. */
export const linkTrouble = /[#&]error/.test(opened) ? 'That link has been used already, or is too old. Sign in below, or ask for a new one.' : undefined

export const db: SupabaseClient = createClient(SERVER.url, SERVER.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'eproject-account' } })

/** The address the app is at, to come back to from an email. */
export const here = () => `${location.origin}${location.pathname}`

const KEEP = 'eproject-standing'
/** How long somebody can carry on with no signal before they have to be back online. */
const TRUST = 21 * 86400000

const remembered = (id: string): Standing | undefined => {
  try {
    const x = JSON.parse(localStorage.getItem(KEEP) ?? '') as { at: number; me: Standing }
    return x.me.id === id && Date.now() - x.at < TRUST ? x.me : undefined
  } catch {
    return undefined
  }
}

/** Words for something that went wrong, for the person it happened to. */
export function sorry(e: unknown): string {
  const said = e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e))
  if (/not authorized/i.test(said) && /email/i.test(said)) return 'Emails cannot be sent to that address yet. Ask your electrician, or whoever runs the app, for a link to join with.'
  if (/fetch|network|load failed/i.test(said)) return 'There is no connection just now. Try again when you have signal.'
  if (/invalid login credentials/i.test(said)) return 'That email address and password do not go together.'
  if (/email not confirmed/i.test(said)) return 'You have not confirmed your email address yet. Open the email we sent you and press the link in it.'
  if (/banned/i.test(said)) return 'This account has been closed.'
  if (/rate limit|too many|security purposes/i.test(said)) return 'That has been tried a few times. Wait a minute, then try again.'
  if (/password/i.test(said) && /weak|short|least|characters/i.test(said)) return 'Choose a longer password: at least 8 characters.'
  if (/different from the old/i.test(said)) return 'That is the password you had before. Choose a new one.'
  return whatWentWrong(e)
}

/** What the database says about where they stand. Undefined: it could not be reached. `out`: the sign-in is no longer good. */
async function standingNow(): Promise<Standing | null | undefined | 'out'> {
  for (let go = 1; ; go++) {
    const { data, error } = await db.rpc('standing')
    if (!error) return (data as Standing | null) ?? null
    if ((error.code !== 'PGRST301' && error.code !== 'PGRST303') || go === 2) return undefined
    // turned away. Where the clock is slow, a pass that has run out still looks good to the device: it gets a new one, and asks again
    const { error: no } = await db.auth.refreshSession()
    if (no) return isAuthRetryableFetchError(no) ? undefined : 'out'
  }
}

/** Who was signed in here last. With no signal the sign-in cannot be renewed, and it says nobody is: they still are. */
const signedInHere = (): string | undefined => {
  try {
    return (JSON.parse(localStorage.getItem('eproject-account') ?? '') as { user?: { id?: string } }).user?.id
  } catch {
    return undefined
  }
}

/**
 * Somebody else has signed in on this device, in another tab: what is on this page belongs to whoever was here
 * before, and none of it may go to theirs. It starts again from the top, as the other person's.
 */
function notTheirs(id: string | undefined): boolean {
  const was = useAccount.getState().me?.id
  if (!id || !was || was === id) return false
  location.reload()
  return true
}

/** Find out again where they stand, and show the right screens for it. */
export async function check(): Promise<Standing | undefined> {
  const { data } = await db.auth.getSession()
  const id = data.session?.user.id ?? signedInHere()
  if (notTheirs(id)) return undefined
  const signIn = () => {
    chosen()
    useAccount.setState({ phase: 'out', me: undefined })
    return undefined
  }
  if (!id) return signIn()
  const now = data.session ? await standingNow() : undefined
  if (now === 'out') return signIn()
  if (now && now.id !== id && notTheirs(now.id)) return undefined
  if (now === null || now?.status === 'removed') {
    useAccount.setState({ phase: 'closed', me: undefined })
    return undefined
  }
  const me = now ?? remembered(id)
  if (!me) {
    useAccount.setState({ phase: 'out', offline: true })
    return undefined
  }
  if (now) localStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), me: now }))
  // an electrician who has not paid can look at and print all they have, and change none of it
  useStore.setState({ locked: me.role !== 'customer' && !me.may })
  useAccount.setState({ me, offline: !now, phase: useAccount.getState().phase === 'new' || !me.agreed ? 'new' : 'in' })
  return me
}

let begun = false
export async function begin(): Promise<void> {
  if (begun) return
  begun = true
  addEventListener('hashchange', () => location.hash.startsWith('#join=') && location.reload())
  void db
    .from('prices')
    .select('*')
    .single()
    .then(({ data: p }) => p && useAccount.setState({ prices: p as Prices }))
  if (code) return useAccount.setState({ phase: 'link' })
  if (fromEmail || localStorage.getItem(CHOOSE)) useAccount.setState({ phase: 'new' })
  db.auth.onAuthStateChange((event, session) => {
    // nothing more may be asked of the library from in here, so it is left until it has finished
    if (session) setTimeout(() => notTheirs(session.user.id), 0)
    if (event === 'PASSWORD_RECOVERY') useAccount.setState({ phase: 'new' })
    if (event === 'SIGNED_OUT') setTimeout(() => useAccount.getState().phase === 'in' && location.reload(), 0)
  })
  await check()
  if (/^#(access_token|error)/.test(opened)) history.replaceState(null, '', here() + location.search)
}

/** Whose link it is, and who is signed in here already, if that is somebody else. */
export async function whoseLink(): Promise<{ name: string; email: string; kind: 'join' | 'password'; instead?: string }> {
  const who = await ask<{ name: string; email: string; kind: 'join' | 'password' }>('join', { code })
  const here = (await db.auth.getSession()).data.session?.user.email
  return { ...who, instead: here && here !== who.email ? here : undefined }
}

/** Sign in with the link, and start again from the top: what is on the device is kept apart for each person. */
export async function followLink(): Promise<void> {
  const { token_hash, type } = await ask<{ token_hash: string; type: 'invite' | 'recovery' }>('join', { code, go: true })
  const { error } = await db.auth.verifyOtp({ token_hash, type })
  if (error) throw error
  localStorage.setItem(CHOOSE, '1')
  leaveLink()
}
export const leaveLink = () => {
  history.replaceState(null, '', here())
  location.reload()
}
export const chosen = () => localStorage.removeItem(CHOOSE)

/** Ask the server to do something. What it says back when it will not is in words for the person. */
export async function ask<T = { ok?: boolean; url?: string; done?: boolean }>(fn: 'billing' | 'people' | 'join', body: Record<string, unknown>): Promise<T> {
  const { data } = await db.auth.getSession()
  const r = await fetch(`${SERVER.url}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVER.key, authorization: `Bearer ${data.session?.access_token ?? ''}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const got = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new Error(got.error ?? 'Something went wrong at our end. Please try again in a minute.')
  return got
}

/** Off to the card company's page, or straight on if there turns out to be nothing to pay. */
export async function toPay(body: Record<string, unknown>): Promise<void> {
  const { url } = await ask('billing', body)
  if (url) location.assign(url)
  else await check()
}

/** Back from paying. The card company tells the server in its own time, so it may take a few seconds to show. */
export async function backFromPaying(): Promise<string | undefined> {
  const q = new URLSearchParams(location.search)
  const paid = q.get('paid')
  const request = q.get('request')
  if (q.has('back')) {
    // from the page for cards and receipts, where they may have changed something
    history.replaceState(null, '', here())
    setTimeout(() => void check(), 1500)
    return undefined
  }
  if (!paid && !request) return undefined
  history.replaceState(null, '', here())
  if (paid === '0') return 'Nothing has been paid.'
  for (let go = 0; go < 10; go++) {
    if (request) {
      const { data } = await db.from('requests').select('status').eq('id', request).maybeSingle()
      if (data && data.status !== 'draft') return 'Your request has been sent.'
      if (go === 4) return 'If you have paid, your request will show as sent in a minute.'
    } else {
      const me = await check()
      if (me?.may) return go || me.membership ? 'Your membership is up to date. Thank you.' : undefined
    }
    await new Promise((r) => setTimeout(r, 1200))
  }
  return 'Your payment has not reached us yet. It can take a few minutes: this page will catch up by itself.'
}

export async function leave(): Promise<void> {
  localStorage.removeItem(KEEP)
  chosen()
  await db.auth.signOut({ scope: 'local' })
  location.replace(here())
}
