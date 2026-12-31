// Working the job's own switches, on the plan and in the model: what has just
// been tapped, with its switches to press, or the breakers of a board.

import { CircuitBoard, Lightbulb, Moon, Power, Sun, X } from 'lucide-react'
import { useMemo } from 'react'
import { ratedAs } from '../elec/bs7671'
import { nodeName } from '../elec/routes'
import { roomNameAt } from '../geom/geom'
import { pointKind } from '../model/catalog'
import { groupLetter, groupOfFan, groupOfLight, groupsOfSwitch, isSensor, isSwitch, wayOf, worked } from '../model/lighting'
import { allTo, breaker, flip, isPressed, setIsOn, setOperate, stateOf, workingOf } from '../model/operate'
import { useProject, useStore, useUi } from '../model/store'
import { useFloating } from '../ui/floating'
import type { ID, Point, Project, SwitchGroup } from '../model/types'

const roomOf = (p: Project, pt: Point) => {
  const l = p.buildings.find((b) => b.id === pt.buildingId)?.levels.find((x) => x.id === pt.levelId)
  return roomNameAt(l, pt) ?? ''
}
/** What a set works, said shortly. */
function worksWhat(p: Project, g: SwitchGroup): string {
  const names = worked(g).map((id) => {
    const pt = p.points.find((x) => x.id === id)
    return pt ? pt.label || pointKind(pt.kind).label : ''
  })
  const uniq = [...new Set(names.filter(Boolean))]
  return uniq.length === 1 ? (names.length > 1 ? `${names.length} × ${uniq[0]}` : uniq[0]) : uniq.length > 3 ? `${names.length} lights` : uniq.join(', ')
}

/** What each sensor makes of what is round it, with its lights off and with them on. */
const SENSES: Record<string, [string, string]> = { pir: ['Nobody there', 'Someone there'], photocell: ['Daylight', 'Dark'] }

function Press({ on, title, sub, onPress, says = ['Off', 'On'] }: { on: boolean; title: string; sub: string; onPress: () => void; says?: [string, string] }) {
  return (
    <button className={`op-press ${on ? 'on' : ''}`} onClick={onPress} aria-pressed={on}>
      <span className="op-rocker" aria-hidden="true" />
      <span className="grow">
        <b className="ellipsis">{title}</b>
        {sub && <span className="tiny muted ellipsis">{sub}</span>}
      </span>
      <span className="op-state">{says[on ? 1 : 0]}</span>
    </button>
  )
}

