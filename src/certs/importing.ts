// Bringing files into the app, of whatever kind they are: a backup, one build or a client's copy goes
// straight in, and certificates — PDFs, photos, or saved from this app — are shown to be checked first.

import { create } from 'zustand'
import { importFile } from '../model/backup'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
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

/** What the file box offers: on a phone, the camera and the photos as well as Files. */
export const ACCEPT = '.pdf,application/pdf,image/*,.json,application/json'

const isText = (f: File) => /json/.test(f.type) || /\.json$/i.test(f.name)

export async function importFiles(list: Iterable<File>, job?: ID): Promise<void> {
  const files: File[] = []
  const own: Asked['own'] = []
  let wrong = ''
  for (const f of list) {
    if (/pdf|^image\//.test(f.type) || /\.(pdf|jpe?g|png|webp|heic|heif)$/i.test(f.name)) files.push(f)
    else if (isText(f)) {
      // a certificate says so at the very start: there is no need to read all of a big backup to find out
      const head = await f.slice(0, 120).text().catch(() => '')
      if (!/"kind"\s*:\s*"certificate"/.test(head)) await importFile(f)
      else
        try {
          const raw: unknown = JSON.parse(await f.text())
          const { isCertParcel } = await import('./bring')
          if (!isCertParcel(raw)) throw new Error('not a certificate')
          own.push({ raw, name: f.name })
        } catch {
          wrong = 'That file is damaged: part of it is missing. Try downloading it, or sending it, again.'
        }
    } else wrong = `${f.name} is not something the app can bring in. It takes PDFs, photos, and files saved from EProject.`
  }
  if (wrong) useStore.getState().toast(wrong, 7000)
  if (files.length || own.length) startImport({ files, own, job })
}
