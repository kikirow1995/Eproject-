// Certificates from here whose PDF was kept before the page of circuits was laid out anew: each has it drawn again, and it
// says the same. One that was sent there from here is drawn from the certificate. One that was saved out of the app and put
// there, or brought back in here, by hand may be all that there is of it: its page of circuits is laid out again out of
// what is on it (src/certs/rebuilt.ts), or, where that cannot be done, it is drawn from the certificate that it says it is of.

import { held, keepAgain } from '../certs/again'
import { certPhotos } from '../certs/life'
import { issuedPdf } from '../certs/issuedPdf'
import { type OldCopy, isCopyOf, oldCopyIn } from '../certs/oldCopy'
import type { Certificate, ID, Project, ProjectMeta } from '../model/types'
import { openPdf } from '../platform/pdf'
import { getPicture } from '../platform/pictures'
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

/** What a PDF laid out the old way says that it is of. */
async function read(pdf: Blob): Promise<OldCopy | undefined> {
  const doc = await openPdf(pdf)
  try {
    const pages = []
    for (let n = 1; n <= doc.pages; n++) pages.push(await doc.words(n).catch(() => []))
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

/** One that could not be laid out again out of what is on it, from the certificate that it is of, if that is here. */
async function fromTheirs(pdf: Blob, index: readonly ProjectMeta[]): Promise<Blob | undefined> {
  const old = await read(pdf)
  const from = old && (await whose(old, index))
  return from && anew(from)
}

/** What there is to do. Each says whether it is done with: one that is not is tried again when the app is next opened. */
export async function redraws(index: readonly ProjectMeta[], certs: readonly Pick<CertRow, 'file_id'>[]): Promise<{ id: ID; run: () => Promise<boolean> }[]> {
  const done = await seen()
  const files = (await table<FileRow>('cp_files', 'id,path,name,type')).filter((f) => f.type === 'application/pdf')
  return [
    ...oldPdfs(index, files, certs, done).map(({ file, of }) => ({
      id: file.id,
      run: async () => {
        let pdf: Blob | undefined
        if (of) {
          const p = await jobAt(of.project)
          const c = p?.certificates.find((y) => y.id === of.cert)
          pdf = p && c && !c.file ? await anew({ p, c }) : undefined
        }
        if (!pdf) {
          const had = await takeFrom(file.path)
          try {
            const next = await (await import('../certs/rebuilt')).rebuilt(had)
            if (!next) return leave(file.id).then(() => true)
            pdf = next.blob
          } catch (e) {
            console.warn('A PDF could not be laid out again out of what is on it:', e)
            pdf = await fromTheirs(had, index)
          }
        }
        if (!pdf) return false
        await putThere(againAt(file.id), pdf)
        // the one it had goes with it, where only a picture has anything else, and so is not cleared away before it is
        fine(await db.from('cp_files').update({ path: againAt(file.id), thumb: file.path, size: pdf.size }).eq('id', file.id).eq('path', file.path))
        return true
      },
    })),
    ...oldFiles(index, done).map(({ project, cert }) => ({
      id: cert,
      run: async () => {
        const p = await jobAt(project)
        const c = p?.certificates.find((y) => y.id === cert)
        if (!p || !c?.file) return true
        const { blob, how } = await held(c, p)
        if (!blob) return false
        if (how === 'cannot') {
          const pdf = await fromTheirs(blob, index)
          if (!pdf) return false
          const doc = await openPdf(pdf)
          doc.close()
          await keepAgain(project, cert, c.file.id, pdf, doc.pages)
        }
        return leave(cert).then(() => true)
      },
    })),
  ]
}
