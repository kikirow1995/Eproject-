// What is round the parts of a certificate on paper: the strip at the top of the first page, for whoever only reads that, and on every
// page whose it is and which one, what state it is in and the number of the page.

import { addressLines } from '../model/address'
import type { Certificate, Project, Settings } from '../model/types'
import { ACCENT, AMBER, folded, GREEN, LINE, MUTED, RED, loadImage } from '../print/kit'
import { frontOf } from './front'
import { outcomeColour } from './linesPdf'
import { certNo } from './numbering'
import { GAP, lineH, M, WHITE, type Page } from './pagePdf'
import { dateText, placeOn, type FormDef } from './schema'

const PALE: [number, number, number] = [248, 249, 251]

/** Where it is, how it came out, and when the next one is. It says nothing that is not on the certificate. */
export function drawFront(page: Page, cert: Certificate, p: Project, byHand: boolean): void {
  const { doc, font, T } = page
  const f = { ...frontOf(cert, p), ...(byHand ? { codes: undefined } : {}) }
  // a further sheet that was copied by itself says nothing of where it is from
  if (cert.from && !f.address && !f.who && !f.facts.length && !f.result && !f.codes) return
  const full = page.full()
  const side = f.result || f.codes ? 62 : 0
  const pad = 4
  const room = full - 2 * pad - (side ? side + 5 : 0)
  // as large as goes on two lines, and on more of them where it is longer than that: none of it is left out
  let most = 13
  font(most, true)
  let at = folded(doc, T(f.address || 'No address given'), room)
  while (at.length > 2 && most > 10) {
    font((most -= 0.5), true)
    at = folded(doc, T(f.address), room)
  }
  at = at.slice(0, 4)
  // what stands side by side is set smaller where it would not all go in
  let size = 9.6
  const wide = () =>
    f.facts.map(([label, v]) => {
      font(6.4)
      const l = doc.getTextWidth(T(label))
      font(size, true)
      return Math.max(l, doc.getTextWidth(T(v)))
    })
  while (size > 6.4 && wide().reduce((n, x) => n + x, 0) + 7 * (f.facts.length - 1) > room) size -= 0.3
  const w = wide()
  const said = f.facts.map(([, v]) => T(v))
  // what is still too long gives up the end of the longest of them, and not of the date that comes last
  const past = w.reduce((n, x) => n + x, 0) + 7 * (f.facts.length - 1) - room
  if (past > 0) {
    const long = w.indexOf(Math.max(...w))
    font(size, true)
    said[long] = page.clip(said[long], w[long] - past)
    w[long] -= past
  }
  const across = w.reduce((n, x) => n + x, 0) + 7 * (f.facts.length - 1)
  // with nothing else on the right, they go there where the address leaves room for them, or can be made to
  let big = most
  const fits = () => {
    font(big, true)
    return doc.getTextWidth(at[0]) + 6 + across < room
  }
  if (!side && at.length === 1) while (!fits() && big > 11) big -= 0.4
  const beside = !side && f.facts.length > 0 && at.length === 1 && fits()
  if (!beside) big = most
  const low = pad + at.length * 5.6 + (f.who ? 4.4 : 0)
  const h = Math.max(low + (f.facts.length && !beside ? 11.6 : 0) + 2.4, side ? (f.codes ? 27 : 19) : beside ? 16 : 0)
  page.ensure(h + 4)
  const { y } = page
  doc.setFillColor(...PALE)
  page.pen(LINE, 0.2)
  doc.roundedRect(M, y, full, h, 1.4, 1.4, 'FD')
  font(big, true)
  at.forEach((ln, i) => doc.text(ln, M + pad, y + pad + 4.2 + i * 5.6))
  if (f.who) {
    const free = beside ? room - across - 6 : room
    let small = 9
    font(small, false, MUTED)
    while (small > 7 && doc.getTextWidth(T(f.who)) > free) font((small -= 0.2), false, MUTED)
    doc.text(page.clip(T(f.who), free), M + pad, y + pad + at.length * 5.6 + 2.9)
  }
  let x = beside ? M + full - pad - across : M + pad
  const facts = beside ? (h - 11.6) / 2 - 1.2 : low
  f.facts.forEach(([label], i) => {
    font(6.4, false, MUTED)
    doc.text(T(label), x, y + facts + 4.9)
    font(size, true)
    doc.text(page.clip(said[i], M + pad + room - x + 0.1), x, y + facts + 9.4)
    x += w[i] + 7
  })
  if (side) {
    const left = M + full - pad - side
    const box = f.codes ? 10.4 : h - 2 * pad
    if (f.result) {
      doc.setFillColor(...(f.result.cls === 'bad' ? RED : f.result.cls === 'warn' ? AMBER : GREEN))
      doc.roundedRect(left, y + pad, side, box, 1.4, 1.4, 'F')
      let bold = 13
      font(bold, true, WHITE)
      while (bold > 7 && doc.getTextWidth(T(f.result.label)) > side - 6) font((bold -= 0.4), true, WHITE)
      doc.text(T(f.result.label), left + side / 2, y + pad + box / 2 + bold * 0.125, { align: 'center' })
    }
    if (f.codes) {
      const each = (side - 3 * 1.6) / 4
      const top = y + h - pad - 7
      Object.entries(f.codes).forEach(([code, n], i) => {
        const cx = left + i * (each + 1.6)
        doc.setFillColor(...WHITE)
        doc.roundedRect(cx, top, each, 7, 1, 1, 'FD')
        font(7.4, true, MUTED)
        doc.text(code, cx + 1.8, top + 4.6)
        font(10.5, true, n ? outcomeColour(code) : MUTED)
        doc.text(String(n), cx + each - 1.8, top + 4.9, { align: 'right' })
      })
    }
  }
  page.y += h + GAP
}

