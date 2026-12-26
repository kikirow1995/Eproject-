// The PDF of a certificate for something that goes on out of sight: it says nothing on the screen if it cannot be made.

import { useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { getPdf } from '../platform/pictures'
import { safeName } from '../model/actions'
import { called, certShort, FORM_NAME } from './names'

export async function issuedPdf(c: Certificate, p: Project): Promise<{ blob: Blob; name: string }> {
  if (c.file) {
    const blob = await getPdf(c.file.id)
    if (!blob) throw new Error('That PDF is not on this device, and could not be fetched.')
    return { blob, name: `${safeName([called(c), called(c) === certShort(c) ? '' : certShort(c)].filter(Boolean).join('-'))}.pdf` }
  }
  if (!FORM_NAME[c.formId]) throw new Error('That is not a form that is known here.')
  const [{ FORM }, { pdfFile }] = await Promise.all([import('./forms'), import('./pdf')])
  return pdfFile(c, FORM[c.formId], p, useStore.getState().settings)
}
