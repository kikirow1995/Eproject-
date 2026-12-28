// Keeps the customers and the certificates here and in the Certiphase part the same. It is run on the creator's own
// devices, whichever side is on the screen, each time everything has been gone through with the account
// (src/account/sync.ts). What there is to do is worked out in certiphasePlan.ts.
//
// A certificate goes there as the PDF of it, and comes here as one brought in from outside. They are done a few at a time,
// so that a phone is never held up by them. Anything half done is done again the next time: whatever is made goes by a
// name that is worked out from what it is of, so nothing is ever in twice.

import { isAnother } from '../certs/easycert'
import { issuedPdf } from '../certs/issuedPdf'
import type { Linked } from '../certiphase/host'
import type { Held, NotTurned } from '../certiphase/host'
import { idFor } from '../certiphase/model/ids'
import { placeOf } from '../certiphase/model/jobs'
import { ownName } from '../certiphase/model/own'
import { splitAddress } from '../model/address'
import { newProject } from '../model/ops'
import { nameKey } from '../model/party'
import { addQuietly, barely, isAside, migrate, putIn, useStore } from '../model/store'
import type { Certificate, ID, Project, ProjectMeta } from '../model/types'
import { idleFor } from '../platform/beside'
import { storage } from '../platform/storage'
import { db } from './api'
import { fine, jobAt, mine, putBack, putThere, table, takeFrom } from './certiphaseDb'
import { anyCopy, follow, isOneOfThose, leave, original, ownDue, own, putOwn, UNREAD, WHY } from './certiphaseOwn'
import { type CertPlan, type CertRow, type ClientPlan, certLink, everybody, factsOf, type FileRow, formFor, type JobRow, KIND, type LinkRow, movedOn, ownAt, planCerts, pdfOf, planClients, type Row } from './certiphasePlan'
import { redraws } from './certiphaseRedraw'
import { noSignal } from './decide'
import { useAccount } from './state'
import { everything, syncNow } from './sync'
import { putAt, setTheirs, useTheirs } from './theirs'

/** Certificates done in one go, before the app is left to get on with something else. */
const FEW = 4
const OFTEN = 5 * 60_000
/** With no such thing in the account yet, it is a while before it is worth asking again. */
const SELDOM = 15 * 60_000

type FullJob = JobRow & { number: string; title: string; site: string; address: string; postcode: string }
interface There {
  clients: (Row & { archived: boolean })[]
  links: LinkRow[]
  jobs: FullJob[]
  certs: CertRow[]
}
class NotThere extends Error {}

const now = useStore.getState
/** Whether it is any of this device's business just now. */
function ours(): { id: ID; firm: ID } | undefined {
  const { me, offline, phase } = useAccount.getState()
  return me?.role === 'creator' && !me.madeUp && me.may && me.firm && !offline && phase === 'in' && now().ready && !isAside() ? { id: me.id, firm: me.firm.id } : undefined
}

async function lookThere(): Promise<There> {
  let links: LinkRow[]
  try {
    links = await table<LinkRow>('cp_links', 'id,kind,eproject,client_id,cert_id,said')
  } catch (e) {
    if (/cp_links|schema cache|does not exist/i.test(String(e))) throw new NotThere()
    throw e
  }
  const [clients, jobs, certs] = await Promise.all([
    table<There['clients'][number]>('cp_clients', 'id,name,kind,phone,phone2,email,address,postcode,archived,created_at'),
    table<FullJob>('cp_jobs', 'id,number,title,status,client_id,eproject,site,address,postcode,created_at'),
    table<CertRow>('cp_certs', 'id,job_id,client_id,kind,number,outcome,issued_on,next_on,file_id,eproject,superseded'),
  ])
  return { links, clients, jobs, certs }
}