/** The heading and the foot of every page, and the mark across one that has not been issued, or has been replaced. `once`: all there is to say of the company is in a box on the first page. */
export async function drawHeads(page: Page, cert: Certificate, form: FormDef, p: Project, co: Settings['company'], once: boolean): Promise<void> {
  const { doc, font, T } = page
  const newer = cert.replacedBy ? p.certificates.find((c) => c.id === cert.replacedBy) : undefined
  const logo = await loadImage(co.logo)
  const pages = doc.getNumberOfPages()
  const no = certNo(cert)
  // the address on the certificate itself: the project's may have been changed since
  const address = (placeOn(cert.data) || p.siteAddress).split('\n')[0].trim()
  const state = cert.replacedBy
    ? `SUPERSEDED${newer ? ` by ${certNo(newer)}` : ''}`
    : cert.status === 'issued' && cert.issued
      ? `Issued ${dateText(cert.issued)}${cert.rev && cert.firstIssued ? ` · first issued ${dateText(cert.firstIssued)}` : ''}`
      : cert.status === 'draft'
        ? 'DRAFT — not for issue'
        : cert.from
          ? ''
          : 'Not yet issued'
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    const w = page.W()
    const h = page.H()
    let x = M
    // on its side: nearer the top, and less of it
    const wide = w > h
    const up = wide ? 2.6 : 0
    const tall = wide ? 13.4 : 18.4
    const line = wide ? 20.6 : 29.2
    if (logo) {
      const k = Math.min(34 / logo.w, tall / logo.h)
      try {
        doc.addImage(logo.data, logo.type, M, (wide ? 6 : 9) + (tall - logo.h * k) / 2, logo.w * k, logo.h * k)
        x = M + logo.w * k + 3.5
      } catch {
        /* no logo */
      }
    }
    // the title takes only as much of the width as its two lines need, and leaves the rest to the company
    font(11, true)
    let rightW = wide ? 120 : 66
    const called = T(form.title.toUpperCase())
    const longest = (x: readonly string[]) => Math.max(...x.map((s) => doc.getTextWidth(s)))
    // one that says what it is about, and then which certificate of that, has a line for each, in letters a little smaller where that is what it takes
    const both = form.title.split(' — ').map((s) => T(s.toUpperCase()))
    const two = !wide && both.length === 2 && longest(both) <= 118 && page.wrap(called, rightW).length > 1 ? both : undefined
    const smaller = two ? Math.min(1, 108 / longest(two)) : 1
    if (two) rightW = Math.max(rightW, longest(two) * smaller)
    while (!two && rightW < 108 && page.wrap(called, rightW).length > 2) rightW += 3
    // on its side there is only room for one line of it
    let head = 11 * smaller
    while (wide && head > 8 && doc.getTextWidth(called) > rightW) font((head -= 0.2), true)
    // a longer name still has more of the width there, and on an upright page a third line in smaller letters
    if (wide) while (rightW < 176 && doc.getTextWidth(called) > rightW) rightW += 3
    const three = !wide && !two && page.wrap(called, rightW).length > 2
    // any other that takes two lines is broken where they come out nearest to the same
    const each = !wide && !two && !three && doc.getTextWidth(called) > rightW ? called.split(' ') : []
    const even = each.slice(1).map((_, k) => [each.slice(0, k + 1).join(' '), each.slice(k + 1).join(' ')]).filter((s) => longest(s) <= rightW).sort((a, b) => longest(a) - longest(b))[0]
    if (three) head = 9
    const leftW = w - x - rightW - M - 4
    // the whole of the company's name, always: smaller where it is long, and over two lines where it is longer still
    const name = T(co.name || (cert.from ? '' : 'Company name — add yours in Settings'))
    let size = 10.5
    font(size, true)
    while (size > 8.4 && doc.getTextWidth(name) > leftW) font((size -= 0.3), true)
    while (size > 6 && page.wrap(name, leftW).length > 2) font((size -= 0.3), true)
    const lines = page.wrap(name, leftW)
    doc.text(lines, x, (lines.length > 1 ? 11.6 : 13) - up)
    const below = 16.8 - up - (wide ? 0.6 : 0) + (lines.length > 1 ? 1.6 : 0)
    const contact = [addressLines(co.address, co.postcode, co.name).join(', '), [co.phone, co.email, co.website].filter(Boolean).join(' · '), [co.scheme, co.registration && `Reg. no. ${co.registration}`].filter(Boolean).join(' · ')].filter(Boolean)
    // everything there is to say, set a little smaller where it would run past the line beneath
    let small = 6.8
    font(small, false, MUTED)
    // what parts two of them is not left at the end of a line
    const said = () => contact.flatMap((c) => folded(doc, T(c), leftW).map((l) => l.replace(/^ *· *| *· *$/g, '')))
    while (small > 5 && below + (said().length - 1) * lineH(small) > line - 1.4) font((small -= 0.2), false, MUTED)
    // the first page has it all in the box beneath
    if (i > 1 || !once) doc.text(said(), x, below)

    font(head, true)
    const title = two ?? even ?? page.wrap(called, rightW).slice(0, three ? 3 : 2)
    doc.text(title, w - M, (three ? 11.8 : 12.6) - up, { align: 'right' })
    const under = three ? title.length * 3.87 - 0.8 : title.length * 4.6
    font(6.8, false, MUTED)
    doc.text(T(form.standard), w - M, 12.6 - up + under, { align: 'right' })
    font(8.6, true)
    if (no || !cert.from) doc.text(T(`No. ${no}`), w - M, 16.4 - up - (wide ? 0.4 : 0) + under, { align: 'right' })

    page.pen(ACCENT, 0.6)
    doc.line(M, line, w - M, line)

    page.pen(LINE, 0.2)
    doc.line(M, h - 9.5, w - M, h - 9.5)
    font(6.6, false, MUTED)
    const number = T(`Page ${i} of ${pages}`)
    // one of the app's own examples, or a copy of one, has a number and a name on it like any other
    const mid = T([state, p.example && 'Example: made up, not a real installation'].filter(Boolean).join(' · '))
    doc.text(number, w - M, h - 6, { align: 'right' })
    const foot = T(`${[form.short, ...(no || !cert.from ? [no] : [])].join(' · ')}${address ? ` · ${address}` : ''}`)
    const midW = doc.getTextWidth(mid)
    // it makes way for a longer address, as far as the number of the page
    const midAt = Math.max(w / 2, Math.min(M + doc.getTextWidth(foot) + 4 + midW / 2, w - M - doc.getTextWidth(number) - 4 - midW / 2))
    doc.text(mid, midAt, h - 6, { align: 'center' })
    // the left-hand line stops short of the middle one
    doc.text(page.clip(foot, midAt - midW / 2 - M - 3), M, h - 6)

    const mark = cert.replacedBy ? 'SUPERSEDED' : cert.status === 'draft' ? 'DRAFT' : cert.status === 'complete' ? 'NOT ISSUED' : ''
    if (mark) {
      const g = doc as unknown as { GState: new (o: { opacity: number }) => unknown; setGState: (s: unknown) => void }
      try {
        g.setGState(new g.GState({ opacity: 0.07 }))
        font(mark.length > 6 ? 64 : 110, true, [0, 0, 0])
        doc.text(mark, w / 2, h / 2 + 20, { align: 'center', angle: 32 })
        g.setGState(new g.GState({ opacity: 1 }))
      } catch {
        /* no watermark */
      }
    }
  }
}
