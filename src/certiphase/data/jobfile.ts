// Everything there is about a job, to keep outside the app: a full record as a PDF, its invoices, and with them every photo,
// certificate, receipt and paper, in folders. Only the creator has this, as it has the money in it.

import { bitsOf } from '../model/archive'
import { invoicesAt, payOf } from '../model/invoice'
import { called, certName, clientOf } from '../model/jobs'
import { originalOf } from '../model/own'
import { thereAt, worksOf } from '../model/scenes'
import type { Filed, FileKind, ID } from '../model/types'
import { dayOf } from '../model/when'
import { fileCalled } from './calledHere'
import { blobOf } from './files'
import { invoicePdf } from './invoice'
import { jobRecord } from './report'
import { choicesNow, useCp } from './store'
import { payingThere } from './usual'
import { apart, fileName, type Packed, zip } from './zip'

const FOLDER: Partial<Record<FileKind, [folder: string, name: string]>> = {
  before: ['Photos', 'Before'], during: ['Photos', 'During'], after: ['Photos', 'After'], photo: ['Photos', 'Photo'], certificate: ['Certificates', 'Certificate'], drawing: ['Drawings', 'Drawing'],
  signature: ['Customer signature', 'Signature'], invoice: ['Supplier invoices', 'Invoice'], receipt: ['Expenses', 'Receipt'],
}
const endOf = (f: Filed) => (/\.([a-z0-9]{2,5})$/i.exec(f.path) ?? /\.([a-z0-9]{2,5})$/i.exec(f.name))?.[1].toLowerCase() ?? 'bin'
/** What a camera or a phone calls a photo says nothing about it. */
const meansNothing = (s: string) => !s || /^(img|dsc|pxl|image|photo|scan|screenshot|whatsapp image)?[\s_()-]*[\d\s_.()-]*$/i.test(s)

/** Every file on a job, where it is kept, what each is to be called, and when it was put there. */
export function filesOf(id: ID): { at: string; path: string; name: string }[] {
  const { all } = useCp.getState()
  const bits = bitsOf(all)
  const out: { at: string; path: string; name: string }[] = []
  const names = new Set<string>()
  const used = new Set<ID>()
  const put = (file: ID | null | undefined, name: (f: Filed) => string) => {
    const f = file ? all.files[file] : undefined
    if (!f || used.has(f.id)) return
    used.add(f.id)
    out.push({ at: f.created_at, path: f.path, name: apart(names, `${name(f)}.${endOf(f)}`) })
    // one that was completed in another app and is the company's own now: the PDF it came from is what was signed, so it goes in beside it
    const was = originalOf(f)
    if (was) out.push({ at: f.created_at, path: was.path, name: apart(names, `${name(f)} (original).pdf`) })
  }
  for (const c of bits.certs.get(id) ?? []) put(c.file_id, (f) => `Certificates/${fileCalled(f) ?? fileName(certName(c))}${c.superseded ? ' (superseded)' : ''}`)
  for (const b of bits.bills.get(id) ?? []) [b.file_id, ...b.pages].forEach((p, i) => put(p, () => `Supplier invoices/${fileName([b.supplier || 'Supplier', b.number || b.dated].filter(Boolean).join(' '))}${i ? ` page ${i + 1}` : ''}`))
  for (const c of bits.costs.get(id) ?? []) [c.file_id, ...c.pages].forEach((p, i) => put(p, () => `Expenses/${fileName([c.on_day, all.staff[c.staff_id]?.name, c.note].filter(Boolean).join(' '))}${i ? ` page ${i + 1}` : ''}`))
  const count = new Map<string, number>()
  for (const f of [...(bits.files.get(id) ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))) {
    const [folder, plain] = FOLDER[f.kind] ?? ['Documents', 'Document']
    const n = (count.get(plain) ?? 0) + 1
    const own = f.name.replace(/\.\w{2,5}$/, '')
    // photos are numbered in the order they were taken, and anything else goes by its own name
    const words = folder === 'Photos' ? [plain, String(n).padStart(2, '0'), f.caption] : [meansNothing(own) ? `${plain} ${n}` : own]
    put(f.id, () => (count.set(plain, n), `${folder}/${fileName(words.filter(Boolean).join(' '))}`))
  }
  // one that was made on a build: the picture of each scene, and the photos that go with it, which are all kept as JPEG there
  const works = worksOf(bits.scenes.get(id) ?? [], id)
  for (const w of works) {
    const folder = ['Scenes', ...(works.length > 1 ? [fileName(w.called, 60)] : [])].join('/')
    w.scenes.forEach((s, i) => {
      const no = `Scene ${String(i + 1).padStart(2, '0')}`
      if (s.pic) out.push({ at: s.created_at, path: thereAt(s.pic), name: apart(names, `${folder}/${fileName([no, s.name].filter(Boolean).join(' '))}.jpg`) })
      s.photos.forEach((p, k) => out.push({ at: s.created_at, path: thereAt(p.path), name: apart(names, `${folder}/${no} photo ${k + 1}.jpg`) }))
    })
  }
  return out
}

/** The whole of a job, as one file. What could not be had is named, so that nobody takes it for complete when it is not. */
export async function jobFile(id: ID, step: (done: number, of: number) => void = () => {}): Promise<{ blob: Blob; name: string; files: number; lost: string[] }> {
  const { all } = useCp.getState()
  const j = all.jobs[id]
  const top = fileName([j.number, clientOf(j, all.clients)?.name, called(j)].filter(Boolean).join(' - '), 110)
  const files = filesOf(id)
  const pay = payOf(choicesNow(), payingThere())
  const bills = invoicesAt(all, id, pay.days)
  const of = files.length + bills.length + 1
  const got: Packed[] = []
  const lost: string[] = []
  let done = 0
  step(0, of)
  // a few at a time, so that a phone is not asked to hold them all twice over
  const line = [...files]
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let x = line.shift(); x; x = line.shift()) {
        try {
          got.push({ name: `${top}/${x.name}`, blob: await blobOf(x.path, false), at: new Date(x.at) })
        } catch {
          lost.push(x.name)
        }
        step(++done, of)
      }
    }),
  )
  const names = new Set<string>()
  for (const x of bills) {
    const made = await invoicePdf(x, pay, !!x.charge)
    got.push({ name: `${top}/${apart(names, `Invoices/${fileName(made.name.replace(/\.pdf$/, ''))}.pdf`)}`, blob: made.blob, at: new Date() })
    step(++done, of)
  }
  const record = await jobRecord(id)
  const missed: Packed[] = lost.length ? [{ name: `${top}/Files not included.txt`, blob: new Blob([`These files could not be downloaded when this copy was made. They are still in the app.\r\n\r\n${lost.join('\r\n')}\r\n`], { type: 'text/plain' }) }] : []
  const blob = await zip([{ name: `${top}/Job record.pdf`, blob: record.blob }, ...got.sort((a, b) => (a.name < b.name ? -1 : 1)), ...missed])
  step(of, of)
  return { blob, name: `${top} ${dayOf(new Date().toISOString())}.zip`, files: got.length + 1, lost }
}