/** The customers with an account who are this company's own: one of its jobs has been shared with them, or the creator has asked them in or looks after their tests. The rest are other companies’. */
let asked: { at: number; got: { name: string; email: string; phone: string }[] } | undefined
async function accounts(me: { id: ID; firm: ID }): Promise<{ name: string; email: string; phone: string }[]> {
  if (asked && Date.now() - asked.at < 10 * 60_000) return asked.got
  type Of = { customer_email: string }
  const [copies, packs, invites] = await Promise.all([
    everything<Of & { to_name: string }>((a, b) => db.from('copies').select('customer_email,to_name').eq('firm_id', me.firm).order('id').range(a, b)),
    everything<Of>((a, b) => db.from('packages').select('customer_email').order('id').range(a, b)),
    everything<{ email: string }>((a, b) => db.from('invites').select('email').eq('role', 'customer').eq('invited_by', me.id).order('id').range(a, b)),
  ])
  const names = new Map(copies.map((c) => [c.customer_email, c.to_name]))
  const emails = [...new Set([...names.keys(), ...packs.map((p) => p.customer_email), ...invites.map((i) => i.email)])]
  const people = new Map<string, { name: string; phone: string }>()
  for (let i = 0; i < emails.length; i += 100)
    for (const p of fine(await db.from('profiles').select('email,name,phone').eq('role', 'customer').in('email', emails.slice(i, i + 100))) as { email: string; name: string; phone: string }[]) people.set(p.email, p)
  const got = emails.map((email) => ({ email, name: people.get(email)?.name || names.get(email) || '', phone: people.get(email)?.phone ?? '' }))
  asked = { at: Date.now(), got }
  return got
}

/** Put some lines in, all at once if they will go: if one of them is not taken, the rest still are. The ids of the ones that were not. */
async function putAll<T extends { id: ID }>(name: string, rows: T[], how: { onConflict?: string; ignoreDuplicates?: boolean } = {}): Promise<Set<ID>> {
  const out = new Set<ID>()
  for (let i = 0; i < rows.length; i += 200) {
    const some = rows.slice(i, i + 200)
    const { error } = await db.from(name).upsert(some, how)
    if (!error) continue
    if (noSignal(new Error(error.message))) throw new Error(error.message)
    for (const r of some) {
      const one = await db.from(name).upsert(r, how)
      if (!one.error) continue
      if (noSignal(new Error(one.error.message))) throw new Error(one.error.message)
      console.warn(`${name} would not take one:`, one.error.message)
      out.add(r.id)
    }
  }
  return out
}
const putLinks = (rows: LinkRow[]) => putAll('cp_links', rows, { onConflict: 'kind,eproject' })

/** Do what there is to do for the customers. Whether anything was changed there. */
async function doClients(plan: ClientPlan): Promise<boolean> {
  const refused = await putAll('cp_clients', plan.add, { ignoreDuplicates: true })
  const left = new Set<ID>()
  for (const x of plan.fix) {
    const { error } = await db.from('cp_clients').update(x.to).eq('id', x.id)
    if (!error) continue
    if (noSignal(new Error(error.message))) throw new Error(error.message)
    console.warn('A customer could not be put right there:', error.message)
    left.add(x.id)
  }
  for (const x of plan.put) await putIn(x.job, (p) => void Object.assign(p.client, x.to), barely)
  await putLinks(plan.links.filter((l) => !refused.has(l.client_id!) && !left.has(l.client_id!)))
  if (plan.drop.length) fine(await db.from('cp_links').delete().in('id', plan.drop))
  for (const [key, id] of plan.who) if (refused.has(id)) plan.who.delete(key)
  return plan.add.length + plan.fix.length > 0
}

/** Who at the company did it, going by the name it was signed in. */
let staff: { id: ID; name: string }[] | undefined
async function byWhom(c: Certificate): Promise<ID | null> {
  const name = nameKey(c.snapshot?.engineer?.name ?? '')
  if (!name) return null
  staff ??= await table<{ id: ID; name: string }>('cp_staff', 'id,name')
  return staff.find((s) => nameKey(s.name) === name)?.id ?? null
}

