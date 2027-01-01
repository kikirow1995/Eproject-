// What every server function needs: the database, who is asking, and the card company. Nothing is
// brought in from outside, so there is nothing to go out of date, and the tests can stand in for both.
// (The one thing that is, the kit for talking to Claude, is only for the function "board".)

/** Something to tell the person, in words they can use. Anything else that goes wrong is kept to the log. */
export class Fail extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

/** A card that would not pay. */
export class CardRefused extends Fail {
  /** Their bank wants them to say that it is them, which can only be done on the card company's own page. */
  bank: boolean
  /** What the payment goes by at the card company, if it got as far as being one. */
  payment?: string
  constructor(message: string, bank: boolean, payment?: string) {
    super(message, 402)
    this.bank = bank
    this.payment = payment
  }
}

export type Row = Record<string, unknown>
export type Params = { [key: string]: string | number | boolean | undefined | null | Params | (string | number | Params)[] }

export interface Person {
  id: string
  /** An employee works for the creator, and is only let into the Certiphase section. */
  role: 'creator' | 'engineer' | 'customer' | 'employee'
  email: string
  name: string
  status: string
  free: boolean
  firm_id: string | null
  /** When they agreed to the terms, which is when they first came in. */
  agreed_at: string | null
  /** The company they were in, in EProject, for somebody who has only Certiphase now. */
  was_firm?: string | null
}
export interface Firm {
  id: string
  name: string
  owner_id: string | null
  free: boolean
}
export interface Membership {
  id: string
  firm_id: string | null
  customer_id: string | null
  stripe_customer: string | null
  stripe_subscription: string | null
  status: string
  seats: number
  /** It stops at the end of the month that has been paid for. */
  ending?: boolean
  /** What is known of the card that pays. */
  card?: Card | null
}
export interface Card {
  brand: string
  last4: string
  month: number
  year: number
}

export const paid = (status: string | undefined | null) => status === 'active' || status === 'trialing' || status === 'past_due'

