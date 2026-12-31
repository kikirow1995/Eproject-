// Where a certificate stands, in a word. Kept apart from the register so that a list of them can be shown without
// loading the forms.

import type { Certificate, CertLine } from '../model/types'

type Standing = Pick<Certificate, 'status' | 'replacedBy'> & Pick<CertLine, 'old'> & { file?: unknown }
export const statusChip = (c: Standing) => (c.replacedBy || c.old ? '' : c.file ? 'blue' : c.status === 'issued' ? 'ok' : c.status === 'complete' ? 'blue' : '')
export const statusLabel = (c: Standing) => (c.replacedBy || c.old ? 'Superseded' : c.file ? 'Imported' : c.status === 'issued' ? 'Issued' : c.status === 'complete' ? 'Complete' : 'Draft')

const RESULT = { ok: 'SATISFACTORY', warn: 'SATISFACTORY', bad: 'UNSATISFACTORY' }
/** Those that are not satisfactory or otherwise, but something else, as it stands on them. A line that has a word of its own says that. */
const WORDS: Record<string, typeof RESULT> = {
  remedial: { ok: 'Put right', warn: 'Part done', bad: 'Part done' },
  danger: { ok: 'DANGER', warn: 'DANGER', bad: 'DANGER' },
  pat: { ok: 'ALL PASSED', warn: 'ALL PASSED', bad: 'SOME FAILED' },
  'fire-service': { ok: 'FULLY OPERATIONAL', warn: 'FULLY OPERATIONAL', bad: 'NOT FULLY OPERATIONAL' },
}
/** What it came to, by its line in the list of jobs. */
export const resultWord = (c: Pick<CertLine, 'formId' | 'result' | 'says'>): { label: string; cls: string } | undefined => (c.result ? { label: c.says ?? (WORDS[c.formId] ?? RESULT)[c.result], cls: c.result } : undefined)
