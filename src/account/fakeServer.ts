// For the tests only: an account server that stands in for the real one, with its rules about who may see and
// change what, so that several people on several devices can be tried against it.

import { vi } from 'vitest'

export interface Row {
  firm_id: string
  id: string
  rev: number
  updated: string
  deleted_at: string | null
  data: any
  meta: any
}

/** What the ones for these tests are called, one after another. */
const EARLIER = /^server-\d+\.test$/
let servers = 0

export function fakeServer() {
  // each has an address of its own. A page of an earlier test may still be busy when the next one has begun, and would send this one what it has
  const host = `server-${++servers}.test`
  vi.stubEnv('VITE_SUPABASE_URL', `http://${host}`)
  const s = {
    now: 0,
    users: new Map<string, any>(),
    firms: new Map<string, any>(),
    jobs: new Map<string, Row>(),
    settings: new Map<string, { user_id: string; data: any; updated_at: string }>(),
    copies: [] as any[],
    handed: [] as any[],
    papers: [] as any[],
    library: [] as any[],
    files: new Map<string, string>(),
    /** Say no: returns a status and a body, or nothing to carry on as usual. */
    refuse: undefined as undefined | ((method: string, path: string, q: URLSearchParams, body: any, who: string | undefined) => { status: number; body: any } | 'drop' | undefined),
    log: [] as string[],
    passes: 0,
    /** Tokens the server no longer takes. */
    stale: new Set<string>(),
    links: new Map<string, { id: string; type: 'invite' | 'recovery' }>(),
    may: new Map<string, boolean>(),
    /** The job number of each build that has asked for one. */
    numbers: new Map<string, string>(),
  }
  const real = globalThis.fetch
  const stamp = () => new Date(Date.UTC(2026, 11, 24, 12, 0, s.now++)).toISOString().replace('Z', '+00:00')
  const token = (id: string) => `tok-${id}`
  const sessionOf = (id: string) => {
    const u = s.users.get(id)
    return { access_token: token(id), refresh_token: `ref-${id}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, email: u.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }
  }
  const json = (body: any, status = 200, headers: Record<string, string> = {}) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
  const seen = (rows: any[], q: URLSearchParams) =>
    rows.filter((r) => {
      for (const [k, v] of q) {
        if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue
        if (v.startsWith('eq.')) {
          if (String(r[k]) !== v.slice(3)) return false
        } else if (v.startsWith('in.')) {
          if (!v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(r[k]))) return false
        } else if (k === 'or') {
          // or=(this.eq.one,that.eq.other)
          if (!v.slice(1, -1).split(',').some((x) => ((c, _eq, ...is) => String(r[c]) === is.join('.'))(...(x.split('.') as [string, string, ...string[]])))) return false
        }
      }
      return true
    })
  const answer = (rows: any[], q: URLSearchParams, accept: string) => {
    const at = Number(q.get('offset') ?? 0)
    const n = Number(q.get('limit') ?? 1000)
    const cols = (q.get('select') ?? '*').split(',')
    const cut = rows.slice(at, at + n).map((r) => (cols.includes('*') ? r : Object.fromEntries(cols.map((c) => (c.includes(':') ? [c.split(':')[0], c.split(':')[1].split(/->>?/).reduce((x: any, k) => x?.[k], r) ?? null] : [c, r[c]])))))
    if (accept.includes('vnd.pgrst.object')) return cut.length === 1 ? json(cut[0]) : json({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: '', hint: null }, 406)
    return json(structuredClone(cut), 200, { 'content-range': `${at}-${at + cut.length - 1}/${rows.length}` })
  }
  const firmOf = (who: string | undefined) => (who ? s.users.get(who)?.firm_id : undefined)
  const roleOf = (who: string | undefined) => (who ? s.users.get(who)?.role : undefined)
  const mayWork = (who: string | undefined) => !!who && s.may.get(who) !== false && roleOf(who) !== 'customer'

  const WRITES = ['kind', 'name', 'words', 'filed', 'spec', 'made', 'v']
  /** What each of the company's own is kept as, and what everybody has: with the same say in it as the database has (see its migration). */
  const library = (who: string | undefined, method: string, q: URLSearchParams, body: any, accept: string) => {
    const boss = roleOf(who) === 'creator'
    const firm = roleOf(who) === 'customer' ? undefined : firmOf(who)
    const mine = s.library.filter((r) => firm && (r.firm_id === firm || r.state === 'shared' || (boss && r.state !== 'mine')))
    const by = (q.get('order') ?? '').split(',')[0].split('.')
    const sorted = by[0] ? [...mine].sort((a, b) => (a[by[0]] < b[by[0]] ? -1 : a[by[0]] > b[by[0]] ? 1 : 0) * (by[1] === 'desc' ? -1 : 1)) : mine
    const cols = () => new URLSearchParams([['select', q.get('select') ?? '*']])
    if (method === 'GET') return answer(seen(sorted, q), q, accept)
    if (method === 'POST') {
      const other = Object.keys(body).find((k) => k !== 'id' && !WRITES.includes(k))
      if (other) return json({ code: '42501', message: `permission denied for column ${other}` }, 403)
      if (!firm || !mayWork(who)) return json({ code: '42501', message: 'new row violates row-level security policy for table "library"' }, 403)
      if (s.library.some((r) => r.id === body.id)) return json({ code: '23505', message: 'duplicate key value violates unique constraint "library_pkey"' }, 409)
      if (s.library.filter((r) => r.firm_id === firm).length >= 60) return json({ code: 'P0001', message: 'That is a lot in one day. The rest will go tomorrow.' }, 400)
      const at = stamp()
      const row = { words: '', made: 'you', v: 1, answer: '', new_to_them: false, from_id: null, from_v: null, ...structuredClone(body), firm_id: firm, by_id: who, state: 'mine', made_at: at, changed_at: at }
      s.library.push(row)
      return answer([row], cols(), accept)
    }
    const theirs = mayWork(who) ? seen(mine.filter((r) => r.firm_id === firm && (r.state !== 'shared' || boss)), q) : []
    if (method === 'DELETE') {
      const out = theirs.filter((r) => r.from_v === null)
      s.library = s.library.filter((r) => !out.includes(r))
      return new Response(null, { status: 204 })
    }
    for (const r of theirs) {
      const was = JSON.stringify(WRITES.slice(0, 5).map((k) => r[k]))
      const v = r.v
      Object.assign(r, structuredClone(body), { changed_at: stamp() })
      const other = JSON.stringify(WRITES.slice(0, 5).map((k) => r[k])) !== was
      r.v = other ? Math.max(v + 1, body.v ?? 0) : v
      if (other && r.state !== 'shared') Object.assign(r, { state: 'mine', answer: '', new_to_them: false })
    }
    return answer(theirs, cols(), accept)
  }
  const libraryDoes = (fn: string, who: string | undefined, b: any) => {
    const no = (message: string) => json({ code: 'P0001', message }, 400)
    const boss = roleOf(who) === 'creator'
    const r = s.library.find((x) => x.id === b.item)
    const set = (x: any, to: object) => Object.assign(x, to, { changed_at: stamp() })
    const decide = (yes: boolean, said = '') => {
      if (yes && r.by_id === who) return void set(r, { state: 'shared', answer: '' })
      const had = s.library.find((x) => x.from_id === r.id && x.state === 'shared')
      const { kind, name, words, filed, spec, made } = structuredClone(r)
      if (yes && had) set(had, { kind, name, words, filed, spec, made, from_v: r.v, v: had.v + 1 })
      else if (yes) s.library.push({ kind, name, words, filed, spec, made, id: crypto.randomUUID(), v: 1, firm_id: firmOf(who), by_id: who, state: 'shared', answer: '', new_to_them: false, from_id: r.id, from_v: r.v, made_at: stamp(), changed_at: stamp() })
      set(r, { state: yes ? 'taken' : 'no', answer: said, new_to_them: r.by_id !== who })
    }
    if (fn === 'seen_library') for (const x of s.library) if (x.by_id === who && x.new_to_them) set(x, { new_to_them: false })
    if (fn === 'offer_library') {
      if (!r || r.firm_id !== firmOf(who) || (b.ask ? !['mine', 'no'].includes(r.state) : r.state !== 'offered')) return no(b.ask ? 'That is not one of yours, or it has been offered already.' : 'That has been looked at already.')
      if (boss && b.ask) decide(true)
      else set(r, { state: b.ask ? 'offered' : 'mine', answer: '', new_to_them: false })
    }
    if (/^(decide|unshare)/.test(fn) && !boss) return no('Only the creator can change that.')
    if (fn === 'decide_library') {
      if (!r || r.state !== 'offered') return no('That is not waiting any more.')
      if (r.changed_at !== b.seen) return no('It has been changed since you looked at it. Have another look first.')
      decide(b.yes, b.said)
    }
    if (fn === 'unshare_library') {
      if (r?.state !== 'shared') return no('Nobody else has that any more.')
      if (r.from_v === null) set(r, { state: 'mine' })
      else {
        s.library = s.library.filter((x) => x !== r)
        const from = s.library.find((x) => x.id === r.from_id && ['taken', 'mine', 'no'].includes(x.state))
        if (from) set(from, { state: 'no', answer: b.said || (from.state === 'no' ? from.answer : ''), new_to_them: from.by_id !== who })
      }
    }
    return json(null, 204)
  }

  const fetchIt = async (input: any, init: any = {}): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? String(input) : input.url
    if (url.startsWith('data:')) return real(input, init)
    const u = new URL(url)
    if (u.host !== host && EARLIER.test(u.host)) throw new TypeError('Failed to fetch')
    const method = (init.method ?? 'GET').toUpperCase()
    const h = new Headers(init.headers)
    const auth = (h.get('authorization') ?? '').replace('Bearer ', '')
    const who = auth.startsWith('tok-') ? auth.slice(4).split('#')[0] : undefined
    const path = decodeURIComponent(u.pathname)
    const q = u.searchParams
    let body: any = init.body
    if (typeof body === 'string') body = JSON.parse(body)
    s.log.push(`${who ?? '-'} ${method} ${path}`)
    const no = s.refuse?.(method, path, q, body, who)
    if (no === 'drop') throw new TypeError('Failed to fetch')
    if (no) return json(no.body, no.status)
    const accept = h.get('accept') ?? ''
    if (path.startsWith('/rest/') && s.stale.has(auth)) return json({ code: 'PGRST303', message: 'JWT expired', details: null, hint: null }, 401)
    if (path === '/auth/v1/verify') {
      const l = s.links.get(body.token_hash)!
      return json(sessionOf(l.id))
    }
    if (path === '/auth/v1/token') return json({ ...sessionOf(String(body.refresh_token).slice(4)), access_token: `${token(String(body.refresh_token).slice(4))}#${++s.passes}` })
    if (path === '/auth/v1/logout') return json({}, 204)
    if (path === '/functions/v1/join') {
      const l = s.links.get(body.code)!
      const w = s.users.get(l.id)
      return json(body.go ? { token_hash: body.code, type: l.type } : { name: w.name, email: w.email, kind: l.type === 'invite' ? 'join' : 'password' })
    }
    if (path === '/rest/v1/prices') return answer([{ engineer_first: 1500, engineer_extra: 500, customer: 1000, request: 500, trial_days: 0 }], new URLSearchParams(), accept)
    if (path === '/rest/v1/rpc/standing') {
      if (!who) return json(null)
      const w = s.users.get(who)
      if (!w) return json(null)
      const f = w.firm_id ? s.firms.get(w.firm_id) : undefined
      return json({ id: w.id, role: w.role, email: w.email, name: w.name, phone: '', status: 'active', agreed: w.agreed, free: true, may: s.may.get(who) !== false, firm: f ? { id: f.id, name: f.name, owner: f.owner_id === w.id, company: f.company } : null, membership: null })
    }
    if (path === '/rest/v1/rpc/agree') return (s.users.get(who!)!.agreed = true), json(null, 204)
    if (path === '/rest/v1/rpc/answer_handed') {
      const x = s.handed.find((y) => y.id === body.sent)
      if (x) x.status = body.take ? 'taken' : 'declined'
      return json(null, 204)
    }
    if (path === '/rest/v1/jobs') {
      const mine = [...s.jobs.values()].filter((r) => roleOf(who) === 'creator' || (firmOf(who) && r.firm_id === firmOf(who)))
      if (method === 'GET') return answer(seen(mine, q).sort((a, b) => (a.id < b.id ? -1 : 1)), q, accept)
      const text = JSON.stringify(body)
      if (text.includes('\\u0000')) return json({ code: '22P05', message: 'unsupported Unicode escape sequence', details: '\\u0000 cannot be converted to text.', hint: null }, 400)
      if (method === 'POST') {
        const rows = Array.isArray(body) ? body : [body]
        const out: Row[] = []
        for (const r of rows) {
          if (!mayWork(who) || (roleOf(who) !== 'creator' && r.firm_id !== firmOf(who))) return json({ code: '42501', message: 'new row violates row-level security policy for table "jobs"' }, 403)
          const key = `${r.firm_id}/${r.id}`
          if (s.jobs.has(key)) return json({ code: '23505', message: 'duplicate key value violates unique constraint "jobs_pkey"' }, 409)
          const row = { deleted_at: null, meta: {}, ...structuredClone(r), rev: 1 }
          s.jobs.set(key, row)
          out.push(row)
        }
        return answer(out, new URLSearchParams([['select', q.get('select') ?? '*']]), accept)
      }
      if (method === 'PATCH') {
        const hit = mayWork(who) ? seen(mine, q) : []
        for (const r of hit) Object.assign(r, structuredClone(body), { rev: r.rev + 1 })
        return answer(hit, new URLSearchParams([['select', q.get('select') ?? '*']]), accept)
      }
    }
    if (path === '/rest/v1/settings') {
      const mine = seen([...s.settings.values()].filter((r) => r.user_id === who), q)
      if (method === 'GET') return answer(mine, q, accept)
      const r = Array.isArray(body) ? body[0] : body
      // Postgres writes the time its own way
      const at = String(r.updated_at).replace('Z', '+00:00')
      if (method === 'PATCH') {
        for (const x of mine) Object.assign(x, structuredClone(r), { updated_at: at })
        return answer(mine, new URLSearchParams([['select', q.get('select') ?? '*']]), accept)
      }
      if (r.user_id !== who) return json({ code: '42501', message: 'new row violates row-level security policy for table "settings"' }, 403)
      if (s.settings.has(who!)) return json({ code: '23505', message: 'duplicate key value violates unique constraint "settings_pkey"' }, 409)
      s.settings.set(who!, { ...structuredClone(r), updated_at: at })
      return answer([s.settings.get(who!)!], new URLSearchParams([['select', q.get('select') ?? '*']]), accept)
    }
    if (path === '/rest/v1/firms') {
      const mine = [...s.firms.values()].filter((f) => roleOf(who) === 'creator' || f.id === firmOf(who))
      if (method === 'GET') return answer(seen(mine, q), q, accept)
      const hit = seen(mine, q).filter((f) => roleOf(who) === 'creator' || f.owner_id === who)
      for (const f of hit) Object.assign(f, structuredClone(body))
      return answer(hit, new URLSearchParams([['select', q.get('select') ?? '*']]), accept)
    }
    // counted, or looked through: there are none either way
    if (path === '/rest/v1/requests' || path === '/rest/v1/cp_alerts' || path === '/rest/v1/shown') return method === 'HEAD' ? new Response(null, { status: 200, headers: { 'content-range': '*/0' } }) : json([], 200, { 'content-range': '*/0' })
    if (path === '/rest/v1/handed') return answer(seen(s.handed.filter((x) => x.to_email === s.users.get(who!)?.email), q), q, accept)
    if (path === '/rest/v1/papers') {
      const hit = seen(s.papers, q)
      if (method === 'PATCH') {
        for (const r of hit) Object.assign(r, structuredClone(body))
        s.log.push(`papers changed: ${JSON.stringify(body)}`)
      }
      return answer(hit, q, accept)
    }
    if (path === '/rest/v1/library') return library(who, method, q, body, accept)
    if (/^\/rest\/v1\/rpc\/(offer|decide|unshare|seen)_library$/.test(path)) return libraryDoes(path.slice(13), who, body)
    if (path === '/rest/v1/profiles') return answer(seen(roleOf(who) === 'creator' ? [...s.users.values()] : [], q), q, accept)
    if (path === '/rest/v1/copies') return answer(seen(s.copies.filter((c) => (roleOf(who) === 'customer' ? c.customer_email === s.users.get(who!)!.email : c.firm_id === firmOf(who) || roleOf(who) === 'creator')), q), q, accept)
    if (path === '/rest/v1/rpc/new_notes') return json(0)
    if (path === '/rest/v1/rpc/job_numbers') {
      for (const id of body.builds) if (!s.numbers.has(id)) s.numbers.set(id, `CP-26-${String(s.numbers.size + 1).padStart(4, '0')}`)
      return json(Object.fromEntries(body.builds.map((id: string) => [id, s.numbers.get(id)])))
    }
    if (['rpc/contacts', 'feedback', 'board_reads', 'lessons', 'lessons_done'].some((x) => path === `/rest/v1/${x}`)) return json([])
    if (path.startsWith('/storage/v1/object/list/')) {
      const files = [...s.files.keys()].filter((f) => f.startsWith(`${body.prefix}/`)).map((f) => ({ name: f.slice(body.prefix.length + 1), id: 'x', metadata: {} }))
      return json(files)
    }
    if (path === '/storage/v1/object/copy') {
      if (!s.files.has(body.sourceKey)) return json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400)
      if (s.files.has(body.destinationKey)) return json({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }, 400)
      s.files.set(body.destinationKey, 'kept')
      return json({ Key: `files/${body.destinationKey}`, Id: 'x' })
    }
    if (path.startsWith('/storage/v1/object/')) {
      const at = path.replace(/^\/storage\/v1\/object\/(authenticated\/|public\/)?files\/?/, '')
      if (method === 'POST' || method === 'PUT') {
        s.files.set(at, 'kept')
        return json({ Key: `files/${at}`, Id: 'x' })
      }
      if (method === 'DELETE') {
        for (const p of body.prefixes ?? []) s.files.delete(p)
        return json([])
      }
      return s.files.has(at) ? new Response(new Blob(['x'], { type: 'image/jpeg' })) : json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400)
    }
    throw new Error(`Nothing at ${method} ${path}`)
  }
  vi.stubGlobal('fetch', fetchIt)
  return Object.assign(s, { stamp, token, sessionOf })
}

