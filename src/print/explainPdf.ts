// A job on paper: the build that it is for, and each of its scenes with the picture, what is pointed out in it, what needs doing,
// and its photos. For somebody who has not got the app, or to pin up where the work is.

import { jsPDF } from 'jspdf'
import { flattened } from '../features/Marks'
import { safeName } from '../model/actions'
import { alsoShown, explainName, isDone, stepName, stepsOf } from '../model/explain'
import { litCalled } from '../model/scenes'
import { jobCalled, whereIs } from '../model/shown'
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
  const n = e.steps.length
  const foot = H - 14
  let y = await letterhead(doc, { font, T }, s.company, { title: 'Job sheet', facts: [stepsOf(e), fmtDate(e.updated ?? e.created)], M, y: M })
  /** Words on lines of their own, one under another, over the page where they have to be. */
  const write = (text: string, deep: number, x = M, room = W - 2 * M) => {
    for (const ln of doc.splitTextToSize(T(text), room) as string[]) {
      if (y + deep > foot) {
        doc.addPage()
        y = 16
      }
      doc.text(ln, x, y + deep * 0.74)
      y += deep
    }
  }
  // which build it is for comes before everything else
  const build = jobCalled(p)
  font(11.5, true)
  write(build, 5.4)
  if (whereIs(p)) {
    font(9.5, false, MUTED)
    write(whereIs(p), 4.6)
  }
  y += 2.5
  font(16, true)
  write(explainName(e), 6.9)
  const facts = [
    isDone(e) ? 'Done' : e.urgent ? 'Urgent' : '',
    e.due && !isDone(e) ? `Wanted by ${fmtDate(e.due)}` : '',
    e.who ? `For ${e.who}` : '',
    e.by ? `${e.ask ? 'Asked for' : 'Written'} by ${e.by}` : '',
  ].filter(Boolean)
  if (facts.length) {
    font(9.5, false, MUTED)
    write(facts.join('  ·  '), 4.6)
  }
  if (e.say?.trim()) {
    y += 2
    font(10)
    write(e.say.trim(), 4.7)
  }
  y += 5

  for (const [i, st] of e.steps.entries()) {
    const data = st.pic ? await getPicture(st.pic).catch(() => undefined) : undefined
    const img = data ? await loadImage(await flattened(data, st).catch(() => data)) : null
    // a wide picture goes right across with its words under it; a tall one has them beside it
    const tall = !!img && img.h > img.w * 1.05
    const across = W - 2 * M
    const pw = img ? (tall ? Math.min(78, (118 * img.w) / img.h) : Math.min(across, (104 * img.w) / img.h)) : 0
    const ph = img ? (pw * img.h) / img.w : 0
    const room = tall ? across - pw - 6 : across
    font(10.5)
    const words = st.words.trim() ? (doc.splitTextToSize(T(st.words.trim()), room) as string[]) : []
    font(9)
    const lit = alsoShown(p, st).map((x) => litCalled(p, x))
    const seen = lit.length ? (doc.splitTextToSize(T(`Shown: ${lit.join('; ')}`), room) as string[]) : []
    font(12, true)
    const head = doc.splitTextToSize(T(stepName(st)), room - 11) as string[]
    const said = Math.max(9, head.length * 5.4) + 2 + words.length * 4.9 + seen.length * 4.2 + (st.done ? 6 : 0)
    // words with no picture begin wherever there is room for some of them, and go on over the page
    const deep = img ? (tall ? Math.max(ph, said) : ph + 4 + said) : Math.min(said, 11 + 5 * 4.9)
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
    font(9, false, MUTED)
    for (const ln of seen) {
      if (ly > foot) {
        doc.addPage()
        ly = 20
        font(9, false, MUTED)
      }
      doc.text(ln, tx, ly)
      ly += 4.2
    }
    if (st.done) {
      font(9.5, true, GREEN)
      doc.text(T(`✓ Done ${fmtDate(st.done)}`), tx, ly + 0.6)
      ly += 6
    }
    y = Math.max(ly, img && tall ? y + ph + 2 : 0)
    // its photos in rows under it
    let px = M
    let deepest = 0
    for (const [j, f] of (st.photos ?? []).entries()) {
      const got = await getPicture(f.id).catch(() => undefined)
      const pic = got ? await loadImage(f.marks?.length ? await flattened(got, { view: 'photo', w: f.w, h: f.h, marks: f.marks }).catch(() => got) : got) : null
      if (!pic) continue
      const fw = Math.min(58, (44 * pic.w) / pic.h)
      const fh = (fw * pic.h) / pic.w
      if (px + fw > W - M) {
        y += deepest + 3
        px = M
        deepest = 0
      }
      if (y + fh > foot) {
        doc.addPage()
        y = 16
        px = M
        deepest = 0
      }
      doc.addImage(pic.data, pic.type, px, y, fw, fh, `photo-${i}-${j}`, 'FAST')
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.25)
      doc.rect(px, y, fw, fh)
      px += fw + 3
      deepest = Math.max(deepest, fh)
    }
    y += deepest + 6 + (deepest ? 2 : 0)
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
    doc.text(T([s.company.name, s.company.phone, pages > 1 && build].filter(Boolean).join('  ·  ')), M, H - 7)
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
    show({ blob: doc.output('blob'), name: `${safeName(`${jobCalled(p)}, ${title}`).slice(0, 90)}.pdf`, title })
  } catch (err) {
    console.warn('The PDF could not be made:', err)
    toast('The PDF could not be made. Try again.')
  }
}
