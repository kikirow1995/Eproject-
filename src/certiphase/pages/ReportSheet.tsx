// A job written up as a PDF for the customer: what to put in it, and then sending it.

import { FileDown, FileText, Send } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { handOver } from '../data/files'
import { remember, remembered } from '../data/kv'
import { listOf, theHost, useCp } from '../data/store'
import type { Part } from '../data/report'
import type { All, Job } from '../model/types'
import { Btn, Sheet, Tick } from '../ui/kit'
import { Tag } from '../ui/brand'
import { oops } from '../ui/nav'

const NAMES: Record<Part, string> = { about: 'Description of work', done: 'Completed checklist', photos: 'Photos', certs: 'Certificates', signed: 'Customer signature', notes: 'Job notes', materials: 'Materials used (without prices)', time: 'Hours worked by employee' }
/** What a customer is usually given. The rest is there for when they ask. */
const USUAL: Part[] = ['about', 'done', 'photos', 'certs', 'signed']
const KEPT = 'cp-report'

/** How much there is of each, so that nothing is offered that would come out empty. */
function countOf(all: All, j: Job): Record<Part, number> {
  const files = listOf(all, 'files').filter((f) => f.job_id === j.id && !f.hidden)
  return {
    about: j.about ? 1 : 0,
    done: listOf(all, 'tasks').filter((t) => t.job_id === j.id && t.done_at).length,
    photos: files.filter((f) => f.type.startsWith('image/') && ['before', 'during', 'after', 'photo'].includes(f.kind)).length,
    certs: listOf(all, 'certs').filter((x) => x.job_id === j.id).length,
    signed: files.filter((f) => f.kind === 'signature').length,
    notes: listOf(all, 'notes').filter((n) => n.job_id === j.id && !n.hidden).length,
    materials: listOf(all, 'materials').filter((m) => m.job_id === j.id && (m.state === 'used' || m.state === 'got')).length,
    time: listOf(all, 'times').filter((t) => t.job_id === j.id && t.ends).length,
  }
}

export function ReportSheet({ job }: { job: Job }) {
  const all = useCp((s) => s.all)
  const count = useMemo(() => countOf(all, job), [all, job])
  const [on, setOn] = useState<Part[]>(() => {
    try {
      return (JSON.parse(remembered(KEPT) ?? '') as Part[]).filter((p) => p in NAMES)
    } catch {
      return USUAL
    }
  })
  const [busy, setBusy] = useState(false)
  const [made, setMade] = useState<{ blob: Blob; name: string; url: string }>()
  useEffect(() => () => void (made && URL.revokeObjectURL(made.url)), [made])
  const there = (Object.keys(NAMES) as Part[]).filter((p) => count[p])
  const change = (p: Part, yes: boolean) => {
    const next = yes ? [...on, p] : on.filter((x) => x !== p)
    setOn(next)
    remember(KEPT, JSON.stringify(next))
    setMade(undefined)
  }
  const make = async () => {
    setBusy(true)
    try {
      const { jobReport } = await import('../data/report')
      const got = await jobReport(job.id, on)
      setMade({ ...got, url: URL.createObjectURL(got.blob) })
    } catch (e) {
      oops(e)
    }
    setBusy(false)
  }
  return (
    <Sheet
      loses={false}
      title="Job report"
      more={<Tag>{job.number}</Tag>}
      foot={
        made ? (
          <>
            {!theHost().save && <a className="cp-btn" href={made.url} target="_blank" rel="noreferrer"><FileText size={16} />Preview</a>}
            <Btn as="lead" big onClick={() => void handOver(made.blob, made.name)}><Send size={16} />Send or save</Btn>
          </>
        ) : (
          <Btn as="lead" big busy={busy} onClick={() => void make()}><FileDown size={17} />Create report</Btn>
        )
      }
    >
      <p className="cp-2">Creates a PDF with your logo for the customer. The job number, address, date and assigned employees are always included.</p>
      <div>
        {there.map((p) => (
          <Tick key={p} on={on.includes(p)} set={(yes) => change(p, yes)}>
            {NAMES[p]} {count[p] > 1 && <span className="cp-3 cp-num">{count[p]}</span>}
          </Tick>
        ))}
        {!there.length && <p className="cp-3">No additional information has been recorded for this job.</p>}
      </div>
    </Sheet>
  )
}
