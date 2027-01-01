// Certificate → PDF. Loaded on demand so jsPDF and the fonts stay out of the
// main bundle. Portrait A4 throughout, with landscape pages for the schedules
// of circuit details and test results, and for a table with more columns than go on an upright one.
//
// This is the newest layout: every part has a number, and is in a ruled box of its own (pagePdf.ts) with its boxes in groups
// (groups.ts, boxesPdf.ts). One that went out on a layout of before this one is printed by what printed it then (pdfThird.ts),
// so nothing here can change it. What goes out on this one is drawn again from here each time it is looked at: from the day that
// it is in use, a change of how it prints is a new layout, and this one is kept first in files of its own.

import { jsPDF } from 'jspdf'
import { inLines } from '../model/address'
import type { Certificate, Project, Settings } from '../model/types'
import { getPicture } from '../platform/pictures'
import { AMBER, GREEN, INK, RED, appFont, loadImage, type RGB } from '../print/kit'
import { withUnit } from './answers'
import { drawBoxes, drawStrip, heightOf, layBoxes, startOf, type Said, type Strip } from './boxesPdf'
import { fixedWords } from './device'
import { fileName, frontOf } from './front'
import { drawFront, drawHeads } from './frontPdf'
import { groupsOf } from './groups'
import { certPhotos, changesIn, issuer } from './life'
import { drawColumns, drawFound, drawList, FEW, headOf, outcomeColour, SHORT, wordColour, type On } from './linesPdf'
import { certNo, revLabel } from './numbering'
import { hasBox, hasFirm, hasNumbers, onPaper, signersOn } from './order'
import { BAND, BAR_H, FOOT, GAP, lineH, M, pageFor, SOFT, THIN } from './pagePdf'
import { isUnwritten } from './parts'
import { drawSchedule } from './schedulePdf'
import { blank, BOARD_FIELDS, boards, BOARD_TESTER, boxValue, dateText, EXPECTED_MARK, EXPECTED_NOTE, isExpectedIn, manySaid, notHere, numbered, observations, sigKey, str, type FieldDef, type FormDef, type Row, type SectionDef, type SignRole } from './schema'
import { signedOn } from './signedPdf'
import { asOne } from './signing'

/** Whoever signs for the testing: they are named on the schedule of results as well. */
const TESTED = new Set(['inspection', 'inspector', 'declarant'])
/** The boxes for the tester of one test each. */
const FOR_ONE_TEST = /^inst(Continuity|Insulation|Loop|Rcd|Electrode)$/
/** What a figure by itself is in, in a box that takes words as well: "32" is printed as 32 A, and "32 A, type B" as it is. */
const BARE: Record<string, string> = { devRating: 'A', liveCsa: 'mm²', propertyAge: 'years' }

/** What there is to say of a board, in two lines: what it is and what was found at it, and what protects it. What takes more words than the rest has more of the line. */
const LONGER: Record<string, number> = { name: 5, location: 5, suppliedFrom: 5, ocpdBs: 4, rcdBs: 4, spdStatus: 3 }
export const boardSays = (f: Row): Strip[][] => {
  const all = groupsOf({ id: '' }, { id: 'boards' }, BOARD_FIELDS).flatMap((g): Strip[] => (g.name ? [{ name: g.name, boxes: g.boxes.map((b) => ({ id: b.f.id, label: b.says, share: LONGER[b.f.id] ?? 2, unit: b.f.unit, value: withUnit(f[b.f.id] ?? '', b.f.unit) })) }] : []))
  return [all.slice(0, 2), all.slice(2)]
}

