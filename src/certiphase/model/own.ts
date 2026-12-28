// A certificate that was completed in another app and has been turned into one of the company's own. It is drawn again as
// one of theirs, and the PDF it came from is kept with it: the file goes by the new one, and has the old one where only a
// photo has anything else, which is its small copy.

import type { Held } from '../host'
import type { Cert, Filed, ID, Link } from './types'

const OWN = 'boss/certs/own-'
/** Where one is kept. The name says which state of it that is, so that no device goes on showing one from before. */
export const ownPath = (name: string): string => `${OWN}${name}.pdf`
/** The name it has there. Nothing for any other file. */
export const ownName = (path: string): string | undefined => (path.startsWith(OWN) && path.endsWith('.pdf') ? path.slice(OWN.length, -4) : undefined)

/** The PDF that it came from, just as it was, where this is one of those. */
export function originalOf(f: Pick<Filed, 'path' | 'thumb' | 'name'>): { path: string; name: string } | undefined {
  if (!f.thumb || !ownName(f.path)) return undefined
  return { path: f.thumb, name: `${f.name.replace(/\.pdf$/i, '') || 'Certificate'} (original).pdf` }
}

/** One as it is asked about in EProject. Nothing without a PDF. One whose PDF was put here by hand is known there by the link alone. */
export function heldAs(c: Cert, file: Filed | undefined, links: readonly Link[]): Held | undefined {
  if (file?.type !== 'application/pdf') return undefined
  const there = c.eproject ?? links.find((l) => l.cert_id === c.id)?.eproject
  return { id: c.id, kind: c.kind, file: file.id, path: file.path, ...(there ? { there } : {}) }
}

/** The company's own version of one that is only a PDF, where the same certificate has been filed twice. */
export function ownTwin(c: Cert, certs: readonly Cert[], files: Readonly<Record<ID, Filed>>): Cert | undefined {
  const own = (x: Cert) => !!ownName(files[x.file_id ?? '']?.path ?? '')
  const number = c.number.trim().toLowerCase()
  if (!number || own(c)) return undefined
  return certs.find((x) => x.id !== c.id && x.kind === c.kind && x.number.trim().toLowerCase() === number && x.issued_on === c.issued_on && own(x))
}
