// Starting a job: a new one, or a copy of one for another place.

import { useState, type ReactNode } from 'react'
import { isSamePlace, splitAddress } from '../model/address'
import type { Bring } from '../model/again'
import { atPlace, forClient } from '../model/jobstart'
import { BOXES, clientNamed, only } from '../model/party'
import { useStore } from '../model/store'
import type { ID, Party, ProjectMeta } from '../model/types'
import { Modal, Toggle } from '../ui/kit'
import { allClients } from '../account/theirs'
import { JobBoxes, noJob } from './JobBoxes'
import { copyJob, run, startJob } from './jobs'

/**
 * `into`: the folder that was open, where the new one goes. Who it is for, where that is known already: `client` by name,
 * for somebody who is on a job here, or `who` for somebody who may not be. `at`: where the work is. `onMade` is told of the
 * job once there is one.
 */
export function NewJob({ into, client, who, at, onMade, onClose }: { into?: ID; client?: string; who?: Party; at?: string; onMade?: (id: ID, name: string) => void; onClose: () => void }) {
  const [v, setV] = useState(() => {
    const c = clientNamed(allClients(), client ?? who?.name ?? '')
    // what is known of them already stands wherever nothing newer has been given
    const party = { ...(c && only(c, BOXES)), ...(who && only(who, BOXES.filter((b) => !c || who[b].trim()))) } as Party
    const job = c || who ? forClient(noJob(), party, c) : noJob()
    return at?.trim() ? atPlace(job, splitAddress(at)) : job
  })
  const start = () => {
    run(startJob(v, into).then((p) => p && onMade?.(p.id, p.name)))
    onClose()
  }
  return (
    <Modal
      title="New job"
      onClose={onClose}
      draft
      footer={
        <>
          <span className="tiny faint grow foot-say">All of it can be left for later.</span>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={start}>
            Create
          </button>
        </>
      }
    >
      <div className="col gap16">
        <JobBoxes value={v} onChange={setV} kinds />
        <Examples onOpen={onClose} />
      </div>
    </Modal>
  )
}

/** Two jobs that are finished already, to look round and to try things on. */
export function Examples({ onOpen, children }: { onOpen?: () => void; /** What else there is to say on the same line, before it. */ children?: ReactNode }) {
  const open = (which: true | 'site') => () => {
    onOpen?.()
    run(useStore.getState().createProject('', which))
  }
  return (
    <p className="small muted">
      {children}Only looking? Open an example of{' '}
      <button type="button" className="link" onClick={open(true)}>
        a house
      </button>{' '}
      or{' '}
      <button type="button" className="link" onClick={open('site')}>
        a site
      </button>
      .
    </p>
  )
}

const BRING: { id: keyof Bring; label: string }[] = [
  { id: 'results', label: 'Test results, and certificates not issued yet' },
  { id: 'notes', label: 'Notes, observations and photos' },
  { id: 'log', label: 'The daily log, and how far on it is' },
]

/** The same job at another place: what it is drawn and wired as comes, and what belongs to the first one only if it is ticked. */
export function CopyJob({ m, onClose }: { m: ProjectMeta; onClose: () => void }) {
  const [v, setV] = useState(() => {
    // a builder or a landlord has the next one done too; somebody who lived at the first does not
    const theirs = m.client && (m.client.address || m.client.postcode) && m.siteAddress && !isSamePlace(m.client, { address: m.siteAddress, postcode: m.postcode })
    return { ...noJob(), ...(theirs ? { client: m.client!, there: false } : {}) }
  })
  const quoted = !!m.papers?.some((x) => !x.direct)
  const [bring, setBring] = useState<Bring>({ quote: quoted })
  return (
    <Modal
      title={`Copy of ${m.name}`}
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={() => {
              run(copyJob(m, v, bring))
              onClose()
            }}
          >
            Make the copy
          </button>
        </>
      }
    >
      <div className="col gap16">
        <JobBoxes value={v} onChange={setV} />
        <div className="col gap8">
          <div className="section-title" style={{ margin: 0 }}>
            Bring these with it
          </div>
          <p className="small muted">The drawing, the circuits and the wiring always come. These belong to the first one, so tick only what is true of this one too.</p>
          {BRING.map((b) => (
            <Toggle key={b.id} label={b.label} checked={!!bring[b.id]} onChange={(x) => setBring({ ...bring, [b.id]: x })} />
          ))}
          {quoted && <Toggle label="Its quote, with a new number" checked={!!bring.quote} onChange={(x) => setBring({ ...bring, quote: x })} />}
        </div>
      </div>
    </Modal>
  )
}
