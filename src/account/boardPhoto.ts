// Having a board read from photos of it: getting them ready, sending them off, and waiting for what was read. Once it has started
// it goes on by itself, so the page can be closed meanwhile, and what was read is there on any of their devices until they have
// been through it. How it is read is in supabase/functions/_shared/board.ts.

import { create } from 'zustand'
import { asSeen, closerLooks } from '../certs/boardPhoto'
import { run, openCert } from '../features/jobs'
import type { Certificate, CertLine, ID, ProjectMeta } from '../model/types'
import { isAside, useStore } from '../model/store'
import { keep, kept } from '../platform/kept'
import { readPictures, type Crop, type Picture } from '../platform/pictures'
import { ask, db, whichAccount } from './api'
import { useAccount } from './state'
import { blobOf, FILES } from './sync'

/** What is said along with the photos, and kept with what was read. */
export interface About {
  /** Which board on the certificate. Nothing: a new one. */
  board: ID
  /** The photos, by what each is kept as with the job, and how big it was as it was sent. */
  photos: { id: ID; w: number; h: number }[]
  /** The closer looks at them, which go after them: of which photo, and what part of it. */
  parts: { of: number; x: number; y: number; w: number; h: number }[]
  words: string
}
export interface BoardRow {
  id: ID
  job_id: ID
  cert_id: ID
  about: About
  status: 'sending' | 'reading' | 'done' | 'failed' | 'stopped'
  found: unknown
  why: string | null
  cents: number
  made_at: string
  started_at: string | null
}
export interface Can {
  /** It has been set up: there is a key for it. */
  on: boolean
  /** It is for whoever is signed in. */
  may: boolean
  /** How many more this month. */
  left: number
}

export const useBoards = create<{ can?: Can; list?: BoardRow[]; /** Which one is open in front of them. */ open?: ID }>(() => ({}))
const KEEP = () => `boards:${useAccount.getState().me?.id ?? ''}`
/** Whether it can be used, as far as was known the last time. */
export const couldRead = (): Can | undefined => useBoards.getState().can ?? kept<Can>(KEEP())

export async function whatCan(): Promise<Can> {
  const can = await ask<Can>('board', { do: 'state' })
  useBoards.setState({ can })
  // what is so in a demo is not so once it is over
  if (!isAside()) keep(KEEP(), can)
  return can
}

const COLS = 'id,job_id,cert_id,about,status,found,why,cents,made_at,started_at'
const put = (x: Partial<BoardRow> & { id: ID }) => useBoards.setState((s) => ({ list: s.list?.map((r) => (r.id === x.id ? { ...r, ...x } : r)) }))
const gone = (id: ID) => useBoards.setState((s) => ({ list: s.list?.filter((r) => r.id !== id) }))

/** The ones they have not been through yet, from whichever device they were sent. */
export async function lookForBoards(): Promise<void> {
  const since = new Date(Date.now() - 60 * 86400000).toISOString()
  const { data } = await db.from('board_reads').select(COLS).is('taken_at', null).in('status', ['reading', 'done', 'failed']).gte('made_at', since).order('made_at', { ascending: false }).limit(20)
  if (!data) return
  useBoards.setState({ list: data as BoardRow[] })
  follow()
}

// ───────── Getting the photos ready ─────────

/** All of the pictures together are kept under this, so that they go in one message. */
const MOST = 12_000_000
export const PHOTOS = 4

export interface Ready {
  about: Pick<About, 'parts'> & { photos: { w: number; h: number }[] }
  /** To be read: the photos, then the closer looks. */
  pics: Blob[]
  /** The size that a photo is kept with the job at. */
  copies: Picture[]
}

export async function getReady(files: readonly Blob[]): Promise<Ready> {
  for (const quality of [0.86, 0.74, 0.6, 0.45]) {
    const wholes: Picture[] = []
    const copies: Picture[] = []
    const close: { of: number; at: Crop; pic: Picture }[] = []
    for (const [of, f] of files.entries()) {
      let looks: Crop[] = []
      const got = await readPictures(f, (w, h) => {
        looks = closerLooks(w, h)
        const s = asSeen(w, h)
        const side = Math.max(s.w, s.h)
        return [{ side: 1600, quality: 0.8 }, { side, quality }, ...looks.map((only) => ({ side: Math.round(side), quality, only }))]
      })
      copies.push(got[0])
      wholes.push(got[1])
      got.slice(2).forEach((pic, i) => close.push({ of, at: looks[i], pic }))
    }
    const all = [...wholes, ...close.map((x) => x.pic)]
    // four letters stand for three bytes
    if (quality > 0.45 && all.reduce((n, x) => n + x.data.length * 0.75, 0) > MOST) continue
    const parts = close.map(({ of, at }) => {
      const { w, h } = wholes[of]
      return { of, x: Math.round(at.x * w), y: Math.round(at.y * h), w: Math.round(at.w * w), h: Math.round(at.h * h) }
    })
    return { about: { photos: wholes.map(({ w, h }) => ({ w, h })), parts }, pics: await Promise.all(all.map((x) => blobOf(x.data))), copies }
  }
  throw new Error('Those photos are too big to send together. Try with fewer.')
}

// ───────── Sending them, and waiting ─────────