export function OperateHud() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const f = useFloating('switches')
  const w = useMemo(() => workingOf(p, ui.sw, ui.off), [p, ui.sw, ui.off])
  const at = ui.opAt
  const pt = at?.t === 'point' ? p.points.find((x) => x.id === at.id) : undefined
  const board = at?.t === 'board' ? p.boards.find((x) => x.id === at.id) : undefined
  const anyOff = w.dead.size > 0
  const pressed = Object.values(ui.sw ?? {}).some(Boolean) || Object.keys(ui.doors ?? {}).length > 0

  const gangRow = (g: SwitchGroup, switchId: ID, naming: 'load' | 'switch') => {
    const sw = p.points.find((x) => x.id === switchId)
    if (!sw) return null
    const way = wayOf(g, switchId)
    return (
      <Press
        key={`${g.id}:${switchId}`}
        // two-way, which way the rocker is pressed says nothing by itself: what counts is whether the lights are on
        on={isSensor(sw.kind) ? isPressed(ui.sw, g.id, switchId) : setIsOn(g, ui.sw)}
        says={SENSES[sw.kind]}
        title={naming === 'load' ? worksWhat(p, g) || 'Works nothing yet' : [sw.label || pointKind(sw.kind).label, roomOf(p, sw)].filter(Boolean).join(' · ')}
        sub={naming === 'load' ? [groupsOfSwitch(p, switchId).length > 1 ? `Switch ${groupLetter(p, g)}` : '', way === 'one-way' ? '' : way].filter(Boolean).join(' · ') : way === 'one-way' ? '' : way}
        onPress={() => flip(g.id, switchId)}
      />
    )
  }

  let body
  if (pt) {
    const sets = isSwitch(pt.kind) ? groupsOfSwitch(p, pt.id) : []
    const by = isSwitch(pt.kind) ? [] : [groupOfLight(p, pt.id), groupOfFan(p, pt.id)].filter((g, i, a): g is SwitchGroup => !!g && a.indexOf(g) === i)
    const s = stateOf(p, pt, w, ui.sw)
    const circuit = p.circuits.find((x) => x.id === pt.circuitId)
    body = (
      <>
        <div className="row" style={{ gap: 8 }}>
          <b className="grow ellipsis">{[pt.label || pointKind(pt.kind).label, roomOf(p, pt)].filter(Boolean).join(' · ')}</b>
          {!isSwitch(pt.kind) && <i className={`op-dot ${s.on ? 'on' : ''}`} />}
        </div>
        {(s.text || (isSwitch(pt.kind) && !sets.length)) && <div className="small muted">{s.text || 'This switch does not work anything yet.'}</div>}
        {sets.map((g) => gangRow(g, pt.id, 'load'))}
        {by.flatMap((g) => g.switches.map((id) => gangRow(g, id, 'switch')))}
        {circuit && ui.off?.[circuit.id] && (
          <button className="btn sm" onClick={() => breaker(circuit.id)}>
            <Power size={14} /> Turn {circuit.name} back on
          </button>
        )}
        {circuit?.kind === 'lighting' && (sets.length > 0 || by.length > 0) && (
          <button className="btn sm" title="The circuit drawn out, with its switches standing as they do here" onClick={() => useStore.getState().jump({ tab: 'circuits', labId: `live:${circuit.id}` })}>
            <CircuitBoard size={14} /> See it drawn out
          </button>
        )}
      </>
    )
  } else if (board) {
    const mainOff = !!ui.off?.[board.id]
    const ways = p.circuits.filter((c) => c.boardId === board.id).sort((a, c) => a.way - c.way)
    const feeder = p.circuits.find((c) => c.id === board.fedBy)
    const noSupply = !!feeder && w.dead.has(feeder.id)
    body = (
      <>
        <b className="ellipsis">{nodeName(p, { t: 'b', id: board.id })}</b>
        {noSupply && <div className="small muted">Dead: the circuit that feeds it is off.</div>}
        <Press on={!mainOff} title="Main switch" sub="Everything on this board" onPress={() => breaker(board.id)} />
        {ways.map((c) => (
          <Press key={c.id} on={!ui.off?.[c.id]} title={`${c.way}. ${c.name}`} sub={mainOff || noSupply ? 'No supply' : ratedAs(c.ocpd)} onPress={() => breaker(c.id)} />
        ))}
      </>
    )
  } else
    body = (
      <div className="small muted">
        {p.switching.length ? 'Tap a switch to work it, a light to see what switches it, or a board to turn its circuits off.' : 'Tap a board to turn its circuits off and see what goes dead. There are no switches working lights yet.'}
        {' A door that is tapped opens or shuts.'}
      </div>
    )

  return (
    <div className={`float op-hud ${f.shut ? 'folded' : ''}`} ref={f.ref} role="region" aria-label="Working the switches" data-tour="operate-panel">
      <div className="op-head" {...f.head}>
        {f.grip}
        <Lightbulb size={16} color="var(--accent)" fill={w.lit.size ? 'var(--accent)' : 'none'} />
        <b className="grow ellipsis">{w.lit.size ? `${w.lit.size} light${w.lit.size > 1 ? 's' : ''} on` : 'All lights off'}</b>
        {ui.mode !== '2d' && (
          <button className="icon-btn sm" onClick={() => setUi({ day: !ui.day })} title={ui.day ? 'Make it dark, to see what the lights do' : 'Bring back the daylight'} aria-label={ui.day ? 'Make it dark' : 'Daylight'}>
            {ui.day ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        )}
        <button className="btn sm" onClick={() => setUi(pressed || anyOff ? { sw: {}, off: {}, doors: undefined } : { sw: allTo(p, true), off: {} })}>
          {pressed || anyOff ? 'Reset' : 'All on'}
        </button>
        <button className="btn sm primary" onClick={() => setOperate(false)}>
          Done
        </button>
        {at && (
          <button className="icon-btn sm" onClick={() => setUi({ opAt: undefined })} aria-label="Clear" title="Clear">
            <X size={16} />
          </button>
        )}
        {f.tools}
      </div>
      {!f.shut && <div className="op-body">{body}</div>}
      {f.corner}
    </div>
  )
}
