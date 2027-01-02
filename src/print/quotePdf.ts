// The quote, and the invoice that follows it: what is being done, what it comes to and how to pay.
// What the materials cost and the mark-up on them are the electrician's own business and are never on it.

import { jsPDF } from 'jspdf'
import { safeName } from '../model/actions'
import { addressLines, inOneLine, isOnlyWhere, isSamePlace } from '../model/address'
import { jobNo } from '../model/jobno'
import { MAT_GROUPS } from '../model/materials'
import { sumsFor, type Bill } from '../model/papers'
import { nameKey } from '../model/party'
import { fmtDate, localToday } from '../model/progress'
import { addDays, bankLines, goesOn, included, money, paidTo, priceUp, saysHow, tradeOf, type Sums } from '../model/quote'
import { onlyProposed } from '../model/proposed'
import type { Project, Quote, Settings } from '../model/types'
import { arrange, paginate, type Part } from './flow'
import { appFont, badgeColours, clip, folded, INK, LINE, loadImage, MUTED, penFor, type RGB, tint } from './kit'

const M = 16

/** What it is for: in its own words, or else the job. */
const workOf = (p: Project, q: Quote): string => q.title?.trim() || p.name

/** Some words at the top of the page: the first in bold, then an address, then what else there is. */
interface Said {
  bold: string
  at: string
  more: string
}
/**
 * Who it is for and, beside that, what the work is and where. Nothing is on it twice: a job is mostly called after its
 * address, or after the client, and mostly it is where they live. Where it is somewhere else, that is said.
 */
export function headOf(p: Project, q: Quote): { who: Said; work: Said } {
  const name = p.client.name.trim()
  const there = isSamePlace({ address: p.siteAddress, postcode: p.sitePostcode }, p.client)
  const theirs = addressLines(p.client.address, p.client.postcode || (there ? p.sitePostcode : ''), name).join(', ')
  const at = inOneLine(p.siteAddress, p.sitePostcode)
  const what = workOf(p, q).trim()
  const known = isOnlyWhere(what, at) || isOnlyWhere(what, theirs) || nameKey(what) === nameKey(name)
  return {
    who: { bold: name || 'The client', at: theirs, more: p.client.email.trim() },
    work: { bold: known ? '' : what, at: there ? '' : at, more: jobNo(p.ref) },
  }
}

interface ClientLine {
  text: string
  qty?: string
  amount?: number
  /** What one of them is, where there are more. */
  each?: string
}
/** The lines the client sees, as set out, with what has been asked for already taken off an invoice. They always add up to the net. */
export function clientLines(p: Project, q: Quote, s: Settings, sum: Sums & Partial<Pick<Bill, 'less'>> = priceUp(p, q, tradeOf(s).prices)): ClientLine[] {
  const own = q.lines.filter((l) => l.text.trim() || l.price).map((l): ClientLine => ({ text: l.text.trim() || 'Other work', qty: l.qty === 1 && !l.unit ? '' : `${l.qty}${l.unit ? ` ${l.unit}` : ''}`, amount: Math.round(l.qty * l.price * 100) / 100, ...(l.qty !== 1 && l.price ? { each: `${money(l.price)} ${l.unit ? `per ${l.unit}` : 'each'}` } : {}) }))
  const out: ClientLine[] = []
  if (q.detail === 'lines') {
    const rows = sum.rows.filter((r) => !r.off && r.materials + r.labour > 0)
    for (const g of MAT_GROUPS) for (const r of rows.filter((x) => x.group === g.id)) out.push({ text: r.label, qty: `${r.qty}${g.unit ? ` ${g.unit}` : ''}`, amount: Math.round((r.materials + r.labour) * 100) / 100 })
    // the odd penny from sharing the labour out goes on the last line; hours with nothing to put them on get one of their own
    const short = Math.round((sum.materials + sum.labour - out.reduce((a, r) => a + (r.amount ?? 0), 0)) * 100) / 100
    if (out.length && Math.abs(short) < 1) out[out.length - 1].amount = Math.round((out[out.length - 1].amount! + short) * 100) / 100
    else if (short) out.push({ text: 'Labour', amount: short })
  } else if (q.detail === 'sections') {
    if (sum.materials) out.push({ text: 'Materials', amount: sum.materials })
    // with nothing put against the materials, calling it labour would say that they are extra
    if (sum.labour) out.push({ text: !sum.materials && sum.unpriced ? 'The work described' : 'Labour', amount: sum.labour })
  } else {
    const all = sum.materials + sum.labour
    if (all) out.push({ text: 'Labour and materials for the work described', amount: Math.round(all * 100) / 100 })
  }
  out.push(...own)
  if (sum.discount) out.push({ text: 'Discount', amount: -sum.discount })
  for (const x of sum.less ?? []) out.push({ text: `Less the ${x.part === 'deposit' ? 'deposit' : 'part'} on invoice ${x.no}, ${fmtDate(x.date)}`, amount: -x.net })
  return out
}

