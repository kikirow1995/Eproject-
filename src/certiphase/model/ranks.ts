// Who is above whom. Everybody reports to the creator unless the creator has said that they report to somebody else, who can
// then send them tasks, and so can whoever is above that person.

import type { All, ID, Staff } from './types'

type Team = Pick<All, 'staff'>
const list = (all: Team): Staff[] => Object.values(all.staff)
/** Who somebody reports to, where that is not the creator. */
export const aboveOf = (all: Team, who: ID): Staff | undefined => {
  const s = all.staff[all.staff[who]?.above ?? '']
  return s && !s.boss && s.id !== who ? s : undefined
}
/** Everybody below somebody, however far down. */
export function below(all: Team, who: ID): Set<ID> {
  const out = new Set<ID>()
  // the creator is above everybody there is
  if (all.staff[who]?.boss) return new Set(list(all).filter((s) => !s.boss).map((s) => s.id))
  for (const next = [who]; next.length; ) {
    const at = next.pop()
    for (const s of list(all)) if (s.above === at && s.id !== who && !out.has(s.id)) (out.add(s.id), next.push(s.id))
  }
  return out
}
/** Those of them who still work here, by name: who somebody can send a task to. */
export const theirs = (all: Team, who: ID): Staff[] => {
  const ids = below(all, who)
  return list(all).filter((s) => s.active && ids.has(s.id)).sort(byName)
}
/** Who somebody could be put below: anybody but themselves and those who are below them. */
export const couldBeAbove = (all: Team, who: ID): Staff[] => {
  const ids = below(all, who)
  return list(all).filter((s) => s.active && !s.boss && s.id !== who && !ids.has(s.id)).sort(byName)
}
const byName = (a: Staff, b: Staff) => a.name.localeCompare(b.name)

/** Somebody in the tree, and those who report straight to them. */
export interface Branch {
  who: Staff
  under: Branch[]
}
/** Everybody under the creator, as a tree. Somebody who has left is only in it while there are still people below them. */
export function tree(all: Team): Branch[] {
  const seen = new Set<ID>()
  const under = (at: ID | undefined): Branch[] =>
    list(all)
      .filter((s) => !s.boss && !seen.has(s.id) && aboveOf(all, s.id)?.id === at)
      .sort(byName)
      .map((s) => (seen.add(s.id), { who: s, under: under(s.id) }))
      .filter((b) => b.who.active || b.under.length > 0)
  const out = under(undefined)
  // two devices can have put two people below each other between them: they are shown all the same, to be put right
  for (const s of list(all).sort(byName)) if (!s.boss && s.active && !seen.has(s.id)) (seen.add(s.id), out.push({ who: s, under: under(s.id) }))
  return out
}
