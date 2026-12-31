// The panel for a piece of garden: what it is, how high it stands, and — for
// a bank, a ramp or a flight of steps — where it climbs to and which way.

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, ChevronsUp, Trash2 } from 'lucide-react'
import { deleteSelection } from '../model/actions'
import { GROUND_KIND, GROUND_KINDS, groundSize, heightWords, isLine, slopes, stepsIn } from '../model/ground'
import { useProject, useStore } from '../model/store'
import type { Ground, GroundKind, ID } from '../model/types'
import { Num, Select, Text, Toggle } from '../ui/kit'
import { FinishRow } from './FinishRow'
import { NotesOn } from './NoteBits'

const act = () => useStore.getState()

const QUICK: number[] = [-0.3, 0, 0.15, 0.3, 0.45, 0.6, 1]

export function GardenEditor({ id }: { id: ID }) {
  const p = useProject()
  const g = (p.ground ?? []).find((x) => x.id === id)
  if (!g) return null
  const set = (fn: (x: Ground) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.ground?.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const line = isLine(g)
  const info = GROUND_KIND[g.kind]
  const sloping = slopes(g)
  const steps = g.kind === 'steps'
  const order = (p.ground ?? []).filter((x) => !isLine(x))
  const at = order.findIndex((x) => x.id === id)
  const move = (to: 'top' | 'bottom') =>
    act().mutate((d) => {
      const list = d.ground ?? []
      const i = list.findIndex((q) => q.id === id)
      if (i < 0) return
      const [x] = list.splice(i, 1)
      if (to === 'top') list.push(x)
      else list.unshift(x)
    })
  return (
    <>
      <Text label="Name" value={g.name} onChange={(v) => set((x) => void (x.name = v), `gn${id}`)} />
      <Select
        label="What it is"
        value={g.kind}
        onChange={(v: GroundKind) =>
          set((x) => {
            const was = isLine(x)
            const now = !!GROUND_KIND[v].line
            if (!now && x.pts.length < 3) return act().toast('A surface needs at least three corners.')
            const usual = x.level === GROUND_KIND[x.kind].level
            // what one is laid or built in is not what another is
            if (v !== x.kind) delete x.look
            x.kind = v
            // a fence turned into a patio, or the other way about, takes the usual height for what it now is
            if (was !== now || usual) x.level = GROUND_KIND[v].level
            if (now) {
              delete x.to
              delete x.dir
            } else if (v === 'steps' && x.to === undefined) x.to = x.level + 0.5
          })
        }
        options={GROUND_KINDS.map((k) => ({ value: k.id, label: k.label }))}
        hint={info.hint}
      />
      {line ? (
        <Num label="How tall" unit="mm" value={Math.round(g.level * 1000)} dp={0} min={50} required onChange={(v) => set((x) => void (x.level = v! / 1000), `gl${id}`)} />
      ) : (
        <>
          <div className="grid c2">
            <Num
              label={sloping || steps ? 'Height at the bottom' : 'Height'}
              unit="mm"
              value={Math.round(g.level * 1000)}
              dp={0}
              required
              hint={sloping || steps ? undefined : `${heightWords(g.level)[0].toUpperCase()}${heightWords(g.level).slice(1)}. Type a minus for below ground.`}
              onChange={(v) => set((x) => void (x.level = v! / 1000), `gl${id}`)}
            />
            {(sloping || steps) && <Num label="Height at the top" unit="mm" value={Math.round((g.to ?? g.level) * 1000)} dp={0} required onChange={(v) => set((x) => void (x.to = v! / 1000), `gt${id}`)} />}
          </div>
          {!sloping && !steps && (
            <div className="row wrap" role="group" aria-label="Usual heights">
              {QUICK.map((h) => (
                <button key={h} className={`chip ${Math.abs(g.level - h) < 0.0005 ? 'on' : ''}`} onClick={() => set((x) => void (x.level = h))}>
                  {h === 0 ? 'Ground level' : `${h > 0 ? '+' : '−'}${Math.abs(h) >= 1 ? `${Math.abs(h)} m` : `${Math.abs(h) * 1000} mm`}`}
                </button>
              ))}
            </div>
          )}
          {!steps && (
            <Toggle
              label="Slopes — a bank, a ramp or a sloping lawn"
              checked={sloping}
              onChange={(on) =>
                set((x) => {
                  if (on) x.to = x.level + 0.6
                  else delete x.to
                })
              }
            />
          )}
          {(sloping || steps) && (
            <div className="field">
              <span className="label">Which way it climbs, on the drawing</span>
              <div className="seg">
                {[
                  { d: 0, icon: <ArrowUp size={16} />, label: 'Up' },
                  { d: 1, icon: <ArrowRight size={16} />, label: 'Right' },
                  { d: 2, icon: <ArrowDown size={16} />, label: 'Down' },
                  { d: 3, icon: <ArrowLeft size={16} />, label: 'Left' },
                ].map((o) => (
                  <button key={o.d} className={(g.dir ?? 0) === o.d ? 'on' : ''} onClick={() => set((x) => void (x.dir = o.d))} aria-label={`Climbs ${o.label.toLowerCase()} the drawing`}>
                    {o.icon} {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <dl className="kv">
        <dt>{line ? 'Length' : 'Area'}</dt>
        <dd>{line ? `${groundSize(g).toFixed(1)} m` : `${groundSize(g).toFixed(1)} m²`}</dd>
        {steps && sloping && (
          <>
            <dt>Steps</dt>
            <dd>
              {stepsIn(g)} of about {Math.round((Math.abs(g.to! - g.level) / stepsIn(g)) * 1000)} mm each
            </dd>
          </>
        )}
        {!line && sloping && !steps && (
          <>
            <dt>Rise</dt>
            <dd>{heightWords(g.to! - g.level).replace(/ (up|down)$/, '')}</dd>
          </>
        )}
      </dl>
      {g.kind !== 'pond' && g.kind !== 'hedge' && <FinishRow on={{ t: 'ground', id }} label="Finish" />}

      <NotesOn on={{ t: 'ground', id }} />
      <div className="tiny faint">
        Drag a corner to move it, a hollow handle to make a new corner, or the middle to move the whole thing.
        {!line && ' Where two surfaces overlap, the one on top is the one that shows — and the one walked on in 3D. A step up of more than about half a metre needs steps or a slope to climb.'}
      </div>
      <div className="row" style={{ marginTop: 4, flexWrap: 'wrap', gap: 6 }}>
        {!line && order.length > 1 && (
          <>
            <button className="btn sm" disabled={at === order.length - 1} onClick={() => move('top')}>
              <ChevronsUp size={15} /> On top
            </button>
            <button className="btn sm" disabled={at === 0} onClick={() => move('bottom')}>
              <ChevronsDown size={15} /> Underneath
            </button>
          </>
        )}
        <span className="grow" />
        <button className="btn sm danger" onClick={() => void deleteSelection()}>
          <Trash2 size={15} /> Delete
        </button>
      </div>
    </>
  )
}
