// How a table or a list is set on paper: how wide each column is, how small the writing has to be, and which half of a list
// goes on which side where there are two side by side. Only sums: the drawing is in pdf.ts.

import type { CheckItem } from './schema'

/**
 * Each column as wide as it asks to be beside the others, and none narrower than the longest word that stands in it. Where
 * there is not room for that, the words of the headings (`head`) come before what is written under them.
 */
export function columnWidths(asked: readonly number[], least: readonly number[], room: number, head: readonly number[] = least): number[] {
  const sumOf = (of: readonly number[]) => of.reduce((n, x) => n + x, 0)
  const [all, heads] = [sumOf(least), sumOf(head)]
  if (all >= room) return heads >= room || all <= heads ? head.map((x) => (x * room) / heads) : least.map((x, i) => head[i] + ((x - head[i]) * (room - heads)) / (all - heads))
  const held = new Set<number>()
  for (;;) {
    const left = room - [...held].reduce((n, i) => n + least[i], 0)
    const sum = asked.reduce((n, w, i) => n + (held.has(i) ? 0 : w), 0)
    const short = asked.flatMap((w, i) => (!held.has(i) && (left * w) / sum < least[i] - 1e-6 ? [i] : []))
    if (!short.length) return asked.map((w, i) => (held.has(i) ? least[i] : (left * w) / sum))
    short.forEach((i) => held.add(i))
  }
}

/** How large the writing in a table is, going by how much room each of its columns has. */
export const tableSize = (room: number, columns: number): number => {
  const each = room / columns
  return each >= 22 ? 7.8 : each >= 13 ? 7 : each >= 9 ? 6.4 : 5.8
}

/** How many of the rows of a table go on each of its pages. `first` is the room for them on the page that it would begin on, which it leaves alone where not one of them goes in, and `page` is the room on every one after that. */
export function rowsOnPages(heights: readonly number[], first: number, page: number): number[] {
  const on = [0]
  let left = first
  for (const h of heights) {
    // one that is taller than a page has to go somewhere
    if (h > left + 1e-6 && (on[on.length - 1] || left < page)) {
      on.push(0)
      left = page
    }
    on[on.length - 1]++
    left -= h
  }
  return on.length > 1 && !on[0] ? on.slice(1) : on
}
/** So few rows by themselves on the last page of a long table look as if something had gone wrong. */
export const FEW_ROWS = 5
/** It goes over more than one page and ends with next to nothing on the last of them. */
export const endsThin = (on: readonly number[]): boolean => on.length > 1 && on[on.length - 1] < FEW_ROWS && on[on.length - 2] >= 2 * FEW_ROWS

/** A list in two, to stand side by side: parted at a heading where there is one near the middle, and otherwise half way. */
export function halves<T extends Pick<CheckItem, 'head' | 'text'>>(items: readonly T[]): [T[], T[]] {
  const lines = items.map((i) => 1 + Math.floor(i.text.length / 58))
  const all = lines.reduce((n, x) => n + x, 0)
  let at = 0
  let over = Infinity
  let half = items.length
  let sum = 0
  items.forEach((it, i) => {
    if (i && sum >= all / 2 && half === items.length) half = i
    const taller = Math.max(sum, all - sum)
    if (i && it.head && taller < over) [at, over] = [i, taller]
    sum += lines[i]
  })
  const cut = at && over <= all * 0.64 ? at : half
  return [items.slice(0, cut), items.slice(cut)]
}
