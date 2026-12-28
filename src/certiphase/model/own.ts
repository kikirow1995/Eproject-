// A certificate that was completed in another app and has been turned into one of the company's own. It is drawn again as
// one of theirs, and the PDF it came from is kept with it: the file goes by the new one, and has the old one where only a
// photo has anything else, which is its small copy.

import type { Filed } from './types'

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
