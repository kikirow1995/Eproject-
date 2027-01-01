// Certificates coming in from outside: PDFs from other people's software, photos of paper ones, and
// certificates saved out of this app to a file. Each is read as far as it can be, shown to be checked,
// and put on the job it belongs to, or on a new one.

import { whatWentWrong } from '../features/feedback'
import { safeName } from '../model/actions'
import { inLines, splitAddress } from '../model/address'
import { buildOf } from '../model/backup'
import { newProject, today, uid } from '../model/ops'
import { addQuietly, useStore } from '../model/store'
import type { Certificate, CertFile, ID, Photo, Observation, Project, ProjectMeta } from '../model/types'
import { holdsPdf, isPdf, NeedsSignal, openPdf, Shut, type Pdf } from '../platform/pdf'
import { gatherPictures, putPdf, putPictures, readPicture } from '../platform/pictures'
import { sendFile } from '../platform/send'
import { whoAsked } from '../try/state'
import { twice } from '../ui/lazy'
import { jobName } from './jobs'
import { laidOn } from './due'
import { dropCert, issuer } from './life'
import { called, formShort, nameAndNo, OTHER } from './names'
import { parseNumber } from './numbering'
import { readCertificate } from './reader'
import { str } from './schema'
import { cameAs, detailsIn, fillWith, keepCopied, readCopy, wordsOf, type Copied } from './convert'
import type { Stays } from './easycert'

/** What the lists go by, as it is typed in the boxes. */
export interface Details {
  formId: string
  kind: string
  number: string
  issued: string
  due: string
  result: '' | 'ok' | 'bad'
  client: string
  address: string
  by: string
}

export interface Incoming {
  key: ID
  /** What the file was called. */
  name: string
  pdf?: { blob: Blob; pages: number; mark: string; /** The first page, small. */ look?: string; /** There were words in it. */ read: boolean; /** It could not be opened here, and is kept just as it came. */ shut?: 'password' | 'signal' | 'unread' }
  /** All of it, where it was made in an app whose certificates can be turned into ones here. */
  copy?: Copied
  /** Why it cannot be turned into one, though it was made there. */
  stays?: Stays
  /** It is only more of a certificate: the one it goes with, on that job here or, with no job, among those that are coming in. */
  onto?: { cert: ID; job?: ID }
  /** The pages of others have been put after its own. */
  joined?: true
  /** One here already has this number. */
  alike?: Placed
  /** It is to stay a PDF all the same. */
  asPdf?: boolean
  /** The photos it was made from, so that they can be split up again. */
  photos?: File[]
  /** A certificate from this app, which carries on as it was. */
  own?: CertParcel
  said: Details
  /** The job it goes on. Empty: a new one. */
  job: ID | ''
  /** Where it is already. */
  again?: Placed
  /** Not to be brought in. */
  out?: boolean
  /** The same file is in the list twice, and is to come in twice. */
  both?: true
  /** Why it could not be opened. */
  wrong?: string
}

export const noDetails = (): Details => ({ formId: '', kind: '', number: '', issued: '', due: '', result: '', client: '', address: '', by: '' })

// ───────────────────────── getting a file ready ─────────────────────────

/** An account keeps files up to 15 MB. One bigger than this is made smaller, as pictures of its pages. */
export const MOST = 14 * 1024 * 1024

/** The same for the same file. */
export function markOf(bytes: Uint8Array): string {
  let h = 0x811c9dc5
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193)
  return `${bytes.length.toString(36)}-${(h >>> 0).toString(36)}`
}

/** Photos, or pictures of pages, as the pages of a PDF. */
async function pdfOf(pics: AsyncIterable<{ data: string; w: number; h: number }>): Promise<Blob> {
  const { jsPDF } = await twice(() => import('jspdf'))
  let doc: InstanceType<typeof jsPDF> | undefined
  for await (const x of pics) {
    const wide = x.w > x.h
    // a page the shape of the picture, as big as A4 is on its longer side
    const [w, h] = wide ? [297, (297 * x.h) / x.w] : [(297 * x.w) / x.h, 297]
    const [format, way] = [[w, h] as [number, number], wide ? ('landscape' as const) : ('portrait' as const)]
    if (doc) doc.addPage(format, way)
    else doc = new jsPDF({ unit: 'mm', format, orientation: way, compress: true })
    doc.addImage(x.data, 'JPEG', 0, 0, w, h)
  }
  if (!doc) throw new Error('There is nothing in that file.')
  return doc.output('blob')
}

