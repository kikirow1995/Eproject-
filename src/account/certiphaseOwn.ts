// Certificates that were made in another app and are the company's own now (src/certs/convert.ts), in the Certiphase part.
// The PDF there is the one that is drawn from the certificate here. It is drawn again whenever that has been put right, and
// goes back to being the one that came in when the certificate does. The one that came in is always kept with it there.

import { issuedPdf } from '../certs/issuedPdf'
import { certPhotos } from '../certs/life'
import { idFor } from '../certiphase/model/ids'
import type { Certificate, CertLine, ID, Project, ProjectMeta } from '../model/types'
import { putIn, useStore } from '../model/store'
import { openPdf } from '../platform/pdf'
import { getPdf, getPicture } from '../platform/pictures'
import { storage } from '../platform/storage'
import { db } from './api'
import { fine, jobAt, mine, putThere, table, takeFrom } from './certiphaseDb'
import { type CertRow, type FileRow, type LinkRow, type OwnPdf, ownAt, ownPdfs } from './certiphasePlan'

/** Ones there is nothing to be done with: a PDF of somebody else's making, or one that is to stay as it is. */
const LEFT = 'link-left'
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
async function isOneOfThose(pdf: Blob): Promise<boolean> {
  const [{ isEasyCert }, doc] = await Promise.all([import('../certs/easycert'), openPdf(pdf)])
  try {
    return isEasyCert([await doc.words(1)])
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
/** One of them there, at once. Without signal, or with something in the way, it is done with the others later on. */
async function follow(cert: ID): Promise<void> {
  try {
    const links = fine(await db.from('cp_links').select('kind,eproject,cert_id').eq('eproject', cert)) as LinkRow[]
    const cols = 'id,file_id,eproject'
    const [by, linked] = await Promise.all([db.from('cp_certs').select(cols).eq('eproject', cert), db.from('cp_certs').select(cols).in('id', links.flatMap((l) => l.cert_id ?? []))])
    const rows = [...(fine(by) as CertRow[]), ...(fine(linked) as CertRow[])]
    const ids = rows.flatMap((r) => r.file_id ?? [])
    if (!ids.length) return
    const files = fine(await db.from('cp_files').select('id,path,name,type,thumb').in('id', ids)) as FileRow[]
    for (const x of ownPdfs(mine(), files, rows, links, new Set())) if (x.cert === cert) await putOwn(x)
  } catch (e) {
    console.warn('Its PDF will be put right in a while:', e)
  }
}

const EASY = ['eic', 'eicr']
/** For the certificates page there. */
export const own = {
  async look(cert: ID): Promise<'turn' | 'back' | undefined> {
    const got = at(cert)
    if (!got || got.x.status !== 'issued') return undefined
    if (got.x.from) return 'back'
    if (!got.x.file || !EASY.includes(got.x.formId)) return undefined
    const c = (await jobAt(got.job))?.certificates.find((y) => y.id === cert)
    const blob = c?.file && (await getPdf(c.file.was ?? c.file.id).catch(() => undefined))
    return blob && (await isOneOfThose(blob).catch(() => false)) ? 'turn' : undefined
  },
  async waiting(): Promise<ID[]> {
    const all = await leftSo()
    return mine().flatMap((m) => (m.certs ?? []).filter((x) => x.status === 'issued' && x.file && !x.old && EASY.includes(x.formId) && !all.has(x.id)).map((x) => x.id))
  },
  async turn(cert: ID): Promise<boolean> {
    const got = at(cert)
    const c = got && (await jobAt(got.job))?.certificates.find((y) => y.id === cert)
    if (!c?.file) return !!c?.from
    const into = await (await import('../certs/convert')).convertible(c)
    if (!into) return leave(cert).then(() => false)
    if (!(await putIn(got!.job, (d) => d.certificates.filter((y) => y.id === cert && y.file).forEach(into)))) return false
    await unleave(cert)
    await follow(cert)
    return true
  },
  async back(cert: ID): Promise<void> {
    const got = at(cert)
    if (!got) return
    const { onlyThePdf } = await import('../certs/convert')
    await putIn(got.job, (d) => d.certificates.filter((y) => y.id === cert).forEach(onlyThePdf))
    await leave(cert)
    await follow(cert)
  },
  leave: (certs: ID[]) => leave(...certs),
  async open(cert: ID): Promise<void> {
    const got = at(cert)
    if (!got) return
    const now = useStore.getState
    await now().openProject(got.job)
    if ((now().own ?? now().project)?.id === got.job) now().setUi({ screen: 'project', tab: 'certs', certId: cert, from: { label: 'Certiphase', ui: { screen: 'certiphase' } } })
  },
}
