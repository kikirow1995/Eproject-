// The name each form goes by, kept apart from the forms themselves so that a
// list of certificates can be shown without loading every form.
// (A test checks these against the forms.)

import type { Certificate } from '../model/types'
import { certNo } from './numbering'

export const FORM_NAME: Record<string, { short: string; title: string }> = {
  eic: { short: 'EIC', title: 'Electrical Installation Certificate' },
  eicr: { short: 'EICR', title: 'Electrical Installation Condition Report' },
  meiwc: { short: 'Minor Works', title: 'Minor Electrical Installation Works Certificate' },
  remedial: { short: 'Remedial work', title: 'Confirmation of Remedial Work' },
  'fire-install': { short: 'Fire alarm installation', title: 'Fire Detection and Fire Alarm System — Installation Certificate' },
  'fire-commission': { short: 'Fire alarm commissioning', title: 'Fire Detection and Fire Alarm System — Commissioning Certificate' },
  'fire-service': { short: 'Fire alarm service', title: 'Fire Detection and Fire Alarm System — Inspection and Servicing Certificate' },
  'fire-domestic': { short: 'Domestic smoke alarms', title: 'Domestic Fire Detection and Alarm System — Installation and Commissioning Certificate' },
  'el-completion': { short: 'Emergency lighting completion', title: 'Emergency Lighting — Completion Certificate' },
  'el-periodic': { short: 'Emergency lighting test', title: 'Emergency Lighting — Periodic Inspection and Test Certificate' },
  ev: { short: 'EV charge point', title: 'Electric Vehicle Charging Equipment — Installation Checklist and Record' },
  pv: { short: 'Solar PV', title: 'Solar PV System — Verification Certificate and Array Test Report' },
  danger: { short: 'Danger notice', title: 'Electrical Danger Notification' },
  isolation: { short: 'Safe isolation', title: 'Safe Isolation Record' },
  risk: { short: 'Risk assessment', title: 'Point-of-Work Risk Assessment' },
  handover: { short: 'Job sheet', title: 'Job Completion and Handover Record' },
  pat: { short: 'PAT register', title: 'In-Service Inspection and Testing of Electrical Equipment — Register' },
}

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
