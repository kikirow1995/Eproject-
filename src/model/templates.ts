// Certificate templates: how a firm likes a form filled in before it starts —
// its wording, its usual board and circuits, the outcomes that never change.
// They are kept in Settings, so they are in a backup, and can go to the others
// in the firm as a file.

import { FORM_NAME } from '../certs/names'
import type { CertTemplate, Settings } from './types'

export interface TemplateFile {
  app: 'eproject'
  kind: 'templates'
  version: 1
  templates: CertTemplate[]
}

export const isTemplateFile = (raw: unknown): raw is TemplateFile => !!raw && typeof raw === 'object' && (raw as TemplateFile).kind === 'templates' && Array.isArray((raw as TemplateFile).templates)

export const templateFile = (templates: readonly CertTemplate[]): TemplateFile => ({ app: 'eproject', kind: 'templates', version: 1, templates: [...templates] })

const whole = (t: unknown): t is CertTemplate => {
  const x = t as CertTemplate
  return !!x && typeof x === 'object' && typeof x.id === 'string' && !!x.id && typeof x.name === 'string' && x.formId in FORM_NAME && !!x.data && typeof x.data === 'object' && !Array.isArray(x.data)
}

/** Two sets of templates as one. Where both have the same one, the later of the two stands. */
export function joinTemplates(mine: readonly CertTemplate[] | undefined, theirs: unknown): { list: CertTemplate[]; added: number; updated: number } {
  const list = [...(mine ?? [])]
  let added = 0
  let updated = 0
  for (const t of Array.isArray(theirs) ? theirs : []) {
    if (!whole(t)) continue
    const i = list.findIndex((x) => x.id === t.id)
    if (i < 0) {
      list.push(t)
      added++
    } else if ((t.updated ?? '') > (list[i].updated ?? '')) {
      list[i] = t
      updated++
    }
  }
  return { list, added, updated }
}

/** Put the templates from a file with the ones here, and say what came of it. */
export function takeTemplates(s: Settings, theirs: unknown): string {
  const { list, added, updated } = joinTemplates(s.templates, theirs)
  if (!added && !updated) return 'You already have those certificate templates.'
  s.templates = list
  const n = added + updated
  return `${n} certificate template${n === 1 ? '' : 's'} ${added ? 'added' : 'brought up to date'}. ${n === 1 ? 'It is' : 'They are'} under Certs, Templates, and offered when you start a certificate.`
}
