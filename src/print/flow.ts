// How the parts of a paper that goes to a customer are shared out over its pages. Every part is measured before any of it is
// drawn, so that the last page can be filled: the sums and how to pay stand at the foot of it, and the table reaches down to them.

/** A line of words, a row of the table, a box. */
export interface Part {
  h: number
  /** `h`: how tall it came out, where rows are given more room than they need. */
  draw(y: number, h: number): void
  /** Space above it, but not at the top of a page. */
  gap?: number
  /** Not to be the last thing on a page: it goes with what is under it. */
  hold?: boolean
  row?: boolean
  /** What stands at the foot of the last page. The first of them takes the last rows of the table with it. */
  foot?: boolean
}

export interface Placed {
  part: Part
  y: number
  h: number
}
export interface Page {
  parts: Placed[]
  /** From where to where the table goes on this page, its heading with it. */
  table?: { from: number; to: number }
}

interface Paper {
  /** Where the first page starts, and the others. */
  first: number
  top: number
  bottom: number
  /** How tall the heading of the table is: it is there again on each page that the table goes on to. */
  head: number
}

/** Which parts go on which page, in order. */
export function paginate(parts: readonly Part[], { first, top, bottom, head }: Paper): Part[][] {
  const pages: Part[][] = [[]]
  let y = first
  const tall = (x: Part, on: readonly Part[]) => (on.length ? (x.gap ?? 0) : 0) + (x.row && !on.at(-1)?.row ? head : 0) + x.h
  for (const x of parts) {
    let on = pages[pages.length - 1]
    if (on.length && y + tall(x, on) > bottom + 0.01) {
      // what is not to be left at the foot of a page goes with it, and so do the last rows with the sums
      let from = on.length
      if (x.foot && !on[from - 1].foot) while (from > 1 && on.length - from < 2 && on[from - 1].row) from--
      while (from > 1 && on[from - 1].hold) from--
      // unless that is everything on the page
      const taken = from > 1 ? on.splice(from) : []
      pages.push((on = []))
      y = top
      for (const t of taken) {
        y += tall(t, on)
        on.push(t)
      }
    }
    y += tall(x, on)
    on.push(x)
  }
  return pages
}

/** Where everything goes. On the last page what is over is shared out: a little to each row, a little between the parts, and the rest to the table. */
export function arrange(parts: readonly Part[], paper: Paper, roomy = 2.4): Page[] {
  const pages = paginate(parts, paper)
  return pages.map((on, n) => {
    const last = n === pages.length - 1
    const start = n ? paper.top : paper.first
    const need = on.reduce((a, x, i) => a + (i ? (x.gap ?? 0) : 0) + (x.row && !on[i - 1]?.row ? paper.head : 0) + x.h, 0)
    let over = last ? Math.max(0, paper.bottom - start - need) : 0
    const rows = on.filter((x) => x.row).length
    const more = rows ? Math.min(roomy, (over * 0.4) / rows) : 0
    over -= more * rows
    const gaps = on.filter((x, i) => i && (x.gap ?? 0) >= 3 && !x.foot).length
    const wider = gaps ? Math.min(3, (over * 0.3) / gaps) : 0
    over -= wider * gaps
    // a foot that began on the page before runs on from the top of this one
    const footed = on.some((x) => x.foot) && !(on[0]?.foot && n)
    const page: Page = { parts: [] }
    let y = start
    let dropped = false
    on.forEach((part, i) => {
      if (i) y += (part.gap ?? 0) + ((part.gap ?? 0) >= 3 && !part.foot ? wider : 0)
      if (part.foot && footed && !dropped) {
        dropped = true
        y += over
        if (page.table) page.table.to += over
      }
      if (part.row && !on[i - 1]?.row) {
        page.table = { from: y, to: y }
        y += paper.head
      }
      const h = part.h + (part.row ? more : 0)
      page.parts.push({ part, y, h })
      y += h
      if (part.row) page.table!.to = y
    })
    return page
  })
}
