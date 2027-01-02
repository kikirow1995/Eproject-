// Which job something new is for, by its job number: a new one that is numbered as it is saved, a job that is here already, or a build
// that has been drawn up in EProject and is not a job here yet. Everything that is made for the job then goes by the one number.

import { DraftingCompass, Plus } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { useCp, useMe, useRow, useRows } from '../data/store'
import type { Drawn } from '../host'
import { byNewest, called, clientOf, inOneLine, isLive, jobMatches, matches } from '../model/jobs'
import { nameOf } from '../model/there'
import type { ID, Job } from '../model/types'
import { Btn, Item, Search } from '../ui/kit'
import { JobLine } from '../ui/jobbits'
import { useDrawn } from '../ui/linked'
import { useJobNumber } from './JobForm'

export interface For {
  job?: ID
  build?: string
  /** The number that it goes by, where it is not the next one. */
  no: string
}

/** The builds in EProject that have a number and are no job here yet. */
function useBuilds(): Drawn[] {
  const drawn = useDrawn()
  const jobs = useRows('jobs')
  return useMemo(() => {
    const here = new Set(jobs.map((j) => j.eproject))
    return drawn.filter((d) => !d.sample && !!d.ref.trim() && !here.has(d.id)).sort((a, b) => b.updated - a.updated)
  }, [drawn, jobs])
}

/** `client`: whoever it is for, whose jobs are offered first. `fresh`: what is said of a new number. */
export function ForJob({ value, set, client, fresh = 'A new number. Everything made for this job goes by it.' }: { value: For; set: (x: For, from?: { job?: Job; build?: Drawn }) => void; client?: ID | null; fresh?: string }) {
  const [picking, setPicking] = useState(false)
  const me = useMe()
  const { next } = useJobNumber(undefined)
  const clients = useCp((s) => s.all.clients)
  const jobs = useRows('jobs')
  const builds = useBuilds()
  const job = useRow('jobs', value.job)
  const build = builds.find((b) => b.id === value.build)
  const [typed, setTyped] = useState('')
  const find = useDeferredValue(typed)
  const some = useMemo(
    () =>
      jobs
        .filter((j) => (find ? j.status !== 'cancelled' : isLive(j)) && jobMatches(find, j, clientOf(j, clients)))
        .sort((a, b) => Number(b.client_id === client) - Number(a.client_id === client) || byNewest(a, b))
        .slice(0, 6),
    [jobs, clients, find, client],
  )
  const drawn = builds.filter((b) => matches(find, b.ref, b.name, b.client, b.address, b.postcode)).slice(0, find ? 6 : 3)
  const pick = (x: For, from?: { job?: Job; build?: Drawn }) => {
    setPicking(false)
    setTyped('')
    set(x, from)
  }
  if (picking)
    return (
      <div className="cp-field">
        <span className="cp-label">Which job it is for</span>
        <div className="cp-col" style={{ gap: 10 }}>
          <Search value={typed} set={setTyped} placeholder="Job number, client or address" />
          <div className="cp-card none">
            <div className="cp-list">
              {some.map((j) => <JobLine key={j.id} job={j} press={() => pick({ job: j.id, no: j.number }, { job: j })} />)}
              {drawn.map((b) => (
                <Item key={b.id} press={() => pick({ build: b.id, no: b.ref.trim() }, { build: b })}>
                  <span className="cp-grow">
                    <span className="cp-b cp-cut2">{nameOf(b)}</span>
                    <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{[b.ref, 'EProject build', b.client || inOneLine(b)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <DraftingCompass size={17} className="cp-3" />
                </Item>
              ))}
              {!some.length && !drawn.length && <p className="cp-3" style={{ padding: '12px 16px' }}>{find ? 'No jobs found.' : 'There are no open jobs.'}</p>}
              <Item press={() => pick({ no: '' })}>
                <Plus size={17} />
                <span className="cp-b cp-grow">New job number</span>
              </Item>
            </div>
          </div>
        </div>
      </div>
    )
  const under = job ? [called(job, clientOf(job, clients)), clients[job.client_id ?? '']?.name] : build ? [nameOf(build), 'EProject build'] : value.no ? [] : [fresh]
  const any = jobs.length > 0 || builds.length > 0
  return (
    <div className="cp-chosen">
      <div className="cp-grow">
        <div className="cp-2 cp-sm">Job number</div>
        {/* only the creator has all of them on their device, and so only theirs can tell which is next */}
        <div className="cp-h cp-num">{job?.number ?? (value.no || (me.boss ? next : 'Given as it is saved'))}</div>
        <div className="cp-2 cp-sm cp-cut2">{under.filter(Boolean).join(' · ')}</div>
      </div>
      {any && <Btn small onClick={() => setPicking(true)}>{value.no ? 'Change' : 'Use an existing job'}</Btn>}
    </div>
  )
}