export async function buildPdf(cert: Certificate, form: FormDef, p: Project, s: Settings): Promise<jsPDF> {
  // one that went out on a layout of before this one is printed by what printed it then
  if (!hasNumbers(form, cert)) return (await import('./pdfThird')).buildThird(cert, form, p, s)
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const { font: letters, T: spell } = await appFont(doc)
  const page = pageFor(doc, letters, (v) => spell(str(v)))
  const { font, T } = page
  const data = cert.data
  // whose certificate it is: as issued, or as the copy was handed over, or as Settings stand now
  const co = issuer(cert, p, s)
  /** It is printed to be filled in by hand: there is every box and an empty line for whatever goes on one, and it does not say that there was nothing. */
  const byHand = isUnwritten(form, cert)
  const photos = certPhotos(p, cert)
  const signed = signedOn(page, data, co)
  let count = 0
  const on: On = { page, cert, form, data, byHand, photos, signed, next: () => String((count += 1)), after: signsAfter }

  // ───────── What it replaces, and what has replaced it ─────────

  const say = (text: string, size = 7.8, colour: RGB = INK, gap = 2.4) => {
    page.note(text, { size, colour, inset: 0 })
    page.y += gap
  }
  const older = cert.replaces ? p.certificates.find((c) => c.id === cert.replaces) : undefined
  const newer = cert.replacedBy ? p.certificates.find((c) => c.id === cert.replacedBy) : undefined
  if (cert.rev)
    say(`Revision ${revLabel(cert.rev)}. This certificate replaces ${older ? certNo(older) : cert.number}${older?.issued ? `, issued ${dateText(older.issued)}` : ''}.${cert.firstIssued ? ` First issued ${dateText(cert.firstIssued)}.` : ''}`)
  if (cert.rev && cert.reason?.trim()) say(`Reason for this revision: ${cert.reason.trim()}`)
  const changes = cert.rev ? changesIn(p, cert, form) : []
  if (changes.length) {
    const most = 40
    say(`What has changed: ${changes.slice(0, most).join('; ')}${changes.length > most ? `; and ${changes.length - most} more` : ''}.`, 7.2, SOFT, 2.6)
  }
  if (cert.replacedBy) say(`Superseded. This certificate has been replaced by ${newer ? certNo(newer) : 'a later revision'}${newer?.issued ? `, issued ${dateText(newer.issued)}` : ''}.`, 7.8, RED)

  // ───────── Which parts there are, and in what order ─────────

  const { order, scheduled, alone, asked, onSide } = onPaper(form, cert, byHand)
  if (!alone) {
    drawFront(page, cert, p, byHand)
    drawFirm()
  }

  /** One tester does everything more often than not, and is then against each of the tests: a box with nothing in it would leave it open what was used. Where there is no rod there was nothing to measure of one. */
  const every = !cert.from && !notHere(data.instMft) ? str(data.instMft).trim() : ''
  const saidIn = (fd: FieldDef): unknown => {
    if (!every || !FOR_ONE_TEST.test(fd.id) || !blank(data[fd.id])) return boxValue(fd, data, cert.status === 'issued')
    return fd.id === 'instElectrode' && !/electrode/i.test(str(data.meansEarthing)) ? 'N/A' : every
  }
  /** What goes in a box, or nothing where there is to be no box for it. */
  const saysOf = (fd: FieldDef): Said | undefined => {
    const v = saidIn(fd)
    if (!hasBox(cert, fd, v, byHand)) return undefined
    const cur = fd.many ? manySaid(fd, v) : str(v)
    // an address goes on one line where there is room for it
    const raw = fd.type === 'date' ? dateText(cur) : /address/i.test(fd.id) ? cur.split(/\s*,?\s*\n\s*/).filter(Boolean).join(', ') : cur
    // a mark is not a measurement: "N/A", not "N/A mA"
    const unit = fd.unit ?? (/^\d+(\.\d+)?$/.test(raw.trim()) || !raw.trim() ? BARE[fd.id] : undefined)
    const text = withUnit(raw, unit)
    const all = text.split('\n').join(' ')
    // "AFDD fitted: No" is a fact, not a failure
    const answer = (fd.type === 'choice' || fd.type === 'select') && !fd.fact && !/fitted|attached/i.test(fd.label)
    const colour = fd.id === 'overall' ? (/^(un|not\b|no$|fail)/i.test(all) ? RED : all.trim() ? GREEN : undefined) : answer ? (outcomeColour(all) ?? wordColour(all)) : undefined
    return { text: text + (raw && isExpectedIn(data, fd.id) ? ` ${EXPECTED_MARK}` : ''), unit, colour, bold: fd.id === 'overall' }
  }
  type Fields = Extract<SectionDef, { kind: 'fields' }>
  /** It has pages of its own, which lie on their side. */
  const aside = (x: SectionDef) => (x.kind === 'boards' ? scheduled : onSide(x))
  const words = order.filter((x) => x.kind === 'text').at(-1)

  // ───────── What goes together over the page ─────────

  /** No more upright pages come after it. */
  function isLast(sec: SectionDef): boolean {
    return order.slice(order.indexOf(sec) + 1).every(aside)
  }
  /** Who signs it, and how tall each of them is with what they say. */
  function signing(sec: Extract<SectionDef, { kind: 'signatures' }>) {
    const shown = signersOn(sec, cert)
    // the same person for all of it signs once, and whoever receives it has a place of their own beside that
    const once = asOne(sec, data)
    const roles = once ? [{ ...once.role, id: once.ids[0] }, ...shown.filter((r) => !once.ids.includes(r.id))] : shown
    return { roles, needs: (r: SignRole) => BAND + (r.declaration ? page.noteHeight(r.declaration) : 0) + signed.h(r.id) }
  }
  /**
   * A signature by itself on the last page says nothing of what it is for. This is how much room the signatures take where they come straight
   * after a part and nothing comes after them, for the end of that part to go over the page with them, or the whole of it where it is short.
   */
  function signsAfter(sec: SectionDef): number {
    const next = order[order.indexOf(sec) + 1]
    const own = copiedAfter(sec)
    if (next?.kind !== 'signatures' || !isLast(next)) return own
    const { roles, needs } = signing(next)
    const all = GAP + BAR_H + headOf(on, next).h + roles.reduce((n, r) => n + needs(r), 0) + copiedAfter(next)
    return own + (roles.length && all + 30 <= page.room() ? all : 0)
  }
  /** What is said once of a certificate that was copied from another app. */
  function saysOfCopy(): string[] {
    // a letter that was put right is not what the original says, and whoever is given this has to know that
    const right = fixedWords(data, cert.from?.fixed)
    return !cert.from ? [] : [cert.from.model ?? '', cert.from.quiet ? '' : `This is a copy, laid out afresh, of the certificate made in ${cert.from.app}. It says what that one says${right ? ', but for what stood in the wrong box' : ''}, and the original is kept with it.${right ? ` ${right}` : ''}`].filter(Boolean)
  }
  /** How much room that takes where it comes straight after this part. It goes over the page with the end of the part, and never by itself. */
  function copiedAfter(sec: SectionDef): number {
    const next = order[order.indexOf(sec) + 1]
    const here = sec === words || (!told && (!next || (next.kind === 'boards' && boards(data).length > 0)))
    return here ? saysOfCopy().reduce((n, x) => n + page.noteHeight(x, sec === words ? {} : { inset: 0 }) + (sec === words ? 0 : 1.8), 0) : 0
  }
  let told = !!words
  const copied = () => saysOfCopy().forEach((x) => say(x, 7.2, SOFT, 1.8))

  // ───────── The parts ─────────

  for (const sec of order) {
    if (alone && sec.kind !== 'boards') continue
    // before the schedules, which fill the pages that they are on
    if (!told && sec.kind === 'boards' && boards(data).length) {
      copied()
      told = true
    }
    if (sec.kind !== 'boards') page.orient(onSide(sec))
    switch (sec.kind) {
      case 'fields':
        drawFields(sec)
        break
      case 'checklist':
        await drawList(on, sec)
        break
      case 'table':
        drawColumns(on, sec)
        break
      case 'observations':
        drawFound(on, sec)
        break
      case 'boards':
        await drawBoards(sec)
        break
      case 'signatures':
        await drawSigns(sec)
        break
      case 'text':
        drawWords(sec)
        break
    }
  }
  if (!told) copied()
  if (photos.length) await drawPhotos()

  // the page that every one of them starts with has nothing on it
  if (alone) doc.deletePage(1)
  await drawHeads(page, cert, form, p, co, !alone)
  doc.setProperties({ title: `${form.title} ${certNo(cert)}`, subject: form.standard, creator: 'EProject' })
  return doc

  // who it is from, on every form: a box left blank is there to be seen, not left out
  function drawFirm() {
    const from: Record<string, string> = { ...co, address: inLines(co.address, co.postcode) }
    if (!hasFirm(cert, co)) return
    const box = (id: string, label: string, w: number, quiet = false) => ({ f: { id, label, type: 'text', quiet } as FieldDef, says: label, w })
    const firm = layBoxes(
      page,
      // whose scheme it is may well be in front of the number, and then there is no empty box for it
      [{ boxes: [box('name', 'Company name', 7), box('registration', 'Registration number', 5), box('address', 'Address', 7), box('phone', 'Phone', 5), box('email', 'Email', 7), box('scheme', 'Registered with', 5, !cert.from), box('website', 'Website', 12, true)] }],
      (fd) => (fd.quiet && !from[fd.id]?.trim() ? undefined : { text: from[fd.id]?.split(/\s*,?\s*\n\s*/).filter(Boolean).join(', ') ?? '' }),
      byHand && !co.name,
    )
    page.open('Company details', on.next(), heightOf(firm))
    drawBoxes(page, firm)
    page.shut()
  }

  function drawFields(sec: Fields) {
    const list = layBoxes(page, groupsOf(form, sec, asked(sec)), saysOf, byHand)
    const head = headOf(on, sec)
    const expected = sec.fields.some((fd) => isExpectedIn(data, fd.id)) ? page.noteHeight(EXPECTED_NOTE, { size: 7.4 }) : 0
    const [all, signs] = [heightOf(list), expected + signsAfter(sec)]
    // the bar and its note stay with the first group of boxes, or with the start of one that runs over a page. A few boxes are not parted
    page.open(sec.title, on.next(), head.h + (signs && all <= SHORT ? all + signs : all <= FEW ? all : startOf(list)))
    head.draw()
    drawBoxes(page, list, signs)
    if (expected) page.note(EXPECTED_NOTE, { size: 7.4, colour: AMBER })
    page.shut()
  }

  async function drawSigns(sec: Extract<SectionDef, { kind: 'signatures' }>) {
    const { roles, needs } = signing(sec)
    const head = headOf(on, sec)
    const after = copiedAfter(sec) && GAP + copiedAfter(sec)
    /** How much has to be left for one of them. The last is not by itself on a page where the one before it can go with it. */
    const keep = (i: number) => {
      const two = isLast(sec) && i === roles.length - 2 ? needs(roles[i]) + needs(roles[i + 1]) + after : 0
      return two && two <= page.room() - head.h ? two : roles[i] ? needs(roles[i]) + (i === roles.length - 1 ? after : 0) : 0
    }
    page.open(sec.title, on.next(), head.h + keep(0))
    head.draw()
    for (const [i, r] of roles.entries()) {
      page.ensure(keep(i))
      page.band(r.label)
      if (r.declaration) page.note(r.declaration)
      await signed.draw(r.id)
    }
    page.shut()
  }

  async function drawBoards(sec: Extract<SectionDef, { kind: 'boards' }>) {
    const list = byHand && !boards(data).length ? [{ id: '', f: {}, circuits: [{}] }] : boards(data)
    if (!list.length) {
      page.orient(false)
      page.open(sec.title, on.next())
      page.note('No schedule recorded on this certificate.', { size: 8.2, colour: INK })
      page.shut()
      return
    }
    const signs = form.sections.flatMap((x) => (x.kind === 'signatures' ? x.roles : [])).find((r) => TESTED.has(r.id))
    const by = (part: string) => str(data[sigKey(signs!.id, part)])
    const whole = signs && { name: by('name'), position: by('position'), date: dateText(by('date')), signature: await loadImage(by('signature')) }
    const used = form.sections.find((x) => x.id === 'instruments')
    const instruments = used?.kind === 'fields' ? used.fields.map((fd): [string, string] => [fd.label, str(saidIn(fd))]) : undefined
    const belongs = alone ? form.sections.flatMap((x) => (x.kind === 'fields' && x.id === 'belongs' ? x.fields : [])) : []
    const only = alone ? str(signs?.declaration) : ''
    const line = byHand ? 7.4 : 6.6
    // the same three parts for every board: they have the same numbers on each of them
    const marks = { schedule: on.next(), instruments: instruments ? on.next() : '', tester: on.next() }
    for (const board of list) {
      page.newPage(true)
      const [name, position, date, signature] = BOARD_TESTER.map((k) => board.f[k] ?? '')
      const tester = board.f.byName !== undefined ? { name, position, date: dateText(date), signature: await loadImage(signature) } : whole
      // a copy has no box for what its original never had
      const about = boardSays(board.f)
        .map((line) => line.map((g) => ({ ...g, boxes: g.boxes.filter((b) => !cert.from || board.f[b.id!] !== undefined) })).filter((g) => g.boxes.length))
        .filter((line) => line.length)
      drawSchedule({
        page,
        title: `${sec.title} — ${board.f.name || 'Distribution board'}`,
        marks,
        board,
        about,
        over: belongs.length || only
          ? {
              h: (belongs.length ? line : 0) + (only ? page.noteHeight(only, { size: 6.8, pad: 0.9 }) : 0),
              draw: () => {
                if (only) page.note(only, { size: 6.8, pad: 0.9 })
                if (belongs.length) drawStrip(page, [{ boxes: belongs.map((f) => ({ label: f.label, value: str(data[f.id]).split(/\s*,?\s*\n\s*/).filter(Boolean).join(', '), share: f.id === 'siteAddress' ? 12 : f.id === 'clientName' ? 8 : 5 })) }], line)
              },
            }
          : undefined,
        instruments,
        tester,
        byHand,
      })
    }
  }

  function drawWords(sec: Extract<SectionDef, { kind: 'text' }>) {
    const look = (size: number, pad: number) => ({ size, pad })
    const head = headOf(on, sec)
    const whole = (size: number, pad: number) => sec.body.reduce((n, x) => n + page.noteHeight(x, look(size, pad)), 1.2) + head.h
    const signs = signsAfter(sec)
    const room = page.bottom() - page.y - BAR_H - signs
    // it is set a little smaller where that keeps the last few lines of it from having a page to themselves
    const [size, pad] = whole(7.6, 1) > room && whole(7.1, 0.7) <= room ? [7.1, 0.7] : [7.6, 1]
    // it stays together with its heading, so what does not go in under the rest has a page of its own. Of what is longer than a page two
    // lines of a paragraph stay together at either end of one, and the next begins with its heading again
    const all = whole(size, pad) + signs
    page.open(sec.title, on.next(), all <= page.room() ? all : 16)
    head.draw()
    page.y += 0.6
    for (const para of sec.body) page.note(para, look(size, pad))
    if (sec === words) saysOfCopy().forEach((x) => page.note(x))
    page.y += 0.6
    page.shut()
  }

  async function drawPhotos() {
    // those of a danger go in one row on the page that says what to do about it, where there are no more than four: what is handed over is one sheet of paper
    const beside = form.id === 'danger' && photos.length <= 4 && !page.landscape && page.bottom() - page.y >= 60
    if (!beside) page.newPage(false)
    page.open('Photographs', on.next(), 30)
    // two side by side, and a single one as large as there is room for
    const [inset, gap] = [2.4, beside ? 3 : 5]
    const across = beside ? photos.length : photos.length === 1 ? 1 : 2
    const maxW = (page.full() - 2 * inset - gap * (across - 1)) / across
    const list = numbered(observations(data))
    page.y += inset
    for (let i = 0; i < photos.length; i += across) {
      const row = await Promise.all(
        photos.slice(i, i + across).map(async (x, n) => {
          const img = await loadImage(await getPicture(x.id).catch(() => undefined))
          const q = list.find((y) => y.n === x.item)
          const o = q?.o
          font(8)
          return { img, words: page.wrap(T(`Photo ${i + n + 1}${x.item ? ` — observation ${q?.says ?? x.item}` : ''}${o?.code ? ` (${o.code})` : ''}${x.caption ? `: ${x.caption}` : ''}`), maxW) }
        }),
      )
      const upright = row.every(({ img }) => !img || img.h > img.w)
      const below = 1.4 + Math.max(...row.map((x) => x.words.length)) * lineH(8)
      const maxH = beside ? Math.min(110, page.H() - FOOT - page.y - below - inset) : across === 1 ? 110 : upright ? 86 : 67
      const size = (img: (typeof row)[number]['img']) => (img ? Math.min(maxW / img.w, maxH / img.h) : 0)
      const pics = Math.max(...row.map(({ img }) => (img ? img.h * size(img) : 12)))
      const on = doc.getNumberOfPages()
      page.ensure(pics + below + inset)
      if (doc.getNumberOfPages() > on) page.y += inset
      const { y } = page
      row.forEach(({ img, words }, n) => {
        const x = M + inset + n * (maxW + gap)
        if (img) {
          try {
            doc.addImage(img.data, img.type, x, y, img.w * size(img), img.h * size(img))
          } catch {
            /* the words still say what it was of */
          }
        } else {
          page.pen(THIN, 0.2)
          doc.rect(x, y, maxW, 12)
          font(7.6, false, SOFT)
          doc.text(page.wrap(T('This photo is not kept on the device this was printed from.'), maxW - 6), x + 3, y + 5)
        }
        font(8)
        doc.text(words, x, y + (img ? img.h * size(img) : 12) + 1.4 + 8 * 0.3528)
      })
      page.y += pics + below + inset
    }
    page.shut()
  }
}

/** The certificate as a file, with the name it goes by: its number and where it is, which is what somebody looks for it by. */
export async function pdfFile(cert: Certificate, form: FormDef, p: Project, s: Settings): Promise<{ blob: Blob; name: string }> {
  const doc = await buildPdf(cert, form, p, s)
  return { blob: doc.output('blob'), name: `${fileName(cert, form.short, frontOf(cert, p).address.split(', ')[0])}.pdf` }
}
