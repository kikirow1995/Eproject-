// Certificate numbers. One place decides the next number, so that making,
// copying and duplicating never hand out one that is already in use.
// Nothing here loads the forms: the store uses it too.

import type { Certificate, Project, Settings } from '../model/types'

type Numbered = Pick<Certificate, 'number' | 'file' | 'from'>

/** "EIC-0012" → its prefix ("EIC-"), its count (12) and how many digits it was written with. */
export function parseNumber(number: string): { prefix: string; n: number; width: number } | undefined {
  const m = /^(.*?)(\d+)\s*$/.exec(number.trim())
  // a number that long is a date or another app's, and nothing to go on counting from
  if (!m || m[2].length > 8) return undefined
  return { prefix: m[1], n: Number(m[2]), width: m[2].length }
}

const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase()

/** The highest count already used with a form's prefix among these certificates; 0 when there is none. */
export function highestUsed(certs: readonly Numbered[], prefix: string): number {
  let top = 0
  for (const c of certs) {
    // somebody else's numbers have nothing to do with the ones given out here
    if (c.file || c.from) continue
    const n = parseNumber(c.number)
    if (n && same(n.prefix, `${prefix}-`)) top = Math.max(top, n.n)
  }
  return top
}

/**
 * The next number for a form. `seq` is the next count this device would hand
 * out (Settings); it is never allowed to fall behind what the job already uses.
 * After using the number, move the device's count on to `n + 1`.
 */
export function nextNumber(prefix: string, certs: readonly Numbered[], seq: number): { number: string; n: number } {
  const n = Math.max(Number.isFinite(seq) && seq > 0 ? Math.floor(seq) : 1, highestUsed(certs, prefix) + 1)
  return { number: `${prefix}-${String(n).padStart(4, '0')}`, n }
}

/** The highest count used by any certificate here, whatever its prefix. */
export function highestAny(certs: readonly Numbered[]): number {
  let top = 0
  for (const c of certs) if (!c.file && !c.from) top = Math.max(top, parseNumber(c.number)?.n ?? 0)
  return top
}

/** The next count for a certificate on this job. On an example it follows on from those that are on it: this device's own next one is for a real one. */
export const seqOn = (p: Pick<Project, 'example' | 'certificates'>, s: Pick<Settings, 'certSeq'>): number => (p.example ? highestAny(p.certificates) + 1 : s.certSeq)

/** 1 → "A", 2 → "B" … 26 → "Z", then the count itself. */
export const revLabel = (rev: number | undefined): string => (!rev || rev < 1 ? '' : rev <= 26 ? String.fromCharCode(64 + rev) : String(rev))

/** The number as it is shown and printed: an amended certificate carries its revision. */
export const certNo = (c: Pick<Certificate, 'number' | 'rev'>): string => (c.rev ? `${c.number} Rev ${revLabel(c.rev)}` : c.number)

/** The first issue an amendment goes back to (which may since have been deleted). */
function root(c: Certificate, byId: Map<string, Certificate>): string {
  let cur = c
  const seen = new Set<string>()
  while (cur.replaces && !seen.has(cur.id)) {
    seen.add(cur.id)
    const prev = byId.get(cur.replaces)
    if (!prev) return `gone:${cur.replaces}`
    cur = prev
  }
  return cur.id
}

/**
 * Numbers that more than one certificate here goes by. An amendment and the
 * certificate it replaces share a number on purpose, so they do not count.
 */
export function duplicateNumbers(certs: readonly Certificate[]): Set<string> {
  const byId = new Map(certs.map((c) => [c.id, c]))
  const families = new Map<string, Set<string>>()
  for (const c of certs) {
    const key = c.number.trim().toUpperCase()
    if (!key || c.file || c.from) continue
    const set = families.get(key) ?? new Set<string>()
    set.add(root(c, byId))
    families.set(key, set)
  }
  const out = new Set<string>()
  for (const [key, set] of families) if (set.size > 1) out.add(key)
  return out
}

export const isDuplicate = (c: Pick<Certificate, 'number' | 'file' | 'from'>, dup: Set<string>): boolean => !c.file && !c.from && dup.has(c.number.trim().toUpperCase())
