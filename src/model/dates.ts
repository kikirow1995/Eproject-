// The dates on a job worth having in the engineer's own calendar: jobs to be
// done by a day, and equipment due its next service or test.

import type { CalendarEvent } from '../platform/calendar'
import { typeName } from './assets'
import { allNotes } from './notes'
import type { Project } from './types'

/** Notes still to deal with that have a date. */
export const noteDates = (p: Project): CalendarEvent[] =>
  allNotes(p).flatMap((v) =>
    v.open && v.due
      ? [{ uid: `note-${v.id}@eproject`, date: v.due, title: `${v.text.split('\n')[0].slice(0, 80) || 'Note'} — ${p.name}`, note: [v.text, v.who && `Waiting on ${v.who}`, v.where, p.siteAddress].filter(Boolean).join('\n') }]
      : [],
  )

/** Assets with a next service or test date. */
export const assetDates = (p: Project): CalendarEvent[] =>
  p.assets.flatMap((a) =>
    a.nextDue
      ? [{ uid: `asset-${a.id}@eproject`, date: a.nextDue, title: `${a.name} due — ${p.name}`, note: [`${typeName(a)}${a.tag ? `, ${a.tag}` : ''}: service or test due.`, [a.make, a.model].filter(Boolean).join(' '), a.serial && `Serial number ${a.serial}`, p.siteAddress].filter(Boolean).join('\n') }]
      : [],
  )
