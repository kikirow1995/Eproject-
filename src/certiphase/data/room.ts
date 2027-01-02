// How much the account takes of what is typed. It would have none of a change with something longer in it, and with no signal that is only
// found out hours later, when the job or the note is taken back off the screen with everything else that was put in it. So the end is left
// off as it is saved, and they are told there and then.

import type { Table } from '../model/types'

/** The most letters in each, as the tables in the account have it: room.test.ts holds one against the other. */
export const ROOM: { [T in Table]?: Record<string, number> } = {
  staff: { name: 120, title: 120, phone: 60 },
  people: { address: 500, postcode: 20, kin_name: 120, kin_phone: 60, kin_is: 60 },
  clients: { name: 200, contact: 200, phone: 60, phone2: 60, email: 254, address: 500, postcode: 20, notes: 5000 },
  client_notes: { notes: 5000 },
  jobs: { number: 40, title: 200, kind: 60, site: 200, address: 500, postcode: 20, contact: 200, contact_phone: 60, access: 2000, about: 10000, explain: 80 },
  money: { invoice_number: 60, po_number: 60, notes: 5000, invoice_words: 2000 },
  payments: { note: 500 },
  charges: { number: 60, other_for: 200, words: 2000 },
  tasks: { text: 500 },
  scenes: { explain: 80, step: 80 },
  visits: { title: 200, notes: 5000 },
  times: { note: 2000, query: 1000 },
  notes: { text: 10000 },
  files: { name: 300, caption: 1000 },
  bills: { supplier: 200, number: 100, note: 2000 },
  materials: { name: 300, code: 100, unit: 20 },
  certs: { kind: 120, number: 100 },
  leave: { note: 2000, reply: 2000 },
  bonuses: { name: 120, paid_how: 200, unit: 60, note: 2000 },
  counts: { note: 500 },
  answers: { note: 2000 },
  ticks: { reply: 1000 },
  awards: { title: 200, note: 1000, paid_how: 200 },
  reviews: { text: 3000, who: 200, place: 60 },
  todos: { title: 200, about: 4000, paid_how: 200 },
  dones: { note: 2000 },
  passes: { reply: 1000 },
  posts: { title: 200, text: 10000 },
  quals: { name: 200, number: 100 },
  kit: { name: 200, ident: 100, note: 2000, fault: 1000 },
  handovers: { words: 4000, query: 1000, signed_name: 200 },
  costs: { note: 1000, reply: 1000 },
  quotes: { number: 40, title: 200, about: 10000, address: 500, postcode: 20, terms: 4000, job_no: 40 },
}
/** The pages of an invoice or a receipt after the first one. */
export const MORE_PAGES = 20

/** What can be pasted in with something else, and can be kept in no table: nothing at all between two letters, or one half of a picture among them. */
const NO_LETTER = /[\0\p{Cs}]/gu

/** What is being saved, as the account will take it. `cut`: the end of something had to be left off. */
export function fitted(t: Table, row: Record<string, unknown>): { row: Record<string, unknown>; cut: boolean } {
  let [out, cut] = [row, false]
  for (const [k, v] of Object.entries(row)) {
    if (typeof v !== 'string') continue
    let to = v.replace(NO_LETTER, '')
    const most = ROOM[t]?.[k] ?? Infinity
    // counted as the account counts them, in which a picture among the letters is one of them and not two
    if (to.length > most && [...to].length > most) {
      to = [...to].slice(0, most).join('').trimEnd()
      cut = true
    }
    if (to !== v) out = { ...out, [k]: to }
  }
  return { row: out, cut }
}
