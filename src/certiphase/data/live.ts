// The real thing: the tables in the account system, by way of the app's own sign-in.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Feedback } from '../model/feedback'
import type { ID, Measure, Table } from '../model/types'
import { type Account, Away, type Backend, type Invited, NotOnTeam, NotSetUp, type Pulled, Refused } from './backend'
import type { Op } from './rules'

const BUCKET = 'certiphase'
/** Where EProject keeps its own, with the pictures that go with what is said about the app. */
const SHARED = 'files'
const SAME: Table[] = ['answers', 'ticks', 'links', 'dones', 'passes']
interface Wrong {
  code?: string
  message?: string
  details?: string | null
}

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
  if (code.startsWith('PGRST3') || status === 401) return new Away(said)
  if (/^(22|23)/.test(code) || code.startsWith('PGRST') || (status >= 400 && status < 500 && status !== 408 && status !== 429)) return new Refused('That could not be saved. Check the details and try again.')
  return new Away(said || 'No connection')
}

export function live(db: SupabaseClient, ask: <T>(fn: 'people', body: Record<string, unknown>) => Promise<T>): Backend {
  const table = (t: Table) => `cp_${t}`
  const rpc = async <T>(fn: string, args: Record<string, unknown> = {}): Promise<T> => {
    const { data, error, status } = await db.rpc(fn, args)
    if (!error) return data as T
    if (error.code === '42501') throw new NotOnTeam(error.message)
    throw whatWrong(error, status)
  }
  const files = db.storage.from(BUCKET)
  /** Files answer in another way from tables. */
  const fileWrong = (e: { message: string; statusCode?: string | number; status?: number }): Error => {
    const status = Number(e.statusCode ?? e.status ?? 0)
    if (status === 413 || /size|too large/i.test(e.message)) return new Refused('That file is too large. The maximum size is 25 MB.')
    if (status === 415 || /mime/i.test(e.message)) return new Refused('That file type is not supported. Use an image, a PDF, or a Word or Excel file.')
    if (status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) return new Refused('That file could not be saved.')
    return new Away(e.message)
  }
  return {
    pull: (since, only) => rpc<Pulled>('cp_pull', { since: since ?? null, only_these: only ?? null }),
    async send(op: Op) {
      if (op.do === 'add') {
        const row = { ...op.row, id: op.key }
        // these go by what they are about, so another device may have put the same one in already: the last word is the one that counts
        if (SAME.includes(op.t)) {
          const { error, status } = await db.from(table(op.t)).upsert(row)
          if (error) throw whatWrong(error, status)
          return
        }
        const { error, status } = await db.from(table(op.t)).insert(row)
        // it had gone the last time after all, and only the answer was lost
        if (error && !(error.code === '23505' && /\(id\)/.test(`${error.details}`))) throw whatWrong(error, status)
        return
      }
      if (op.do === 'del') {
        const { error, status } = await db.from(table(op.t)).delete().eq('id', op.key)
        if (error) throw whatWrong(error, status)
        return
      }
      // anybody can say what is wrong with a van, though the rest about it is not theirs to change
      if (op.t === 'kit' && Object.keys(op.row).every((k) => k.startsWith('fault'))) return void (await rpc('cp_fault', { kit: op.key, words: op.row.fault ?? '' }))
      const { error, status } = await db.from(table(op.t)).update(op.row).eq('id', op.key)
      if (error) throw whatWrong(error, status)
    },
    measures: (from_on, to_on) => rpc<Measure[]>('cp_measures', { from_on, to_on }),
    away: (from_on, to_on) => rpc('cp_away', { from_on, to_on }),
    async putFile(path, file) {
      const { error } = await files.upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: true, cacheControl: '31536000' })
      if (error) throw fileWrong(error)
    },
    async getFile(path) {
      const { data, error } = await files.download(path)
      if (error) throw fileWrong(error)
      return data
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
    invite: (who) => ask<Invited>('people', { do: 'invite', role: 'employee', asks: true, ...who }),
    link: async (id: ID) => (await ask<{ link: string }>('people', { do: 'link', id })).link,
    give: async (id, what) => {
      try {
        await ask('people', { do: 'access', id, ...what })
      } catch (e) {
        // as a server from before this could be asked puts it
        if (e instanceof Error && /no such thing to do/i.test(e.message)) throw new Refused('Your account system needs one update before access can be changed here. In GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and select “Run workflow”.')
        throw e
      }
    },
    feedback: {
      async list() {
        const { data, error, status } = await db.from('feedback').select('*').order('sent_at', { ascending: false }).limit(500)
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
