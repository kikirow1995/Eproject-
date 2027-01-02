// The name each form goes by, kept apart from the forms themselves so that a
// list of certificates can be shown without loading every form.
// (A test checks these against the forms.)

import type { Certificate } from '../model/types'
import { certNo } from './numbering'

/** The layout that certificates go out on now. One that has gone out keeps the one it went out on: see `layoutOf` in forms.ts. */
export const LAID = 4

export const FORM_NAME: Record<string, { short: string; title: string }> = {
  eic: { short: 'EIC', title: 'Electrical Installation Certificate' },
  eicr: { short: 'EICR', title: 'Electrical Installation Condition Report' },
  meiwc: { short: 'Minor Works', title: 'Minor Electrical Installation Works Certificate' },
  'meiwc-many': { short: 'Minor Works, several', title: 'Minor Electrical Installation Works Certificate — Multiple Works' },
  visual: { short: 'Visual condition report', title: 'Domestic Visual Condition Report' },
  remedial: { short: 'Remedial work', title: 'Confirmation of Remedial Work' },
  'fire-design': { short: 'Fire alarm design', title: 'Fire Detection and Fire Alarm System — Design Certificate' },
  'fire-install': { short: 'Fire alarm installation', title: 'Fire Detection and Fire Alarm System — Installation Certificate' },
  'fire-commission': { short: 'Fire alarm commissioning', title: 'Fire Detection and Fire Alarm System — Commissioning Certificate' },
  'fire-accept': { short: 'Fire alarm acceptance', title: 'Fire Detection and Fire Alarm System — Acceptance Certificate' },
  'fire-verify': { short: 'Fire alarm verification', title: 'Fire Detection and Fire Alarm System — Verification Certificate' },
  'fire-modify': { short: 'Fire alarm extension or change', title: 'Fire Detection and Fire Alarm System — Extension or Modification Certificate' },
  'fire-devices': { short: 'Fire alarm device list', title: 'Fire Detection and Fire Alarm System — Device List' },
  'fire-service': { short: 'Fire alarm service', title: 'Fire Detection and Fire Alarm System — Inspection and Servicing Certificate' },
  'fire-domestic': { short: 'Domestic smoke alarms', title: 'Domestic Fire Detection and Alarm System — Design, Installation and Commissioning Certificate' },
  'fire-domestic-service': { short: 'Domestic smoke alarm service', title: 'Domestic Fire Detection and Alarm System — Inspection and Servicing Report' },
  extinguishers: { short: 'Fire extinguishers', title: 'Portable Fire Extinguishers — Service Report' },
  'el-completion': { short: 'Emergency lighting completion', title: 'Emergency Lighting — Completion Certificate' },
  'el-small': { short: 'Emergency lighting, small new', title: 'Emergency Lighting — Completion Certificate for Small New Installations' },
  'el-existing': { short: 'Emergency lighting, existing site', title: 'Emergency Lighting — Compliance Certificate for an Existing Site' },
  'el-monthly': { short: 'Emergency lighting monthly', title: 'Emergency Lighting — Monthly Service Report' },
  'el-devices': { short: 'Emergency lighting device list', title: 'Emergency Lighting — Device List' },
  'el-periodic': { short: 'Emergency lighting test', title: 'Emergency Lighting — Periodic Inspection and Test Certificate' },
  ev: { short: 'EV charge point', title: 'Electric Vehicle Charging Equipment — Installation Checklist and Record' },
  pv: { short: 'Solar PV', title: 'Solar PV System — Verification Certificate' },
  'pv-array': { short: 'Solar PV array test', title: 'Solar PV Array Test Report' },
  'pv-inspect': { short: 'Solar PV inspection', title: 'Solar PV System — Inspection Report' },
  'pv-check': { short: 'Solar PV check list', title: 'Solar PV Installation Check List' },
  'pv-handover': { short: 'Solar PV handover', title: 'Solar PV Client Handover Certificate' },
  sseg: { short: 'Generation notice (G98, G99)', title: 'Small-scale Embedded Generation — Installation and Commissioning Confirmation' },
  danger: { short: 'Danger notice', title: 'Electrical Danger Notification' },
  isolation: { short: 'Safe isolation', title: 'Safe Isolation Record' },
  risk: { short: 'Risk assessment', title: 'Point-of-Work Risk Assessment' },
  handover: { short: 'Job sheet', title: 'Job Completion and Handover Record' },
  pat: { short: 'PAT testing', title: 'PAT Testing Certificate — In-Service Inspection and Testing of Electrical Equipment' },
  'sheet-board': { short: 'Extra board', title: 'Continuation Sheet — Circuit Details and Test Results' },
  'sheet-deviations': { short: 'More deviations', title: 'Continuation Sheet — Deviations from the Standard' },
  'sheet-comments': { short: 'More comments', title: 'Continuation Sheet — General Comments' },
  'sheet-observations': { short: 'More observations', title: 'Continuation Sheet — Observations and Recommendations' },
}
/** What the next one after it is: an inspection, a service or a test. */
const NEXT: Record<string, 'inspection' | 'service' | 'test'> = {
  eic: 'inspection', eicr: 'inspection', visual: 'inspection', pv: 'inspection', 'pv-inspect': 'inspection',
  'fire-service': 'service', 'fire-domestic': 'test', 'fire-domestic-service': 'service', extinguishers: 'service',
  // there is a short test every month whatever the first three say, so the day on them is not that of the next test
  'el-completion': 'inspection', 'el-small': 'inspection', 'el-existing': 'inspection', 'el-periodic': 'inspection', 'el-monthly': 'test', pat: 'test',
}
/** Forms that keep the same date going: a report takes over from the certificate the work was done under, a service visit from the one before. */
const FAMILY: Record<string, string> = {
  eic: 'circuits', eicr: 'circuits', visual: 'circuits',
  'fire-install': 'fire', 'fire-commission': 'fire', 'fire-service': 'fire', 'fire-domestic': 'home', 'fire-domestic-service': 'home',
  'el-completion': 'emergency', 'el-small': 'emergency', 'el-existing': 'emergency', 'el-periodic': 'emergency', 'el-monthly': 'emergency',
  pv: 'solar', 'pv-inspect': 'solar',
}
/** `kind`: what one that was brought in is, where it is none of the forms here. */
export const familyOf = (formId: string, kind?: string): string => FAMILY[formId] ?? (formId === OTHER ? `other:${(kind ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')}` : formId)
export const nextKind = (formId: string): 'inspection' | 'service' | 'test' | undefined => NEXT[formId]
/** The same for a list, where one from outside is listed as well, and nobody knows what that is. */
export const nextWord = (formId: string): string => NEXT[formId] ?? 'test'

