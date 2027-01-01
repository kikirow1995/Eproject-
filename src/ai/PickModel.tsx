// Which Claude answers, and how hard it thinks before it does. What the creator has locked for somebody is there with a padlock on it, so that they know
// what there is to ask for. A customer is only shown what they can have.

import { Lock } from 'lucide-react'
import { choices, EFFORT, EFFORTS, MODELS, nearest } from '../../supabase/functions/_shared/models'
import { openPeople } from '../account/people'
import { useAccount } from '../account/state'
import { Modal } from '../ui/kit'
import { openOf } from './ask'
import { pick } from './chat'
import { besidePage, putAway, useAi } from './state'

export function PickModel({ onClose }: { onClose: () => void }) {
  const can = useAi((s) => s.can)
  const model = useAi((s) => s.model)
  const effort = useAi((s) => s.effort)
  const role = useAccount((s) => s.me?.role)
  const { models, efforts } = choices(openOf(can))
  const shown = role === 'customer' ? models : MODELS
  const levels = EFFORTS.filter((e) => role !== 'customer' || efforts[model]?.includes(e))
  const locked = shown.length > models.length || levels.some((e) => !efforts[model]?.includes(e))
  return (
    <Modal
      title="Which Claude"
      onClose={onClose}
      footer={
        <button type="button" className="btn primary" onClick={onClose}>
          Done
        </button>
      }
    >
      <div className="col gap16">
        <div className="ai-models" role="radiogroup" aria-label="Which Claude">
          {shown.map((m) => {
            const no = !efforts[m.id].length
            return (
              // one that cannot think as hard as was chosen thinks as hard as it can
              <button key={m.id} type="button" role="radio" aria-checked={m.id === model} disabled={no} className={m.id === model ? 'on' : ''} onClick={() => pick({ model: m.id, effort: nearest(efforts[m.id], effort) })}>
                <b>
                  {m.name}
                  {no && <Lock size={13} aria-label="Locked" />}
                </b>
                <span className="small muted">{m.says}</span>
              </button>
            )
          })}
        </div>
        <div className="col gap8">
          <div className="section-title" style={{ margin: 0 }}>
            How hard it thinks
          </div>
          <div className="seg">
            {levels.map((e) => {
              const no = !efforts[model]?.includes(e)
              return (
                <button key={e} type="button" className={e === effort ? 'on' : ''} aria-pressed={e === effort} disabled={no} onClick={() => pick({ effort: e })}>
                  {EFFORT[e].name}
                  {no && <Lock size={12} aria-label="locked" />}
                </button>
              )
            })}
          </div>
          <p className="small muted">{EFFORT[effort].says}</p>
        </div>
        {locked && <p className="small muted">What has a padlock on it has been locked by whoever runs the app.</p>}
        {role === 'creator' && (
          <button
            type="button"
            className="link"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              onClose()
              openPeople('prices')
              if (!besidePage()) putAway()
            }}
          >
            Who else can use it, and what they pay
          </button>
        )}
      </div>
    </Modal>
  )
}