async function* photosOf(files: readonly File[]) {
  for (const f of files) yield await readPicture(f, 2200, 0.82)
}
async function* pagesOf(pdf: Pdf, side: number) {
  for (let n = 1; n <= pdf.pages; n++) {
    // a blank back page is left out, and never one that only wants a signal to be read
    const x = await pdf.page(n, side).catch((e: unknown) => {
      if (e instanceof NeedsSignal) throw e
    })
    if (x) yield x
  }
}

/** One certificate, from a PDF or from photos of it, read as far as it can be. */
export async function readIn(files: File[]): Promise<Incoming> {
  const name = files[0].name
  const out: Incoming = { key: uid(), name, said: noDetails(), job: '' }
  const made = !isPdf(files[0])
  if (made) out.photos = files
  let pdf: Pdf | undefined
  try {
    let blob: Blob = made ? await pdfOf(photosOf(files)) : files[0]
    const mark = markOf(new Uint8Array(await (made ? files[0] : blob).arrayBuffer()))
    pdf = await openPdf(blob)
    const pages = pdf.pages
    const words = made ? [] : await wordsOf(pdf)
    const look = (await pdf.page(1, 420).catch(() => undefined))?.data
    if (blob.size > MOST) {
      for (const side of [2200, 1600, 1100]) {
        blob = await pdfOf(pagesOf(pdf, side))
        if (blob.size <= MOST) break
      }
    }
    // a scan with a line or two stamped on it has not been read
    const read = words.flat().reduce((n, w) => n + w.s.trim().length, 0) > 60
    out.pdf = { blob, pages, mark, look, read }
    const got = readCertificate(words, made && /^(img|image|photo|dsc|pxl|\d)/i.test(name) ? '' : name, today())
    out.said = { ...out.said, ...got }
    if (!got.formId) out.said.formId = ''
    if (!made) out.copy = await readCopy(pdf, words, (why) => void (out.stays = why))
    if (out.copy) out.said = detailsIn(out.copy)
  } catch (e) {
    if (!(e instanceof Shut || e instanceof NeedsSignal)) console.error(e)
    out.wrong = whatWentWrong(e, 'That file could not be opened.')
    // a certificate that cannot be read here is still a certificate: it is kept just as it is, for whatever does open it
    if (!made && (await holdsPdf(files[0]))) {
      if (files[0].size > MOST) out.wrong = 'That PDF is bigger than 14 MB, and could not be made smaller here. Save a smaller copy of it, or take photos of its pages.'
      else {
        delete out.wrong
        out.pdf = { blob: files[0], pages: 0, mark: markOf(new Uint8Array(await files[0].arrayBuffer())), read: false, shut: e instanceof Shut && e.password ? 'password' : e instanceof NeedsSignal ? 'signal' : 'unread' }
        out.said = { ...noDetails(), ...readCertificate([], name, today()) }
      }
    }
  } finally {
    pdf?.close()
  }
  return out
}

// ───────────────────────── which job ─────────────────────────

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const lines = (s: string) => s.split(/\n|,/).map(plain).filter(Boolean)

/** The job here that is at the same address, if there is one. */
export function jobAt(address: string, index: readonly ProjectMeta[]): ID | undefined {
  const want = lines(splitAddress(address).address)
  // "Leeds" is not enough to go by: it takes a number and a street, or the name of a house and what follows it
  if (!want.length || (!/\d/.test(want[0]) && want.length < 2) || want.join('').length < 6) return undefined
  // a flat's number says nothing without the building
  const key = (l: string[]) => (l.length > 1 && l[0].length < 7 ? l.slice(0, 2).join('') : l[0])
  return index.find((m) => {
    if (m.sharedBy || m.from || m.example) return false
    const have = lines(splitAddress(m.siteAddress).address)
    if (have.length && key(have) === key(want)) {
      const [a, b] = [have.slice(1), want.slice(1)]
      // the same number and street in another town is another place
      return !a.length || !b.length || a.some((x) => b.includes(x))
    }
    return !have.length && plain(m.name) === want[0]
  })?.id
}

/** Certificates with the same address go on the same new job. */
export const newJobKey = (d: Pick<Details, 'address' | 'client'>): string => lines(splitAddress(d.address).address).join('') || plain(d.client)

