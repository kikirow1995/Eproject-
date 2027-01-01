// A new job from the front page: it is always on a build, so which one is asked first.

import { ChevronRight, House, Search, X } from 'lucide-react'
import { useState } from 'react'
import { addressLines } from '../model/address'
import { inOrder, isListed } from '../model/arrange'
import { useStore } from '../model/store'
import type { ProjectMeta } from '../model/types'
import { JobIcon } from '../ui/Kind'
import { Modal } from '../ui/kit'
import { newJob } from './explaining'
import { openAt, run, useFiling } from './jobs'
import './explain.css'

/** More of them than this, and there is a box to find one with. */
const MANY = 7

/** Where the drawing is, the job is begun on it. Where there is none it is told in photos, and those are taken from its own page. */
const begin = async (m: ProjectMeta) => {
  if (!(await openAt(m.id, { tab: m.only ? 'jobs' : 'model', through: undefined, explainId: undefined }))) return
  if (!m.only) await newJob()
}

export function JobOn({ onNew, onClose }: { /** It is somewhere that there is no build of yet. */ onNew: () => void; onClose: () => void }) {
  const index = useStore((s) => s.index)
  const f = useFiling()
  const [q, setQ] = useState('')
  const all = inOrder(index.filter((m) => isListed(m, f) && !m.sharedBy && !m.from), 'worked', f)
  const find = q.trim().toLowerCase()
  const list = find ? all.filter((m) => [m.name, m.siteAddress, m.postcode, m.clientName, m.ref].filter(Boolean).join('\n').toLowerCase().includes(find)) : all
  return (
    <Modal title="New job" onClose={onClose}>
      <div className="col gap8">
        <p className="muted small">Which build is it on?</p>
        {all.length > MANY && (
          <div className="find-box">
            <Search size={15} className="find-glass" />
            <input className="input" placeholder="Name, address or client" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a build" data-free />
            {q && (
              <button className="icon-btn sm find-clear" onClick={() => setQ('')} aria-label="Clear">
                <X size={14} />
              </button>
            )}
          </div>
        )}
        <div className="job-which" data-tour="job-on">
          {list.map((m) => {
            const where = addressLines(m.siteAddress, m.postcode, m.name).join(', ')
            return (
              <button
                key={m.id}
                onClick={() => {
                  onClose()
                  run(begin(m))
                }}
              >
                <JobIcon m={m} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="bold two-lines">{m.name || 'No name'}</span>
                  {where && where !== m.name && <span className="tiny muted two-lines">{where}</span>}
                </span>
                {!!m.jobs?.length && <span className="tiny muted nowrap">{m.jobs.length} to do</span>}
                <ChevronRight size={16} className="faint" />
              </button>
            )
          })}
          {!list.length && <p className="muted small">{find ? `None of them says “${q.trim()}”.` : 'There are no builds here yet.'}</p>}
        </div>
        <button className="btn" onClick={onNew}>
          <House size={16} /> It is somewhere new
        </button>
      </div>
    </Modal>
  )
}
