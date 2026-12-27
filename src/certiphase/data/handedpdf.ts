// An equipment list as a PDF: what was handed over, what they put their name to, and their signature.

import { ITEM_STATE } from '../model/choices'
import type { Handover } from '../model/types'
import { dayOf, full, timeOf, today } from '../model/when'
import { paper } from './paper'
import { choicesNow, useCp } from './store'

export async function equipmentPdf(h: Handover): Promise<{ blob: Blob; name: string }> {
  const { all } = useCp.getState()
  const who = all.staff[h.staff_id]
  const on = await paper(`Equipment list: ${who?.name ?? ''}`)
  await on.top('Equipment issued to', who?.name || 'Employee')
  on.facts([['Company', choicesNow().company.name], ['Job title', who?.title || 'Employee'], ['Items', String(h.items.filter((i) => !i.back_on).length)], ['Status', h.signed_at ? `Signed ${full(dayOf(h.signed_at))}` : 'Not yet signed']])
  on.table('Equipment', ['Item', 'Serial number', 'Quantity', 'Condition', 'Issued'], h.items.map((i) => [[i.name, i.note, i.back_on && `Returned ${full(i.back_on)}`].filter(Boolean).join('\n'), i.ident, i.qty, ITEM_STATE[i.state], i.given_on ? full(i.given_on) : '']), [], [70, 40, 20, 24, 24])
  on.room(60)
  if (h.words) {
    on.heading('Declaration')
    on.text(h.words)
  }
  if (h.signed_at) {
    on.y += 3
    const by = h.signed_by && h.signed_by !== h.staff_id ? all.staff[h.signed_by]?.name : ''
    await on.signed(all.files[h.sign_id ?? ''], `${h.signed_name}, ${full(dayOf(h.signed_at))}, ${timeOf(h.signed_at)}${by ? `. Signed in person with ${by}` : ''}`)
  } else on.text(`This list has not been signed. Printed ${full(today())}.`, { size: 9.5 })
  return { blob: on.finish(), name: `Equipment list ${who?.name ?? ''} ${h.signed_at ? dayOf(h.signed_at) : today()}.pdf`.replace(/[^\w .-]+/g, '-') }
}
