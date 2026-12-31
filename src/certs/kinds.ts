// What kind of thing a file is: which drawer a certificate goes in, and whether a job is a build, certificates with
// nothing drawn, or only a quote. Everywhere that lists any of them asks here, so that one kind has one name, one
// picture and one colour in the whole app. No forms are loaded for it.

import type { CertFile, CertLine, ProjectMeta } from '../model/types'
import { FORM_NAME, formShort, isSheet, OTHER } from './names'

export type CertKind = 'eicr' | 'remedial' | 'eic' | 'minor' | 'fire' | 'emergency' | 'ev' | 'solar' | 'pat' | 'safety' | 'other'

/** The drawers, in the order they stand in: `name` on the front of one, `say` for what is in it. */
export const CERT_KINDS: { id: CertKind; name: string; say: string; forms: readonly string[] }[] = [
  { id: 'eicr', name: 'EICR', say: 'Condition reports', forms: ['eicr', 'visual'] },
  { id: 'remedial', name: 'Remedial work', say: 'What was put right after a report', forms: ['remedial'] },
  { id: 'eic', name: 'EIC', say: 'New installations and new circuits', forms: ['eic'] },
  { id: 'minor', name: 'Minor Works', say: 'Small additions and changes', forms: ['meiwc', 'meiwc-many'] },
  { id: 'fire', name: 'Fire alarms', say: 'Designed, installed, commissioned and serviced, and extinguishers', forms: ['fire-design', 'fire-install', 'fire-commission', 'fire-accept', 'fire-verify', 'fire-service', 'fire-modify', 'fire-devices', 'fire-domestic', 'fire-domestic-service', 'extinguishers'] },
  { id: 'emergency', name: 'Emergency lighting', say: 'Completed and tested', forms: ['el-completion', 'el-small', 'el-existing', 'el-periodic', 'el-monthly', 'el-devices'] },
  { id: 'ev', name: 'EV charge points', say: 'Car chargers', forms: ['ev'] },
  { id: 'solar', name: 'Solar PV', say: 'Solar panels, and telling the network operator', forms: ['pv', 'pv-array', 'pv-inspect', 'pv-check', 'pv-handover', 'sseg'] },
  { id: 'pat', name: 'PAT', say: 'Appliances tested', forms: ['pat'] },
  { id: 'safety', name: 'Safety and site', say: 'Danger notices, isolation, risk and job sheets', forms: ['danger', 'isolation', 'risk', 'handover'] },
  { id: 'other', name: 'Something else', say: 'Extra sheets, and what was brought in from outside', forms: [OTHER, ...Object.keys(FORM_NAME).filter(isSheet)] },
]
const OF_FORM = new Map(CERT_KINDS.flatMap((k) => k.forms.map((f) => [f, k.id] as const)))
const AT = new Map(CERT_KINDS.map((k, i) => [k.id, i]))

export const kindOfForm = (formId: string): CertKind => OF_FORM.get(formId) ?? 'other'
export const certKind = (id: CertKind) => CERT_KINDS[AT.get(id)!]
/** Where its drawer stands among the others. */
export const kindAt = (id: CertKind): number => AT.get(id)!

/** Whether the name of the drawer says all there is to say about what one in it is: a fire alarm certificate may be any of several. */
export const saysAll = (formId: string): boolean => {
  const { forms, name } = certKind(kindOfForm(formId))
  return formId !== OTHER && (forms.length === 1 || formShort(formId) === name)
}

/** What a certificate is called by its line in the list of jobs: its form, or what was said of one from outside. */
export const lineShort = (c: Pick<CertLine, 'formId' | 'file'>): string => (c.formId === OTHER && typeof c.file === 'string' ? c.file : formShort(c.formId))
/** The cuts of a form that say something of the place, which is worth a word in a list. */
const CUT: Record<string, string> = { 'eicr:rented': 'Private rented', 'eicr:full': 'Any installation' }
export const lineCut = (c: Pick<CertLine, 'formId' | 'variant'>): string => CUT[`${c.formId}:${c.variant}`] ?? ''
/** The same for one of those lines as the certificate's own code wants it. */
export const lineFile = (c: Pick<CertLine, 'file'>): CertFile | undefined => (c.file ? ({ kind: c.file === true ? undefined : c.file } as CertFile) : undefined)

/** What a certificate goes by in a list, with nothing said twice: what it is, and its number where that does not say it already. */
export function lineTitle(c: Pick<CertLine, 'formId' | 'file' | 'no'>): { what: string; no: string } {
  const [what, no] = [lineShort(c), c.no.trim()]
  return no.toLowerCase().includes(what.toLowerCase()) ? { what: no, no: '' } : { what, no }
}

/** The kinds of certificate on a job, each once, in the order of the drawers. */
export const kindsOn = (m: { certs?: readonly Pick<CertLine, 'formId' | 'old'>[] }): CertKind[] => [...new Set((m.certs ?? []).filter((c) => !c.old).map((c) => kindOfForm(c.formId)))].sort((a, b) => kindAt(a) - kindAt(b))

/** A build has something to draw; the others are certificates with nothing drawn, or a quote and no more than that. */
export type Side = 'build' | 'certs' | 'paper'
export const sideOf = (m: Pick<ProjectMeta, 'only'> & { counts?: Pick<ProjectMeta['counts'], 'certificates'> }): Side => (!m.only ? 'build' : m.only === 'certs' || m.counts?.certificates ? 'certs' : 'paper')
/** One of them by itself. */
export const ONE_OF: Record<Side, string> = { build: 'Build', certs: 'Certificates only', paper: 'Quote only' }
export const SIDE: Record<Side, string> = { build: 'Builds', certs: 'Certificates only', paper: 'From a quote, nothing drawn' }
