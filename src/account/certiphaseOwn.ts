// Certificates that were made in another app and are the company's own now (src/certs/convert.ts), in the Certiphase part.
// The PDF there is the one that is drawn from the certificate here. It is drawn again whenever that has been put right, and
// goes back to being the one that came in when the certificate does. The one that came in is always kept with it there.

import type { InTheWay } from '../certs/convert'
import { MADE_THERE } from '../certs/easycert'
import { issuedPdf } from '../certs/issuedPdf'
import { certPhotos } from '../certs/life'
import type { Held, NotTurned } from '../certiphase/host'
import { idFor } from '../certiphase/model/ids'
import { ownName } from '../certiphase/model/own'
import type { Certificate, CertLine, ID, Project, ProjectMeta } from '../model/types'
import { putIn, useStore } from '../model/store'
import { openPdf } from '../platform/pdf'
import { getPdf, getPicture } from '../platform/pictures'
import { storage } from '../platform/storage'
import { db } from './api'
import { fine, jobAt, mine, putBack, putThere, table, takeFrom } from './certiphaseDb'
import { type CertRow, type FileRow, KIND, type LinkRow, ONE_OF_SEVERAL, onlyPdfs, type OwnPdf, ownAt, ownPdfs } from './certiphasePlan'
import { noSignal } from './decide'
import { useTheirs } from './theirs'

/** Ones there is nothing to be done with: a PDF of somebody else's making, or one that is to stay as it is. */
// a third list: what only stood in the way for a moment was once put on the first, and most kinds could not be read when the second was made
const LEFT = 'link-left-3'
let left: Set<ID> | undefined
const leftSo = async (): Promise<Set<ID>> => (left ??= new Set(await (await storage()).get<ID[]>(LEFT).catch(() => undefined)))
export async function leave(...ids: ID[]): Promise<void> {
  const all = await leftSo()
  for (const id of ids) all.add(id)
  await (await storage()).set(LEFT, [...all]).catch(() => {})
}
async function unleave(id: ID): Promise<void> {
  const all = await leftSo()
  if (all.delete(id)) await (await storage()).set(LEFT, [...all]).catch(() => {})
}

/** Drawn as it is now. Undefined with one of its photos not to be had on this device: the one that is there is the better of the two. */
export async function drawnNow({ p, c }: { p: Project; c: Certificate }): Promise<{ blob: Blob; name: string } | undefined> {
  for (const photo of certPhotos(p, c)) if (!(await getPicture(photo.id).catch(() => undefined))) return undefined
  return issuedPdf(c, p)
}

/** Whether a PDF was made in the app that these come from. */
export async function isOneOfThose(pdf: Blob): Promise<boolean> {
  const [{ isEasyCert }, doc] = await Promise.all([import('../certs/easycert'), openPdf(pdf)])
  try {
    if (isEasyCert([await doc.words(1)])) return true
    // the front page of some says nothing of it, and another page does
    const words = []
    for (let n = 1; n <= Math.min(doc.pages, 40); n++) words.push(await doc.words(n).catch(() => []))
    return isEasyCert(words)
  } finally {
    doc.close()
  }
}

const named = (name: string) => (/\.pdf$/i.test(name) ? name : `${name.replace(/\.\w+$/, '')}.pdf`).slice(-200)

/** Put the PDF there right. Whether it is done with: one that is not is tried again when the app is next opened. */
export async function putOwn(x: OwnPdf): Promise<boolean> {
  const { file } = x
  const p = await jobAt(x.project)
  const c = p?.certificates.find((y) => y.id === x.cert)
  if (!p || !c) return true
  /** Only where nobody has put another there since it was looked at. */
  const put = async (to: { path: string; thumb: string | null; size: number; name: string }) => void fine(await db.from('cp_files').update(to).eq('id', file.id).eq('path', file.path))
  if (x.back) {
    if (!c.file) return true
    let [path, size] = [file.thumb, c.file.size]
    if (!path) {
      const { blob } = await issuedPdf(c, p)
      path = `boss/certs/${idFor('pdf', file.id, 'back', String(Date.now()))}.pdf`
      size = blob.size
      await putThere(path, blob)
    }
    await put({ path, thumb: null, size, name: named(c.file.name) })
    // it was somebody's choice to have it so
    await leave(c.id)
    return true
  }
  if (!c.from) return true
  let thumb = file.thumb
  if (x.had === 'by hand') {
    // a scan of it that somebody has signed, say, is not the same thing and is not put away
    if (!(await isOneOfThose(await takeFrom(file.path)))) return leave(file.id).then(() => true)
    thumb = file.path
  } else if (x.had === 'original') thumb = file.path
  else if (x.had === 'made here' || !thumb) thumb = await original(c, file.id)
  const pdf = await drawnNow({ p, c })
  if (!pdf) return false
  const path = ownAt(file.id, c.updated, p.updated)
  await putThere(path, pdf.blob)
  await put({ path, thumb, size: pdf.blob.size, name: named(pdf.name) })
  return true
}
/** The PDF that one came from, put there beside it. Null where it is not to be had: then only the new one is there. */
export async function original(c: Certificate, file: ID): Promise<string | null> {
  const blob = c.from && (await getPdf(c.from.pdf.id).catch(() => undefined))
  if (!blob) return null
  const path = `boss/certs/${idFor('pdf', file, 'came as')}.pdf`
  await putThere(path, blob)
  return path
}