export interface Placed {
  job: ID
  name: string
  cert: ID
  /** It is here as a PDF and nothing more. */
  pdf?: true
}
/** One that was read out of a PDF, and what it is called. */
export interface Read extends Placed {
  formId: string
  variant?: unknown
  what: string
}
const numbered = (formId: string, no: string): string => (no.trim() ? `${formId} ${no.trim().toUpperCase()}` : '')
/** Every certificate brought in before, and every one there is, to tell one that is here already. `read`: those that a further sheet can be put with. `kinds`: the forms that have been read before. */
export async function alreadyHere(): Promise<{ marks: Map<string, Placed>; ids: Map<ID, Placed>; numbers: Map<string, Placed>; read: Read[]; kinds: Set<string> }> {
  const read: Read[] = []
  const kinds = new Set<string>()
  const marks = new Map<string, Placed>()
  const numbers = new Map<string, Placed>()
  const ids = new Map<ID, Placed>()
  for (const m of useStore.getState().index) {
    if (m.sharedBy || !m.counts.certificates) continue
    const p = await buildOf(m.id)
    for (const c of p?.certificates ?? []) {
      const at: Placed = { job: m.id, name: m.name, cert: c.id, ...(c.file ? { pdf: true as const } : {}) }
      ids.set(c.id, at)
      if (c.file || c.from) numbers.set(numbered(c.formId, c.number), at)
      const mark = (c.file ?? c.from?.pdf)?.mark
      // one that others were put with has the mark of each
      for (const one of mark?.split('+') ?? []) marks.set(one, at)
      if (c.from) kinds.add(c.formId)
      if (c.from && laidOn(c) >= 3 && !c.replacedBy) read.push({ ...at, formId: c.formId, variant: c.data.variant, what: nameAndNo(c) })
    }
  }
  return { marks, ids, numbers, read, kinds }
}

/** One that came in before under the same number, though not from the very same file. */
export const sameNumber = (x: Pick<Incoming, 'said'>, numbers: Map<string, Placed>): Placed | undefined => numbers.get(numbered(x.said.formId, x.said.number) || '-')

/** The one before it in a list that it is the same as: with forty picked at once, the same file can be among them twice. */
export const twinOf = (x: Incoming, list: readonly Incoming[]): Incoming | undefined => (x.both ? undefined : list.slice(0, list.indexOf(x)).find((y) => (x.own ? y.own?.certificate.id === x.own.certificate.id : !!x.pdf && y.pdf?.mark === x.pdf.mark)))
/** Why fewer come in than were picked. Said above a long list, where the ones that stay out can be far down it. */
export function leftOut(list: readonly Incoming[]): string {
  const [here, twins] = [list.filter((x) => x.out).length, list.filter((x) => !x.out && twinOf(x, list)).length]
  const [n, one] = [here + twins, here + twins === 1]
  if (!n || list.length < 2) return ''
  if (here === list.length) return 'They are all here already, so there is nothing to bring in.'
  const why = [here && 'here already', twins && 'the same file as another in the list'].filter(Boolean).join(' or ')
  return `${one ? 'One' : n} of the ${list.length} ${one ? 'is' : 'are'} ${why}, so ${one ? 'it stays' : 'they stay'} out.`
}
/** Whether two that are coming in are of one kind and have one number, as one that was sent out again has. */
export const oneNumber = (x: Pick<Incoming, 'said'>, y: Pick<Incoming, 'said'>): boolean => numbered(x.said.formId, x.said.number) !== '' && numbered(x.said.formId, x.said.number) === numbered(y.said.formId, y.said.number)

/** It is here as a PDF already, and is to be turned into a certificate where it is. */
export const turnsHere = (x: Incoming): boolean => !!x.again?.pdf && !!x.copy && !x.asPdf && x.job === x.again.job

// ───────────────────────── a certificate of this app's, as a file ─────────────────────────

/** One certificate saved on its own, with who and where it is for, and the photos that go with it. */
export interface CertParcel {
  app: 'eproject'
  kind: 'certificate'
  version: 1
  certificate: Certificate
  job: Pick<Project, 'name' | 'client' | 'siteAddress' | 'sitePostcode' | 'occupier' | 'premises'>
  by?: string
  /** What a draft's observations hang on. */
  observations?: Observation[]
  photos?: Photo[]
  pictures?: Record<ID, string>
}

export const isCertParcel = (raw: unknown): raw is CertParcel => {
  const x = raw as CertParcel
  return !!x && typeof x === 'object' && x.kind === 'certificate' && !!x.certificate && typeof x.certificate === 'object' && typeof x.certificate.id === 'string' && typeof x.certificate.formId === 'string' && !!x.certificate.data && typeof x.certificate.data === 'object'
}

