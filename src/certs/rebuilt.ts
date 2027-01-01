// A PDF that this app drew before the page of circuits was laid out anew, with that page drawn again out of what is on it,
// for where the certificate itself is not here any more. Its other pages are left just as they are.

import { newProject } from '../model/ops'
import { useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { type Bit, openPdf, type Pdf, Shut } from '../platform/pdf'
import { BEFORE as FORM } from './before'
import { NO_COMPANY } from './life'
import { oldCopyIn } from './oldCopy'
import { buildThird } from './pdfThird'
import { type ReadBack, readBack } from './readBack'
import { sigKey, str } from './schema'

const MM = 72 / 25.4
const split = (s: string) => s.split(/\s+/).map((w) => w.replace(/,$/, '')).filter(Boolean)
const words = (pages: readonly (readonly Bit[])[]) => split(pages.flatMap((p) => p.map((b) => b.s)).join(' '))

/** What was read off it that is not on what was drawn from it, a word at a time and as many times as it was there. */
export function missing(x: ReadBack, drawn: readonly (readonly Bit[])[]): string[] {
  const have = new Map<string, number>()
  for (const w of words(drawn)) have.set(w, (have.get(w) ?? 0) + 1)
  // the heading says "BS (EN)" now, and it is not said again on every line
  const want = [x.number, x.standard, x.company.name, ...x.contact, x.state, ...x.boards.flatMap((b) => [...Object.values(b.f), ...b.circuits.flatMap((r) => Object.entries(r).flatMap(([k, v]) => (k === 'exp' ? [] : [k === 'bs' || k === 'rcdBs' ? v.replace(/^BS(\s*\(?EN\)?)?\s+(?=\d)/i, '') : v + (r.exp?.split(',').includes(k) ? '*' : '')])))])]
  const out: string[] = []
  for (const w of split(want.join(' '))) {
    const n = have.get(w) ?? 0
    if (n) have.set(w, n - 1)
    else out.push(w)
  }
  return out
}

async function drawn(x: ReadBack, old: Pdf): Promise<Blob> {
  const whole = FORM[x.formId]
  const role = x.formId === 'eic' ? 'inspection' : 'inspector'
  const { tester: by, company } = x
  const data: Certificate['data'] = { boards: x.boards, ...x.instruments }
  if (by) {
    for (const k of ['name', 'position', 'date'] as const) data[sigKey(role, k)] = by[k]
    const { page, ...box } = by.box
    data[sigKey(role, 'signature')] = (await old.part(page, box))?.data ?? ''
  }
  const logo = company.x > 12 * MM + 6 ? await old.part(x.at[0], { x: 11.5 * MM, y: 8.5 * MM, w: company.x - 11.5 * MM - 2 * MM, h: 19.6 * MM }) : undefined
  const cert: Certificate = {
    id: 'read back',
    formId: x.formId,
    number: x.number,
    status: 'issued',
    created: '',
    updated: '',
    data,
    snapshot: { company: { ...NO_COMPANY, name: company.name, logo: logo?.data ?? '' }, at: '' },
  }
  const form = { ...whole, standard: x.standard, sections: whole.sections.filter((s) => s.kind === 'boards' || (s.id === 'instruments' && x.instruments) || (s.kind === 'signatures' && by)) }
  return (await buildThird(cert, form, newProject(''), useStore.getState().settings, x)).output('blob')
}

/**
 * The PDF with its schedules of circuits laid out as they are now. Undefined: it is not one from here that was laid out the
 * old way. It fails where any of what is on them cannot be placed, or does not come out on what is drawn.
 */
export async function rebuilt(pdf: Blob): Promise<{ blob: Blob; pages: number } | undefined> {
  const old = await openPdf(pdf).catch((e) => {
    if (e instanceof Shut) return undefined
    throw e
  })
  let made: Pdf | undefined
  try {
    // no certificate from here is anything like as long
    if (!old || old.pages > 80) return undefined
    const pages: Bit[][] = []
    for (let n = 1; n <= old.pages; n++) pages.push(await old.words(n).catch(() => []))
    if (!oldCopyIn(pages)) return undefined
    const x = readBack(pages)
    const out = await old.swap(x.at, await drawn(x, old))
    made = await openPdf(out)
    if (made.pages !== old.pages) throw new Error('it takes another number of pages')
    const now: Bit[][] = []
    for (let n = 1; n <= made.pages; n++) now.push(await made.words(n))
    const lost = missing(x, x.at.map((n) => now[n - 1]))
    if (lost.length) throw new Error(`not on it any more: ${lost.slice(0, 5).join(', ')}`)
    // and the pages that were not to be touched say what they did
    if (pages.some((p, i) => !x.at.includes(i + 1) && str(words([p])) !== str(words([now[i]])))) throw new Error('another page came out different')
    return { blob: out, pages: made.pages }
  } finally {
    old?.close()
    made?.close()
  }
}