/** Every PDF there that is not as its certificate is here. */
export async function ownDue(index: readonly ProjectMeta[], files: readonly FileRow[], certs: readonly Pick<CertRow, 'id' | 'file_id' | 'eproject'>[], links: readonly Pick<LinkRow, 'kind' | 'eproject' | 'cert_id'>[]): Promise<{ id: ID; run: () => Promise<boolean> }[]> {
  return ownPdfs(index, files, certs, links, await leftSo()).map((x) => ({ id: `own:${x.file.id}`, run: () => putOwn(x) }))
}

const at = (cert: ID): { job: ID; x: CertLine } | undefined => {
  for (const m of mine()) {
    const x = m.certs?.find((c) => c.id === cert)
    if (x) return { job: m.id, x }
  }
  return undefined
}
/** Whether everything has been gone through with the account since the app was opened: a job that is not here by then has gone. */
const allHere = (): boolean => !!useTheirs.getState().at.at
/** A certificate as the PDF of it is known there. */
type OnFile = Pick<Held, 'file' | 'path'>

const LATER = 'It has been converted in EProject. The PDF filed here will be replaced when you are back online.'
const TRY = 'It has been converted in EProject, but the PDF filed here could not be replaced. This will be tried again in a while.'
const PHOTO = 'It has been converted in EProject, but one of its photos is not on this device, so the PDF filed here has not been replaced. Open the app on the device it was added from.'
const ANOTHER = 'It has been converted in EProject. The PDF filed here is a different one, such as a signed copy, so it has been kept.'
/** One of them there, at once. What was in the way of it, where the PDF there is still not the company's own: it is done with the others later on. */
export async function follow(cert: ID, on?: OnFile): Promise<string | undefined> {
  try {
    const links = fine(await db.from('cp_links').select('kind,eproject,cert_id').eq('eproject', cert)) as LinkRow[]
    const cols = 'id,file_id,eproject'
    const [by, linked] = await Promise.all([db.from('cp_certs').select(cols).eq('eproject', cert), db.from('cp_certs').select(cols).in('id', links.flatMap((l) => l.cert_id ?? []))])
    const rows = [...(fine(by) as CertRow[]), ...(fine(linked) as CertRow[])]
    const ids = [...new Set([...rows.flatMap((r) => r.file_id ?? []), ...(on ? [on.file] : [])])]
    if (!ids.length) return undefined
    const files = fine(await db.from('cp_files').select('id,path,name,type,thumb').in('id', ids)) as FileRow[]
    for (const x of ownPdfs(mine(), files, rows, links, new Set())) if (x.cert === cert && !(await putOwn(x))) return PHOTO
    if (!on) return undefined
    // it is only done once it is there
    const is = fine(await db.from('cp_files').select('path').eq('id', on.file).maybeSingle()) as { path: string } | null
    return is && !ownName(is.path) ? ANOTHER : undefined
  } catch (e) {
    console.warn('Its PDF will be put right in a while:', e)
    return noSignal(e) ? LATER : TRY
  }
}

/** What the ones that may have been completed there go by. */
const EASY = new Set([...MADE_THERE.map((id) => KIND[id]), ...ONE_OF_SEVERAL])
const AWAY = 'The EProject build that it is on is not on this device yet. Check your connection, then try again in a minute.'
export const UNREAD = 'It is not laid out in a way that can be read in full, so it stays as a PDF.'
export const WHY: Record<InTheWay, string> = {
  away: 'Its PDF is not on this device, and could not be fetched from your account. If you have no signal, try again when you do.',
  broken: 'Its PDF could not be opened, so it stays as it is.',
  other: 'It was not completed in Tysoft EasyCert, so it stays as a PDF.',
  kind: 'It was completed in Tysoft EasyCert, but it is not one of the certificates that can be converted, so it stays as a PDF.',
  unread: UNREAD,
  several: 'There are several certificates in that PDF, so it stays as a PDF. Save each of them as a PDF by itself, and each can be converted.',
  another: 'That PDF is a different certificate: the number on it is not the same.',
  room: 'There is not enough room on this device for the photos that are in it. Free some space, or convert it on another device.',
}
/** A copy of the PDF of one, and whether it is the one that is kept on the job here. */
interface Copy {
  blob: Blob
  kept?: true
}
/**
 * The PDF of one, from wherever there is one. The copy on the job here comes first. It may never have come to this device,
 * though, nor got as far as the account from the one that it was added on, and then any other will do: what can be read there
 * can be converted. One that is from the app that these come from is wanted before one that is not.
 */