export async function parcelOf(c: Certificate, p: Project): Promise<CertParcel> {
  const has = new Set((Array.isArray(c.data.obs) ? (c.data.obs as { oid?: ID }[]) : []).map((o) => o.oid))
  // a notice of a danger is about the one that it was made from
  if (c.formId === 'danger' && c.data.of) has.add(str(c.data.of))
  const observations = c.status === 'issued' ? [] : p.observations.filter((o) => has.has(o.id))
  const photos = (p.photos ?? []).filter((x) => (x.on.t === 'obs' && observations.some((o) => o.id === x.on.id)) || (x.on.t === 'cert' && x.on.id === c.id && c.status !== 'issued'))
  const pictures = await gatherPictures([...(c.photos ?? []).map((x) => x.id), ...photos.map((x) => x.id), ...(c.file ? [c.file.id, c.file.was ?? c.file.id] : []), ...(c.from ? [c.from.pdf.id] : [])])
  const { name, client, siteAddress, sitePostcode, occupier, premises } = p
  const cert = { ...c }
  // how the electrician keeps track of it is not part of it: who has been told of it, and who has had it
  delete cert.notice
  delete cert.sent
  // nor, once it is issued, is what somebody looked at and said was right, with their name and why: a file can end up with anybody. Whoever carries on with a draft needs it
  if (c.status === 'issued') {
    delete cert.checked
    delete cert.accepted
    delete cert.away
  }
  return {
    app: 'eproject',
    kind: 'certificate',
    version: 1,
    certificate: cert,
    job: { name, client, siteAddress, sitePostcode, occupier, premises },
    by: issuer(c, p, useStore.getState().settings).name || undefined,
    ...(observations.length ? { observations } : {}),
    ...(photos.length ? { photos } : {}),
    ...(Object.keys(pictures).length ? { pictures } : {}),
  }
}

/** Save one certificate to a file, to keep, or for somebody else to bring into the app and carry on with. */
export async function saveCertificate(c: Certificate, from?: Project): Promise<void> {
  const still = whoAsked()
  const p = from ?? useStore.getState().project
  if (!p) return
  await useStore.getState().save()
  const file = new Blob([JSON.stringify(await parcelOf(c, p))], { type: 'application/json' })
  // somebody made up asked for it, and is gone: it would be saved as if it were the creator's own
  if (still()) await sendFile(file, `${safeName(called(c))}.certificate.eproject.json`, called(c))
}

export function incomingOf(raw: CertParcel, name: string): Incoming {
  const c = raw.certificate
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  const j = raw.job
  return {
    key: uid(),
    name,
    own: raw,
    job: '',
    said: {
      ...noDetails(),
      formId: c.formId,
      kind: c.file?.kind ?? '',
      number: called(c),
      issued: c.issued ?? '',
      client: text(c.data.clientName) || (j?.client?.name ?? ''),
      address: text(c.data.siteAddress) || inLines(j?.siteAddress, j?.sitePostcode),
      by: raw.by ?? '',
    },
  }
}

// ───────────────────────── putting them in ─────────────────────────

export function fileOf(d: Details, id: ID, name: string, pdf: NonNullable<Incoming['pdf']>): CertFile {
  return { id, name, pages: pdf.pages, size: pdf.blob.size, mark: pdf.mark, ...saidOnFile(d) }
}
/** None of the forms here, or nobody has said which. */
const isOther = (d: Pick<Details, 'formId'>) => !d.formId || d.formId === OTHER
const saidOnFile = (d: Details): Pick<CertFile, 'kind' | 'by' | 'result' | 'due'> => ({
  ...(isOther(d) && d.kind.trim() ? { kind: d.kind.trim() } : {}),
  ...(d.by.trim() ? { by: d.by.trim() } : {}),
  ...(d.result ? { result: d.result } : {}),
  ...(d.due ? { due: d.due } : {}),
})

/** The details of a certificate that is a file, as they stand. */
export function detailsOf(c: Certificate): Details {
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  return { formId: c.formId, kind: c.file?.kind ?? '', number: c.number, issued: c.issued ?? '', due: c.file?.due ?? '', result: c.file?.result ?? '', client: text(c.data.clientName), address: text(c.data.siteAddress), by: c.file?.by ?? '' }
}
/** Put them right on one that is here already. */
export function setDetails(c: Certificate, d: Details): void {
  if (!c.file) return
  c.formId = d.formId || OTHER
  c.number = d.number
  if (d.issued) c.issued = d.issued
  else delete c.issued
  c.data.clientName = d.client
  c.data.siteAddress = d.address
  for (const k of ['kind', 'by', 'result', 'due'] as const) delete c.file[k]
  // what is being typed is kept as it is typed, spaces and all
  Object.assign(c.file, { ...(isOther(d) && d.kind ? { kind: d.kind } : {}), ...(d.by ? { by: d.by } : {}), ...(d.result ? { result: d.result } : {}), ...(d.due ? { due: d.due } : {}) })
}

