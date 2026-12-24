// Starting a job: what to call it, and whether it is one building or a site of several.

import { Building2, House } from 'lucide-react'
import { useState } from 'react'
import { fileJobs } from '../model/filing'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { Modal, Text } from '../ui/kit'
import { run } from './jobs'

/** `into`: the folder that was open, where the new one goes. */
export function NewJob({ into, onClose }: { into?: ID; onClose: () => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'house' | 'site'>('house')
  const start = () => {
    const { createProject, setSettings } = useStore.getState()
    run(createProject(name.trim(), false, kind, into ? (d) => setSettings((s) => fileJobs(s, [d.id], into)) : undefined))
    onClose()
  }
  return (
    <Modal
      title="New job"
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={start}>
            Create
          </button>
        </>
      }
    >
      <Text label="Name of the job" value={name} placeholder={kind === 'site' ? 'e.g. Riverside Business Park' : 'e.g. 22 High Street rewire'} onChange={setName} />
      <div className="grid c2" style={{ marginTop: 12 }}>
        <button className={`card click kind-card ${kind === 'house' ? 'sel' : ''}`} aria-pressed={kind === 'house'} onClick={() => setKind('house')}>
          <House size={22} />
          <div className="bold">A house or single building</div>
          <div className="small muted">One building, storey by storey. Outbuildings can be added later.</div>
        </button>
        <button className={`card click kind-card ${kind === 'site' ? 'sel' : ''}`} aria-pressed={kind === 'site'} onClick={() => setKind('site')}>
          <Building2 size={22} />
          <div className="bold">A site</div>
          <div className="small muted">Several buildings, each with its own code and assets, and grounds between them for roads, lighting columns and feeder pillars.</div>
        </button>
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>
        {kind === 'site'
          ? 'You will start on the site plan with one building. Add the others, draw the roads, then open each building to draw and wire it.'
          : 'You will start on an empty ground floor. Draw the rooms, place the consumer unit, then wire circuits point by point.'}
      </p>
    </Modal>
  )
}
