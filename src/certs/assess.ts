// What a condition report comes to, going by the codes on it. Kept apart from the forms, so that those of today and the ones
// they were before are judged alike.

import { codesOn } from './front'
import { codedOn, observations, str, type Assessment } from './schema'

/**
 * The verdict the recorded codes point to. Every observation counts once; a coded item on the inspection schedule counts too,
 * the items added on the certificate included, unless an observation already stands for it.
 */
export function assessEicr(data: Record<string, unknown>): Assessment {
  const { C1: c1, C2: c2, C3: c3, FI: fi } = codesOn(data)
  const list = `chk:${codedOn(data)}:`
  const seen = observations(data).length || Object.keys(data).some((k) => k.startsWith(list) && str(data[k]))
  const tally = [c1 && `${c1} × C1`, c2 && `${c2} × C2`, fi && `${fi} × FI`, c3 && `${c3} × C3`].filter(Boolean).join(', ')
  if (c1 + c2 > 0) return { level: 'bad', label: 'UNSATISFACTORY', text: `${tally}. C1 or C2 observations mean the installation is unsatisfactory for continued use until they are remedied.` }
  if (fi > 0) return { level: 'warn', label: 'Check: FI recorded', text: `${tally}. Under A4:2026 the model report records C3 and FI in the advisory part of the observations. Decide whether what could not be established affects your overall assessment, and say so in the summary.` }
  // nothing coded means nothing until something has been looked at
  if (!seen) return { level: 'none', label: 'Not inspected yet', text: 'Nothing has been recorded on the schedule of inspections yet, so there is no result to give.' }
  return { level: 'ok', label: 'SATISFACTORY', text: tally ? `${tally}. Improvement is recommended but nothing recorded prevents continued use.` : 'No coded observations recorded.' }
}
