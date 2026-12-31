// Pictures: photos taken on the job and drawings put under a plan to trace over. The builds hold
// only a line about each one; the picture itself is kept on its own, so that saving a build after
// every change does not mean writing all of its photos out again.

import { storage, type KV } from './storage'

const FULL = 'photo:'
const THUMB = 'thumb:'
/** Pictures no build was using when last looked, each with when that was first noticed. */
const LOOSE = 'loose'
/** How long one is left before it is thrown away: the delete may still be undone, or another window may have only just taken it. */
const DAY = 86400000
/** Longest side of a photo as it is kept, and of the small copy shown in lists. */
const SIDE = 1600
const SMALL = 320

export interface Picture {
  data: string
  w: number
  h: number
}

/** The ones looked at lately, so that going back to one is instant. */
const recent = new Map<string, string>()
/** How many are held on to, and how many letters of them. A small one is some twenty thousand and a full one can be half a million, so the number alone could come to more memory than a phone gives an app. */
const MOST = 160
const ROOM = 20_000_000
let held = 0
const drop = (key: string) => {
  held -= recent.get(key)?.length ?? 0
  recent.delete(key)
}
const keep = (key: string, data: string): string => {
  drop(key)
  recent.set(key, data)
  held += data.length
  // the ones looked at longest ago go first, and never the one that has only just been looked at
  while (recent.size > 1 && (recent.size > MOST || held > ROOM)) drop(recent.keys().next().value!)
  return data
}

/** A part of a picture, each side of it a part of the whole from 0 to 1. */
export interface Crop {
  x: number
  y: number
  w: number
  h: number
}

function draw(src: CanvasImageSource, wide: number, high: number, side: number, type: string, quality: number, only?: Crop): Picture {
  const [w, h] = only ? [wide * only.w, high * only.h] : [wide, high]
  const k = Math.min(1, side / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * k))
  c.height = Math.max(1, Math.round(h * k))
  const g = c.getContext('2d')
  if (!g) throw new Error('This browser could not read the picture')
  // a drawing saved with nothing behind it would otherwise come out black
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'
  if (only) g.drawImage(src, (-only.x * c.width) / only.w, (-only.y * c.height) / only.h, c.width / only.w, c.height / only.h)
  else g.drawImage(src, 0, 0, c.width, c.height)
  const out = { data: c.toDataURL(type, quality), w: c.width, h: c.height }
  // phones are slow to give the memory of a canvas back unless it is emptied
  c.width = c.height = 0
  return out
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('That file could not be read as a picture'))
    img.src = src
  })
}

/** A picture from the camera or a file, the right way up and brought down to a sensible size. */
export async function readPicture(file: Blob, side = SIDE, quality = 0.8, only?: Crop): Promise<Picture> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('That file could not be read as a picture')
    return draw(img, img.naturalWidth, img.naturalHeight, side, 'image/jpeg', quality, only)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Several pictures out of one file, which is only opened once: the whole of it at one size, parts of it at another. `want` is asked once it is known how big it is. */
export async function readPictures(file: Blob, want: (w: number, h: number) => { side: number; quality: number; only?: Crop }[]): Promise<Picture[]> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const [w, h] = [img.naturalWidth, img.naturalHeight]
    if (!w || !h) throw new Error('That file could not be read as a picture')
    const out: Picture[] = []
    for (const x of want(w, h)) {
      out.push(draw(img, w, h, x.side, 'image/jpeg', x.quality, x.only))
      // each is a good few million pixels: let the page breathe in between
      await new Promise((r) => setTimeout(r))
    }
    return out
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Written straight away, or not at all: a picture is too big to hold on to and try again. */
const write = (kv: KV, key: string, data: string) => (kv.put ? kv.put(key, data) : kv.set(key, data))

/** Keep a picture. Fails if the device has no room for it. */
export async function putPicture(id: string, data: string): Promise<void> {
  const kv = await storage()
  await write(kv, FULL + id, data)
  keep(FULL + id, data)
  drop(THUMB + id)
}

const asData = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })

/** Keep a PDF, in the same place and the same way as a picture, so that it goes wherever its job's photos do. It is not held on to in memory: they are big. */
export async function putPdf(id: string, file: Blob): Promise<void> {
  const data = await asData(new Blob([file], { type: 'application/pdf' }))
  await write(await storage(), FULL + id, data)
}

