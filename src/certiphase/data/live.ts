// The real thing: the tables in the account system, by way of the app's own sign-in.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Feedback } from '../model/feedback'
import { isThere } from '../model/scenes'
import type { ID, Measure, Table } from '../model/types'
import { type Account, Away, type Backend, type Invited, NotOnTeam, NotSetUp, type Pulled, Refused } from './backend'
import type { Op } from './rules'

const BUCKET = 'certiphase'
/** Where EProject keeps its own: the pictures of the jobs on a build, and those that go with what is said about the app. */
const SHARED = 'files'
const SAME: Table[] = ['answers', 'ticks', 'links', 'dones', 'passes', 'client_notes']
interface Wrong {
  code?: string
  message?: string
  details?: string | null
}

/** It did not get through, or had no proper answer. What a browser or a server says about that itself means nothing to whoever it is shown to. */
const notNow = (status: number): Away => new Away(status >= 400 ? 'That could not be done just now. Try again in a minute.' : undefined)

/** What went wrong, as one of the things the store knows what to do with. */
export function whatWrong(e: Wrong, status = 0): Error {
  const code = e.code ?? ''
  const said = e.message ?? ''
  if (code === '42P01' || code === 'PGRST202' || code === 'PGRST205' || (code === '42883' && /cp_/.test(said))) return new NotSetUp(said)
  if (code === 'P0001') return new Refused(said)
  if (code === '42501') return new Refused('You do not have permission to make that change, so it has been undone.')
  if (code === '23505') return new Refused(/number/.test(`${said} ${e.details}`) ? 'That job number is already in use. Choose another.' : 'That record already exists.')
  if (code === '23503') return new Refused('The record this belonged to has been deleted, so it could not be saved.')
  // a pass that has run out is renewed by the library, and the next try goes through
  if (code.startsWith('PGRST3') || status === 401) return notNow(401)
  if (/^(22|23)/.test(code) || code.startsWith('PGRST') || (status >= 400 && status < 500 && status !== 408 && status !== 429)) return new Refused('That could not be saved. Check the details and try again.')
  return notNow(status)
}

/** A change with no answer is given up on, and sent again. It is really stopped: arriving after all, it would undo what was done after it. */
const inTime = (): AbortSignal => {
  const c = new AbortController()
  setTimeout(() => c.abort(), 45_000)
  return c.signal
}

