// What holds of the print of every form, whatever is filled in on it.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { defaultSettings } from '../model/store'
import type { Certificate } from '../model/types'
import { newCertificate } from './autofill'
import { pickId, PICKS } from './forms'
import { buildPdf } from './pdf'
import type { FormDef } from './schema'

const S = defaultSettings()
/** The lines of each page, one after another as they are printed. */
async function lines(c: Certificate, f: FormDef): Promise<string[]> {
  const doc = await buildPdf(c, f, { ...buildDemo(), certificates: [] }, S)
  const pages = (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1)
  return pages.flatMap((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
}

describe('every form as it is printed', () => {
  it('never parts a standard, or a regulation, from its number at the end of a line', async () => {
    const parted: string[] = []
    for (const f of PICKS) {
      const p = buildDemo()
      const c: Certificate = { ...newCertificate(pickId(f), p, S), status: 'issued', issued: '2027-01-15' }
      const all = await lines(c, f)
      all.forEach((line, i) => {
        if (/\b(BS|EN|IEC|ISO|HD|PD|TS|Regulations?|Sections?|Chapters?|Appendix)$/.test(line) && /^\d/.test(all[i + 1] ?? '')) parted.push(`${pickId(f)}: ${line.slice(-40)} | ${all[i + 1].slice(0, 20)}`)
      })
    }
    expect(parted).toEqual([])
  }, 60_000)
})
