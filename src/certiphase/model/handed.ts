// What somebody has been handed, and whether they have signed for it. What is signed is never changed: when
// something is added or handed back there is a new list to sign, and the one before it is kept.

import type { All, Handover, HandedItem, ID, Kit } from './types'

/** Still with them. */
export const held = (h: Pick<Handover, 'items'>): HandedItem[] => h.items.filter((i) => !i.back_on)
export const count = (n: number, one = 'item', many = 'items'): string => `${n} ${n === 1 ? one : many}`

export interface Handed {
  /** The one that is waiting to be signed. */
  now?: Handover
  /** Those that have been, the latest first. */
  signed: Handover[]
  state: 'none' | 'waiting' | 'query' | 'signed'
}
export const HANDED: Record<Handed['state'], { name: string; look?: 'good' | 'warn' | 'bad' }> = {
  none: { name: 'No list' },
  waiting: { name: 'Awaiting signature', look: 'warn' },
  query: { name: 'Query raised', look: 'bad' },
  signed: { name: 'Signed', look: 'good' },
}
export function handedOf(all: Pick<All, 'handovers'>, who: ID): Handed {
  const mine = Object.values(all.handovers).filter((h) => h.staff_id === who)
  const now = mine.find((h) => !h.signed_at)
  const signed = mine.filter((h) => h.signed_at).sort((a, b) => (a.signed_at! < b.signed_at! ? 1 : -1))
  return { ...(now ? { now } : {}), signed, state: now ? (now.query ? 'query' : 'waiting') : signed.length ? 'signed' : 'none' }
}
/** What a new list starts from: whatever is waiting, or everything that they still had when they last signed. */
export const startFrom = (h: Handed): HandedItem[] => h.now?.items ?? (h.signed[0] ? held(h.signed[0]) : [])
/** Something under Vehicles & equipment, as it goes on a list. */
export const fromKit = (k: Kit, id: ID, on: string): HandedItem => ({ id, name: k.name, ident: k.ident, qty: 1, state: 'good', note: '', given_on: on, back_on: null, kit_id: k.id })
/** Theirs under Vehicles & equipment, and not on the list. */
export const missing = (all: Pick<All, 'kit'>, who: ID, items: HandedItem[]): Kit[] => Object.values(all.kit).filter((k) => k.staff_id === who && !k.retired && !items.some((i) => i.kit_id === k.id)).sort((a, b) => a.name.localeCompare(b.name))
/** What there is to change under Vehicles & equipment, for it to say the same as the list. */
export function moves(all: Pick<All, 'kit'>, who: ID, before: HandedItem[], after: HandedItem[]): { id: ID; staff_id: ID | null }[] {
  const out: { id: ID; staff_id: ID | null }[] = []
  const has = new Set(held({ items: after }).map((i) => i.kit_id).filter((x): x is ID => !!x))
  for (const id of has) if (all.kit[id] && all.kit[id].staff_id !== who) out.push({ id, staff_id: who })
  for (const id of new Set([...before, ...after].map((i) => i.kit_id))) if (id && !has.has(id) && all.kit[id]?.staff_id === who) out.push({ id, staff_id: null })
  return out
}
