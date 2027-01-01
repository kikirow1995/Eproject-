// The jobs there are, to pick the one a certificate goes on.

import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import '../features/work.css'
import { hasWords } from '../model/arrange'
import { underName } from '../model/party'
import type { ProjectMeta } from '../model/types'
import { FindBox, Some } from '../ui/Arrange'
import { JobIcon } from '../ui/Kind'

export function JobPick({ jobs, onPick, busy }: { jobs: readonly ProjectMeta[]; onPick: (m: ProjectMeta) => void; busy?: boolean }) {
  const [typed, setTyped] = useState('')
  const found = jobs.filter((m) => hasWords(typed, `${m.name} ${m.siteAddress} ${m.postcode ?? ''} ${m.clientName} ${m.ref}`))
  return (
    <div className="pick-jobs">
      {jobs.length > 5 && <FindBox value={typed} onChange={setTyped} placeholder="Its name, address or client" label="Find a build" />}
      <Some rows={found} first={8} every={typed}>
        {(rows) =>
          rows.map((m) => (
            <button key={m.id} type="button" className="pick-job" disabled={busy} onClick={() => onPick(m)}>
              <JobIcon m={m} />
              <span className="paper-words">
                <span className="bold two-lines">{m.name}</span>
                <span className="tiny muted two-lines">{underName(m, true)}</span>
              </span>
              <ChevronRight size={17} color="var(--muted)" />
            </button>
          ))
        }
      </Some>
      {!found.length && <p className="small muted">{jobs.length ? 'No build matches that.' : 'There is no other build yet.'}</p>}
    </div>
  )
}
