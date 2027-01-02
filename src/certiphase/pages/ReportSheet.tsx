// A job written up as a PDF for the customer: what to put in it, and then sending it.

import { Eye, FileDown, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { goneAs } from '../data/calledHere'
import { addFile, handOver } from '../data/files'
import { remember, remembered } from '../data/kv'
import { del, listOf, useCp, useHas } from '../data/store'
import type { Part } from '../data/report'
import { isPutAway } from '../model/archive'
import type { All, Job } from '../model/types'
import { dayOf, today } from '../model/when'
import { Btn, Sheet, Tick } from '../ui/kit'
import { Tag } from '../ui/brand'
import { oops } from '../ui/nav'
import { readPdf } from '../ui/photos'

const NAMES: Record<Part, string> = { about: 'Description of work', scenes: 'Scenes, with their pictures', done: 'Completed checklist', photos: 'Photos', certs: 'Certificates', signed: 'Customer signature', notes: 'Job notes', materials: 'Materials used (without prices)', time: 'Hours worked by employee' }
/** One that has been sent or saved is kept with the documents of the job. Another by the same person on the same day takes its place, so that it is the latest that is there. */
async function keep(job: Job, made: { blob: Blob; name: string }): Promise<void> {
  const { all, me, has } = useCp.getState()
  // there was no place for it in an account from before
  if (!has.includes('numbers') || (!me.boss && isPutAway(job))) return
  const old = listOf(all, 'files').filter((f) => f.job_id === job.id && f.kind === 'report' && f.by_id === me.id && dayOf(f.created_at) === today())
  await addFile(made.blob, { job_id: job.id }, 'report', { name: made.name })
  for (const f of old) del('files', f.id)
}
/** What a customer is usually given. The rest is there for when they ask. */
const USUAL: Part[] = ['about', 'done', 'photos', 'certs', 'signed']
const KEPT = 'cp-report'

/** How much there is of each, so that nothing is offered that would come out empty. */
function countOf(all: All, j: Job): Record<Part, number> {
  const files = listOf(all, 'files').filter((f) => f.job_id === j.id && !f.hidden)
  return {
    about: j.about ? 1 : 0,
    scenes: listOf(all, 'scenes').filter((s) => s.job_id === j.id).length,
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
  const [made, setMade] = useState<{ blob: Blob; name: string }>()
  const [kept, setKept] = useState<Blob>()
  const filed = useHas('numbers')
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
      setMade(await jobReport(job.id, on))
    } catch (e) {
      oops(e)
    }
    setBusy(false)
  }
  const send = async () => {
    if (!made) return
    // it goes first: a phone only opens its Share sheet straight from a press
    if (!(await handOver(made.blob, made.name)) || kept === made.blob) return
    setKept(made.blob)
    // that one is out of the door: the next is a number on, whether or not a copy of this one is kept
    goneAs(`sent:${job.id}:${Date.now()}`, made.name)
    await keep(job, made)
  }
  return (
    <Sheet
      loses={false}
      title="Job report"
      more={<Tag>{job.number}</Tag>}
      foot={
        made ? (
          <>
            <Btn big onClick={() => readPdf(made.blob, made.name)}><Eye size={16} />View</Btn>
            <Btn as="lead" big onClick={() => void send().catch(oops)}><Send size={16} />Send or save</Btn>
          </>
        ) : (
          <Btn as="lead" big busy={busy} onClick={() => void make()}><FileDown size={17} />Create report</Btn>
        )
      }
    >
      <p className="cp-2">Creates a PDF with your logo for the customer. The job number, address, date and assigned employees are always included.{filed && ' Once it has been sent or saved, a copy is kept under Documents.'}</p>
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
