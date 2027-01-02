// Jobs as the Certiphase part knows them, made from the ones here, and the other way about. (What they look
// like there is in src/certiphase/host.ts.)

import type { Drawn, JobSaid, OnIt, Paper } from '../certiphase/host'
import { isDone, placeOf, STATUS } from '../certiphase/model/jobs'
import type { Client, Job, Visit } from '../certiphase/model/types'
import { brief, dayOf, short, today } from '../certiphase/model/when'
import { isExample } from '../model/demoid'
import { newProject } from '../model/ops'
import { noParty } from '../model/party'
import type { JobStatus, PaperLine, Project, ProjectMeta } from '../model/types'
import { kindSaid } from './certiphasePlan'
import type { TheirJob } from './theirs'

const DONE: (JobStatus | undefined)[] = ['finished', 'invoiced', 'paid']
const pence = (pounds: number): number => Math.round(pounds * 100)
const day = (s: string | undefined): string | null => s?.slice(0, 10) || null

/** The last day that anything was done on one: in its log, on a certificate or in the diary. Failing all of those, when it was last changed. */
function lastDay(m: ProjectMeta): string {
  const now = today()
  const days = [m.logged, ...(m.certs ?? []).map((c) => c.issued), m.booked?.day].flatMap((x) => (x && x.slice(0, 10) <= now ? [x.slice(0, 10)] : []))
  return days.sort().at(-1) ?? (m.updated ? dayOf(m.updated) : now)
}

/** The quotes and the invoices on one, from the lines that are kept with it, the first made first. */
export const papersFrom = (lines: readonly PaperLine[]): Paper[] =>
  [...lines].sort((a, b) => a.date.localeCompare(b.date)).flatMap((x): Paper[] => {
    const net = pence(x.net ?? x.total)
    const quote: Paper = { id: x.id, kind: 'quote', number: x.no, title: x.title, step: x.step, on: day(x.answer ?? x.sent ?? x.date), net, vat: pence(x.total) - net }
    const i = x.invoice
    if (!i) return x.direct ? [] : [quote]
    const due = pence(i.net ?? x.net ?? x.total)
    const bill: Paper = { id: `${x.id}:invoice`, kind: 'invoice', number: i.no, title: x.title, step: i.step, on: day(i.date), net: due, vat: pence(i.total ?? x.total) - due, ...(day(i.due) ? { due: day(i.due)! } : {}), ...(i.paid ? { paid: pence(i.paid) } : {}), ...(x.of ? { of: x.of } : {}) }
    return x.direct ? [bill] : [quote, bill]
  })
/** Whether a line was made before the figures without VAT were kept with it. */
const isShort = (x: PaperLine): boolean => x.net === undefined || (x.invoice?.total !== undefined && x.invoice.net === undefined)
/**
 * The same, for the figures of them to be used there. Where the lines were made by an older version the figures without VAT are worked out
 * from the job itself, which is what `whole` gives. With no job to be had there are none: what is with VAT is never offered as a price without.
 */
export const papersOn = async (lines: readonly PaperLine[], whole: () => Promise<readonly PaperLine[] | undefined>): Promise<Paper[]> => papersFrom(lines.some(isShort) ? ((await whole()) ?? []) : lines)

/** The one that says how far it has got: the last invoice that has gone, or the quote that was accepted, or the last that was sent. */
function gotTo(lines: readonly PaperLine[]): OnIt['paper'] {
  const all = papersFrom(lines).filter((x) => x.step !== 'draft')
  const late = (a: Paper, b: Paper) => (a.on ?? '').localeCompare(b.on ?? '')
  const bills = all.filter((x) => x.kind === 'invoice').sort(late)
  const quotes = all.filter((x) => x.kind === 'quote').sort(late)
  const x = bills.filter((b) => b.step !== 'paid').at(-1) ?? bills.at(-1) ?? quotes.filter((q) => q.step === 'accepted').at(-1) ?? quotes.at(-1)
  return x && { kind: x.kind, number: x.number, step: x.step }
}
/** What there is on one, without opening it. `boss`: whether it may be told how its quotes and invoices stand. */
function onIt(m: ProjectMeta, boss: boolean): OnIt | undefined {
  const certs = (m.certs ?? []).filter((c) => !c.old)
  const issued = certs.filter((c) => c.status === 'issued').map((c) => ({ kind: kindSaid(c), on: day(c.issued) })).sort((a, b) => (b.on ?? '').localeCompare(a.on ?? ''))
  const paper = boss ? gotTo(m.papers ?? []) : undefined
  const has: OnIt = {
    ...(issued.length ? { certs: issued } : {}),
    ...(certs.length > issued.length ? { drafts: certs.length - issued.length } : {}),
    ...(paper ? { paper } : {}),
    ...(m.open ? { open: m.open } : {}),
    ...(m.look ? { look: m.look } : {}),
    ...(m.progress ? { progress: m.progress } : {}),
  }
  return Object.keys(has).length ? has : undefined
}

