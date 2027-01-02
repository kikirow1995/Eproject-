// What somebody is writing to the AI, and the pictures on their way to it: photos, pages of a PDF, and whatever else a side of the
// app has to send. Each is brought down to a size that can be read and no bigger, as every bit of it is paid for, and is kept on the
// device with what is said about it until it has gone: closing the app in the middle of it loses nothing.

import type { StoreApi, UseBoundStore } from 'zustand'
import { clean } from '../../supabase/functions/_shared/chatSay'
import type { Side } from '../../supabase/functions/_shared/skills'
import { ask, whichAccount } from '../account/api'
import { uid } from '../model/ops'
import { isPdf } from '../platform/pdf'
import { type Picture, readPicture } from '../platform/pictures'
import { storage } from '../platform/storage'
import type { AiState, Att, Draft, Pic, PicKind } from './state'

/** The longest side of each kind, in dots. More than this is not looked at any closer. */
export const SIDE: Record<PicKind, number> = { photo: 1568, plan: 2000, sketch: 1600, page: 2000, view: 1568 }
/** The most that go with one thing said. The server takes no more than this. */
export const MOST = 40
/** How many pages of one PDF. */
const PAGES = 12
const KEY = (key: string) => `ai-pic:${key}`

/** A picture that has gone to the AI, by the number that it has for that: from 1, in each message. */
export interface SentPic extends Pick<Att, 'key' | 'label' | 'note' | 'kind' | 'name' | 'w' | 'h'> {
  n: number
}
interface SentOnes {
  at: number
  pics: SentPic[]
}
/** They stay on the device for a while after they have gone, as nobody gets them back from there: a photo of what wants doing may be asked to go in a job. */
const LATELY = 2 * 24 * 3600_000

/** The picture itself, as it will go. */
export const pictureFor = async (key: string): Promise<string | undefined> => (await storage()).get<string>(KEY(key))

const blobFrom = async (data: string): Promise<Blob> => (await fetch(data)).blob()
/** A small one for the chat, and never so big that the server will not have it. */
export async function thumbOf(data: string): Promise<string> {
  const file = await blobFrom(data)
  for (const [side, quality] of [[200, 0.6], [140, 0.5], [90, 0.4]] as const) {
    const got = await readPicture(file, side, quality)
    if (got.data.length < 15000) return got.data
  }
  return ''
}

/** What is written on a page of a PDF, each piece with how far across and down the page it is: sizes on a plan are read better that way than off the picture. */
export function pageWords(bits: readonly { s: string; x: number; y: number }[], w: number, h: number): string {
  let left = 5800
  const out: string[] = []
  for (const b of bits) {
    const s = clean(b.s).trim()
    if (!s) continue
    const line = `${s} (${Math.round((b.x / w) * 100)}% across, ${Math.round((b.y / h) * 100)}% down)`
    if ((left -= line.length + 1) < 0) break
    out.push(line)
  }
  return out.join('\n')
}

/** What the chat of one side of the app is holding. */
export interface Holding {
  keepDraft: (now?: boolean) => Promise<void>
  findDraft: () => Promise<void>
  clearDraft: () => Promise<void>
  say: (words: string) => void
  about: (key: string, x: Partial<Pick<Att, 'label' | 'note' | 'kind'>>) => void
  drop: (keys: readonly string[]) => Promise<void>
  /** `of`: the account that was being asked as it was chosen. */
  add: (pic: Picture, x: Partial<Att> & Pick<Att, 'kind' | 'name'>, of: number) => Promise<Att>
  addFiles: (files: readonly File[], as?: PicKind) => Promise<Att[]>
  handOver: (pics: readonly Att[], tell: (gone: number) => void, stop: AbortSignal) => Promise<Pic[]>
  sentLately: () => Promise<SentPic[][]>
}

