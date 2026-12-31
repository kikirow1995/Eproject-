// Every quote and invoice on the device as the lists of them and the front page have it, from the lines that are kept with the list of
// jobs: no job has to be read for it. What makes one of those lines, and all else that is done with a quote, is in papers.ts.

import { today as localToday } from './basics'
import type { PaperLine, ProjectMeta } from './types'

export type PaperKind = 'quote' | 'invoice'
export type PaperState = 'draft' | 'waiting' | 'accepted' | 'invoiced' | 'declined' | 'old' | 'owed' | 'late' | 'paid'
export const STATE_WORD: Record<PaperState, string> = { draft: 'Not sent', waiting: 'Waiting for an answer', accepted: 'Accepted', invoiced: 'Invoiced', declined: 'They said no', old: 'Out of date', owed: 'To be paid', late: 'Overdue', paid: 'Paid' }

export interface PaperRow {
  key: string
  kind: PaperKind
  job: ProjectMeta
  line: PaperLine
  no: string
  /** What it is for, in the words on it. */
  title: string
  who: string
  date: string
  total: number
  /** Still to come in, for an invoice. */
  left: number
  state: PaperState
}

const stateOf = (l: PaperLine, kind: PaperKind, today: string): PaperState => {
  if (kind === 'invoice') return l.invoice!.step === 'paid' ? 'paid' : l.invoice!.step === 'draft' ? 'draft' : l.invoice!.due < today ? 'late' : 'owed'
  // it has been charged for: whatever was or was not said to it, nothing is waited for
  if (l.invoice && l.step !== 'declined') return 'invoiced'
  return l.step === 'sent' ? (l.until < today ? 'old' : 'waiting') : l.step
}

/** Every quote and every invoice on the device, the newest first. */
export function paperRows(index: readonly ProjectMeta[], today = localToday()): PaperRow[] {
  const out: PaperRow[] = []
  for (const job of index) {
    if (job.sharedBy) continue
    for (const line of job.papers ?? []) {
      const title = line.title || job.name
      const comes = (kind: PaperKind) => (kind === 'invoice' ? (line.invoice!.total ?? line.total) : line.total)
      const row = (kind: PaperKind): PaperRow => ({
        key: `${job.id}:${line.id}:${kind}`,
        kind,
        job,
        line,
        title,
        who: job.clientName,
        no: kind === 'invoice' ? line.invoice!.no : line.no,
        date: kind === 'invoice' ? line.invoice!.date : line.date,
        total: comes(kind),
        left: kind === 'invoice' ? Math.max(0, Math.round((comes(kind) - line.invoice!.paid) * 100) / 100) : 0,
        state: stateOf(line, kind, today),
      })
      if (line.invoice) out.push(row('invoice'))
      if (!line.direct) out.push(row('quote'))
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no, 'en', { numeric: true }))
}

/** What is out there: asked for and not answered, whether or not it still stands, owed, and owed for too long. */
export function owing(rows: readonly PaperRow[]): { waiting: number; owed: number; late: number } {
  const sum = (s: PaperState[], f: (r: PaperRow) => number) => Math.round(rows.filter((r) => s.includes(r.state)).reduce((a, r) => a + f(r), 0) * 100) / 100
  return { waiting: sum(['waiting', 'old'], (r) => r.total), owed: sum(['owed', 'late'], (r) => r.left), late: sum(['late'], (r) => r.left) }
}
