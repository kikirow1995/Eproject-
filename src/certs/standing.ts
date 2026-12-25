// Where a certificate stands, in a word. Kept apart from the register so that a list of them can be shown without
// loading the forms.

import type { Certificate, CertLine } from '../model/types'

type Standing = Pick<Certificate, 'status' | 'replacedBy'> & Pick<CertLine, 'old'> & { file?: unknown }
export const statusChip = (c: Standing) => (c.replacedBy || c.old ? '' : c.file ? 'blue' : c.status === 'issued' ? 'ok' : c.status === 'complete' ? 'blue' : '')
export const statusLabel = (c: Standing) => (c.replacedBy || c.old ? 'Superseded' : c.file ? 'Imported' : c.status === 'issued' ? 'Issued' : c.status === 'complete' ? 'Complete' : 'Draft')

const RESULT = { ok: 'SATISFACTORY', warn: 'SATISFACTORY', bad: 'UNSATISFACTORY' }
const PUT_RIGHT = { ok: 'Put right', warn: 'Part done', bad: '' }
/** What it came to, by its line in the list of jobs. */
export const resultWord = (c: Pick<CertLine, 'formId' | 'result'>): { label: string; cls: string } | undefined => (c.result ? { label: (c.formId === 'remedial' ? PUT_RIGHT : RESULT)[c.result], cls: c.result } : undefined)