export async function anyCopy(c: Held, f?: Certificate['file']): Promise<Copy | undefined> {
  let first: Copy | undefined
  const places: [get: () => Promise<Blob | undefined>, kept?: true][] = [
    ...(f ? [[() => getPdf(f.was ?? f.id), true] as [() => Promise<Blob | undefined>, true]] : []),
    // what is there is no longer the one that came in
    ...(ownName(c.path) ? [] : ([[async () => c.pdf?.()], [() => takeFrom(c.path)]] as [() => Promise<Blob | undefined>][])),
  ]
  for (const [get, kept] of places) {
    const blob = await get().catch(() => undefined)
    if (!blob?.size) continue
    const got: Copy = { blob, ...(kept ? { kept } : {}) }
    if (await isOneOfThose(blob).catch(() => false)) return got
    first ??= got
  }
  return first
}
/** What it goes by on the list of ones to leave: one that is on no job here goes by what it is there. */
const keyOf = (c: Held): ID => (c.there && at(c.there) ? c.there : c.id)
/** What each has been found to be since the app was opened. */
const found = new Map<ID, boolean>()
/** Whether one there was completed in the app that these come from. Undefined where its PDF is not to be had. */
export async function check(c: Held): Promise<boolean | undefined> {
  const had = found.get(c.file)
  if (had !== undefined) return had
  const got = c.there ? at(c.there) : undefined
  const is = got?.x.file && (await jobAt(got.job))?.certificates.find((y) => y.id === c.there)
  const copy = await anyCopy(c, (is && is.file) || undefined)
  if (!copy) return undefined
  // one that cannot be opened is no more than a PDF
  const yes = await isOneOfThose(copy.blob).catch(() => false)
  found.set(c.file, yes)
  return yes
}
/** For the certificates page there. */
export const own = {
  /** Whether it is on a job here, by what it goes by there. */
  isHere: (c: Held): boolean => !!c.there && !!at(c.there),
  check,
  pdfs: (all: Held[]): ID[] => onlyPdfs(mine(), all),
  async look(c: Held): Promise<'turn' | 'try' | 'back' | undefined> {
    const got = c.there && at(c.there)
    // it is, and its PDF there is still to follow
    if (got && got.x.from) return ownName(c.path) || (await leftSo()).has(c.file) ? 'back' : 'turn'
    if (!onlyPdfs(mine(), [c]).length) return undefined
    const is = await check(c)
    // with no PDF of it to be had, what it is filed as is all there is to go by
    return is ? 'turn' : is === undefined && EASY.has(c.kind) ? 'try' : undefined
  },
  async waiting(all: Held[]): Promise<ID[]> {
    const as = await leftSo()
    const only = new Set(onlyPdfs(mine(), all))
    const out: ID[] = []
    for (const c of all) {
      const got = c.there && at(c.there)
      // one that is on no job here may only be on its way, until everything has been gone through
      if (!only.has(c.id) || as.has(keyOf(c)) || !EASY.has(c.kind) || (got ? got.x.old || !got.x.file : !allHere())) continue
      const is = await check(c)
      if (is) out.push(c.id)
      // somebody else's: there is nothing to ask about it, now or the next time
      else if (is === false) await leave(keyOf(c))
    }
    return out
  },
  /** `look`: told how many things there are to look at on it, once it is their own. */
  async turn(c: Held, pdf?: Blob, look?: (n: number) => void): Promise<NotTurned | undefined> {
    const got = c.there && at(c.there)
    const is = got && (await jobAt(got.job))?.certificates.find((y) => y.id === c.there)
    if (!is) return { why: AWAY }
    if (is.file) {
      const copy = pdf ? { blob: pdf } : await anyCopy(c, is.file)
      if (!copy) return { why: WHY.away, lost: true }
      let why = 'unread' as InTheWay
      const into = await (await import('../certs/convert')).convertible(is, (x) => void (why = x), 'kept' in copy ? undefined : copy.blob, !!pdf)
      if (!into) {
        // it is not asked about again. What only stood in the way just now is
        if (!pdf && (why === 'other' || why === 'kind' || why === 'unread' || why === 'several')) await leave(is.id)
        return { why: WHY[why], ...(why === 'away' || (pdf && why !== 'room') ? { lost: true as const } : {}) }
      }
      if (!(await putIn(got!.job, (d) => d.certificates.filter((y) => y.id === is.id && y.file).forEach(into)))) return { why: AWAY }
      if (!('kept' in copy) && !ownName(c.path)) await putBack(c.path, copy.blob)
      look?.(into.look.length)
    }
    await unleave(is.id)
    const not = await follow(is.id, c)
    return not ? { why: not } : undefined
  },
  async back(cert: ID): Promise<void> {
    const got = at(cert)
    if (!got) return
    const { onlyThePdf } = await import('../certs/convert')
    await putIn(got.job, (d) => d.certificates.filter((y) => y.id === cert).forEach(onlyThePdf))
    await leave(cert)
    await follow(cert)
  },
  leave: (all: Held[]) => leave(...all.map(keyOf)),
  async open(cert: ID): Promise<void> {
    const got = at(cert)
    if (!got) return
    const now = useStore.getState
    await now().openProject(got.job)
    if ((now().own ?? now().project)?.id === got.job) now().setUi({ screen: 'project', tab: 'certs', certId: cert, from: { label: 'Certiphase', ui: { screen: 'certiphase' } } })
  },
}