/** Just enough of a browser's way for one window to hold on to something that others then leave alone. */
export function fakeLocks() {
  const held = new Map<string, number>()
  type Fn = (lock: object | null) => unknown
  return {
    async request(name: string, a: { mode?: string; ifAvailable?: boolean } | Fn, b?: Fn) {
      const [o, fn] = typeof a === 'function' ? [{}, a] : [a, b!]
      const n = held.get(name) ?? 0
      if (n && o.mode !== 'shared') return o.ifAvailable ? fn(null) : undefined
      held.set(name, n + 1)
      try {
        return await fn({ name })
      } finally {
        held.set(name, held.get(name)! - 1)
      }
    },
  }
}

export function person(s: ReturnType<typeof fakeServer>, id: string, role: 'creator' | 'engineer' | 'customer', name: string, extra: Record<string, unknown> = {}) {
  const firm_id = role === 'customer' ? undefined : `${id.slice(0, 8)}-0000-4000-8000-00000000f1f1`
  if (firm_id) s.firms.set(firm_id, { id: firm_id, name: `${name} Ltd`, owner_id: id, company: {} })
  s.users.set(id, { id, role, name, email: `${name.toLowerCase()}@example.com`, agreed: true, firm_id, ...extra })
  return { id, firm: firm_id! }
}

export function browser(hash = '') {
  const reload = vi.fn()
  const loc = { href: `http://app.test/${hash}`, origin: 'http://app.test', pathname: '/', search: '', hash, reload, replace: vi.fn(), assign: vi.fn(), protocol: 'http:', host: 'app.test', hostname: 'app.test' }
  vi.stubGlobal('location', loc)
  vi.stubGlobal('history', { replaceState: vi.fn(), state: null, pushState: vi.fn() })
  vi.stubGlobal('addEventListener', () => {})
  ;(globalThis as unknown as { window: { location: unknown } }).window.location = loc
  ;(globalThis as unknown as { document: Record<string, unknown> }).document.removeEventListener ??= () => {}
  if (typeof FileReader === 'undefined')
    vi.stubGlobal(
      'FileReader',
      class {
        result: any
        onload?: () => void
        onerror?: () => void
        readAsDataURL(b: Blob) {
          void b.arrayBuffer().then((x) => {
            this.result = `data:${b.type};base64,${btoa(String.fromCharCode(...new Uint8Array(x)))}`
            this.onload?.()
          })
        }
      },
    )
  return loc
}
