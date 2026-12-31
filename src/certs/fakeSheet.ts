// Draws a page the way the forms made in EasyCert are drawn, for the tests: grey panels with a blue bar and a numbered corner,
// white boxes with what they are for beside them, and tables ruled in grey. Whatever is on one is made up.

import { wide, type Page, type Word } from './sheet'

const [WHITE, BLUE, GREY, YELLOW, BLACK, RULE] = ['#ffffff', '#0080ff', '#e0e0e0', '#ffc90e', '#000000', '#7f7f7f']
/** A column: its headings, the widest first, how wide it is, and whether there is anything to be written in it. */
export type FakeColumn = [heads: string[], w: number, ask?: boolean]

/** Writing as it is broken into lines in a box as wide as that: before the word that would come nearer than 2.83 points to its other side. Each line has a space after it. */
export const broken = (s: string, w: number, size = 10): string =>
  s
    .split('\n')
    .flatMap((typed) => typed.split(' ').reduce<string[]>((all, word) => (all.length && wide(`${all[all.length - 1]} ${word}`) * size <= w - 5.66 ? [...all.slice(0, -1), `${all[all.length - 1]} ${word}`] : [...all, word]), []))
    .join(' \n')

export function fakeSheet(title = '', high = 842) {
  const page: Page & { words: Word[] } = { w: 595, h: high, words: [], boxes: [], lines: [], pics: [] }
  const say = (s: string, x: number, y: number, size = 9, how: Partial<Word> = {}) => void page.words.push({ s, x, y, w: wide(s) * size, size, ...how })
  /** What was filled in, as many lines of it as there are. */
  const write = (s: string, x: number, y: number) =>
    s.split('\n').forEach((t, i) => t && (t === '✓' ? say('4', x, y + i * 11, 12, { tick: true }) : say(t, x, y + i * 11, 10)))
  if (title) say(title, 300, 30, 12)
  let [top, at] = [60, 60]
  const it = {
    page,
    say,
    /** A panel under the last one. What comes after it is put on it, from its top left corner. */
    panel(no: string, heading: string, h: number) {
      at = top
      page.boxes.push({ x: 20, y: at, w: 555, h, fill: GREY, line: true, edge: BLACK }, { x: 48, y: at + 2, w: 525, h: 14, fill: BLUE, line: false }, { x: 22, y: at + 2, w: 22, h: 22, fill: YELLOW, line: false })
      if (no) say(no, 28, at + 14, 14)
      say(heading, 52, at + 13, 10)
      top = at + h + 8
      return it
    },
    /** What is printed on the panel for no box, a line under a line. */
    words(s: string, x: number, y: number) {
      s.split('\n').forEach((t, i) => say(t, 20 + x, at + y + i * 10.4))
      return it
    },
    /** A box to write in. `side`: where what it is for is written. The lines of it go down from beside the box where that is on its right, and are in the middle of it on its left. */
    box(label: string, x: number, y: number, w: number, says = '', { h = 14, side = 'left' as 'left' | 'right' | 'over' } = {}) {
      const b = { x: 20 + x, y: at + y, w, h }
      page.boxes.push({ ...b, fill: WHITE, line: true, edge: WHITE })
      if (label) label.split('\n').forEach((t, i, all) => say(t, side === 'left' ? b.x - 5 - wide(t) * 9 : side === 'right' ? b.x + w + 4 : b.x + 1, (side === 'over' ? b.y - 4 : b.y + 10) + (side === 'right' ? i : side === 'left' ? i - (all.length - 1) / 2 : i + 1 - all.length) * 10))
      write(says, b.x + 2.5, b.y + 10)
      return it
    },
    /** A picture in the last box, as a signature is, or by itself where `at` says. */
    pic(data: string, where?: { x: number; y: number; w: number; h: number }) {
      const b = page.boxes[page.boxes.length - 1]
      page.pics.push({ ...(where ?? { x: b.x + 4, y: b.y + 1, w: b.w / 2, h: b.h - 2 }), get: async () => ({ data }) })
      return it
    },
    /** A table: a line that is only words is a heading right across it, and one that stops short has no box to write in after that. */
    table(x: number, y: number, cols: readonly FakeColumn[], rows: readonly (readonly string[] | string)[]) {
      const deep = Math.max(...cols.map(([heads]) => heads.length))
      const xs = cols.reduce((all, [, w]) => [...all, all[all.length - 1] + w], [20 + x])
      const y0 = at + y
      const level = (j: number) => y0 + j * 14
      const line = (x1: number, y1: number, x2: number, y2: number) => void page.lines.push({ x: x1, y: y1, w: x2 - x1, h: y2 - y1, ink: RULE })
      const same = (a: number, b: number, j: number) => cols[a]?.[0].slice(0, j + 1).join('|') === cols[b]?.[0].slice(0, j + 1).join('|') && cols[a]?.[0].length > j + 1
      cols.forEach(([heads], i) => {
        for (let j = 0; j <= deep; j++) {
          // a heading goes down as far as the next one under it, and across all that it is over
          if (j === 0 || j === deep || j < heads.length) line(xs[i], level(j), xs[i + 1], level(j))
          if (j < deep && !same(i - 1, i, Math.min(j, heads.length - 1))) line(xs[i], level(j), xs[i], level(j + 1))
          if (j < heads.length && !same(i - 1, i, j)) say(heads[j], xs[i] + 2, level(j) + 9, 8)
        }
      })
      line(xs[cols.length], y0, xs[cols.length], level(deep + rows.length))
      rows.forEach((r, k) => {
        const [a, b] = [level(deep + k), level(deep + k + 1)]
        line(xs[0], b, xs[cols.length], b)
        line(xs[0], a, xs[0], b)
        if (typeof r === 'string') return say(r, xs[0] + 2, a + 9, 8)
        cols.forEach(([, w, ask], i) => {
          if (i) line(xs[i], a, xs[i], b)
          if (ask && (i < r.length || !r.length)) page.boxes.push({ x: xs[i], y: a, w, h: 14, fill: WHITE, line: true, edge: WHITE })
          if (!r[i]) return
          if (ask) write(r[i], xs[i] + 2, a + 10)
          else say(r[i], xs[i] + 2, a + 9, 8)
        })
      })
      return it
    },
  }
  return it
}
