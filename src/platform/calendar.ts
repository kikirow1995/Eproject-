// Dates to put in a phone's or a computer's own calendar, as a file any of them can open.

export interface CalendarEvent {
  /** The same each time for the same thing, so that adding it again moves it instead of doubling it up. */
  uid: string
  /** yyyy-mm-dd */
  date: string
  title: string
  note?: string
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** A line may be 75 bytes long at most; the rest goes on the next, which starts with a space. */
function fold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  let n = 0
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (n + b > 74) {
      out.push(cur)
      cur = ' '
      n = 1
    }
    cur += ch
    n += b
  }
  return [...out, cur].join('\r\n')
}

function dayAfter(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** A calendar file (.ics) of all-day events, each with a reminder at 9 in the morning. Events without a proper date are left out. */
export function calendarFile(events: CalendarEvent[]): string {
  const day = (d: string) => d.replace(/-/g, '')
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EProject//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const e of events) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || Number.isNaN(Date.parse(e.date))) continue
    lines.push('BEGIN:VEVENT', `UID:${esc(e.uid)}`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(dayAfter(e.date))}`, `SUMMARY:${esc(e.title)}`)
    if (e.note) lines.push(`DESCRIPTION:${esc(e.note)}`)
    lines.push('TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