/** The company's own jobs: not a copy that somebody has shared, nor another company's that is open for a look. */
export const drawnFrom = (index: readonly ProjectMeta[], boss = false): Drawn[] =>
  index
    .filter((m) => !m.sharedBy && !m.from)
    .map((m) => {
      const has = onIt(m, boss)
      return { id: m.id, name: m.name, ref: m.ref, client: m.clientName, address: m.siteAddress, postcode: m.postcode ?? '', updated: Date.parse(m.updated ?? '') || 0, ...(DONE.includes(m.status) ? { done: lastDay(m) } : {}), ...(has ? { has } : {}), ...(isExample(m) ? { sample: true } : {}) }
    })

/** A job there and a visit to one, as far as is wanted to say how it stands. */
export type HeldJob = Pick<Job, 'id' | 'number' | 'title' | 'status' | 'eproject' | 'created_at' | 'finished_at'> & Partial<Pick<Job, 'explain'>>
export type HeldVisit = Pick<Visit, 'id' | 'job_id' | 'starts' | 'ends'>
/** The jobs there that are drawn up here, each with how it stands: "Scheduled Tue 5 Jan". Where one here is several there, the last that was made comes first. */
export function jobsThere(jobs: readonly HeldJob[], visits: readonly HeldVisit[], now = new Date().toISOString()): TheirJob[] {
  const next = new Map<string, string>()
  for (const v of visits) {
    const had = next.get(v.job_id ?? '')
    if (v.job_id && Date.parse(v.ends) > Date.parse(now) && !(had && Date.parse(had) <= Date.parse(v.starts))) next.set(v.job_id, v.starts)
  }
  return jobs
    .flatMap((j): (TheirJob & { made: string })[] => {
      if (!j.eproject) return []
      const at = next.get(j.id)
      const { name } = STATUS[j.status]
      const says = isDone(j) ? `${name}${j.status === 'finished' && j.finished_at ? ` ${brief(dayOf(j.finished_at))}` : ''}` : !at || j.status === 'cancelled' ? name : j.status === 'booked' ? `${name} ${short(dayOf(at))}` : `${name}, next visit ${short(dayOf(at))}`
      return [{ id: j.id, number: j.number, title: j.title, eproject: j.eproject, says, ...(j.explain ? { explain: j.explain } : {}), ...(j.status === 'cancelled' ? { cancelled: true as const } : {}), ...(isDone(j) ? { done: true as const } : {}), ...(j.status === 'closed' ? { away: true as const } : {}), made: j.created_at }]
    })
    .sort((a, b) => b.made.localeCompare(a.made))
    .map(({ made: _m, ...j }) => j)
}

/**
 * What one here says of itself, as the job there says it. The access notes and who to ask for on site are left there: what is
 * written about a job here goes with the copies of it that are handed to customers and to other firms.
 */
function saysOf({ job, client: c }: JobSaid): Pick<Project, 'name' | 'ref' | 'siteAddress' | 'sitePostcode' | 'client' | 'notes'> {
  const at = placeOf(job, c)
  return {
    name: job.title.trim() || [job.kind, c?.name, job.number].filter(Boolean).join(', ') || 'New build',
    ref: job.number,
    siteAddress: [at.name, at.address].map((x) => x.trim()).filter(Boolean).join('\n'),
    sitePostcode: at.postcode,
    client: c ? { name: c.name, address: c.address, postcode: c.postcode, phone: c.phone || c.phone2, email: c.email } : noParty(),
    notes: (job.about ?? '').trim(),
  }
}
/** One to draw up here, for a job that is there: its number, what it is called, what is to be done, who it is for and where. */
export function projectFor(job: Job, client?: Client): Project {
  const { name, ...says } = saysOf({ job, client })
  const p = newProject(name)
  Object.assign(p, says)
  if (client?.kind === 'business') p.premises = 'commercial'
  return p
}
/** What is to be put right on one here now that the job there says something else. What has been written in its notes here since stays. */
export function putRight(p: Project, was: JobSaid, is: JobSaid): Partial<Project> {
  const [a, b] = [saysOf(was), saysOf(is)]
  const alike = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)
  const moved = a.siteAddress !== b.siteAddress || a.sitePostcode !== b.sitePostcode
  const to: Partial<Project> = {
    ...(a.name !== b.name ? { name: b.name } : {}),
    ...(a.ref !== b.ref ? { ref: b.ref } : {}),
    ...(moved ? { siteAddress: b.siteAddress, sitePostcode: b.sitePostcode } : {}),
    ...(is.client && !alike(a.client, b.client) ? { client: { ...p.client, ...b.client } } : {}),
    ...(a.notes !== b.notes && p.notes.trim() === a.notes ? { notes: b.notes } : {}),
  }
  return Object.fromEntries(Object.entries(to).filter(([k, v]) => !alike(v, p[k as keyof Project])))
}