/** The certificate a file becomes, once its PDF is on the device. */
function certFrom(x: Incoming, pdfId: ID): Certificate {
  const now = new Date().toISOString()
  const d = x.said
  return {
    id: uid(),
    formId: d.formId || OTHER,
    number: d.number.trim(),
    status: 'issued',
    created: now,
    updated: now,
    ...(d.issued ? { issued: d.issued } : {}),
    data: { clientName: d.client.trim(), siteAddress: d.address.trim() },
    file: fileOf(d, pdfId, x.name, x.pdf!),
  }
}

/** One of this app's, put on a job: as it was, but for what only meant something on the job it came from. */
export function unpack(d: Project, raw: CertParcel, id: ID): void {
  const c = structuredClone(raw.certificate)
  c.id = id
  delete c.pulled
  delete c.settled
  delete c.notice
  // nothing here was taken from it. What the job says is its own, even where that is the same: it is not changed along with this, nor taken off with it
  delete c.apart
  if (c.gave) c.gave = c.gave.filter((x) => x.startsWith('obs:'))
  if (c.covers && !c.covers.every((x) => d.circuits.some((y) => y.id === x))) delete c.covers
  d.certificates.unshift(c)
  for (const o of raw.observations ?? []) {
    if (d.observations.some((x) => x.id === o.id)) continue
    const mine = structuredClone(o)
    // where it was on that job's drawing is nowhere on this one
    if (!d.buildings.some((b) => b.id === o.buildingId)) for (const k of ['buildingId', 'levelId', 'x', 'y'] as const) delete mine[k]
    if (!d.circuits.some((c) => c.id === o.circuitId)) delete mine.circuitId
    d.observations.push(mine)
    for (const x of raw.photos ?? []) if (x.on.id === o.id && !d.photos?.some((y) => y.id === x.id)) (d.photos ??= []).push(structuredClone(x))
  }
  for (const x of raw.photos ?? []) if (x.on.t === 'cert' && !d.photos?.some((y) => y.id === x.id)) (d.photos ??= []).push({ ...structuredClone(x), on: { t: 'cert', id } })
}

export interface Brought {
  /** What went in, and where, in the order they were in. */
  done: (Placed & { /** It was here as a PDF before, and this is what it was. */ was?: Certificate })[]
  /** Jobs made for them. */
  made: ID[]
  /** How many there was no room for, or whose job could not be opened. */
  missed: number
}

/** One certificate to be put on a job, or to be changed on it. */
export interface Add {
  cert: ID
  add: (d: Project) => void
  /** It is there already, and this is what it was. */
  was?: Certificate
}