/** What is drawn at the end of it: only what is proposed, on the storeys that it is on. */
function drawingWith(p: Project, q: Quote) {
  if (!q.proposes?.length || q.plain || q.noDrawing) return undefined
  const got = onlyProposed(p, q.proposes)
  const levels = [...new Set([...got.job.points, ...got.says].map((x) => x.levelId))]
  return levels.length ? { ...got, levels } : undefined
}

/** How big it can all be: as big as fits on as few pages. */
const SIZES = [1.14, 1.08, 1.03, 0.98, 0.93, 0.88]
const PAD = 4

export async function buildQuotePdf(p: Project, as: Quote, s: Settings, kind: 'quote' | 'invoice'): Promise<jsPDF> {
  const q = goesOn(as, kind, localToday())
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const { font: FONT, T } = await appFont(doc)
  const font = penFor(doc, FONT)
  const [logo, { panel: PANEL, mark: MARK, words: WORDS }] = await Promise.all([loadImage(s.company.logo), badgeColours(s.company.logo)])
  const SOFT = tint(MARK, 0.07)
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const WIDE = W - 2 * M
  const t = tradeOf(s)
  const sum = sumsFor(p, q, kind, t.prices)
  const pay = paidTo(p, q, t)
  const inv = kind === 'invoice' ? q.invoice : undefined
  const no = inv ? inv.number : q.number
  const left = inv?.paid ? Math.round((sum.total - inv.paid) * 100) / 100 : sum.total
  const settled = !!inv?.paid && left < 0.005

  const box = (x: number, y: number, w: number, h: number, fill?: RGB, line?: RGB) => {
    if (fill) doc.setFillColor(...fill)
    if (line) {
      doc.setDrawColor(...line)
      doc.setLineWidth(0.25)
    }
    doc.rect(x, y, w, h, fill && line ? 'FD' : fill ? 'F' : 'S')
  }

  // ── the top of the first page: whose it is, what it is, and who it is for ──
  const co = s.company
  const header = (): number => {
    box(0, 0, W, 3, MARK)
    let y = 13
    let foot = y
    let from = M
    if (logo) {
      const k = Math.min(62 / logo.w, 27 / logo.h)
      doc.addImage(logo.data, logo.type, M, y, logo.w * k, logo.h * k, 'logo', 'FAST')
      foot = y + logo.h * k
      from += logo.w * k + 8
    }
    // with a badge everything about them is on the right of it; without one their name is the badge
    const right = W - M
    if (!logo && co.name.trim()) {
      font(20, true, WORDS)
      for (const ln of doc.splitTextToSize(T(co.name.trim()), 100) as string[]) {
        doc.text(ln, M, foot + 6.4)
        foot += 8.4
      }
      from = M + 104
    }
    let ry = y + 3.6
    if (logo && co.name.trim()) {
      font(13, true)
      for (const ln of doc.splitTextToSize(T(co.name.trim()), right - from) as string[]) {
        doc.text(ln, right, ry, { align: 'right' })
        ry += 5.4
      }
    }
    font(8.8, false, MUTED)
    const about = [addressLines(co.address, co.postcode, co.name).join(', '), [co.phone, co.email].map((x) => x.trim()).filter(Boolean).join('  ·  '), co.website.trim(), co.registration.trim() && [co.scheme.trim(), co.registration.trim()].filter(Boolean).join(' '), pay.vatNo && q.vat !== undefined && `VAT number ${pay.vatNo}`]
    for (const ln of about)
      for (const bit of ln ? folded(doc, T(ln), Math.min(86, right - from)) : []) {
        doc.text(bit, right, ry, { align: 'right' })
        ry += 4.2
      }
    y = Math.max(foot, ry - 2) + 7

    // what it is, with its number and its dates along it
    const facts: [string, string][] = inv
      ? [['Invoice number', inv.number], ['Date', fmtDate(inv.date)], ['Pay by', fmtDate(addDays(inv.date, inv.dueDays))]]
      : [['Quote number', q.number], ['Date', fmtDate(q.date)], ['Valid until', fmtDate(addDays(q.date, q.validDays))]]
    const [tall, first] = [16, 47]
    box(M, y, WIDE, tall, SOFT)
    box(M, y, first, tall, PANEL)
    box(M, y, 1.6, tall, MARK)
    font(19, true, [255, 255, 255])
    doc.text(T(inv ? 'Invoice' : 'Quote'), M + 5.5, y + 10.4)
    const each = (WIDE - first) / facts.length
    facts.forEach(([name, x], i) => {
      const at = M + first + i * each + 5.5
      font(7.8, false, MUTED)
      doc.text(T(name), at, y + 6)
      font(10.6, true)
      doc.text(clip(doc, T(x), each - 7, T('…')), at, y + 11.4)
    })
    y += tall + 7

    // who it is for, and what and where the work is
    const half = (WIDE - 10) / 2
    const block = (x: number, head: string, { bold, at, more }: Said) => {
      if (!bold && !at && !more) return y
      font(7.8, true, WORDS)
      doc.text(T(head), x, y + 2)
      let yy = y + 7.4
      for (const [ln, big] of [[bold, true], [at], [more]] as [string, boolean?][]) {
        font(big ? 11 : 9.6, big, big ? INK : MUTED)
        for (const bit of ln ? folded(doc, T(ln), half) : []) {
          doc.text(bit, x, yy)
          yy += big ? 5.2 : 4.6
        }
      }
      return yy
    }
    const top = headOf(p, q)
    return Math.max(block(M, inv ? 'Invoice to' : 'Quote for', top.who), block(M + half + 10, 'The work', top.work)) + 3
  }
  const first = header()

  // ── everything under that, measured at one size or another before any of it is drawn ──
  const lines = clientLines(p, q, s, sum)
  const counts = lines.some((l) => l.qty)
  const drawn = !inv && drawingWith(p, q)
  const compose = (k: number): { parts: Part[]; head: number } => {
    const [body, step] = [9.6 * k, 9.6 * k * 0.475]
    const parts: Part[] = []
    /** Text that runs on to as many lines, and pages, as it needs. */
    const para = (text: string, o: { x?: number; w?: number; size?: number; colour?: RGB; gap?: number; bold?: boolean } = {}): Part[] => {
      const { x = M, w = WIDE, size = body, colour = INK, bold = false } = o
      font(size, bold)
      const up = size * 0.475
      return (doc.splitTextToSize(T(text), w) as string[]).map((ln, i, all) => ({
        h: up,
        gap: i ? 0 : o.gap,
        // not one line by itself at the foot of a page
        hold: i === 0 && all.length > 1,
        draw: (y) => {
          font(size, bold, colour)
          doc.text(ln, x, y + up * 0.74)
        },
      }))
    }
    const heading = (words: string, x = M): Part => ({
      h: 7.4 * k,
      gap: 5 * k,
      hold: true,
      draw: (y) => {
        font(10.6 * k, true, WORDS)
        doc.text(T(words), x, y + 3.9 * k)
      },
    })

    if (q.intro?.trim()) parts.push(...q.intro.trim().split('\n').flatMap((x, i) => para(x || ' ', { size: 10 * k, gap: i ? 0 : 3 })))

    // what it takes in, before what it comes to: a price on its own says nothing of what it is for
    const words = included(p, q, sum).trim()
    if (words) {
      parts.push(heading(inv ? 'What was done' : 'What is included'))
      const said = words.split('\n').map((x) => x.trim()).filter(Boolean).map((line) => ({ line, at: /^([^:]{2,24}):\s+(.+)$/.exec(line) }))
      font(body, true)
      const COL = Math.min(56, 5 + Math.max(24, ...said.map((x) => (x.at ? doc.getTextWidth(T(x.at[1])) : 0))))
      for (const { line, at } of said) {
        const [, what, rest] = at ?? []
        if (!what) {
          parts.push(...para(line, { gap: 1.2 * k }))
          continue
        }
        const about = para(rest, { x: M + COL, w: WIDE - COL, gap: 1.6 * k })
        const draw = about[0].draw
        about[0].draw = (y, h) => {
          font(body, true)
          doc.text(clip(doc, T(what), COL - 3, T('…')), M, y + step * 0.74)
          draw(y, h)
        }
        parts.push(...about)
      }
    }
    // where it all goes, on a drawing of each storey that any of it is on
    if (drawn) parts.push(...para('Where everything goes is on the drawing at the end.', { size: 8.8 * k, colour: MUTED, gap: 3 }))

    // ── the table ──
    const [numW, sumW] = [counts ? 32 : 0, 36]
    const textW = WIDE - numW - sumW
    const pad = 2.5 * k
    const rows = lines.map((l, i): Part => {
      font(body)
      const text = doc.splitTextToSize(T(l.text), textW - 2 * PAD) as string[]
      const each = l.each ? step * 0.94 : 0
      const h = text.length * step + each + 2 * pad
      return {
        h,
        row: true,
        gap: i ? 0 : 6 * k,
        draw: (y, got) => {
          if (i % 2) box(M, y, WIDE, got, SOFT)
          const at = y + (got - text.length * step - each) / 2 + step * 0.74
          if (l.each) {
            font(8.4 * k, false, MUTED)
            doc.text(T(l.each), M + PAD, at + text.length * step)
          }
          font(body)
          text.forEach((ln, n) => doc.text(ln, M + PAD, at + n * step))
          if (l.qty) doc.text(T(l.qty), M + textW + numW - PAD, at, { align: 'right' })
          // something put in with no price of its own is part of the rest
          doc.text(T(l.amount ? money(l.amount) : 'Included'), W - M - PAD, at, { align: 'right' })
        },
      }
    })
    parts.push(...rows)

    // ── the foot: the sums on the right, and beside them how to pay, or what is not in it ──
    const [sumsW, sideW] = [76, WIDE - 76 - 6]
    const totals: [string, string, boolean?][] = []
    if (q.vat !== undefined) {
      totals.push(['Total before VAT', money(sum.net)])
      totals.push([q.reverse ? `VAT at ${q.vat}% (reverse charge)` : `VAT at ${q.vat}%`, money(sum.vat)])
    }
    if (inv?.paid) {
      totals.push(['Total', money(sum.total)])
      totals.push(['Paid already', money(-inv.paid)])
      // paid more than it came to: the difference is theirs to have back
      totals.push([left < -0.004 ? 'Owed back to you' : 'Left to pay', money(Math.abs(left)), true])
    } else totals.push([inv ? 'Total to pay' : 'Total', money(sum.total), true])
    const [small, big] = [7 * k, 11.5 * k]
    const sumsH = totals.reduce((a, [, , last]) => a + (last ? big : small), 0) + (totals.length > 1 ? 1.5 * k : 0)
    const drawSums = (y: number) => {
      const x = W - M - sumsW
      for (const [name, amount, last] of totals) {
        const h = last ? big : small
        if (last) {
          if (totals.length > 1) y += 1.5 * k
          box(x, y, sumsW, h, PANEL)
        }
        font(last ? 11.4 * k : body, last, last ? [255, 255, 255] : MUTED)
        doc.text(T(name), x + PAD, y + h / 2 + (last ? 1.45 : 1.2) * k)
        font((last ? 13.5 : 9.6) * k, last, last ? [255, 255, 255] : INK)
        doc.text(T(amount), W - M - PAD, y + h / 2 + (last ? 1.65 : 1.2) * k, { align: 'right' })
        y += h
      }
    }

    const foot: Part[] = []
    let beside: { h: number; draw: (y: number) => void } | undefined
    const words2 = (head: string, text: string | undefined, w: number): Part[] => (text?.trim() ? [heading(head), ...text.trim().split('\n').flatMap((x) => para(x || ' ', { w, size: 9 * k }))] : [])
    /** One above another, from the top of the box that they are in. */
    const stack = (list: Part[]) => ({
      h: list.reduce((a, x, i) => a + x.h + (i ? (x.gap ?? 0) : 0), 0),
      draw: (y: number) => list.forEach((x, i) => ((y += i ? (x.gap ?? 0) : 0), x.draw(y, x.h), (y += x.h))),
    })
    if (inv && (settled || saysHow(pay))) {
      const bank = settled ? [] : [...bankLines(pay), ...(bankLines(pay).length ? [['Reference', no] as [string, string]] : [])]
      const more = settled ? para('Paid in full. Thank you.', { x: M + PAD + 1, w: sideW - 2 * PAD - 2, size: 11 * k, bold: true }) : pay.payTo.trim() ? pay.payTo.trim().split('\n').flatMap((x) => para(x || ' ', { x: M + PAD + 1, w: sideW - 2 * PAD - 2, size: 9.4 * k })) : []
      const row = 6 * k
      const said = stack(more)
      const h = (settled ? 5 : 11.5) * k + bank.length * row + (bank.length && more.length ? 2 * k : 0) + said.h + 3.5 * k
      beside = {
        h,
        draw: (y) => {
          box(M, y, sideW, Math.max(h, sumsH), SOFT)
          box(M, y, 1.6, Math.max(h, sumsH), MARK)
          if (settled) return said.draw(y + (Math.max(h, sumsH) - said.h) / 2)
          y += 11.5 * k
          font(10.6 * k, true, WORDS)
          doc.text(T('How to pay'), M + PAD + 1, y - 4.8 * k)
          for (const [name, x] of bank) {
            font(9 * k, false, MUTED)
            doc.text(T(name), M + PAD + 1, y + row * 0.66)
            font(10.6 * k, true)
            doc.text(clip(doc, T(x), sideW - 34 * k - PAD - 2, T('…')), M + PAD + 1 + 32 * k, y + row * 0.66)
            y += row
          }
          said.draw(y + (bank.length && more.length ? 2 * k : 0))
        },
      }
    }
    // short enough to go beside the sums, what is not in it and the terms do. Otherwise they have the whole width under them
    const rest = (w: number) => [...(inv ? [] : words2('Not included', q.excludes, w)), ...words2('Terms', q.terms, w)]
    let under = rest(WIDE)
    if (!beside && under.length) {
      const narrow = stack(rest(sideW))
      if (narrow.h < 62) {
        beside = narrow
        under = []
      }
    }
    foot.push({
      h: Math.max(sumsH, beside?.h ?? 0),
      gap: 5 * k,
      draw: (y) => {
        beside?.draw(y)
        drawSums(y)
      },
    })
    if (q.vat !== undefined && q.reverse) foot.push(...para('Domestic reverse charge applies: the customer accounts for the VAT shown to HMRC, and it is not included in the total to pay.', { size: 8.8 * k, colour: MUTED, gap: 3 * k }))
    foot.push(...under)
    if (!inv) {
      const h = 31 * k
      foot.push({
        h,
        gap: 6 * k,
        draw: (y) => {
          box(M, y, WIDE, h, undefined, LINE)
          box(M, y, 1.6, h, MARK)
          font(10.6 * k, true, WORDS)
          doc.text(T('To accept this quote'), M + PAD + 1, y + 7.2 * k)
          const [a, b, end] = [M + PAD + 1, M + 112, W - M - PAD]
          const to = (name: string, x: number, till: number, at: number) => {
            font(9 * k, false, MUTED)
            doc.text(T(name), x, at)
            doc.setDrawColor(...MUTED)
            doc.setLineWidth(0.2)
            doc.line(x + 16 * k, at + 0.6, till, at + 0.6)
          }
          to('Name', a, b - 8, y + 16.4 * k)
          to('Signed', a, b - 8, y + 26 * k)
          to('Date', b, end, y + 26 * k)
        },
      })
    }
    for (const x of foot) x.foot = true
    return { parts: [...parts, ...foot], head: 8.4 * k }
  }

  // as big as it can be on as few pages as it will go on
  const paper = { first, top: 20, bottom: H - 17 }
  let best: { k: number; pages: number } | undefined
  for (const k of SIZES) {
    const { parts, head } = compose(k)
    const pages = paginate(parts, { ...paper, head }).length
    if (!best || pages < best.pages) best = { k, pages }
  }
  const k = best!.k
  const { parts, head } = compose(k)
  const [numW, sumW] = [counts ? 32 : 0, 36]
  arrange(parts, { ...paper, head }).forEach((page, i) => {
    if (i) {
      doc.addPage()
      box(0, 0, W, 3, MARK)
      font(8.8, true)
      doc.text(clip(doc, T(co.name.trim()), WIDE - 60, T('…')), M, 12.4)
      font(8.8, false, MUTED)
      doc.text(T(inv ? 'Invoice, continued' : 'Quote, continued'), W - M, 12.4, { align: 'right' })
    }
    for (const x of page.parts) x.part.draw(x.y, x.h)
    if (!page.table) return
    const { from, to } = page.table
    box(M, from, WIDE, head, PANEL)
    font(9.2 * k, true, [255, 255, 255])
    const at = from + head / 2 + 1.15 * k
    doc.text(T('Description'), M + PAD, at)
    if (counts) doc.text(T('Number'), W - M - sumW - PAD, at, { align: 'right' })
    doc.text(T('Amount'), W - M - PAD, at, { align: 'right' })
    box(M, from, WIDE, to - from, undefined, LINE)
    doc.line(W - M - sumW, from + head, W - M - sumW, to)
    if (counts) doc.line(W - M - sumW - numW, from + head, W - M - sumW - numW, to)
  })

  const pages = doc.getNumberOfPages()
  if (drawn) await (await import('./planPdf')).buildPlanPdf(drawn.job, s, { paper: 'a4', cables: false, sizes: false, numbers: false, levels: drawn.levels }, { doc, no: q.number, date: q.date, says: drawn.says })
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, H - 12.5, W - M, H - 12.5)
    font(7.6, false, MUTED)
    doc.text([co.name.trim() && clip(doc, T(co.name.trim()), WIDE - 26 - doc.getTextWidth(T(no)), T('…')), T(no)].filter(Boolean).join(T('  ·  ')), M, H - 8.4)
    doc.text(`Page ${i} of ${pages}`, W - M, H - 8.4, { align: 'right' })
    // it has a number, a sum and somewhere to pay it, like any other
    if (p.example) doc.text('Example: made up, not a real job', W / 2, H - 8.4, { align: 'center' })
  }
  doc.setProperties({ title: `${inv ? `Invoice ${inv.number}` : `Quote ${q.number}`} — ${workOf(p, q)}`, creator: 'EProject' })
  return doc
}

export const quoteFile = (p: Project, q: Quote, kind: 'quote' | 'invoice'): string => `${kind === 'invoice' ? 'Invoice' : 'Quote'}-${safeName(`${kind === 'invoice' && q.invoice ? q.invoice.number : q.number} ${workOf(p, q)}`)}.pdf`
