// Which item of the inspection one of the common observations is against. A file of its own because it asks for the forms themselves:
// covers.ts is behind every line of a list of jobs, and the forms are not to come in front of the first page with it.

import type { Certificate } from '../model/types'
import { formOf } from './forms'
import { certNo } from './numbering'
import { codedSchedule, itemLabel, str, type FormDef } from './schema'

/**
 * Which item one of the common observations is against, as it goes on this form. An extra sheet has no list of its own: there it is
 * the number that the item has on the report the sheet goes with, where that one is on the job, and otherwise nothing, as what an item
 * is kept under is not a number that anybody can look up.
 */
export function itemHere(form: FormDef, data: Record<string, unknown>, certs: readonly Certificate[] = [], item = ''): string {
  if (!item || codedSchedule(form)) return item
  const goes = certs.find((c) => certNo(c) === str(data.belongsTo).trim())
  const on = goes && formOf(goes)
  const list = (on && codedSchedule(on)?.items) ?? []
  return list.some((x) => x.no === item) ? itemLabel(item, list) : ''
}
