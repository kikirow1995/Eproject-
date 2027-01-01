// Who signed for a part of it, on paper: the name, the position, for whom and when, each beside what it is, and the signature in a box
// of its own to the right of them. Another firm that signed has what there is to say of it in a line under that.

import type { Settings } from '../model/types'
import { loadImage } from '../print/kit'
import { drawBoxes, heightOf, layBoxes, type Block } from './boxesPdf'
import { LABEL, lineH, M, type Page } from './pagePdf'
import { blank, dateText, FIRM_PARTS, sigKey, str } from './schema'

/** How tall the box is that somebody signs in. */
const SIGNED = 18
/** How wide they stand: what each box is called and what is in it, two and two, and then the same of the signature. */
const WIDE = [20, 45, 14, 33, 15]

export interface Signed {
  h: (role: string) => number
  draw: (role: string) => Promise<void>
}
export function signedOn(page: Page, data: Record<string, unknown>, co: Settings['company']): Signed {
  const { font, T } = page
  const said = (role: string, part: string) => str(data[sigKey(role, part)])

  /** What is in the four boxes beside a signature. A long name or company is set smaller, and has a taller box where that is not enough. */
  const lay = (role: string) => {
    // whoever puts the supply back on another day may be from anywhere: our own name is not there for them before they are
    const open = role === 'customer' || (role === 'restored' && !said(role, 'name').trim())
    const cells = (
      [
        ['Name', said(role, 'name'), WIDE[1]],
        ['Position', said(role, 'position'), WIDE[3]],
        [role === 'customer' ? 'Organisation' : 'For and on behalf of', said(role, 'company') || (open ? '' : co.name), WIDE[1]],
        ['Date', dateText(said(role, 'date')), WIDE[3]],
      ] as const
    ).map(([label, val, w]) => {
      let size = 9
      font(size)
      let lines = page.wrap(T(val), w - 3)
      const need = () => 1.8 + lines.length * lineH(size)
      while (size > 6.8 && (need() > SIGNED / 2 || val.split(/\s+/).some((x) => page.doc.getTextWidth(T(x)) > w - 2.9))) {
        font((size -= 0.2))
        lines = page.wrap(T(val), w - 3)
      }
      return { label, size, lines: val ? lines : [], h: Math.max(SIGNED / 2, need()) }
    })
    const rows = [Math.max(cells[0].h, cells[1].h), Math.max(cells[2].h, cells[3].h)]
    return { cells, rows, h: rows[0] + rows[1] }
  }
  /** Another firm that signed for this part, as far as anything has been put in about it. */
  const firm = (role: string): Block[] =>
    FIRM_PARTS.some(([part]) => !blank(data[sigKey(role, part)])) ? layBoxes(page, [{ boxes: FIRM_PARTS.map(([part, label, w]) => ({ f: { id: part, label, type: 'text' }, says: label, w: w ?? 6 })) }], (f) => ({ text: said(role, f.id) })) : []

  return {
    h: (role) => lay(role).h + heightOf(firm(role)),
    draw: async (role) => {
      const sig = await loadImage(said(role, 'signature'))
      const { cells, rows, h } = lay(role)
      const more = firm(role)
      page.ensure(h + heightOf(more))
      const { y } = page
      cells.forEach((c, i) => {
        const [at, right] = [y + (i < 2 ? 0 : rows[0]), i % 2]
        const x = M + (right ? WIDE[0] + WIDE[1] : 0)
        const [l, w, high] = [WIDE[right ? 2 : 0], WIDE[right ? 3 : 1], rows[i < 2 ? 0 : 1]]
        page.cell(x, at, l, high, LABEL)
        page.label(c.label, x, at, l, high)
        page.cell(x + l, at, w, high)
        font(c.size)
        if (c.lines.length) page.doc.text(c.lines, x + l + 1.5, at + (high - c.lines.length * lineH(c.size)) / 2 + c.size * 0.3528 * 0.98, { lineHeightFactor: 1.22 })
      })
      const x = M + WIDE[0] + WIDE[1] + WIDE[2] + WIDE[3]
      page.cell(x, y, WIDE[4], h, LABEL)
      page.label('Signature', x, y, WIDE[4], h)
      const w = M + page.full() - x - WIDE[4]
      page.cell(x + WIDE[4], y, w, h)
      page.picture(sig, x + WIDE[4] + 3, y + 1.2, w - 6, h - 2.4)
      page.y += h
      if (more.length) drawBoxes(page, more)
    },
  }
}