/** One from here, put there with its PDF. */
async function send(x: CertPlan['send'][number]): Promise<void> {
  const p = await jobAt(x.project)
  const c = p?.certificates.find((y) => y.id === x.cert)
  // gone since: there is nothing to send
  if (!p || !c) return
  const pdf = await issuedPdf(c, p)
  const [file, id, by_id] = [pdfOf(c.id, c.formId), idFor('cert', c.id), await byWhom(c)]
  // one that was copied from another app has the PDF it came from beside it
  const path = c.from ? ownAt(file, c.updated, p.updated) : `boss/certs/${file}.pdf`
  const thumb = await original(c, file)
  await putThere(path, pdf.blob)
  fine(await db.from('cp_files').upsert({ id: file, job_id: x.job_id, staff_id: null, kind: 'certificate', path, thumb, name: pdf.name.slice(0, 200), type: 'application/pdf', size: pdf.blob.size, hidden: !x.job_id, by_id }))
  fine(await db.from('cp_certs').upsert({ id, job_id: x.job_id, client_id: x.client_id, ...x.facts, file_id: file, eproject: c.id, by_id }))
  await putLinks([certLink(c.id, id, x.project, x.facts, x.facts)])
}

type Bring = Omit<CertPlan['bring'][number], 'job' | 'client'> & {
  client?: Row
  job?: FullJob
  /** It was here before, as this. */
  was?: ID
  /** Somebody has chosen it to be made one of the company's own, and it is not to be brought in as anything less. What to say where nothing can be made of it. */
  must?: string
  /** The PDF of it, where that has been found already. */
  pdf?: Blob
  /** Somebody has chosen that PDF by hand, and it may be the wrong one. */
  chosen?: boolean
}
/** One from there, put on a job here as a certificate brought in from outside: one of the company's own, where it was made in an app whose certificates can be. */
async function bring(x: Bring): Promise<ID> {
  const file = fine(await db.from('cp_files').select('path,name,type').eq('id', x.row.file_id!).maybeSingle()) as { path: string; name: string; type: string } | null
  if (!file || !/^image\/|^application\/pdf$/.test(file.type)) throw new Error('That is not a PDF or a photo.')
  const blob = x.pdf ?? (await takeFrom(file.path))
  const [{ fileOf, jobAt: atPlace, readIn }, { putPdf }, { jobName }] = await Promise.all([import('../certs/bring'), import('../platform/pictures'), import('../certs/jobs')])
  const ending = file.type === 'application/pdf' ? 'pdf' : 'jpg'
  const got = await readIn([new File([blob], file.name || `certificate.${ending}`, { type: file.type })])
  if (!got.pdf) throw new Error(got.wrong ?? 'That could not be opened.')
  const { row } = x
  if (x.must && !got.copy) throw new Stays(got.pdf.shut ? WHY.broken : x.must)
  if (x.chosen && isAnother(row.number, got.copy!.number)) throw new Stays(WHY.another)
  // what it was filed as goes by what whoever put it there has said, unless it has been chosen for what it is
  const kind = x.must ? KIND[got.copy!.formId] : row.kind
  // a job with nobody down for it: the certificate says who it was for
  const client: Pick<Row, 'name' | 'phone' | 'phone2' | 'email' | 'address' | 'postcode'> & { kind?: Row['kind'] } = x.client ?? { name: got.said.client.trim(), phone: '', phone2: '', email: '', ...splitAddress(got.said.address) }
  if (!client.name.trim()) throw new Stays('Its job has no client, and the certificate does not name one. Add the client to the job, then try again.')
  const place = x.job ? placeOf(x.job as never, client as never) : { name: '', address: client.address, postcode: client.postcode }
  const site = [place.name, place.address].map((s) => s.trim()).filter(Boolean).join('\n')
  const formId = formFor(kind)
  const said = { formId, kind, number: row.number, issued: row.issued_on ?? '', due: row.next_on ?? '', result: row.outcome === 'unsatisfactory' ? ('bad' as const) : row.outcome === 'satisfactory' ? ('ok' as const) : ('' as const), client: client.name.trim(), address: [site, place.postcode].filter(Boolean).join('\n'), by: '' }
  // what was taken off here is never put back under the same name: it would be taken off again
  const anew = x.was ? [x.was] : []
  const [id, pdf] = [idFor('from', row.id, ...anew), idFor('pdf from', row.id, ...anew)]
  await putPdf(pdf, got.pdf.blob)
  const at = new Date().toISOString()
  const cert: Certificate = {
    id,
    formId,
    number: row.number.trim(),
    status: 'issued',
    created: at,
    updated: at,
    ...(row.issued_on ? { issued: row.issued_on } : {}),
    data: { clientName: said.client, siteAddress: said.address },
    file: fileOf(said, pdf, got.name, got.pdf),
  }
  const copy = got.copy && KIND[got.copy.formId] === kind ? got.copy : undefined
  if (copy) {
    const { cameAs, fillWith, keepCopied } = await import('../certs/convert')
    const photos = await keepCopied(copy)
    // it says what it said. What was typed there is only gone by for what it goes by in the lists
    const read = got.said
    if (photos) fillWith(cert, copy, { ...read, number: said.number.trim() || read.number, issued: said.issued || read.issued, client: read.client || said.client, address: read.address || said.address }, cameAs(cert.file!), photos, now().settings)
  }
  if (x.must && cert.file) throw new Stays(WHY.room)
  const key = nameKey(client.name)
  const theirs = mine().filter((m) => nameKey(m.clientName) === key)
  // the job it is on there if that is drawn up here, or one for the same customer at the same place, or the one that was made for their last certificate
  const to = x.project ?? atPlace(said.address, theirs) ?? theirs.find((m) => m.only === 'certs' && !m.siteAddress.trim() === !site)?.id
  let project = to
  if (to) {
    if (!(await putIn(to, (d) => void (d.certificates.some((c) => c.id === id) || d.certificates.unshift(cert)), barely))) throw new Error('That job could not be opened.')
  } else {
    const p = newProject(jobName(client.name, place.address))
    p.id = project = idFor('job for', row.id, ...anew)
    p.only = 'certs'
    p.client = { name: client.name.trim(), phone: client.phone || client.phone2, email: client.email, address: client.address, postcode: client.postcode }
    p.siteAddress = site
    p.sitePostcode = place.postcode
    if (client.kind === 'business') p.premises = 'commercial'
    p.certificates = [cert]
    if (!(await addQuietly(p))) throw new Error('A job could not be added in EProject because your membership is not active.')
  }
  // its line here says it in the same way as it will the next time
  const line = now().index.find((m) => m.id === project)?.certs?.find((c) => c.id === id)
  const said_ = line && factsOf(line)
  // what nobody filled in there is on it
  const more = { ...(cert.from && said_ ? Object.fromEntries((['number', 'outcome', 'issued_on', 'next_on'] as const).filter((k) => !row[k] && said_[k]).map((k) => [k, said_[k]])) : {}), ...(kind === row.kind ? {} : { kind }) }
  const facts = { kind, number: row.number, outcome: row.outcome, issued_on: row.issued_on, next_on: row.next_on, superseded: false, ...more }
  fine(await db.from('cp_certs').update({ eproject: id, ...more }).eq('id', row.id))
  await putLinks([certLink(id, row.id, project!, said_ ?? facts, facts)])
  if (cert.from) await putOwn({ file: { ...file, id: row.file_id! }, project: project!, cert: id, had: 'original' })
  return id
}
/** One that is not to be brought in as anything less than was asked for, and why. */
class Stays extends Error {}
const OFFLINE = 'There is no connection. Try again when you are back online.'