/** Put them on their jobs, making the ones that are wanted. */
export async function bringIn(all: readonly Incoming[]): Promise<Brought> {
  const out: Brought = { done: [], made: [], missed: 0 }
  const { list, more } = all.some((x) => x.onto) ? await (await import('./further')).settled(all) : { list: all, more: [] }
  // a second copy of one that is here goes by a name of its own
  const here = list.some((x) => x.own) ? (await alreadyHere()).ids : new Map<ID, Placed>()
  const given = new Set<ID>()
  // by job, so that each is written once
  const by = new Map<string, Incoming[]>()
  for (const x of list) {
    const key = x.job || `new:${newJobKey(x.said)}`
    by.set(key, [...(by.get(key) ?? []), x])
  }
  for (const { job } of more) if (!by.has(job)) by.set(job, [])
  for (const [key, mine] of by) {
    const adds: Add[] = more.filter((x) => x.job === key)
    for (const x of mine) {
      try {
        if (x.own) {
          if (await putPictures(x.own.pictures)) throw new Error('no room')
          const own = x.own
          const id = here.has(own.certificate.id) || given.has(own.certificate.id) ? uid() : own.certificate.id
          given.add(id)
          adds.push({ cert: id, add: (d) => unpack(d, own, id) })
        } else if (turnsHere(x)) {
          const [was, photos] = [(await buildOf(key))?.certificates.find((c) => c.id === x.again!.cert), await keepCopied(x.copy!)]
          if (!was?.file || !photos) throw new Error('no room')
          const [pdf, settings] = [cameAs(was.file), useStore.getState().settings]
          if (x.joined) {
            Object.assign(pdf, { id: uid(), pages: x.pdf!.pages, size: x.pdf!.blob.size, mark: x.pdf!.mark })
            await putPdf(pdf.id, x.pdf!.blob)
          }
          adds.push({ cert: was.id, was: structuredClone(was), add: (d) => d.certificates.filter((c) => c.id === was.id).forEach((c) => (fillWith(c, x.copy!, x.said, pdf, photos, settings), (c.updated = new Date().toISOString()))) })
        } else if (x.pdf) {
          const pdfId = uid()
          await putPdf(pdfId, x.pdf.blob)
          const c = certFrom(x, pdfId)
          if (x.copy && !x.asPdf) {
            const { name, pages, size, mark } = c.file!
            const photos = await keepCopied(x.copy)
            if (!photos) throw new Error('no room')
            fillWith(c, x.copy, x.said, { id: pdfId, name, pages, size, ...(mark ? { mark } : {}) }, photos, useStore.getState().settings)
          }
          adds.push({ cert: c.id, add: (d) => void d.certificates.unshift(c) })
        }
      } catch (e) {
        console.error(e)
        out.missed++
      }
    }
    if (!adds.length) continue
    // the first of them ends up at the top
    const put = (d: Project) => [...adds].reverse().forEach((a) => a.add(d))
    let job = key.startsWith('new:') ? '' : key
    let name = ''
    let ok: boolean
    if (!job) {
      const p = jobFor(mine[0])
      put(p)
      ok = await addQuietly(p)
      if (ok) out.made.push(p.id)
      job = p.id
      name = p.name
    } else {
      const now = useStore.getState()
      name = now.index.find((m) => m.id === job)?.name ?? ''
      if ((now.own ?? now.project)?.id === job) {
        now.mutate(put)
        ok = useStore.getState().project !== now.project
      } else ok = await now.changeOther(job, put)
    }
    if (ok) out.done.push(...adds.map((a) => ({ job, name, cert: a.cert, ...(a.was ? { was: a.was } : {}) })))
    else out.missed += adds.length
  }
  // numbers given out on the way are not given out again here
  const top = Math.max(0, ...list.filter((x) => x.own && !x.own.certificate.file && !x.own.certificate.from).map((x) => parseNumber(x.own!.certificate.number)?.n ?? 0))
  if (top >= useStore.getState().settings.certSeq) useStore.getState().setSettings((s) => void (s.certSeq = Math.max(s.certSeq, top + 1)))
  return out
}

/** A job with nothing drawn, for who and where a certificate says. */
export function jobFor(x: Incoming): Project {
  const d = x.said
  const site = splitAddress(d.address)
  const p = newProject(jobName(d.client, site.address))
  p.only = 'certs'
  p.client.name = d.client.trim()
  if (x.copy && !x.asPdf) {
    p.client.phone = str(x.copy.data.clientPhone).trim()
    p.client.email = str(x.copy.data.clientEmail).trim()
  }
  p.siteAddress = site.address
  p.sitePostcode = site.postcode
  const j = x.own?.job
  if (j) {
    p.client = { ...p.client, ...j.client }
    if (j.name?.trim()) p.name = j.name
    p.occupier = j.occupier ?? ''
    p.premises = j.premises ?? p.premises
  }
  return p
}

/** Take back what was just brought in: the certificates come off, and jobs made for them go. */
export async function takeBack(got: Brought): Promise<void> {
  for (const id of got.made) await useStore.getState().binProject(id)
  const rest = got.done.filter((x) => !got.made.includes(x.job))
  for (const job of new Set(rest.map((x) => x.job))) {
    const mine = rest.filter((x) => x.job === job)
    const drop = (d: Project) =>
      mine.forEach((x) => {
        const i = x.was ? d.certificates.findIndex((c) => c.id === x.cert) : -1
        if (i >= 0) d.certificates[i] = structuredClone(x.was!)
        else if (!x.was) dropCert(d, x.cert)
      })
    const now = useStore.getState()
    if ((now.own ?? now.project)?.id === job) now.mutate(drop)
    else await now.changeOther(job, drop)
  }
}

export const kindSaid = (d: Pick<Details, 'formId' | 'kind'>): string => (isOther(d) ? d.kind.trim() || 'Certificate' : formShort(d.formId))