/** `pdf`: what a page of a PDF is, where they have not said. `toast`: where something about it is said. */
export function holdingOf({ store, side, keys, pdf, toast }: { store: UseBoundStore<StoreApi<AiState>>; side: Side; keys: { draft: string; sent: string }; pdf: PicKind; toast: (words: string) => void }): Holding {
  const put = (fn: (d: Draft) => Draft) => {
    store.setState((s) => ({ draft: fn(s.draft), trouble: undefined }))
    void keepDraft()
  }
  let waiting: ReturnType<typeof setTimeout> | undefined
  /** What is being written is kept a moment after the last of it. */
  function keepDraft(now = false): Promise<void> {
    clearTimeout(waiting)
    const write = async () => {
      const { draft } = store.getState()
      const kv = await storage()
      if (draft.words || draft.pics.length) await kv.set(keys.draft, draft)
      else await kv.del(keys.draft)
    }
    if (now) return write().catch(() => {})
    waiting = setTimeout(() => void write().catch(() => {}), 500)
    return Promise.resolve()
  }
  /** What was being written when the app was last closed. */
  async function findDraft(): Promise<void> {
    const kv = await storage()
    void keepSent([]).catch(() => {})
    const was = await kv.get<Draft>(keys.draft).catch(() => undefined)
    const { draft } = store.getState()
    if (was && !draft.words && !draft.pics.length) store.setState({ draft: { words: was.words ?? '', pics: was.pics ?? [] } })
  }
  const say = (words: string): void => put((d) => ({ ...d, words }))
  const about: Holding['about'] = (key, x) => put((d) => ({ ...d, pics: d.pics.map((p) => (p.key === key ? { ...p, ...x } : p)) }))

  /** Take one off again, or all of them. */
  async function drop(gone: readonly string[]): Promise<void> {
    put((d) => ({ ...d, pics: d.pics.filter((p) => !gone.includes(p.key)) }))
    const kv = await storage()
    for (const k of gone) await kv.del(KEY(k)).catch(() => {})
  }
  /** All of it has gone, and nothing is waiting to. */
  async function clearDraft(): Promise<void> {
    const { pics } = store.getState().draft
    store.setState({ draft: { words: '', pics: [] } })
    await keepDraft(true)
    await keepSent(pics).catch(() => {})
  }

  async function keepSent(pics: readonly Att[]): Promise<void> {
    const kv = await storage()
    const had = (await kv.get<SentOnes[]>(keys.sent).catch(() => undefined)) ?? []
    const now = Date.now()
    const all = [...(pics.length ? [{ at: now, pics: pics.map(({ key, label, note, kind, name, w, h }, i) => ({ key, label, note, kind, name, w, h, n: i + 1 })) }] : []), ...had]
    let left = MOST
    const stay = all.filter((m) => now - m.at < LATELY && (left -= m.pics.length) >= 0)
    if (stay.length === had.length && !pics.length) return
    await (stay.length ? kv.set(keys.sent, stay) : kv.del(keys.sent))
    for (const m of all) if (!stay.includes(m)) for (const x of m.pics) await kv.del(KEY(x.key)).catch(() => {})
  }
  /** What has gone to the AI lately, each message's together, the last of them first. */
  const sentLately = async (): Promise<SentPic[][]> => ((await (await storage()).get<SentOnes[]>(keys.sent).catch(() => undefined)) ?? []).map((m) => m.pics)

  /** A picture takes a moment to read, and what somebody made up chose is not put with what the person themselves is writing. */
  const add: Holding['add'] = async (pic, x, of) => {
    const key = uid()
    const att: Att = { key, label: '', note: '', read: '', thumb: await thumbOf(pic.data), w: pic.w, h: pic.h, ...x }
    const kv = await storage()
    if (of !== whichAccount()) return att
    await (kv.put ? kv.put(KEY(key), pic.data) : kv.set(KEY(key), pic.data))
    if (of !== whichAccount()) return att
    put((d) => ({ ...d, pics: [...d.pics, att] }))
    return att
  }
  const room = (): number => MOST - store.getState().draft.pics.length

  /** Photos and files that have been chosen, dropped or pasted. `as`: what they are, where they said. Gives back what was added, for them to say what each is. */
  async function addFiles(files: readonly File[], as?: PicKind): Promise<Att[]> {
    const out: Att[] = []
    const bad: string[] = []
    const of = whichAccount()
    let over = false
    for (const f of files) {
      if (room() <= 0) {
        over = true
        break
      }
      try {
        if (isPdf(f)) {
          const { openPdf } = await import('../platform/pdf')
          const doc = await openPdf(f)
          try {
            const n = Math.min(doc.pages, PAGES, room())
            if (n < doc.pages) toast(`The first ${n} of its ${doc.pages} pages have been added.`)
            for (let i = 1; i <= n; i++) {
              const [pic, on, bits] = [await doc.page(i, SIDE.plan), await doc.size(i), await doc.words(i).catch(() => [])]
              out.push(await add(pic, { kind: as ?? pdf, name: doc.pages > 1 ? `${f.name}, page ${i}` : f.name, read: pageWords(bits, on.w, on.h) }, of))
            }
          } finally {
            doc.close()
          }
        } else {
          const kind = as ?? 'photo'
          out.push(await add(await readPicture(f, SIDE[kind], 0.85), { kind, name: f.name }, of))
        }
      } catch (e) {
        console.warn('Not taken:', e)
        bad.push(f.name || 'One of them')
      }
    }
    if (over) toast(`Up to ${MOST} pictures can go together. Send these, then add the rest.`)
    else if (bad.length) toast(bad.length === 1 ? `${bad[0]} could not be opened. A photo, a picture or a PDF will do.` : `${bad.length} of them could not be opened. Photos, pictures and PDFs will do.`)
    return out
  }

  /** Hand the pictures over, three at a time, those that are not there already. `tell`: how many have gone. */
  const handOver: Holding['handOver'] = async (pics, tell, stop) => {
    const ids = new Map(pics.flatMap((p) => (p.id ? [[p.key, p.id] as const] : [])))
    const left = pics.filter((p) => !p.id)
    tell(ids.size)
    const one = async () => {
      for (let p = left.shift(); p; p = left.shift()) {
        if (stop.aborted) return
        const data = await pictureFor(p.key)
        if (!data) throw new Error(`${p.label || p.name} is not on this device any more. Take it off, and add it again.`)
        const body = { do: 'file', data: data.slice(data.indexOf(',') + 1), ...(side === 'eproject' ? {} : { side }) }
        // one more go before it is given up on: a signal comes and goes
        const got = await ask<{ id: string }>('chat', body).catch((e: unknown) => (e instanceof TypeError ? new Promise((ok) => setTimeout(ok, 1500)).then(() => ask<{ id: string }>('chat', body)) : Promise.reject(e)))
        ids.set(p.key, got.id)
        tell(ids.size)
        const key = p.key
        store.setState((s) => ({ draft: { ...s.draft, pics: s.draft.pics.map((x) => (x.key === key ? { ...x, id: got.id } : x)) } }))
      }
    }
    await Promise.all([one(), one(), one()])
    void keepDraft()
    return pics.map((p) => ({ id: ids.get(p.key)!, name: p.name, label: p.label, note: p.note, kind: p.kind, read: p.read, thumb: p.thumb }))
  }

  return { keepDraft, findDraft, clearDraft, say, about, drop, add, addFiles, handOver, sentLately }
}