/** One that was taken off here and has been put in again: the one there is this one now, and has the PDF of this one. */
async function rejoin({ project, cert, facts, row, was }: CertPlan['anew'][number]): Promise<void> {
  const c = (await jobAt(project))?.certificates.find((y) => y.id === cert)
  const file = fine(await db.from('cp_files').select('id,path,name,type,thumb').eq('id', row.file_id!).maybeSingle()) as FileRow | null
  if (!c || !file) return
  const from = c.file ?? c.from?.pdf
  const pdf = from && (await (await import('../platform/pictures')).getPdf(from.id).catch(() => undefined))
  if (!pdf && c.file) throw new Error('Its PDF is not on this device.')
  let is = file
  if (from && pdf) {
    const to = { path: `boss/certs/${idFor('pdf', file.id, 'as', cert)}.pdf`, thumb: null, type: 'application/pdf', name: from.name.slice(0, 200) }
    await putThere(to.path, pdf)
    fine(await db.from('cp_files').update({ ...to, size: pdf.size }).eq('id', file.id))
    is = { ...file, ...to }
  }
  fine(await db.from('cp_certs').update({ eproject: cert, ...facts }).eq('id', row.id))
  await putLinks([certLink(cert, row.id, project, facts, facts), ...was.map(movedOn)])
  if (c.from && is.type === 'application/pdf') await putOwn({ file: is, project, cert, had: ownName(is.path) ? 'own' : 'original' })
}

