// Photos and papers. A photo is brought down to a sensible size as it is added, with a small copy for lists;
// both are kept on the device at once and sent when there is signal. Anything not here yet is fetched the
// first time it is looked at.

import { useEffect, useState } from 'react'
import type { Held } from '../host'
import type { All, Filed, FileKind, ID, Todo } from '../model/types'
import { Refused } from './backend'
import { newId, refusal, type Who } from './rules'
import { act, add, clearOut, inTime, lookedAt, readKept, theHost, theKept, unheard, useCp } from './store'

const SIDE = 2000
const SMALL = 480
/** The most the account will take. */
export const MOST = 25 * 1024 * 1024
export const PDF = 'application/pdf'
/** The last is what a phone calls a file when nobody has told it what it is, which can be a PDF from another app. */
export const TAKES = 'image/*,application/pdf,.pdf,.docx,.xlsx,application/octet-stream'
const OFFICE = /officedocument\.(wordprocessingml|spreadsheetml)/

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('That file could not be read as an image.'))
    img.src = src
  })

async function drawn(img: HTMLImageElement, side: number, quality: number): Promise<Blob> {
  const w = img.naturalWidth || 1200
  const h = img.naturalHeight || 900
  const k = Math.min(1, side / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * k))
  c.height = Math.max(1, Math.round(h * k))
  const g = c.getContext('2d')
  if (!g) throw new Error('This browser could not read the image.')
  // a drawing saved with nothing behind it would otherwise come out black
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, c.width, c.height)
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', quality))
  // phones are slow to give the memory of a canvas back unless it is emptied
  c.width = c.height = 0
  if (!out) throw new Error('There is not enough storage on this device to save that image.')
  return out
}
/** A picture at the size it is kept, and a small one for lists. */
export async function shrink(file: Blob): Promise<{ full: Blob; small: Blob }> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    return { full: await drawn(img, SIDE, 0.82), small: await drawn(img, SMALL, 0.74) }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Whose it is, which is also where it is kept. */
export type Where = { job_id: ID } | { staff_id: ID; todo?: Pick<Todo, 'id' | 'private'> } | { all: true } | { boss: true }
/** A photo for a private task has a place of its own: the creator can open anything that is kept under somebody's name. */
const folder = (w: Where) => ('job_id' in w ? `jobs/${w.job_id}` : 'staff_id' in w && w.todo?.private ? `tasks/${w.todo.id}` : 'staff_id' in w ? `staff/${w.staff_id}` : 'all' in w ? 'team/all' : 'boss/papers')
const endOf = (type: string, name: string) => (type === 'application/pdf' ? 'pdf' : (/\.([a-z0-9]{2,5})$/i.exec(name)?.[1].toLowerCase() ?? 'bin'))

/** Keep a file here and put it on the list to be sent, without a line about it anywhere. Where it went. */
export async function putBlob(where: string, blob: Blob, end = 'jpg'): Promise<string> {
  const path = `${where}/${newId()}.${end}`
  const keep = () => theKept().set(`file:${path}`, blob)
  // a new one is worth more than what can be fetched again
  await keep().catch(() => clearOut(true).then(keep)).catch(() => {
    throw new Refused('This device could not store that file. Free up some space on it, then try again.')
  })
  hold(path, blob)
  act({ id: newId(), do: 'up', path })
  return path
}

/** A photo or a paper that has been looked over and brought down to size, but not put anywhere yet. */
export interface Ready {
  full: Blob
  /** A small copy, for a picture. */
  small?: Blob
  name: string
}
/** Files that are the app's own already. */
const ours = new WeakSet<Blob>()
/**
 * A file as the app's own copy, called what it is. A phone only lends out one that is chosen, and may have taken it back by the time Save is
 * pressed: all of it is read at once. What it is goes by what is in it, as a phone does not always say so for one that comes from another app,
 * nor keep the end of its name.
 */
