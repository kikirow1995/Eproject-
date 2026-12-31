// Bringing files into the app, of whatever kind they are: a backup, one build or a client's copy goes
// straight in, and certificates — PDFs, photos, or saved from this app — are shown to be checked first.

import { create } from 'zustand'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { holdsPdf, isPdf } from '../platform/isPdf'
import { useTry } from '../try/state'
import { fetched } from '../ui/lazy'
import type { CertParcel } from './bring'

export interface Asked {
  files: File[]
  /** Certificates saved from this app, each with what its file was called. */
  own: { raw: CertParcel; name: string }[]
  /** The job they are for, where that has been said. */
  job?: ID
  /** What is known of them before they are read: who did the work, and when. */
  known?: { by?: string; issued?: string; client?: string }
}

/** What is being brought in now. The page that shows it is only fetched when there is something. */
export const useImporting = create<{ at?: Asked }>(() => ({}))
export const startImport = (at: Asked): void => useImporting.setState({ at })
export const doneImporting = (): void => useImporting.setState({ at: undefined })

/** What the file box offers: on a phone, the camera and the photos as well as Files. The last is what a phone calls a file when nobody has told it what it is, which can be a PDF from another app. */
export const CERTS = '.pdf,application/pdf,image/*,application/octet-stream'
export const ACCEPT = `${CERTS},.json,application/json`

/**
 * A PDF or a photo, called what it is, as the app's own copy. Nothing, where it is neither. A phone only lends out a file that is chosen,
 * and may have taken it back by the time Import is pressed: all of it is read at once.
 */
export async function certFile(f: File): Promise<File | undefined> {
  const sure = isPdf(f) || /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)
  if (!sure && !(await holdsPdf(f))) return undefined
  const type = sure ? f.type : 'application/pdf'
  // one that cannot be read, or is far too big to keep, is left for whatever opens it to say so
  const all = f.size > 200 * 1024 * 1024 ? undefined : await f.arrayBuffer().catch(() => undefined)
  return new File([all ?? f], f.name, { type, lastModified: f.lastModified })
}
export const notOne = (f: File): string => `${f.name} is not something the app can bring in. It takes PDFs, photos, and files saved from EProject.`

const isText = (f: File) => /json/.test(f.type) || /\.json$/i.test(f.name)

export async function importFiles(list: Iterable<File>, job?: ID): Promise<void> {
  const files: File[] = []
  const own: Asked['own'] = []
  let wrong = ''
  for (const f of list) {
    const cert = isText(f) ? undefined : await certFile(f)
    if (cert) files.push(cert)
    else if (isText(f)) {
      // a certificate says so at the very start: there is no need to read all of a big backup to find out
      const head = await f.slice(0, 120).text().catch(() => '')
      if (!/"kind"\s*:\s*"certificate"/.test(head)) await (await fetched(() => import('../model/backup'))).importFile(f)
      else
        try {
          const raw: unknown = JSON.parse(await f.text())
          if ((raw as { madeUp?: boolean } | null)?.madeUp && !useTry.getState().on) {
            wrong = `${f.name} was saved while the app was being tried out. What is in it is made up, so it has not been brought in.`
            continue
          }
          const { isCertParcel } = await import('./bring')
          if (!isCertParcel(raw)) throw new Error('not a certificate')
          own.push({ raw, name: f.name })
        } catch {
          wrong = 'That file is damaged: part of it is missing. Try downloading it, or sending it, again.'
        }
    } else wrong = notOne(f)
  }
  if (wrong) useStore.getState().toast(wrong, 7000)
  if (files.length || own.length) startImport({ files, own, job })
}
