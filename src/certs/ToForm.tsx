// From a thing on the job to the certificate, notice or record that goes with it: the one there is already, or a new one
// with what is known of it filled in. Kept apart from the forms, as it is shown on pages that do not load them.

import { FilePlus2, FileText } from 'lucide-react'
import type { ReactNode } from 'react'
import { toForm } from '../features/onCert'
import { readOnly, useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { aboutThis } from './equipment'
import { formShort, formTitle, nameAndNo } from './names'

/** `of`: what it is about, where the form is for one thing. `onGo`: what has to be done first; it stays here where that says no. */
export function ToForm({ formId, of, ghost, onGo, children }: { formId: string; of?: ID; ghost?: boolean; onGo?: () => unknown; children?: ReactNode }) {
  const p = useProject()
  const ro = useStore(readOnly)
  if (ro) return null
  const there = aboutThis(p, formId, of)
  const name = formShort(formId)
  const go = async () => {
    if ((await onGo?.()) !== false) toForm(formId, of)
  }
  return (
    <button type="button" className={`btn sm ${ghost ? 'ghost' : ''}`} style={{ alignSelf: 'flex-start' }} title={formTitle(formId)} onClick={() => void go()}>
      {there ? <FileText size={14} /> : <FilePlus2 size={14} />} {there ? nameAndNo(there) : (children ?? `${name}${name.endsWith('register') ? '' : ' certificate'}`)}
    </button>
  )
}