/** What was put right there about one that is a file, put right here. */
async function correct(x: CertPlan['put'][number]): Promise<void> {
  const { detailsOf, setDetails } = await import('../certs/bring')
  await putIn(
    x.project,
    (d) => {
      const c = d.certificates.find((y) => y.id === x.cert)
      if (!c?.file) return
      const { kind, number, issued_on, next_on, outcome } = x.row
      setDetails(c, { ...detailsOf(c), formId: formFor(kind), kind, number, issued: issued_on ?? '', due: next_on ?? '', result: outcome === 'unsatisfactory' ? 'bad' : outcome === 'satisfactory' ? 'ok' : '' })
      c.updated = new Date().toISOString()
    },
    barely,
  )
}

/** Ones that could not be done, not tried again until the app is next opened. */
const failed = new Set<ID>()

/** Until the page has been left alone for a moment: a certificate has the phone to itself while it is drawn, and nobody is to be kept waiting for one. */
async function quiet(): Promise<void> {
  for (let i = 0; i < 40 && idleFor() < 1500; i++) await new Promise((r) => setTimeout(r, 400))
}

interface Todo {
  id: ID
  run: () => Promise<unknown>
  /** It was there before. */
  there?: true
}
/** Do the first few of them. `after`: told of each, and which it was where it went well. */
async function aFew(todo: readonly Todo[], after: (did?: Todo) => void): Promise<{ changed: boolean; left: number }> {
  let [tried, changed] = [0, false]
  for (const x of todo.slice(0, FEW)) {
    await quiet()
    // a demo has begun, or somebody has signed out
    if (!ours()) break
    tried++
    let did: Todo | undefined
    try {
      await x.run()
      did = x
      changed = true
    } catch (e) {
      if (noSignal(e)) throw e
      console.warn('A certificate could not be copied:', e)
      failed.add(x.id)
    }
    after(did)
  }
  return { changed, left: todo.length - tried }
}
/** PDFs there that are not as their certificates are here, and ones there and here that are laid out the old way. */
async function toRedraw(certs: readonly CertRow[], links: readonly LinkRow[]): Promise<Todo[]> {
  const files = (await table<FileRow>('cp_files', 'id,path,name,type,thumb')).filter((f) => f.type === 'application/pdf')
  return [...(await ownDue(mine(), files, certs, links)), ...(await redraws(mine(), files, certs))].map((x) => ({ id: x.id, there: true as const, run: async () => void ((await x.run()) || failed.add(x.id)) }))
}