/** A sheet that is only a part of another certificate. */
export const isSheet = (formId: string): boolean => formId.startsWith('sheet-')

/** What a confirmation of remedial work says when nothing on the report is left to do. */
export const REMEDIAL_DONE = 'Everything coded C1, C2 or FI has been put right or settled'

/** What a certificate from outside goes by when it is none of these. */
export const OTHER = 'other'

export const formShort = (id: string): string => FORM_NAME[id]?.short ?? 'Certificate'
export const formTitle = (id: string): string => FORM_NAME[id]?.title ?? 'Certificate'

/** What kind of certificate this is: its form, or what was said of one from outside. */
export const certShort = (c: Pick<Certificate, 'formId' | 'file'>): string => (c.formId === OTHER && c.file?.kind) || formShort(c.formId)
/** What to call it in a sentence: its number, or what it is where it has none. */
export const called = (c: Certificate): string => certNo(c).trim() || certShort(c)
/** What it is and its number, with nothing said twice: "Minor Works MW-0004", but "EICR-0001" on its own. */
export const nameAndNo = (c: Pick<Certificate, 'formId' | 'file' | 'number' | 'rev'>): string => {
  const [what, no] = [certShort(c), certNo(c).trim()]
  return no.toLowerCase().includes(what.toLowerCase()) ? no : [what, no].filter(Boolean).join(' ')
}
export const certTitle = (c: Pick<Certificate, 'formId' | 'file'>): string => (c.formId === OTHER && c.file?.kind) || formTitle(c.formId)

/** A handover that went out before every job had a number: what it says there is a job reference, and goes on being one. */
export const saysReference = (c: Pick<Certificate, 'formId'> & Partial<Pick<Certificate, 'status' | 'snapshot'>>): boolean => c.formId === 'handover' && c.status === 'issued' && !c.snapshot?.job
