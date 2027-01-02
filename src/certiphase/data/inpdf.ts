// For the tests only: the words that are in a PDF.

import { inflateSync } from 'node:zlib'

/** Every piece of text in it, in the order that it was put there. */
export async function inPdf(blob: Blob): Promise<string[]> {
  const pdf = Buffer.from(await blob.arrayBuffer())
  const out: string[] = []
  for (let i = pdf.indexOf('stream\n'); i >= 0; i = pdf.indexOf('stream\n', i + 7)) {
    if (pdf.subarray(i - 3, i).toString() === 'end') continue
    try {
      const words = inflateSync(pdf.subarray(i + 7)).toString('latin1')
      for (const [, s] of words.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)) out.push(s.replace(/\\(.)/g, '$1'))
    } catch {
      // a picture, or a font
    }
  }
  return out
}
