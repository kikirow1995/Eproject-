// Which Claude, and how hard each can think: a switch for each, with what is locked shown locked. It is the same for everybody and for somebody by name.

import { Lock } from 'lucide-react'
import { EFFORT, EFFORTS, MODELS, type Open } from '../../supabase/functions/_shared/models'
import { useStore } from '../model/store'
import { Toggle } from '../ui/kit'
import { setLevel, setModel } from './aiPeople'

export function ModelGrid({ open, onChange }: { open: Open; onChange: (x: Open) => void }) {
  const to = (x: Open | undefined) => (x ? onChange(x) : useStore.getState().toast('Leave at least one open. To stop it altogether, switch the AI off.'))
  return (
    <div className="ai-grid">
      {MODELS.map((m) => {
        const has = open[m.id] ?? []
        return (
          <div key={m.id} role="group" aria-label={m.name} className={has.length ? '' : 'shut'}>
            <Toggle
              label={
                <>
                  <b>{m.name}</b> <span className="small muted">{m.says}</span>
                </>
              }
              checked={has.length > 0}
              onChange={(on) => to(setModel(open, m.id, on))}
            />
            {has.length > 0 && (
              <div className="ai-levels">
                {EFFORTS.map((e) => {
                  const on = has.includes(e)
                  return (
                    <button key={e} type="button" className={on ? 'on' : ''} aria-pressed={on} title={on ? `${EFFORT[e].name} is open. Press to lock it.` : `${EFFORT[e].name} is locked. Press to open it.`} onClick={() => to(setLevel(open, m.id, e, !on))}>
                      {!on && <Lock size={12} aria-hidden="true" />}
                      {EFFORT[e].name}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
