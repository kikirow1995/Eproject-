// A document of a build here (model/docs.ts), made into the PDF that would be sent now or opened where it is kept, whether or not its build is the
// one that is open. And a build as a file that it can be opened from again. Nothing is said on the screen where one cannot be made: whoever asked
// for it is told why, as it may be one of a good many that are being saved.

import { issuedPdf } from '../certs/issuedPdf'
import { type Doc, type Listed, theOne } from '../certiphase/model/doc'
import { safeName } from '../model/actions'
import { buildOf, packFile } from '../model/backup'
import { settingsOn } from '../model/company'
import { withJob } from '../model/job'
import { localToday } from '../model/progress'
import { migrate, useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { whoIsHere } from '../platform/me'
import { defaultPlanOpts, sheets } from '../print/sheets'
import { twice } from '../ui/lazy'
import { withEnd } from '../certiphase/data/named'
import { buildCalled, docCalled } from './called'
import { openAt } from './jobs'
import { readPaper } from './papers'

export interface Made {
  blob: Blob
  name: string
}
const NOT_HERE = 'The build that this is on has not reached this device yet. Connect to the internet, then try again.'

async function whole(id: ID): Promise<Project> {
  const [raw] = await Promise.all([buildOf(id), withJob()])
  if (!raw) throw new Error(NOT_HERE)
  const { own, project } = useStore.getState()
  return (own ?? project) === raw ? raw : migrate(raw)
}

export async function docPdf(d: Doc): Promise<Made> {
  const { settings } = useStore.getState()
  if (!d.build) throw new Error(NOT_HERE)
  if (d.kind === 'quote' || d.kind === 'invoice') {
    const got = await readPaper({ job: d.build, paper: d.id })
    if (!got) throw new Error(NOT_HERE)
    const m = await twice(() => import('../print/quotePdf'))
    return { blob: (await m.buildQuotePdf(got.p, got.q, settingsOn(got.p, settings), d.kind)).output('blob'), name: m.quoteFile(got.p, got.q, d.kind) }
  }
  const p = await whole(d.build)
  if (d.kind === 'certificate') {
    const c = p.certificates.find((x) => x.id === d.id)
    if (!c) throw new Error('This certificate has been deleted.')
    return issuedPdf(c, p)
  }
  if (d.kind === 'report') return { blob: (await (await twice(() => import('../certs/progressPdf'))).buildProgressPdf(p, settingsOn(p, settings))).output('blob'), name: `${safeName(p.name)}-progress-${localToday()}.pdf` }
  if (!sheets(p).length) throw new Error('There is nothing drawn on this build yet.')
  const by = whoIsHere(settings)?.name
  return { blob: (await (await twice(() => import('../print/planPdf'))).buildPlanPdf(p, settingsOn(p, settings), { ...defaultPlanOpts(), ...(by ? { by } : {}) })).output('blob'), name: `${safeName(p.name)}-drawings.pdf` }
}

/** The same for one from either half of the app: one that was made in Certiphase is made by what makes them there. */
export async function fileFor(d: Listed): Promise<Made> {
  const one = theOne(d)
  if (one.from !== 'eproject') return (await twice(() => import('../certiphase/data/documents'))).fileOf(one)
  const made = await docPdf(one)
  return { ...made, name: withEnd(docCalled(one), made.name) }
}

/** Go to where it is kept, with a way straight back to here. Whether it was there to go to. */
export const openDoc = (d: Doc): Promise<boolean> =>
  !d.build ? Promise.resolve(false)
  : openAt(d.build, d.kind === 'quote' || d.kind === 'invoice' ? { tab: 'more', moreView: 'prices', pricePage: d.kind, paperId: d.id } : d.kind === 'certificate' ? { tab: 'certs', certId: d.id } : d.kind === 'report' ? { tab: 'progress' } : { tab: 'more', moreView: 'drawings' })

/** The whole build with its pictures, to be kept. It is opened again under Settings, where things are put back. */
export async function buildFile(id: ID): Promise<Made> {
  const p = await buildOf(id)
  if (!p) throw new Error(NOT_HERE)
  return { blob: await packFile({ app: 'eproject', version: 1 }, [p], true), name: `${buildCalled(p)}.eproject.json` }
}
