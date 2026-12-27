// Putting work that is only shown on the drawing so far on a quote, and taking it off again (see proposed.ts for what it
// comes to). An item is counted; something in the electrician's own words is a line to put a price against.

import { addPaper, papersOf } from './papers'
import { newLine } from './quote'
import { levelOf } from './storeys'
import type { ID, Project, Quote, Trade, Wish } from './types'
import { OTHER, rename, takeOffPaper, wishName, wishWhere, wishWords, wishesOf } from './wishes'

/** One in somebody's own words, as a line to put a price against. */
const lineOf = (p: Project, w: Wish): string => {
  const [where, words] = [wishWhere(p, w), wishWords(w)]
  return `${wishName(w)}${where ? `, ${where}` : ''}${words ? `: ${words}` : ''}`
}

/** Put one on a quote, or take it off. */
export function setProposed(p: Project, q: Quote, id: ID, on: boolean): void {
  const w = p.wishes?.find((x) => x.id === id)
  rename(p, q, () => {
    takeOffPaper(q, id)
    if (!on || !w) return
    q.proposes!.push(id)
    if (w.kind === OTHER) q.lines.push({ ...newLine(), id, text: lineOf(p, w) })
  })
}

/** Change one, and with it the line it has on a quote that has not gone yet, where that is still as it was put there. */
export function changeWish(p: Project, id: ID, fn: (w: Wish) => void): void {
  const w = p.wishes?.find((x) => x.id === id)
  if (!w) return
  let change = () => fn(w)
  for (const q of papersOf(p)) {
    if (!q.proposes?.includes(id) || q.sent || q.invoice) continue
    const [before, own] = [change, w.kind === OTHER]
    const line = q.lines.find((l) => l.id === id)
    const asPut = line?.text === lineOf(p, w)
    change = () => {
      rename(p, q, before)
      if (w.kind !== OTHER) q.lines = q.lines.filter((l) => l.id !== id)
      else if (!own) q.lines.push({ ...newLine(), id, text: lineOf(p, w) })
      else if (line && asPut) line.text = lineOf(p, w)
    }
  }
  change()
}

/** The quote it is on: the one that is furthest on, where it is on several. */
export const paperOf = (p: Project, id: ID): Quote | undefined => {
  const on = papersOf(p).filter((q) => q.proposes?.includes(id))
  return on.find((q) => q.accepted) ?? on.findLast((q) => q.sent && !q.declined) ?? on.at(-1)
}
/** On no quote yet. */
export const unquoted = (p: Project): Wish[] => wishesOf(p).filter((w) => !paperOf(p, w.id) && (w.kind !== OTHER || !!w.words?.trim()))
/** The quote for work shown on the drawing that more can still be put on: the last one that has not gone to anybody. */
export const waitingPaper = (p: Project): Quote | undefined => papersOf(p).findLast((q) => !!q.proposes && !q.sent && !q.invoice && !q.plain)

/** A quote for these alone. */
export function addProposal(p: Project, ids: readonly ID[], t: Trade, title = ''): Quote {
  const q = addPaper(p, 'quote', t, title)
  delete q.plain
  q.proposes = []
  for (const id of ids) setProposed(p, q, id, true)
  return q
}

/** What of it is still only shown, to be put on the drawing once they have said yes. */
export const toPutOn = (p: Project, q: Quote): Wish[] => wishesOf(p).filter((w) => q.proposes?.includes(w.id))
/** Every one it could be for: those still to be settled, and those that are on it already. */
export const couldBe = (p: Project, q: Quote): Wish[] => {
  const waiting = new Set(wishesOf(p).map((w) => w.id))
  return (p.wishes ?? []).filter((w) => !!levelOf(p, w.buildingId, w.levelId) && ((waiting.has(w.id) && (w.kind !== OTHER || !!w.words?.trim())) || (!w.out && !!q.proposes?.includes(w.id))))
}

/** There is somewhere on the drawing to show work in. */
export const hasPlaces = (p: Project): boolean => !p.only && p.buildings.some((b) => b.levels.some((l) => l.rooms.length > 0 || (l.walls ?? []).length > 0))

/** What a price is worked out from: all of the drawing, work that is only shown there so far, or nothing but what is typed in. */
export type From = 'all' | 'shown' | 'typed'
export const fromOf = (q: Quote): From => (q.plain ? 'typed' : q.proposes ? 'shown' : 'all')
export function countFrom(p: Project, q: Quote, from: From): void {
  if (from === fromOf(q)) return
  // which things were taken out, and how many of each, was about what was counted before
  delete q.qty
  delete q.skip
  delete q.plain
  if (from !== 'shown') {
    rename(p, q, () => {
      for (const id of q.proposes ?? []) takeOffPaper(q, id)
      delete q.proposes
    })
    if (from === 'typed') q.plain = true
    return
  }
  delete q.covers
  const fresh = unquoted(p)
  q.proposes = []
  for (const w of fresh.length ? fresh : couldBe(p, q)) setProposed(p, q, w.id, true)
}