/** A PDF that was kept. Undefined: it is not on this device, and could not be fetched. */
export async function getPdf(id: string): Promise<Blob | undefined> {
  const kv = await storage()
  const data = (await kv.get<string>(FULL + id).catch(() => undefined)) ?? (await fetchIn(kv, id))
  const at = data?.indexOf(',') ?? -1
  if (!data || at < 0) return undefined
  return new Blob([Uint8Array.from(atob(data.slice(at + 1)), (c) => c.charCodeAt(0))], { type: 'application/pdf' })
}

/** Pictures on a job of one's own that are with another company, each with which: a copy was made of a job of theirs. */
export const LENT = 'sync-lent'
export async function borrow(ids: readonly string[], firm: string): Promise<void> {
  const kv = await storage()
  await kv.set(LENT, { ...(await kv.get<Record<string, string>>(LENT)), ...Object.fromEntries(ids.map((id) => [id, firm])) })
}

/** Where to look for a picture that is not on this device: the account, when there is one. */
let elsewhere: ((id: string) => Promise<string | undefined>) | undefined
export const lookElsewhere = (fn: typeof elsewhere) => void (elsewhere = fn)

async function fetchIn(kv: KV, id: string): Promise<string | undefined> {
  const data = await elsewhere?.(id).catch(() => undefined)
  if (!data) return undefined
  keep(FULL + id, data)
  // no room for it: it is fetched again next time
  void write(kv, FULL + id, data).catch(() => {})
  return data
}

/** The picture itself. Undefined: it is not on this device. */
export async function getPicture(id: string): Promise<string | undefined> {
  const had = recent.get(FULL + id)
  if (had) return keep(FULL + id, had)
  const kv = await storage()
  const data = await kv.get<string>(FULL + id).catch(() => undefined)
  if (data) keep(FULL + id, data)
  return data ?? fetchIn(kv, id)
}

/** A small copy for lists, made the first time it is wanted. */
export async function getThumb(id: string): Promise<string | undefined> {
  const had = recent.get(THUMB + id)
  if (had) return keep(THUMB + id, had)
  const kv = await storage()
  let data = await kv.get<string>(THUMB + id).catch(() => undefined)
  if (!data) {
    const full = await getPicture(id)
    if (!full) return undefined
    const img = await loadImage(full).catch(() => undefined)
    if (!img) return undefined
    data = draw(img, img.naturalWidth, img.naturalHeight, SMALL, 'image/jpeg', 0.7).data
    // only a saving of time: if there is no room for it, it is made again next time
    void write(kv, THUMB + id, data).catch(() => {})
  }
  keep(THUMB + id, data)
  return data
}

/** The pictures with these ids, for a backup or a copy to hand over. Ones that are missing are left out. */
export async function gatherPictures(ids: Iterable<string>): Promise<Record<string, string>> {
  const kv = await storage()
  const out: Record<string, string> = {}
  for (const id of new Set(ids)) {
    const data = recent.get(FULL + id) ?? (await kv.get<string>(FULL + id).catch(() => undefined)) ?? (await fetchIn(kv, id))
    if (data) out[id] = data
  }
  return out
}

/** Take in the pictures that came with a file, and say how many the device had no room for. Only pictures, and the PDFs of certificates: anything else in there is not kept. */
export async function putPictures(all: unknown): Promise<number> {
  if (!all || typeof all !== 'object') return 0
  const kv = await storage()
  let left = 0
  for (const [id, data] of Object.entries(all as Record<string, unknown>)) {
    if (typeof data !== 'string' || !/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(data)) continue
    await write(kv, FULL + id, data).catch(() => void left++)
  }
  return left
}

/**
 * Throw away pictures no build has any more. One goes only once it has been without
 * a build for a day, so that deleting it can be undone, and a photo another window
 * is still in the middle of adding is never taken for a stray.
 */
export async function sweepPictures(used: Set<string>, now = Date.now()): Promise<number> {
  const kv = await storage()
  const since = (await kv.get<Record<string, number>>(LOOSE)) ?? {}
  const loose: Record<string, number> = {}
  let n = 0
  for (const prefix of [FULL, THUMB])
    for (const key of await kv.keys(prefix)) {
      const id = key.slice(prefix.length)
      if (used.has(id)) continue
      if (now - (since[id] ?? now) < DAY) {
        loose[id] = since[id] ?? now
        continue
      }
      await kv.del(key)
      drop(key)
      if (prefix === FULL) n++
    }
  if (Object.keys(loose).length || Object.keys(since).length) await kv.set(LOOSE, loose)
  return n
}
