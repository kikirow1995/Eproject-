// Which Claude answers, and how hard it thinks before it does.

import { type Effort, EFFORT, choices } from '../../supabase/functions/_shared/models'
import { openPeople } from '../account/people'
import { useAccount } from '../account/state'
import { Modal, Seg } from '../ui/kit'
import { pick } from './chat'
import { besidePage, putAway, useAi } from './state'

export function PickModel({ onClose }: { onClose: () => void }) {
  const can = useAi((s) => s.can)
  const model = useAi((s) => s.model)
  const effort = useAi((s) => s.effort)
  const owner = useAccount((s) => s.me?.role === 'creator')
  const { models, efforts } = choices(can?.models, can?.efforts?.at(-1))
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
          {models.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={m.id === model} className={m.id === model ? 'on' : ''} onClick={() => pick({ model: m.id })}>
              <b>{m.name}</b>
              <span className="small muted">{m.says}</span>
            </button>
          ))}
        </div>
        <div className="col gap8">
          <div className="section-title" style={{ margin: 0 }}>
            How hard it thinks
          </div>
          <Seg<Effort> value={effort} onChange={(e) => pick({ effort: e })} options={efforts.map((e) => ({ value: e, label: EFFORT[e].name }))} />
          <p className="small muted">{EFFORT[effort].says}</p>
        </div>
        {owner && (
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