let going = 0
/** Whether any are on their way at the moment. */
export const sending = (): boolean => going > 0
/** Send them off to be read. `tell` is told how far it has got, from 0 to 1. Gives back which one it is. */
export async function sendBoard(job: ID, cert: ID, about: About, pics: readonly Blob[], tell: (done: number) => void): Promise<ID> {
  const account = whichAccount()
  going++
  let id: ID | undefined
  try {
    const { data, error } = await db.rpc('begin_board_read', { job, cert, about, pics: pics.length })
    if (error) throw error
    id = data as ID
    let done = 0
    // three at a time: one after another is slow, and all at once is hard on a poor signal
    const left = pics.map((p, n) => ({ p, n }))
    await Promise.all(
      [0, 1, 2].map(async () => {
        for (let x = left.shift(); x; x = left.shift()) {
          const { p, n } = x
          let r = await db.storage.from(FILES).upload(`boards/${id}/${n}`, p, { upsert: true, contentType: 'image/jpeg' })
          if (r.error) r = await db.storage.from(FILES).upload(`boards/${id}/${n}`, p, { upsert: true, contentType: 'image/jpeg' })
          if (r.error) throw new Error(r.error.message)
          tell(++done / pics.length)
        }
      }),
    )
    const now = await ask<BoardRow>('board', { do: 'start', id })
    if (account !== whichAccount()) throw new Error('That was for somebody else, who has gone.')
    const row: BoardRow = { id, job_id: job, cert_id: cert, about, status: now.status, found: now.found ?? null, why: now.why ?? null, cents: now.cents ?? 0, made_at: new Date().toISOString(), started_at: now.started_at ?? new Date().toISOString() }
    useBoards.setState((s) => ({ list: [row, ...(s.list ?? [])] }))
    follow()
    return id
  } catch (e) {
    // nothing is left of one that did not get as far as being read. One that was refused has why it was with it, which is what is being said now
    if (id && account === whichAccount()) void stopped(id).catch(() => {})
    throw e
  } finally {
    going--
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
let since = 0
const reading = () => useBoards.getState().list?.filter((x) => x.status === 'reading') ?? []
/** Ask after the ones being read, every few seconds and then less often, for as long as there are any. */
export function follow(): void {
  if (!reading().length) return
  since = Date.now()
  timer ??= setTimeout(() => void again(), 3000)
}
async function again(): Promise<void> {
  const account = whichAccount()
  if (document.visibilityState === 'visible' && navigator.onLine !== false)
    for (const x of reading()) {
      // no answer is no news: it is asked again
      const now = await ask<BoardRow>('board', { do: 'look', id: x.id }).catch(() => undefined)
      // somebody else is here now, with boards of their own to be asked after
      if (account !== whichAccount()) break
      if (!now || now.status === 'reading') continue
      put({ id: x.id, status: now.status, found: now.found, why: now.why, cents: now.cents })
      if (now.status === 'stopped') gone(x.id)
      else if (useBoards.getState().open !== x.id) tellThem({ ...x, status: now.status })
    }
  timer = reading().length ? setTimeout(() => void again(), Date.now() - since < 90000 ? 4000 : 8000) : undefined
}
/** It is ready, and they are doing something else. */
function tellThem(x: BoardRow): void {
  useStore.getState().toastWith(x.status === 'done' ? 'The circuits have been read from your photos.' : 'The board could not be read from your photos.', { label: x.status === 'done' ? 'Check them' : 'See why', run: () => openBoard(x) })
}

/** Those for one certificate. What was read for one that had gone out by then can only go on the amendment that takes its place, so it is there for that. */
export const readsFor = (list: readonly BoardRow[], job: ID | undefined, { id, replaces }: Pick<Certificate, 'id' | 'replaces'>): BoardRow[] => list.filter((x) => x.job_id === job && (x.cert_id === id || (!!replaces && x.cert_id === replaces)))
/** Those to be gone through from the first page, each with its job and the line of its certificate. One that has gone out has nowhere for them. */
export const readsToSee = (list: readonly BoardRow[], index: readonly ProjectMeta[]): { x: BoardRow; m: ProjectMeta; c: CertLine }[] =>
  list.flatMap((x) => {
    const m = index.find((y) => y.id === x.job_id)
    const c = m?.certs?.find((y) => y.id === x.cert_id)
    return m && c && c.status !== 'issued' ? [{ x, m, c }] : []
  })

/** To the certificate that it is for, with what was read in front of them. */
export function openBoard(x: Pick<BoardRow, 'id' | 'job_id' | 'cert_id'>): void {
  useBoards.setState({ open: x.id })
  run(openCert(x.job_id, x.cert_id))
}

/** Stopped, and put away. Both are asked of the same account, whoever has come in between. */
async function stopped(id: ID): Promise<void> {
  const account = whichAccount()
  await ask('board', { do: 'stop', id })
  if (account === whichAccount()) await db.rpc('put_away_board_read', { read: id })
}
export async function stopBoard(id: ID): Promise<void> {
  await stopped(id)
  gone(id)
}
/** Been through, or not wanted: it is not offered again. */
export async function putAway(id: ID): Promise<void> {
  const { error } = await db.rpc('put_away_board_read', { read: id })
  if (error) throw error
  gone(id)
}
