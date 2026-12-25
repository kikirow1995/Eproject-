// Jobs as the Certiphase part knows them, made from the ones here, and the other way about. (What they look
// like there is in src/certiphase/host.ts.)

import type { Drawn } from '../certiphase/host'
import { placeOf } from '../certiphase/model/jobs'
import type { Client, Job } from '../certiphase/model/types'
import { DEMO_ID } from '../model/demoid'
import { newProject } from '../model/ops'
import type { Project, ProjectMeta } from '../model/types'

/** The company's own jobs: not a copy that somebody has shared, nor another company's that is open for a look. */
export const drawnFrom = (index: ProjectMeta[]): Drawn[] =>
  index
    .filter((m) => !m.sharedBy && !m.from)
    .map((m) => ({ id: m.id, name: m.name, ref: m.ref, client: m.clientName, address: m.siteAddress, postcode: m.postcode ?? '', updated: Date.parse(m.updated ?? '') || 0, ...(m.id === DEMO_ID ? { sample: true } : {}) }))

/** One to draw up here, for a job that is there: its number, what it is called, who it is for and where. */
export function projectFor(job: Job, client?: Client): Project {
  const p = newProject(job.title.trim() || [client?.name, job.number].filter(Boolean).join(', ') || 'New job')
  const at = placeOf(job, client)
  p.ref = job.number
  p.siteAddress = [at.name, at.address].map((x) => x.trim()).filter(Boolean).join('\n')
  p.sitePostcode = at.postcode
  if (client) {
    p.client = { name: client.name, address: client.address, postcode: client.postcode, phone: client.phone || client.phone2, email: client.email }
    if (client.kind === 'business') p.premises = 'commercial'
  }
  return p
}
