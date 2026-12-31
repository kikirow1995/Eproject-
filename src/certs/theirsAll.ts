// Every form of theirs that can be read, with where each box of it goes: see theirs.ts.

import type { Sheet } from './sheet'
import type { Kind } from './theirs'
import { plain } from './theirs'
import { THEIRS_CIRCUITS } from './theirsCircuits'
import { THEIRS_EMERGENCY } from './theirsEmergency'
import { THEIRS_FIRE } from './theirsFire'
import { THEIRS_HOME } from './theirsHome'
import { THEIRS_MINOR } from './theirsMinor'
import { THEIRS_SOLAR } from './theirsSolar'

export const THEIRS: Kind[] = [...THEIRS_CIRCUITS, ...THEIRS_MINOR, ...THEIRS_FIRE, ...THEIRS_HOME, ...THEIRS_EMERGENCY, ...THEIRS_SOLAR]
/** A title without what goes by another line under it in some editions: the standard, and what it is for. */
const bare = (title: string) => title.replace(/[\s,–-]*(?:\(|\b(?:requirements for|in accordance with|for systems designed|to bs|bs ?(?:en ?)?\d)).*$/i, '')
/** And with the word for what it is, or without: that comes and goes from one edition to the next. */
const ways = (title: string): string[] => [title, title.replace(/ (certificate|report)$/i, ''), `${title} CERTIFICATE`, `${title} REPORT`]
/** Which one a page is the front of, and what it is called: by the whole of its title and, where two have the same, by a panel that only one of them has. */
export function titled(s: Pick<Sheet, 'title' | 'blocks' | 'panels'>): { kind: Kind; title: string } | undefined {
  for (const title of [s.title, ...s.blocks, ...(s.title ? [s.title, ...s.blocks].map(bare).filter(Boolean).flatMap(ways) : [])]) {
    const kind = THEIRS.find((k) => k.title.test(plain(title)) && (!k.panel || s.panels.some((q) => k.panel!.test(plain(q.title)))))
    if (kind) return { kind, title }
  }
}
export const kindOf = (s: Pick<Sheet, 'title' | 'blocks' | 'panels'>): Kind | undefined => titled(s)?.kind
