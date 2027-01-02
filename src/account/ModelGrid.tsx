// Which Claude, and how hard each can think: a switch for each, with what is locked shown locked. It is the same for everybody and for somebody by name.

import { Lock } from 'lucide-react'
import { EFFORT, EFFORTS, MODELS, type Open, saysIn } from '../../supabase/functions/_shared/models'
import type { Side } from '../../supabase/functions/_shared/skills'
import { useStore } from '../model/store'
import { Toggle } from '../ui/kit'
import { setLevel, setModel } from './aiPeople'

export function ModelGrid({ open, side, onChange, tell = useStore.getState().toast }: { open: Open; side: Side; onChange: (x: Open) => void; /** How something is said in the app that it has come up in. */ tell?: (words: string) => void }) {
  const to = (x: Open | undefined) => (x ? onChange(x) : tell('Leave at least one open. To stop it altogether, switch the AI off.'))
  return (
    <div className="ai-grid">
      {MODELS.map((m) => {
        const has = open[m.id] ?? []
        return (
          <div key={m.id} role="group" aria-label={m.name} className={has.length ? '' : 'shut'}>
            <Toggle
              label={
                <>
                  <b>{m.name}</b> <span className="small muted">{saysIn(m, side)}</span>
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