export async function known(file: Blob): Promise<Blob> {
  // a picture is drawn again as soon as it is added, and something this big is not going to be kept
  if (ours.has(file) || /^image\//.test(file.type) || file.size > MOST * 8) return file
  const name = file instanceof File ? file.name : ''
  const all = await file.arrayBuffer().catch(() => {
    throw new Refused('That file could not be opened. If it is kept online, download it to this device first, then choose it again.')
  })
  const mine = (type: string) => {
    const f = new File([all], name, { type })
    ours.add(f)
    return f
  }
  if (file.type === PDF || OFFICE.test(file.type)) return mine(file.type)
  const start = new Uint8Array(all, 0, Math.min(1024, all.byteLength))
  const says = String.fromCharCode(...start)
  const end = /\.(docx|xlsx)$/i.exec(name)?.[1].toLowerCase()
  const type = /%PDF-\d/.test(says) ? PDF
    : says.startsWith('\xff\xd8\xff') ? 'image/jpeg'
    : says.startsWith('\x89PNG') ? 'image/png'
    : /^RIFF[^]{4}WEBP/.test(says) ? 'image/webp'
    : /^[^]{4}ftyp(hei[cfx]|mif1|avif)/.test(says) ? 'image/heic'
    : says.startsWith('PK') && end ? `application/vnd.openxmlformats-officedocument.${end === 'docx' ? 'wordprocessingml.document' : 'spreadsheetml.sheet'}`
    : ''
  return mine(type || file.type)
}
export async function ready(from: Blob): Promise<Ready> {
  const file = await known(from)
  const name = file instanceof File ? file.name : ''
  if (file.type.startsWith('image/')) return { ...(await shrink(file)), name }
  if (file.type !== PDF && !OFFICE.test(file.type)) throw new Refused('That file type is not supported. Use an image, a PDF, or a Word or Excel file.')
  if (file.size > MOST) throw new Refused('That file is too large. The maximum size is 25 MB.')
  return { full: file, name }
}

/** Add a photo or a paper. It is there to see as soon as this has come back. */
export async function addFile(file: Blob | Ready, where: Where, kind: FileKind, more: Partial<Pick<Filed, 'name' | 'caption' | 'hidden' | 'must_read' | 'for_id'>> = {}): Promise<ID> {
  const { full, small, name: called } = file instanceof Blob ? await ready(file) : file
  const name = more.name ?? called
  const to = folder(where)
  const { type, size } = full
  const path = await putBlob(to, full, small ? 'jpg' : endOf(type, name))
  const thumb = small ? await putBlob(to, small) : null
  return add('files', { job_id: 'job_id' in where ? where.job_id : null, staff_id: 'staff_id' in where ? where.staff_id : null, kind, path, thumb, name: name.slice(0, 200), type, size, caption: more.caption ?? '', hidden: more.hidden ?? 'boss' in where, must_read: more.must_read ?? false, ...(more.for_id ? { for_id: more.for_id } : {}), ...('staff_id' in where && where.todo ? { todo_id: where.todo.id } : {}) })
}

/** Whether something that is not theirs to change goes by it: an expense or an invoice that has been approved, or somebody else's certificate. That would be left without it, and they could not put it back. */
const goesBy = ({ costs, bills, certs }: All, id: ID, me: Who): boolean =>
  Object.values(costs).some((c) => (c.file_id === id || c.pages.includes(id)) && c.state !== 'asked' && c.state !== 'declined') ||
  Object.values(bills).some((b) => (b.file_id === id || b.pages.includes(id)) && (b.state !== 'new' || b.by_id !== me.id)) ||
  Object.values(certs).some((c) => c.file_id === id && c.by_id !== me.id)
/** Whether they can put words to it, move it or delete it. What the account would refuse is not offered: on an archived job, say, or once what it was taken for has been signed off. */
export const canChange = (all: All, f: Pick<Filed, 'id' | 'by_id'>, me: Who): boolean => (me.boss || (f.by_id === me.id && !goesBy(all, f.id, me))) && !refusal(all, { id: '', do: 'del', t: 'files', key: f.id }, me)

// ── looking at them ──

/** Addresses of the ones on the screen lately. The oldest are let go of, once they are not on it any more. */
const urls = new Map<string, string>()
/** In how many places each of them is on the screen now. */
const shown = new Map<string, number>()
function hold(path: string, blob: Blob): string {
  const had = urls.get(path)
  if (had) return had
  const url = URL.createObjectURL(blob)
  urls.set(path, url)
  if (urls.size > 400)
    for (const [oldest, old] of urls) {
      if (oldest === path || shown.has(oldest)) continue
      urls.delete(oldest)
      setTimeout(() => URL.revokeObjectURL(old), 30000)
      break
    }
  return url
}
const asked = new Map<string, Promise<Blob>>()
/** How long to wait for all of one: a big one takes that long where there is hardly any signal. */
const longest = (path: string): number => 60_000 + (Object.values(useCp.getState().all.files).find((f) => f.path === path)?.size || 1_000_000) / 8
/** A file, from the device if it is on it. `looking`: somebody is about to see it, so it is there the next time, with or without a signal. */
export function blobOf(path: string, looking = true): Promise<Blob> {
  if (looking) lookedAt(path)
  const now = asked.get(path)
  if (now) return now
  const p = (async () => {
    const kept = theKept()
    const here = await readKept(path)
    if (here) return here
    const got = await inTime(longest(path), theHost().backend.getFile(path))
    // what only goes into another file is kept if it is small, until the next clear-out, so that one that was broken off does not begin again.
    // Nothing is, once whoever asked for it has signed out
    if ((looking || got.size < 1500000) && kept === theKept()) void kept.set(`file:${path}`, got).catch(() => {})
    return got
  })()
  asked.set(path, p)
  void p.finally(() => asked.delete(path)).catch((e: unknown) => e instanceof Refused || unheard())
  return p
}
/** A certificate as EProject is asked about it, with the way to the PDF that is opened here: what can be read here can be converted. */
export const withPdf = (held: Held): Held => ({ ...held, pdf: () => blobOf(held.path) })
/** The address of a file, once it is here. `null`: it could not be had. `turn`: another number asks for it again. */
export function useFile(path: string | null | undefined, turn = 0): string | null | undefined {
  const [got, setGot] = useState<{ path: string; url: string | null }>()
  // what could not be had without signal is asked for again when there is some
  const online = useCp((s) => s.online)
  const held = path ? urls.get(path) : undefined
  useEffect(() => {
    if (!path) return
    shown.set(path, (shown.get(path) ?? 0) + 1)
    return () => void (shown.get(path) === 1 ? shown.delete(path) : shown.set(path, shown.get(path)! - 1))
  }, [path])
  useEffect(() => {
    if (!path) return
    if (urls.has(path)) return lookedAt(path)
    let on = true
    setGot((x) => (x?.url === null ? undefined : x))
    blobOf(path).then(
      (b) => on && setGot({ path, url: hold(path, b) }),
      () => on && setGot({ path, url: null }),
    )
    return () => void (on = false)
  }, [path, online, turn])
  return held ?? (got && got.path === path ? got.url : undefined)
}
/** A file itself, once it is here. `null`: it could not be had. Nothing is fetched without a path. */
export function useBlob(path: string | null | undefined, turn = 0): Blob | null | undefined {
  const [got, setGot] = useState<{ path: string; blob: Blob | null }>()
  const online = useCp((s) => s.online)
  const have = !!got?.blob && got.path === path
  useEffect(() => {
    if (!path || have) return
    let on = true
    setGot((x) => (x?.blob === null ? undefined : x))
    blobOf(path).then(
      (blob) => on && setGot({ path, blob }),
      () => on && setGot({ path, blob: null }),
    )
    return () => void (on = false)
  }, [path, online, have, turn])
  return got && got.path === path ? got.blob : undefined
}
/** Forget the addresses: somebody else is looking now. */
export function letGo(): void {
  for (const u of urls.values()) URL.revokeObjectURL(u)
  urls.clear()
}

/** Whether this device has somewhere to send a file to from here, as a phone does. */
export const canShare = (file = new File([''], 'a.pdf', { type: 'application/pdf' })): boolean => !theHost().save && window.top === window.self && matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] })
/** Hand a file over: the phone's own Share sheet where there is one, and a download everywhere else. `text`: what to say with it, where it is sent from that sheet. */
export async function handOver(blob: Blob, name: string, title = name, text?: string): Promise<boolean> {
  const own = theHost().save
  if (own) {
    await own(blob, name)
    return true
  }
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' })
  if (canShare(file)) {
    try {
      await navigator.share({ files: [file], title, ...(text ? { text } : {}) })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  return true
}
/** What it is saved as: by its job, where it is one of the documents, and otherwise by its own name. */
export async function savedName(f: Pick<Filed, 'id' | 'kind' | 'path' | 'name' | 'type'>): Promise<string> {
  const own = f.name || `Certiphase.${endOf(f.type, f.path)}`
  const called = (await import('./calledHere')).fileCalled(f)
  return called ? `${called}.${endOf(f.type, f.path)}` : own
}
export async function openFile(f: Pick<Filed, 'id' | 'kind' | 'path' | 'name' | 'type'>): Promise<void> {
  await handOver(await blobOf(f.path), await savedName(f))
}
