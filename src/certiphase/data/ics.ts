// Somebody's calendar as a file that a phone, Outlook or Google will take in.

import { oneLine, placeOf } from '../model/jobs'
import type { All, Visit } from '../model/types'
import { addDays, dayOf } from '../model/when'

const clean = (s: string) => s.replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n')
const stamp = (m: string) => new Date(m).toISOString().replace(/[-:]|\.\d+/g, '')
/** Lines are not to be longer than 75 bytes, and carry on with a space. A letter is never cut in two. */
export const fold = (l: string): string => {
  const size = new TextEncoder()
  let out = ''
  let n = 0
  for (const c of l) {
    const b = size.encode(c).length
    if (n + b > 74) {
      out += '\r\n '
      n = 1
    }
    out += c
    n += b
  }
  return out
}

export function ics(all: All, visits: Visit[]): Blob {
  const rows = visits.flatMap((v) => {
    const j = v.job_id ? all.jobs[v.job_id] : undefined
    const c = j?.client_id ? all.clients[j.client_id] : undefined
    const p = j ? placeOf(j, c) : undefined
    const when = v.all_day ? [`DTSTART;VALUE=DATE:${dayOf(v.starts).replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(dayOf(v.ends), 1).replace(/-/g, '')}`] : [`DTSTART:${stamp(v.starts)}`, `DTEND:${stamp(v.ends)}`]
    return [
      'BEGIN:VEVENT', `UID:${v.id}@certiphase`, `DTSTAMP:${stamp(v.updated_at || v.created_at)}`, ...when,
      `SUMMARY:${clean(j ? `${j.number} ${j.title}` : v.title || 'Work')}`,
      ...(p && oneLine(p) ? [`LOCATION:${clean(oneLine(p))}`] : []),
      // how to get in is left out: a phone's own calendar may be copied to who knows where
      ...(j || v.notes ? [`DESCRIPTION:${clean([c?.name, p?.phone, j?.about, v.notes].filter(Boolean).join('\n'))}`] : []),
      'END:VEVENT',
    ]
  })
  return new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Certiphase Electrical//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Certiphase', ...rows, 'END:VCALENDAR', ''].map(fold).join('\r\n')], { type: 'text/calendar' })
}
