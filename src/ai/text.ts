// What the AI writes, taken apart: paragraphs, lists, and what is in bold. It is asked for no more than that, and whatever else it
// puts in is shown as plain words. Nothing in it is ever a link: what it has read in a picture can have had a hand in what it says.

export interface Bit {
  s: string
  b?: true
}
export type Block = { t: 'p' | 'h'; bits: Bit[] } | { t: 'ul' | 'ol'; /** What the first is numbered. */ from: number; items: { bits: Bit[]; deep: number }[] }

/** The words of one line. One that is still being written can have the end of its bold to come. */
export function bitsOf(line: string): Bit[] {
  const plain = line
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!?\[([^\]]+)\]\(([^)\s]+)\)/g, (_, words: string, to: string) => (words === to ? words : `${words} (${to})`))
    .replace(/(^|[\s(])[*_](?![\s*_])([^*_\n]+)[*_](?=$|[\s).,;:!?])/g, '$1$2')
  const out: Bit[] = []
  plain.split(/\*\*|__/).forEach((s, i) => {
    if (s) out.push(i % 2 ? { s, b: true } : { s })
  })
  return out
}

const LIST = /^(\s*)(?:([-*•])|(\d+)[.)])\s+(.*)$/
export function blocksOf(text: string): Block[] {
  const out: Block[] = []
  let para: string[] = []
  const shut = () => {
    if (para.length) out.push({ t: 'p', bits: bitsOf(para.join('\n')) })
    para = []
  }
  /** A line on its own that is a list's next item belongs to it even with an empty one between them. */
  let gap = false
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd()
    if (!line.trim()) {
      shut()
      gap = true
      continue
    }
    const head = /^\s*#{1,6}\s+(.*)$/.exec(line)
    const item = LIST.exec(line)
    const last = out.at(-1)
    if (head) {
      shut()
      out.push({ t: 'h', bits: bitsOf(head[1].replace(/\*\*/g, '')) })
    } else if (item && !/^\s*[-*_]{3,}\s*$/.test(line)) {
      shut()
      const t = item[2] ? 'ul' : 'ol'
      const deep = Math.min(2, Math.floor(item[1].replace(/\t/g, '  ').length / 2))
      const one = { bits: bitsOf(item[4]), deep }
      if (last && 'items' in last && (last.t === t || deep > 0)) last.items.push(one)
      else out.push({ t, from: item[3] ? Number(item[3]) : 1, items: [one] })
    } else if (/^\s*[-*_]{3,}\s*$/.test(line)) shut()
    else if (last && 'items' in last && !para.length && !gap && /^\s+/.test(raw)) {
      // the rest of what was begun on the line above
      const it = last.items.at(-1)!
      it.bits.push({ s: ' ' }, ...bitsOf(line.trim()))
    } else para.push(line.trim())
    gap = false
  }
  shut()
  return out
}

/** An amount in pence, as it is on a bill: £3.40, or £10. */
export const pounds2 = (pence: number): string => `£${(Math.round(Math.max(0, pence)) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.00$/, '')}`

/** An amount in pence, as it is said. */
export const inPence = (n: number): string => (n <= 0 ? 'nothing' : n < 1 ? 'less than 1p' : n < 99.5 ? `${Math.round(n)}p` : `£${(n / 100).toFixed(2).replace('.00', '')}`)
