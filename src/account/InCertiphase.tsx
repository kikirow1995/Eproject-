// On the sheet of a job on a build, for whoever has the company's jobs on both sides: which job in Certiphase it is, how that one stands and the way to it. It is a job of
// its own there as it is made (goesOver.ts). It can be a part of another that is there for the same build instead, or not be there at all.

import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { sync, useCp } from '../certiphase/data/store'
import { change } from '../features/explaining'
import { isExample } from '../model/demoid'
import { editExplain } from '../model/explain'
import { isAside, useProject } from '../model/store'
import type { Explain, ID } from '../model/types'
import { Select } from '../ui/kit'
import { isGoing } from './goesOver'
import { openJobThere } from './Sides'
import { useAccount } from './state'
import { isSent } from './sync'
import { both, jobFor, jobsOf, useTheirs } from './theirs'

const OWN = 'own'
const NONE = 'none'

export default function InCertiphase({ e }: { e: Explain }) {
  const p = useProject()
  const me = useAccount((s) => s.me)
  const { whose, jobs, scenes, takes } = useTheirs()
  void [jobs, scenes]
  const ours = takes && !p.shared && !p.from && !isExample(p) && !isAside() && !!me && both() === me.id && whose === me.id
  const there = ours ? jobFor(p.id, e.id) : undefined
  const said = e.within || e.over
  // only just made: it is marked in a moment
  const going = ours && !there && e.over === undefined && !e.within && isGoing(p.id, e.id)
  const sure = useSure(p.id, p.updated, ours && !there && !!said)
  if (!ours) return null
  const line = there && (
    <div className="row wrap between in-there">
      <span className="small">
        <b>Job {there.number}</b> <span className="muted">· {there.says}</span>
      </span>
      <button type="button" className="btn sm" onClick={() => void openJobThere(there.id)}>
        Open in Certiphase <ArrowRight size={14} />
      </button>
    </div>
  )
  // what a customer asked for has the job that was made for it there, and one that has been put away stays as it was
  if (there?.away || (e.ask && !said && e.over === undefined))
    return line ? (
      <div className="col gap8">
        <span className="small muted">In Certiphase</span>
        {line}
      </div>
    ) : null
  if (!there && said && sure && me.role !== 'creator')
    return <p className="small muted">In Certiphase, on a job that you have not been assigned to.</p>

  const others = jobsOf(p.id).filter((j) => !j.explain && ((!j.done && !j.cancelled) || j.id === there?.id))
  const at = there ? (there.explain === e.id ? OWN : there.id) : going ? OWN : !said || sure ? NONE : e.within ? e.within : OWN
  const put = (to: string) => {
    // the one that was made for it, where that is still there
    const own = jobsOf(p.id).find((j) => j.explain === e.id)?.id
    change((d) =>
      editExplain(d, e.id, (x) => {
        delete x.within
        if (to === OWN) x.over = own ?? crypto.randomUUID()
        else if (to === NONE) x.over = ''
        else {
          delete x.over
          x.within = to
        }
      }),
    )
  }
  return (
    <div className="col gap8" data-tour="explain-there">
      <Select
        label="In Certiphase"
        value={at}
        onChange={put}
        options={[
          { value: OWN, label: 'A job of its own' },
          ...others.map((j) => ({ value: j.id, label: `Part of job ${j.number}${j.title ? `, ${j.title}` : ''}` })),
          { value: NONE, label: 'Not in Certiphase' },
        ]}
      />
      {line ?? ((said || going) && <p className="tiny muted">{sure ? 'The job that was there for it has been deleted.' : 'On its way there.'}</p>)}
    </div>
  )
}

/** Whether it is certain that there is no such job there: the account has the build as it is here, and what is in Certiphase has been fetched since. */
function useSure(id: ID, updated: string, waiting: boolean): boolean {
  const [sure, setSure] = useState(false)
  useEffect(() => {
    setSure(false)
    if (!waiting) return
    let since = 0
    const look = async () => {
      if (since) return void ((useCp.getState().heard ?? 0) > since + 2500 && setSure(true))
      if (!(await isSent(id).catch(() => false)) || since) return
      since = Date.now()
      void sync()
    }
    void look()
    const t = setInterval(() => void look(), 1000)
    return () => clearInterval(t)
  }, [id, updated, waiting])
  return sure
}

/** The same, for a card in a list of them: its number there, and no more. */
export function NumberThere({ build, job }: { build: ID; job: ID }) {
  useTheirs()
  useAccount((s) => s.me)
  const there = jobFor(build, job)
  return there && !there.cancelled ? <span className="chip">Certiphase {there.number}</span> : null
}