export function live(db: SupabaseClient, asked: <T>(fn: 'people', body: Record<string, unknown>) => Promise<T>): Backend {
  /** It puts whatever it will not do into words of its own. With no signal there are only the browser's. */
  const people = async <T>(body: Record<string, unknown>): Promise<T> => {
    try {
      return await asked<T>('people', body)
    } catch (e) {
      throw e instanceof TypeError ? new Away() : e
    }
  }
  const table = (t: Table) => `cp_${t}`
  const rpc = async <T>(fn: string, args: Record<string, unknown> = {}, stop?: AbortSignal): Promise<T> => {
    const going = db.rpc(fn, args)
    const { data, error, status } = await (stop ? going.abortSignal(stop) : going)
    if (!error) return data as T
    // in its own words: whoever is told this has everything taken off their device, and a table or a function that is shut to them is no reason for that
    if (error.code === '42501' && error.message === 'You do not have access to Certiphase.') throw new NotOnTeam(error.message)
    throw whatWrong(error, status)
  }
  const files = db.storage.from(BUCKET)
  /** Files answer in another way from tables. */
  const fileWrong = (e: { message: string; statusCode?: string | number; status?: number }): Error => {
    const status = Number(e.statusCode ?? e.status ?? 0)
    if (status === 413 || /size|too large/i.test(e.message)) return new Refused('That file is too large. The maximum size is 25 MB.')
    if (status === 415 || /mime/i.test(e.message)) return new Refused('That file type is not supported. Use an image, a PDF, or a Word or Excel file.')
    if (status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) return new Refused('That file could not be saved.')
    return notNow(status)
  }
  return {
    pull: (since, only) => rpc<Pulled>('cp_pull', { since: since ?? null, only_these: only ?? null }),
    async send(op: Op) {
      if (op.do === 'add') {
        const row = { ...op.row, id: op.key }
        // these go by what they are about, so another device may have put the same one in already: the last word is the one that counts
        if (SAME.includes(op.t)) {
          const { error, status } = await db.from(table(op.t)).upsert(row).abortSignal(inTime())
          if (error) throw whatWrong(error, status)
          return
        }
        const { error, status } = await db.from(table(op.t)).insert(row).abortSignal(inTime())
        // it had gone the last time after all, and only the answer was lost. The account says no more than which key it went against, where there are rules on who may read the table
        if (error && !(error.code === '23505' && /_pkey\b/.test(error.message))) throw whatWrong(error, status)
        return
      }
      if (op.do === 'del') {
        const { error, status } = await db.from(table(op.t)).delete().eq('id', op.key).abortSignal(inTime())
        if (error) throw whatWrong(error, status)
        return
      }
      // anybody can say what is wrong with a van, though the rest about it is not theirs to change
      if (op.t === 'kit' && Object.keys(op.row).every((k) => k.startsWith('fault'))) return void (await rpc('cp_fault', { kit: op.key, words: op.row.fault ?? '' }, inTime()))
      const { error, status } = await db.from(table(op.t)).update(op.row).eq('id', op.key).abortSignal(inTime())
      if (error) throw whatWrong(error, status)
    },
    measures: (from_on, to_on) => rpc<Measure[]>('cp_measures', { from_on, to_on }),
    away: (from_on, to_on) => rpc('cp_away', { from_on, to_on }),
    async putFile(path, file) {
      const { error } = await files.upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: true, cacheControl: '31536000' })
      if (error) throw fileWrong(error)
    },
    async getFile(path) {
      const there = isThere(path)
      const { data, error } = await (there ? db.storage.from(SHARED).download(there) : files.download(path))
      if (!error) return data
      const why = fileWrong(error)
      throw why instanceof Refused ? new Refused('That file could not be found.') : why
    },
    async tidy() {
      const loose = await rpc<string[]>('cp_loose')
      if (loose?.length) await files.remove(loose)
    },
    async accounts() {
      try {
        const all: Account[] = []
        // so many are sent at a time
        for (let more = true; more; ) {
          const { data, error, status } = await db.rpc('access_list').range(all.length, all.length + 499)
          if (error) throw whatWrong(error, status)
          all.push(...(data as Account[]))
          more = data.length === 500
        }
        return all
      } catch (e) {
        if (!(e instanceof NotSetUp)) throw e
        const staff = await rpc<{ id: ID; email: string; engineer: boolean; joined: boolean; open: boolean; seen_at: string | null }[]>('cp_accounts')
        return staff.map((a) => ({ id: a.id, name: '', email: a.email, kind: 'engineer', ours: true, company: '', certiphase: a.open, eproject: a.open && a.engineer, staff: true, joined: a.joined, seen_at: a.seen_at, old: true }))
      }
    },
    invite: (who) => people<Invited>({ do: 'invite', role: 'employee', asks: true, ...who }),
    link: async (id: ID) => (await people<{ link: string }>({ do: 'link', id })).link,
    give: async (id, what) => {
      try {
        await people({ do: 'access', id, ...what })
      } catch (e) {
        // as a server from before this could be asked puts it
        if (e instanceof Error && /no such thing to do/i.test(e.message)) throw new Refused('Your account system needs one update before access can be changed here. In GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and select “Run workflow”.')
        throw e
      }
    },
    feedback: {
      async list() {
        // with no signal it is said at once, and not after the seven seconds that it is tried again for
        const { data, error, status } = await db.from('feedback').select('*').order('sent_at', { ascending: false }).limit(500).retry(navigator.onLine !== false)
        if (error) throw whatWrong(error, status)
        return data as Feedback[]
      },
      async send(x, pictures) {
        const row = { ...x, words: x.words.trim(), place: x.place.slice(0, 120), device: x.device.slice(0, 500), trouble: x.trouble.slice(0, 4000), pictures: pictures.length }
        let { error, status } = await db.from('feedback').insert(row)
        // an account system from before there was one of these: to it, that is an idea
        if (error?.code === '23514' && x.kind === 'improvement') ({ error, status } = await db.from('feedback').insert({ ...row, kind: 'idea' }))
        // it had gone the last time after all, and only the answer was lost
        if (error && error.code !== '23505') throw whatWrong(error, status)
        for (const [i, picture] of pictures.entries()) {
          const { error } = await db.storage.from(SHARED).upload(`feedback/${x.id}/${i + 1}.jpg`, picture, { upsert: true, contentType: 'image/jpeg' })
          if (error) throw fileWrong(error)
        }
      },
      async picture(id, n) {
        const { data, error } = await db.storage.from(SHARED).download(`feedback/${id}/${n}.jpg`)
        if (error) throw fileWrong(error)
        return data
      },
      say: (item, said) => rpc('say_feedback', { item, said }),
      mark: (item, step) => rpc('mark_feedback', { item, step }),
      seen: (item) => rpc('seen_feedback', { item }),
      async remove(x) {
        if (x.pictures) await db.storage.from(SHARED).remove(Array.from({ length: x.pictures }, (_, i) => `feedback/${x.id}/${i + 1}.jpg`))
        const { error, status } = await db.from('feedback').delete().eq('id', x.id)
        if (error) throw whatWrong(error, status)
      },
    },
  }
}
