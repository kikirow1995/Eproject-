// Whether there is anything to ask before a new certificate is begun. It stands apart from the rest of a certificate's life (life.ts), which
// every device waits for before its first page: this brings in all that is known of equipment, and nobody needs that until they are in a job.

import type { ID, Project } from '../model/types'
import { takesCircuits } from './covers'
import { equipmentFor } from './equipment'
import { earlierOn } from './life'

/** Whether there is anything to ask before a new one of this form is started: which circuits or which piece of equipment it is for, or what it starts from. `of`: what it is about is known already. */
export const asksFirst = (p: Project, formId: string, of?: ID): boolean => (takesCircuits(formId) && p.circuits.length > 0) || (!of && equipmentFor(p, formId).length > 1) || earlierOn(p, formId).length > 0
