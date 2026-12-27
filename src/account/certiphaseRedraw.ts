// Certificates from here whose PDF was kept before the page of circuits was laid out anew: each has it drawn again, from
// the certificate it is of, and it says the same. It may be one that was sent there from here, or one that was saved out
// of the app and put there, or brought back in here, by hand. What a PDF is of is read off it (src/certs/oldCopy.ts).

import { certPhotos } from '../certs/life'
import { issuedPdf } from '../certs/issuedPdf'
import { type OldCopy, isCopyOf, oldCopyIn } from '../certs/oldCopy'
import { idFor } from '../certiphase/model/ids'
import { putIn } from '../model/store'
import type { Certificate, ID, Project, ProjectMeta } from '../model/types'
import { openPdf, Shut } from '../platform/pdf'
import { getPdf, getPicture, putPdf } from '../platform/pictures'
import { storage } from '../platform/storage'
import { db } from './api'
import { fine, jobAt, putThere, table, takeFrom } from './certiphaseDb'
import { againAt, type CertRow, couldBe, type FileRow, oldFiles, oldPdfs } from './certiphasePlan'

/** The ones that were looked into and are not laid out the old way, so that none is fetched twice. */
const LOOKED = 'link-looked'
let looked: Set<ID> | undefined
const seen = async (): Promise<Set<ID>> => (looked ??= new Set(await (await storage()).get<ID[]>(LOOKED).catch(() => undefined)))
async function leave(id: ID): Promise<void> {
  const all = await seen()
  all.add(id)
  await (await storage()).set(LOOKED, [...all]).catch(() => {})
}

async function read(pdf: Blob): Promise<OldCopy | undefined> {
  const doc = await openPdf(pdf).catch((e) => {
    if (e instanceof Shut) return undefined
    throw e
  })
  if (!doc) return undefined
  try {
    const pages = []
    for (let n = 1; n <= Math.min(doc.pages, 60); n++) pages.push(await doc.words(n).catch(() => []))
    return oldCopyIn(pages)
  } finally {
    doc.close()
  }
}
/** The certificate here that a PDF is of. */
async function whose(x: OldCopy, index: readonly ProjectMeta[]): Promise<{ p: Project; c: Certificate } | undefined> {
  for (const at of couldBe(index, x.foot)) {
    const p = await jobAt(at.project)
    const c = p?.certificates.find((y) => y.id === at.cert)
    if (p && c && isCopyOf(x, c, p)) return { p, c }
  }
  return undefined
}
/** Drawn as it is now. Undefined with one of its photos not to be had on this device: the one that is there is the better of the two. */
async function anew({ p, c }: { p: Project; c: Certificate }): Promise<Blob | undefined> {
  for (const photo of certPhotos(p, c)) if (!(await getPicture(photo.id).catch(() => undefined))) return undefined
  return (await issuedPdf(c, p)).blob
}

/** What there is to do. Each says whether it is done with: one that is not is tried again when the app is next opened. */
export async function redraws(index: readonly ProjectMeta[], certs: readonly Pick<CertRow, 'file_id'>[], barely: (was: string) => string): Promise<{ id: ID; run: () => Promise<boolean> }[]> {
  const done = await seen()
  const here = oldFiles(index, done)
  const there = oldPdfs(index, index.some((m) => m.certs?.length) ? (await table<FileRow>('cp_files', 'id,path,name,type')).filter((f) => f.type === 'application/pdf') : [], certs, done)
  return [
    ...there.map(({ file, of }) => ({
      id: file.id,
      run: async () => {
        let from: { p: Project; c: Certificate } | undefined
        if (of) {
          const p = await jobAt(of.project)
          const c = p?.certificates.find((y) => y.id === of.cert)
          from = p && c && !c.file ? { p, c } : undefined
        } else {
          const old = await read(await takeFrom(file.path))
          if (!old) return leave(file.id).then(() => true)
          from = await whose(old, index)
        }
        const pdf = from && (await anew(from))
        if (!pdf) return false
        await putThere(againAt(file.id), pdf)
        // the one it had is no longer anybody's, and is cleared away with the rest of those in a couple of weeks
        fine(await db.from('cp_files').update({ path: againAt(file.id), size: pdf.size }).eq('id', file.id).eq('path', file.path))
        return true
      },
    })),
    ...here.map(({ project, cert }) => ({
      id: cert,
      run: async () => {
        const c = (await jobAt(project))?.certificates.find((y) => y.id === cert)
        const had = c?.file && (await getPdf(c.file.id))
        if (!c?.file || !had) return false
        const old = await read(had)
        if (!old) return leave(cert).then(() => true)
        const from = await whose(old, index)
        const pdf = from && (await anew(from))
        if (!pdf) return false
        const doc = await openPdf(pdf)
        const [was, id, pages] = [c.file.id, idFor('pdf', c.file.id, '2'), doc.pages]
        doc.close()
        await putPdf(id, pdf)
        // what it was brought in as is still what tells it from another brought in later
        await putIn(project, (d) => void d.certificates.forEach((y) => y.id === cert && y.file?.id === was && Object.assign(y.file, { id, pages, size: pdf.size })), barely)
        return leave(cert).then(() => true)
      },
    })),
  ]
}