async function round(me: { id: ID; firm: ID }): Promise<{ changed: boolean; left: number }> {
  const there = await lookThere()
  const people = await accounts(me).catch((e) => {
    if (noSignal(e)) throw e
    return []
  })
  const plan = planClients(everybody(mine(), people), there.clients, there.links)
  let changed = await doClients(plan)
  const rows = new Map(there.clients.map((c) => [c.id, c]))
  for (const c of plan.add) if ([...plan.who.values()].includes(c.id)) rows.set(c.id, { ...c, archived: false })
  for (const x of plan.fix) rows.set(x.id, { ...rows.get(x.id)!, ...x.to })
  setTheirs([...rows.values()])

  const certs = planCerts(mine(), plan.who, { clients: [...rows.values()], jobs: there.jobs, certs: there.certs, links: there.links })
  for (const x of certs.put) await correct(x)
  for (const x of certs.fix) fine(await db.from('cp_certs').update(x.to).eq('id', x.id))
  await putLinks([...certs.pair, ...certs.links])
  changed ||= certs.fix.length > 0

  const jobs = new Map(there.jobs.map((j) => [j.id, j]))
  const todo: Todo[] = [
    ...certs.send.map((x) => ({ id: x.cert, run: () => send(x) })),
    ...certs.anew.map((x) => ({ id: x.cert, there: true as const, run: () => rejoin(x) })),
    ...certs.bring.map((x) => ({ id: x.row.id, run: () => bring({ ...x, job: x.job && jobs.get(x.job.id) }) })),
    ...(await toRedraw(there.certs, [...there.links, ...certs.pair])),
  ].filter((x) => !failed.has(x.id))
  let done = 0
  const tell = () => putAt({ clients: [...rows.values()].filter((c) => !c.archived).length, certs: there.links.filter((l) => l.kind === 'cert' && l.cert_id).length + certs.pair.length + done, left: todo.filter((x) => !x.there).length - done, unnamed: certs.unnamed, bare: certs.bare, failed: failed.size, gone: there.links.filter((l) => !l.client_id && !l.cert_id && !('moved' in l.said)).length })
  tell()
  const got = await aFew(todo, (x) => {
    // one that was there already is no more of them
    if (x && !x.there) done++
    tell()
  })
  return { changed: changed || got.changed, left: got.left }
}

/** Told when something has been changed there, if that part of the app is open: it fetches it at once. */
let told: (() => void) | undefined
export const onChanged = (fn: typeof told): void => void (told = fn)

let running = false
let again = false
let looked = 0
let wait = 0
let seen = ''
let soon: ReturnType<typeof setTimeout> | undefined

/** What there is here that has anything to do with it. */
const looks = () => JSON.stringify(mine().map((m) => [m.id, m.clientName, m.client, m.certs?.filter((c) => c.status === 'issued').map((c) => [c.id, c.no, c.issued, c.due, c.result, c.old, c.file, c.client, c.from && c.updated])]))

/** The certificates that were copied from another app and are the company's own now. */
const turned = () => mine().flatMap((m) => (m.certs ?? []).filter((c) => c.from).map((c) => c.id)).sort().join()
let seenTurned = ''
/** Go through them if one has been made the company's own, or is only a PDF again. */
export const linkTurned = async (): Promise<void> => (turned() === seenTurned ? undefined : linkUp(true))

/** Go through them, if there is anything new here or it is some time since they were. `must`: whether or not. */
export async function linkUp(must = false): Promise<void> {
  const me = ours()
  if (!me) return
  if (running) {
    again ||= must
    return
  }
  const here = looks()
  if (!must && Date.now() < wait) return
  if (!must && here === seen && Date.now() - looked < OFTEN) return
  running = true
  putAt({ busy: true })
  let left = 0
  try {
    const go = async () => {
      const got = await round(me)
      left = got.left
      seen = looks()
      seenTurned = turned()
      looked = Date.now()
      if (got.changed) told?.()
      putAt({ at: Date.now(), wrong: undefined })
    }
    // never in two windows at once
    const lock = typeof navigator === 'undefined' ? undefined : navigator.locks
    if (lock) await lock.request('certiphase-link', { ifAvailable: true }, (got) => (got ? go() : undefined))
    else await go()
  } catch (e) {
    if (e instanceof NotThere) {
      wait = Date.now() + SELDOM
      putAt({ wrong: 'An account update is required before customers and certificates can be linked.' })
    } else {
      console.warn('The two sides could not be gone through:', e)
      putAt({ wrong: noSignal(e) ? 'No connection. This will continue when you are back online.' : 'The last check could not be completed. It will be tried again.' })
    }
  } finally {
    running = false
    putAt({ busy: false })
    if (again || left > 0) linkSoon(again ? 500 : 2500)
    again = false
  }
}
let drawn = 0
/** Only the PDFs. They wait for nothing else: with one job or photo that will not go to the account, the rest of this is not gone through. */
export async function redrawUp(): Promise<void> {
  if (!ours() || running || Date.now() - drawn < OFTEN) return
  running = true
  let left = 0
  try {
    const [certs, links] = await Promise.all([table<CertRow>('cp_certs', 'id,file_id,eproject'), table<LinkRow>('cp_links', 'id,kind,eproject,cert_id').catch(() => [])])
    const todo = (await toRedraw(certs, links)).filter((x) => !failed.has(x.id))
    const got = await aFew(todo, () => {})
    left = got.left
    drawn = left ? 0 : Date.now()
    if (got.changed) told?.()
  } catch (e) {
    drawn = Date.now()
    console.warn('The certificates could not be drawn again just now:', e)
  } finally {
    running = false
    if (again) linkSoon(500)
    else if (left) setTimeout(() => void redrawUp(), 2500)
    again = false
  }
}
/** The same in a moment, once whatever is being done has been. */
export function linkSoon(ms = 3000): void {
  clearTimeout(soon)
  soon = setTimeout(() => void linkUp(true), ms)
}

