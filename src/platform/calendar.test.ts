import { describe, expect, it } from 'vitest'
import { calendarFile } from './calendar'

describe('a calendar file', () => {
  it('has one all-day event for each proper date, with a reminder that morning', () => {
    const t = calendarFile([
      { uid: 'a@eproject', date: '2027-12-31', title: 'Inspection due; Flat 2, Example Street', note: 'Line one\nLine two' },
      { uid: 'b@eproject', date: '', title: 'Nothing' },
      { uid: 'c@eproject', date: 'soon', title: 'Nothing' },
    ])
    expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(1)
    expect(t).toContain('DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101\r\n')
    expect(t).toContain('SUMMARY:Inspection due\\; Flat 2\\, Example Street\r\n')
    expect(t).toContain('DESCRIPTION:Line one\\nLine two\r\n')
    expect(t).toContain('TRIGGER:PT9H')
  })

  it('never writes a line over 75 bytes, and folds without breaking a character', () => {
    const title = 'Café — ' + 'Prüfung Ω '.repeat(30)
    const t = calendarFile([{ uid: 'a', date: '2027-01-01', title }])
    for (const l of t.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75)
    expect(t.replace(/\r\n /g, '')).toContain(title)
  })
})
