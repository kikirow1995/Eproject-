// A job explained step by step, on paper: each step with its picture, what is meant pointed out on it, and what needs doing.
// For somebody who has not got the app, or to pin up where the work is.

import { jsPDF } from 'jspdf'
import { flattened } from '../features/Marks'
import { safeName } from '../model/actions'
import { inOneLine } from '../model/address'
import { explainName, stepName } from '../model/explain'
import { useStore } from '../model/store'
import type { Explain, Project, Settings } from '../model/types'
import { getPicture } from '../platform/pictures'
import { fmtDate } from '../ui/kit'
import { showPdfSoon } from '../ui/pdf'
import { printAs } from './doorChart'
import { GREEN, INK, LINE, MUTED, appFont, badgeColours, letterhead, loadImage, penFor } from './kit'

const M = 14

async function buildExplainPdf(p: Project, e: Explain, s: Settings): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const { font: FONT, T } = await appFont(doc)
  const font = penFor(doc, FONT)
  const [W, H] = [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()]
  const { mark } = await badgeColours(s.company.logo)
  const where = inOneLine(p.siteAddress, p.sitePostcode)
  const n = e.steps.length
  let y = await letterhead(doc, { font, T }, s.company, { title: 'Work step by step', facts: [`${n} step${n === 1 ? '' : 's'}`, fmtDate(e.updated ?? e.created)], M, y: M })
  font(15, true)
  for (const ln of doc.splitTextToSize(T(explainName(e)), W - 2 * M) as string[]) {
    doc.text(ln, M, y + 4.5)
    y += 6.4
  }
  font(9, false, MUTED)
  for (const ln of doc.splitTextToSize(T([p.name, where && !p.name.includes(where) ? where : '', e.by ? `Explained by ${e.by}` : ''].filter(Boolean).join('  ·  ')), W - 2 * M) as string[]) {
    doc.text(ln, M, y + 3.5)
    y += 4.3
  }
  y += 5

  const foot = H - 14
  for (const [i, st] of e.steps.entries()) {
    const data = await getPicture(st.pic).catch(() => undefined)
    const img = data ? await loadImage(await flattened(data, st).catch(() => data)) : null
    // a wide picture goes right across with its words under it; a tall one has them beside it
    const tall = !!img && img.h > img.w * 1.05
    const across = W - 2 * M
    const pw = img ? (tall ? Math.min(78, (118 * img.w) / img.h) : Math.min(across, (104 * img.w) / img.h)) : 0
    const ph = img ? (pw * img.h) / img.w : 0
    const room = tall ? across - pw - 6 : across
    font(10.5)
    const words = doc.splitTextToSize(T(st.words || 'Nothing written for this step.'), room) as string[]
    font(12, true)
    const head = doc.splitTextToSize(T(stepName(st)), room - 11) as string[]
    const said = Math.max(9, head.length * 5.4) + 2 + words.length * 4.9 + (st.done ? 6 : 0)
    const deep = img ? (tall ? Math.max(ph, said) : ph + 4 + said) : said
    if (y + Math.min(deep, foot - 20) > foot) {
      doc.addPage()
      y = 16
    }
    let [tx, ty] = [M, y]
    if (img) {
      doc.addImage(img.data, img.type, M, y, pw, ph, `step-${i}`, 'FAST')
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.25)
      doc.rect(M, y, pw, ph)
      if (tall) tx = M + pw + 6
      else ty = y + ph + 4
    }
    doc.setFillColor(...mark)
    doc.circle(tx + 3.8, ty + 3.8, 3.8, 'F')
    font(10, true, [255, 255, 255])
    doc.text(String(i + 1), tx + 3.8, ty + 5.3, { align: 'center' })
    font(12, true)
    head.forEach((ln, j) => doc.text(ln, tx + 11, ty + 5.2 + j * 5.4))
    let ly = ty + Math.max(9, head.length * 5.4) + 4.5
    font(10.5)
    for (const ln of words) {
      if (ly > foot) {
        doc.addPage()
        ly = 20
        font(10.5)
      }
      doc.text(ln, tx, ly)
      ly += 4.9
    }
    font(8.5, false, MUTED)
    if (st.done) {
      font(9.5, true, GREEN)
      doc.text(T(`✓ Done ${fmtDate(st.done)}`), tx, ly + 0.6)
      ly += 6
    }
    y = Math.max(ly, img && tall ? y + ph + 2 : 0) + 6
    if (i < n - 1 && y < foot - 30) {
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.2)
      doc.line(M, y - 3, W - M, y - 3)
    }
  }
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    font(8, false, MUTED)
    doc.text(T([s.company.name, s.company.phone].filter(Boolean).join('  ·  ')), M, H - 7)
    if (pages > 1) doc.text(`${i} of ${pages}`, W - M, H - 7, { align: 'right' })
  }
  doc.setTextColor(...INK)
  return doc
}

export async function showExplainPdf(id: string): Promise<void> {
  const { project: p, settings, toast } = useStore.getState()
  const e = p?.explains?.find((x) => x.id === id)
  if (!p || !e) return
  const show = showPdfSoon()
  try {
    const doc = await buildExplainPdf(p, e, printAs(p, settings))
    const title = explainName(e)
    show({ blob: doc.output('blob'), name: `${safeName(title).slice(0, 60)}.pdf`, title })
  } catch (err) {
    console.warn('The PDF could not be made:', err)
    toast('The PDF could not be made. Please try again.')
  }
}