/**
 * One there that is on no job here, chosen to be made the company's own: its certificate here has been taken off, or it was
 * never brought over. It is put on a job as one of theirs, and its PDF there with it. What was in the way, where there was
 * anything.
 */
export async function bringAgain(c: Held, pdf?: Blob): Promise<NotTurned | undefined> {
  // it may only be that this device has not heard of it yet
  await syncNow()
  for (let n = 0; running && n < 150; n++) await new Promise((r) => setTimeout(r, 200))
  if (useAccount.getState().offline) return { why: OFFLINE }
  if (!ours() || running) return { why: 'The two apps are being brought up to date. Try again in a minute.' }
  const blob = pdf ?? (await anyCopy(c))?.blob
  if (!blob) return { why: WHY.away, lost: true }
  const is = await isOneOfThose(blob).catch(() => false)
  running = true
  try {
    const there = await lookThere()
    const row = there.certs.find((r) => r.id === c.id)
    if (!row?.file_id) return { why: 'It is not filed here any more.' }
    const was = there.links.filter((l) => l.kind === 'cert' && l.cert_id === row.id)
    const here = (id: ID) => mine().find((m) => m.certs?.some((x) => x.id === id))
    // it was only this device that had not heard of it, or it has been brought over since
    const now = [row.eproject, ...was.map((l) => l.eproject)].find((id) => id && here(id))
    if (now) return await own.turn({ ...c, there: now }, pdf)
    const job = there.jobs.find((j) => j.id === row.job_id)
    const client = there.clients.find((x) => x.id === (row.client_id ?? job?.client_id))
    const project = job?.eproject && mine().some((m) => m.id === job.eproject) ? job.eproject : undefined
    const gone = row.eproject ?? was[0]?.eproject
    const id = await bring({ row, pdf: blob, chosen: !!pdf, must: is ? UNREAD : WHY.other, ...(client ? { client } : {}), ...(gone ? { was: gone } : {}), ...(job ? { job } : {}), ...(project ? { project } : {}) })
    await putLinks(was.filter((l) => l.eproject !== id).map(movedOn))
    if (!ownName(c.path)) await putBack(c.path, blob)
    const not = await follow(id, c)
    return not ? { why: not } : undefined
  } catch (e) {
    if (e instanceof Stays) {
      if (!pdf && (e.message === UNREAD || e.message === WHY.other)) await leave(c.id)
      return { why: e.message, ...(pdf && e.message !== WHY.room ? { lost: true as const } : {}) }
    }
    console.warn('That one could not be put on a job again:', e)
    return { why: noSignal(e) ? OFFLINE : `It could not be converted just now. ${e instanceof Error ? e.message : ''}`.trim() }
  } finally {
    running = false
    linkSoon(1000)
  }
}

/** For the page there that shows how it is getting on. */
export const link = {
  now: (): Linked => useTheirs.getState().at,
  watch: (fn: () => void) => useTheirs.subscribe(fn),
  go: () => {
    wait = 0
    failed.clear()
    asked = undefined
    void linkUp(true)
  },
  async again() {
    fine(await db.from('cp_links').delete().is('client_id', null).is('cert_id', null))
    link.go()
  },
}
