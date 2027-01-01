// The way to the account system: signing in and out, and asking the server for things.

import { createClient, isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js'
import { whatWentWrong } from '../features/feedback'
import { notBackHere, useStore } from '../model/store'
import { STANDING } from '../platform/been'
import { signedInAs } from '../platform/me'
import { SERVER } from './config'
import { setSide, watchAddress } from './side'
import { MADE_UP, onlyLooks, onTeam, pounds, type Prices, type Standing, useAccount } from './state'

/** What the address said when the page was opened, before the sign-in library tidies it away. */
const opened = typeof location === 'undefined' ? '' : location.hash
const fromEmail = /[#&]type=(invite|recovery)\b/.test(opened)
/** The code in a link that the creator sent them. */
const code = /^#join=([\w-]+)$/.exec(opened)?.[1]
/** Set while somebody who followed one still has a password to choose, in case the page is opened again first. */
const CHOOSE = 'eproject-choose'
/** Why a link from an email did not work, if it did not. */
export const linkTrouble = /[#&]error/.test(opened) ? 'That link has been used already, or is too old. Sign in below, or ask for a new one.' : undefined

/** Something that answers as the account system does, with nobody real in it. */
export interface MadeUp {
  db: SupabaseClient
  ask(fn: string, body: Record<string, unknown>): unknown
  /** The same, for what is answered a line at a time. Without it there is nothing of that sort to be asked. */
  live?(fn: string, body: Record<string, unknown>, hear: (line: Record<string, unknown>) => void, stop: AbortController): Promise<void>
  /** Signing out, as somebody who is made up. */
  leave?(): Promise<void>
  /** Whether this is the number of something in it. Most begin with MADE_UP, but what is written on the device is numbered there. */
  knows?(id: string): boolean
}
/** The parts of the server that can be asked for something. */
type Fn = 'billing' | 'people' | 'join' | 'board' | 'chat'
const AT_OURS = 'Something went wrong at our end. Try again in a minute.'
let madeUp: MadeUp | undefined
/** The last one there was: something begun in it may still be going on after it has been left. */
let latest: MadeUp | undefined

const NUMBER = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g
/** Nobody real has one of these: they are kept for writing examples with. */
const FOR_EXAMPLE = /@([\w-]+\.)*example(\.(com|net|org))?$/i
const madeUpIn = (x: unknown): boolean => (typeof x === 'string' ? x.includes(MADE_UP) : Array.isArray(x) && x.some(madeUpIn))
/** Whose it is and what it is about, never what is inside a job: they may have kept one from a demo, and it is theirs. */
const aboutMadeUp = (body: unknown): boolean => [body].flat().some((row) => !!row && typeof row === 'object' && Object.values(row).some(madeUpIn))
const NOT_SENT = 'That was for somebody made up, so it has not been sent.'
/** Those of its functions that only look something up. Any other may change something, so it is waited for until it is known to have got there. */
export const LOOKS = /\/rpc\/(standing|waiting|asking|contacts|access_list|every_note|new_notes|my_customers|my_electricians|ai_money|feedback_key_state|cp_pull|cp_measures|cp_away|cp_accounts)\b/
/** How the sign-in stands. That is looked after whoever is here, and is for no page of anybody's. The company's own lists are looked at again once it is them who is here. */
const SIGN_IN = /\/auth\//
/** As a browser puts it, which everything that asks is ready for. */
const NO_SIGNAL = 'Failed to fetch'

/** These say that there is nothing more to come, and an answer cannot be put together again with one of them, though browsers give it something empty to be read. */
const NO_MORE = [204, 205, 304]
/** An answer once all of it is here: with a poor signal the rest of a long one can come long after its beginning. What is told a line at a time is not waited for. */
async function whole(r: Response): Promise<Response> {
  if (!r.body || NO_MORE.includes(r.status) || /event-stream/.test(r.headers.get('content-type') ?? '')) return r
  return new Response(await r.arrayBuffer(), { status: r.status, statusText: r.statusText, headers: r.headers })
}
/** How many things the real account has been asked for and has not answered yet, and how many of them are something that is being sent to it. */
let asked = 0
let sending = 0
/** Whoever is waiting for something that they looked up, each to be told that nothing is coming. */
const waiting = new Set<() => void>()
/**
 * The only way out to the real account. Whatever is about somebody made up goes no further: a page that was still busy with
 * something as a demo was left would otherwise finish it here, where everybody is real. Nor is anything looked up here for a
 * page while somebody made up is there: it would put the person's own people and jobs in a demo. With a poor signal an answer
 * can come long after it was asked for, so whoever is still waiting for one as they come in is told that there is no signal.
 */
const out: typeof fetch = async (input, init) => {
  const address = input instanceof Request ? input.url : String(input)
  if (madeUpIn(address) || (latest?.knows && address.match(NUMBER)?.some(latest.knows))) throw new Error(NOT_SENT)
  const body = init?.body
  if (typeof body === 'string' && body.includes(MADE_UP) && aboutMadeUp(JSON.parse(body))) throw new Error(NOT_SENT)
  const signIn = SIGN_IN.test(address)
  const sends = !/^(GET|HEAD)$/.test(init?.method ?? 'GET') && !LOOKS.test(address) && !signIn
  const looks = !sends && !signIn
  if (looks && madeUp) throw new TypeError(NO_SIGNAL)
  let stop = () => {}
  const stopped = new Promise<never>((_, no) => (stop = () => no(new TypeError(NO_SIGNAL))))
  asked++
  if (sends) sending++
  if (looks) waiting.add(stop)
  try {
    return await Promise.race([fetch(input, init).then(whole), stopped])
  } catch (e) {
    // a device with no signal at all knows it. Left to itself, what looks something up tries three times more, and a page says that it is loading for seven seconds
    if (looks && e instanceof TypeError && navigator.onLine === false) throw Object.assign(new TypeError(e.message), { code: 'ABORT_ERR' })
    throw e
  } finally {
    waiting.delete(stop)
    asked--
    if (sends) sending--
  }
}
/**
 * Once the real account has answered all that it was asked, and nothing more has been asked straight after. What has only been looked
 * up is not waited for long: where the signal is poor it may never come. False: something is still being sent there after all this time.
 */
export async function quiet(): Promise<boolean> {
  const from = Date.now()
  for (let n = 0; n < 3; n = asked ? 0 : n + 1) {
    const been = Date.now() - from
    if (been > 3000 && !sending) return true
    if (been > 8000) return false
    await new Promise((r) => setTimeout(r, 25))
  }
  return true
}

const real: SupabaseClient = createClient(SERVER.url, SERVER.key, { global: { fetch: out }, auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'eproject-account' } })
/** What every page asks. While a demo plays it is one that was made up for it, and the real one is not asked for anything. */
export let db: SupabaseClient = real

let turns = 0
/** Another number each time another account is asked, for whatever goes on by itself: what was begun in one is not gone on with in the next. */
export const whichAccount = (): number => turns
/** Ask that one from now on, or with nothing given the real one again. */
export function pretend(x?: MadeUp): void {
  turns++
  madeUp = x
  latest = x ?? latest
  db = x?.db ?? real
  if (x) for (const stop of waiting) stop()
}

/** The address the app is at, to come back to from an email. */
export const here = () => `${location.origin}${location.pathname}`

/** How long somebody can carry on with no signal before they have to be back online. */
const TRUST = 21 * 86400000

/** What whoever is signed in here was the last time that was known, before it can be asked again. */
export const lastRole = (): Standing['role'] | undefined => {
  try {
    return (JSON.parse(localStorage.getItem(STANDING) ?? '') as { me: Standing }).me.role
  } catch {
    return undefined
  }
}
const remembered = (id: string): Standing | undefined => {
  try {
    const x = JSON.parse(localStorage.getItem(STANDING) ?? '') as { at: number; me: Standing }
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
    const { data, error } = await real.rpc('standing')
    if (!error) return (data as Standing | null) ?? null
    if ((error.code !== 'PGRST301' && error.code !== 'PGRST303') || go === 2) return undefined
    // turned away. Where the clock is slow, a pass that has run out still looks good to the device: it gets a new one, and asks again
    const { error: no } = await real.auth.refreshSession()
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
  if (madeUp) return false
  const was = useAccount.getState().me?.id
  if (!id || !was || was === id) return false
  location.reload()
  return true
}

/** Nothing of the company's stays on a device that nobody is signed in on, or that belongs to somebody who has left. */
async function putAway(id: string, forGood: boolean): Promise<void> {
  const slow = new Promise<void>((done) => setTimeout(done, 2500))
  await Promise.race([slow, import('../certiphase/data/store').then((m) => m.putAway(id, forGood)).catch(() => {})])
}

/** Find out again where they stand, and show the right screens for it. */
export async function check(): Promise<Standing | undefined> {
  // who is signed in for a demo is not up to the account
  const demo = madeUp
  if (demo) {
    const { data } = await db.rpc('standing')
    if (data && madeUp === demo) {
      useStore.setState({ locked: onlyLooks(data as Standing) })
      useAccount.setState({ me: data as Standing })
    }
    return useAccount.getState().me
  }
  // somebody made up may come in their place while the account is still being asked. Neither is then to be taken for the other
  const turn = turns
  const { data } = await real.auth.getSession()
  if (turn !== turns) return undefined
  const id = data.session?.user.id ?? signedInHere()
  if (notTheirs(id)) return undefined
  const signIn = () => {
    chosen()
    useAccount.setState({ phase: 'out', me: undefined })
    return undefined
  }
  if (!id) return signIn()
  const now = data.session ? await standingNow() : undefined
  if (turn !== turns) return undefined
  if (now === 'out') return signIn()
  if (now && now.id !== id && notTheirs(now.id)) return undefined
  if (now === null || now?.status === 'removed') {
    useAccount.setState({ phase: 'closed', me: undefined })
    void putAway(id, true)
    return undefined
  }
  const me = now ?? remembered(id)
  // they could go into Certiphase the last time they were here, and cannot any more
  if (now && !onTeam(now) && onTeam(useAccount.getState().me ?? remembered(id))) void putAway(id, true)
  if (!me) {
    useAccount.setState({ phase: 'out', offline: true })
    return undefined
  }
  letIn(me, !now)
  // for when there is no signal. Where the browser has no room, or keeps nothing, they are in all the same
  if (now)
    try {
      localStorage.setItem(STANDING, JSON.stringify({ at: Date.now(), me: now }))
    } catch {
      // asked for again next time
    }
  return me
}
function letIn(me: Standing, offline: boolean): void {
  useStore.setState({ locked: onlyLooks(me) })
  signedInAs(me.name)
  useAccount.setState({ me, offline, phase: useAccount.getState().phase === 'new' || !me.agreed ? 'new' : 'in' })
}

let begun = false
export async function begin(): Promise<void> {
  if (begun) return
  begun = true
  addEventListener('hashchange', () => location.hash.startsWith('#join=') && location.reload())
  watchAddress()
  void db
    .from('prices')
    .select('*')
    .single()
    .then(({ data: p }) => p && useAccount.setState({ prices: p as Prices }))
  if (code) return useAccount.setState({ phase: 'link' })
  if (fromEmail || choosing()) useAccount.setState({ phase: 'new' })
  real.auth.onAuthStateChange((event, session) => {
    // nothing more may be asked of the library from in here, so it is left until it has finished
    if (session) setTimeout(() => notTheirs(session.user.id), 0)
    if (event === 'PASSWORD_RECOVERY') useAccount.setState({ phase: 'new' })
    if (event === 'SIGNED_OUT') setTimeout(() => useAccount.getState().phase === 'in' && location.reload(), 0)
  })
  // somebody known here goes straight in, and is asked about while they get on: in a cellar with no signal the
  // sign-in library goes on trying for nearly half a minute before it says so
  const id = opened ? undefined : signedInHere()
  const known = id && remembered(id)
  if (known) {
    letIn(known, !navigator.onLine)
    void check()
    return
  }
  await check()
  if (/^#(access_token|error)/.test(opened)) history.replaceState(null, '', here() + location.search)
}

/** `team`: they work for the creator, so the pages they join by are Certiphase's own. */
export interface Whose {
  name: string
  email: string
  kind: 'join' | 'password'
  team?: boolean
  instead?: string
}
/** Whose link it is, and who is signed in here already, if that is somebody else. */
export async function whoseLink(): Promise<Whose> {
  const who = await ask<Omit<Whose, 'instead'>>('join', { code })
  const here = (await db.auth.getSession()).data.session?.user.email
  return { ...who, instead: here && here !== who.email ? here : undefined }
}

/** Sign in with the link, and start again from the top: what is on the device is kept apart for each person. */
export async function followLink(team = false): Promise<void> {
  const { token_hash, type } = await ask<{ token_hash: string; type: 'invite' | 'recovery' }>('join', { code, go: true })
  const { error } = await db.auth.verifyOtp({ token_hash, type })
  if (error) throw error
  try {
    localStorage.setItem(CHOOSE, '1')
  } catch {
    // the link says so too, for as long as this page is up
  }
  if (team) setSide('certiphase')
  leaveLink()
}
export const leaveLink = () => {
  history.replaceState(null, '', here())
  location.reload()
}
const choosing = (): boolean => {
  try {
    return !!localStorage.getItem(CHOOSE)
  } catch {
    return false
  }
}
export const chosen = (): void => {
  try {
    localStorage.removeItem(CHOOSE)
  } catch {
    // nothing was kept there either
  }
}

/** Ask the server to do something. What it says back when it will not is in words for the person. */
export async function ask<T = { ok?: boolean; url?: string; done?: boolean }>(fn: Fn, body: Record<string, unknown>): Promise<T> {
  if (madeUp) return madeUp.ask(fn, body) as T
  const r = await post(fn, body)
  const got = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new Refused(got.error ?? AT_OURS, r.status)
  return got
}
async function post(fn: Fn, body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  if (madeUp) throw new Error('There is nothing of this in a demo.')
  if (Object.values(body).some((x) => typeof x === 'string' && FOR_EXAMPLE.test(x.trim()))) throw new Error('That address is only for examples, so nothing has been sent to it.')
  const { data } = await real.auth.getSession()
  return out(`${SERVER.url}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVER.key, authorization: `Bearer ${data.session?.access_token ?? ''}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
}

/** What the server says when it will not, with the number it says it under. */
export class Refused extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}
/** The server says something every ten seconds, if only that it is still there. Silent for longer than this, the line is dead. */
const SILENT = 32000
/** Ask for something that is answered a line at a time. `hear` is given each one as it comes. It is over when they have all come, or when the line goes dead. */
export async function askLive(fn: Fn, body: Record<string, unknown>, hear: (line: Record<string, unknown>) => void, stop: AbortController): Promise<void> {
  if (madeUp?.live) return madeUp.live(fn, body, hear, stop)
  const r = await post(fn, body, stop.signal)
  if (!/event-stream/.test(r.headers.get('content-type') ?? '')) {
    const got = (await r.json().catch(() => ({}))) as { error?: string }
    throw new Refused(got.error ?? AT_OURS, r.status)
  }
  const reader = r.body!.getReader()
  const words = new TextDecoder()
  let left = ''
  let quiet: ReturnType<typeof setTimeout> | undefined
  const heard = () => {
    clearTimeout(quiet)
    quiet = setTimeout(() => stop.abort(), SILENT)
  }
  heard()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      heard()
      left += words.decode(value, { stream: true })
      const all = left.split('\n\n')
      left = all.pop()!
      for (const x of all) if (x.startsWith('data: ')) hear(JSON.parse(x.slice(6)) as Record<string, unknown>)
    }
  } finally {
    clearTimeout(quiet)
    void reader.cancel().catch(() => {})
  }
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
  const credit = q.get('credit')
  if (q.has('back')) {
    // from the page for cards and receipts, where they may have changed something
    history.replaceState(null, '', here())
    setTimeout(() => void check(), 1500)
    return undefined
  }
  if (credit) {
    history.replaceState(null, '', here())
    if (credit === '0') return 'Nothing has been paid.'
    const { lookForAi } = await import('../ai/ask')
    for (let go = 0; go < 4; go++) {
      try {
        // asking for no amount has the server look for whatever has been paid that it has not been told of yet
        await ask('billing', { do: 'ai-credit' })
        const can = await lookForAi()
        if (can?.pence !== undefined) return `Your credit is in. You have ${pounds(Math.round(can.pence))} for the AI.`
      } catch {
        // it is asked again
      }
      await new Promise((r) => setTimeout(r, 1500))
    }
    return 'Your payment has not reached us yet. It can take a few minutes, and then it shows on your Account page.'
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
  if (madeUp?.leave) return madeUp.leave()
  if (madeUp) return useStore.getState().toast('This is the demo, so there is nobody to sign out. You are still signed in to your own account.', 6000)
  const { me } = useAccount.getState()
  if (me && onTeam(me)) await putAway(me.id, false)
  chosen()
  // signing in again starts at the beginning, not on the page where Sign out is
  notBackHere()
  try {
    localStorage.removeItem(STANDING)
  } catch {
    // nothing was kept there either
  }
  await db.auth.signOut({ scope: 'local' })
  location.replace(here())
}