/** How the card company wants what it is sent: a[b][0][c]=d. */
export function encode(params: Params, under = ''): string {
  const out: string[] = []
  for (const [k, v] of Object.entries(params)) {
    const key = under ? `${under}[${k}]` : k
    if (v === undefined || v === null) continue
    if (Array.isArray(v)) v.forEach((x, i) => out.push(typeof x === 'object' ? encode(x, `${key}[${i}]`) : `${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(x))}`))
    else if (typeof v === 'object') out.push(encode(v, key))
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`)
  }
  return out.filter(Boolean).join('&')
}

/** Which version of the card company's own kit everything here is written for. */
export const CARD_VERSION = '2025-03-31.basil'

export interface Kit {
  env(name: string): string | undefined
  /** Read or write the database with every right there is: always after checking who is asking. */
  db<T = Row[]>(path: string, init?: { method?: string; body?: unknown }): Promise<T>
  /** One of the files that are kept, whoever's it is: always after checking who is asking. */
  file(path: string): Promise<Response | undefined>
  /** Take files away. One that is not there is no trouble. */
  noFiles(paths: string[]): Promise<void>
  auth<T = Row>(path: string, init?: { method?: string; body?: unknown; token?: string }): Promise<T>
  stripe<T = Row>(method: 'GET' | 'POST' | 'DELETE', path: string, params?: Params, once?: string): Promise<T>
  /** Where to come back to after paying. */
  home: string
  origins: string[]
}

export function makeKit(env: (name: string) => string | undefined, go: typeof fetch = fetch): Kit {
  const base = env('SUPABASE_URL') ?? ''
  // the key goes by one of two names, depending on how old the project is
  const keyOf = () => {
    const set = env('SUPABASE_SECRET_KEYS')
    if (set) {
      try {
        const all = JSON.parse(set) as Record<string, string>
        const one = all.default ?? Object.values(all)[0]
        if (one) return one
      } catch {
        // not in that form: the older name is used
      }
    }
    return env('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  }
  const key = keyOf()
  // only the older kind of key is also a pass in its own right
  const pass: Record<string, string> = key.startsWith('ey') ? { apikey: key, authorization: `Bearer ${key}` } : { apikey: key }
  const origins = (env('APP_URL') ?? '')
    .split(',')
    .map((x) => x.trim().replace(/\/+$/, ''))
    .filter(Boolean)
  const read = async (r: Response) => {
    const text = await r.text()
    if (!text) return undefined
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  return {
    env,
    home: origins[0] ?? '',
    origins,
    async db(path, init = {}) {
      const r = await go(`${base}/rest/v1/${path}`, {
        method: init.method ?? 'GET',
        headers: { ...pass, 'content-type': 'application/json', prefer: 'return=representation' },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      })
      const got = await read(r)
      if (!r.ok) throw new Error(`database ${init.method ?? 'GET'} ${path.split('?')[0]}: ${r.status} ${JSON.stringify(got)}`)
      return got
    },
    async file(path) {
      // this part of the server wants the key by both names
      const r = await go(`${base}/storage/v1/object/authenticated/files/${path}`, { headers: { apikey: key, authorization: `Bearer ${key}` } })
      if (!r.ok) return void (await r.body?.cancel())
      return new Response(r.body, { headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } })
    },
    async noFiles(paths) {
      const r = await go(`${base}/storage/v1/object/files`, { method: 'DELETE', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: paths }) })
      if (!r.ok) throw new Error(`storage DELETE: ${r.status} ${await r.text()}`)
      await r.body?.cancel()
    },
    async auth(path, init = {}) {
      const r = await go(`${base}/auth/v1/${path}`, {
        method: init.method ?? 'GET',
        headers: { ...pass, 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      })
      const got = (await read(r)) as Row | undefined
      if (!r.ok) throw Object.assign(new Error(`sign-in service ${path.split('?')[0]}: ${r.status} ${JSON.stringify(got)}`), { code: got?.error_code ?? got?.code, http: r.status })
      return got as never
    },
    async stripe(method, path, params = {}, once) {
      const secret = env('STRIPE_SECRET_KEY')?.trim()
      if (!secret) throw new Fail('Card payments have not been set up yet.', 503)
      const body = encode(params)
      const r = await go(`${env('STRIPE_API') ?? 'https://api.stripe.com'}/v1/${path}${method === 'GET' && body ? `?${body}` : ''}`, {
        method,
        headers: {
          authorization: `Bearer ${secret}`,
          'content-type': 'application/x-www-form-urlencoded',
          'stripe-version': CARD_VERSION,
          // the same thing asked for twice, by a double tap or a retry, is done once
          ...(once ? { 'idempotency-key': once } : {}),
        },
        body: method === 'GET' ? undefined : body,
      })
      const got = (await read(r)) as { error?: { message?: string; type?: string; code?: string; decline_code?: string; payment_intent?: { id?: string } } } | undefined
      if (!r.ok) {
        const no = got?.error
        // a card that was refused is for the person to know about; the rest is for the log
        if (no?.type === 'card_error') throw new CardRefused(no.message ?? 'The card was refused.', no.code === 'authentication_required' || no.decline_code === 'authentication_required', no.payment_intent?.id)
        throw Object.assign(new Error(`stripe ${method} ${path}: ${r.status} ${no?.message}`), { http: r.status, code: no?.code ?? no?.type })
      }
      return got as never
    },
  }
}

export const isEmail = (x: unknown): x is string => typeof x === 'string' && x.length < 255 && /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(x)
export const tidyEmail = (x: unknown): string => {
  const e = typeof x === 'string' ? x.trim().toLowerCase() : ''
  if (!isEmail(e)) throw new Fail('That does not look like an email address.')
  return e
}
export const isId = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)
export const needId = (x: unknown): string => {
  if (!isId(x)) throw new Fail('That could not be found.', 404)
  return x
}

/** What is kept of a code that lets somebody do something, so that it cannot be read back. */
export const fingerprint = async (code: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)))].map((x) => x.toString(16).padStart(2, '0')).join('')

export const personBy = async (k: Kit, id: string) => (await k.db<Person[]>(`profiles?id=eq.${id}&select=*`))[0] as Person | undefined
export const firmBy = async (k: Kit, id: string | null) => (id ? ((await k.db<Firm[]>(`firms?id=eq.${id}&select=id,name,owner_id,free`))[0] as Firm | undefined) : undefined)

/** Who is asking, going by their pass and by what the database says of them now, not by anything the page claims. */
export async function caller(k: Kit, req: Request): Promise<Person> {
  const token = /^Bearer (.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1]
  if (!token) throw new Fail('Sign in again.', 401)
  const user = await k.auth<{ id?: string }>('user', { token }).catch(() => undefined)
  if (!user || !isId(user.id)) throw new Fail('Sign in again.', 401)
  const p = await personBy(k, user.id)
  if (!p || p.status !== 'active') throw new Fail('This account has been closed.', 403)
  return p
}

type Handler = (k: Kit, req: Request) => Promise<unknown>

/** Answer a call from the app: only from its own address, and never with the workings of what went wrong. */
export function answer(k: Kit, handler: Handler) {
  return async (req: Request): Promise<Response> => {
    const from = req.headers.get('origin')?.replace(/\/+$/, '') ?? ''
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      vary: 'origin',
      ...(k.origins.some((o) => new URL(o).origin === from) ? { 'access-control-allow-origin': from, 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version', 'access-control-allow-methods': 'POST' } : {}),
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (req.method !== 'POST') return new Response('{}', { status: 405, headers })
    try {
      const got = await handler(k, req)
      if (!(got instanceof Response)) return new Response(JSON.stringify(got ?? { ok: true }), { headers })
      // an answer that is made as it goes says for itself what kind it is
      for (const [name, v] of Object.entries(headers)) if (name !== 'content-type') got.headers.set(name, v)
      return got
    } catch (e) {
      if (e instanceof Fail) return new Response(JSON.stringify({ error: e.message }), { status: e.status, headers })
      console.error(e)
      return new Response(JSON.stringify({ error: 'Something went wrong at our end. Try again in a minute.' }), { status: 500, headers })
    }
  }
}
