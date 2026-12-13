import { LayoutGrid, Search, X, Zap } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { nodeName } from '../elec/routes'
import { loosePoints, planFor } from '../model/auto'
import { POINT_GROUPS, POINT_KINDS, GARDEN_KINDS, QUICK_KINDS, SITE_KINDS, kindName, pointKind } from '../model/catalog'
import { chainTail, circuitRef, ringTail } from '../model/ops'
import { placeHint } from '../model/place'
import { ringToBoard, wireLooseNow } from '../model/placing'
import { useProject, useStore, useUi } from '../model/store'
import { BoardSymbol, KindIcon } from '../plan/symbols'
import { Modal } from '../ui/kit'

/** Choose an item for the tray, remembering ones that are not on the quick list. */
export function pickKind(kind: string) {
  const st = useStore.getState()
  const quick = QUICK_KINDS.some((k) => k.id === kind)
  const recent = quick ? st.ui.recentKinds : [kind, ...st.ui.recentKinds.filter((k) => k !== kind)].slice(0, 4)
  st.setUi({ placeKind: kind, tool: 'point', chainFrom: undefined, recentKinds: recent, panel: 'none', selection: null })
}

const BoardIcon = ({ size = 30, pillar }: { size?: number; pillar?: boolean }) => (
  <svg width={size} height={size} viewBox="-1.7 -1.5 3.4 3" style={{ flex: '0 0 auto', ['--plan-bg' as string]: 'var(--panel)', ['--plan-text' as string]: 'currentColor' }}>
    <BoardSymbol pillar={pillar} />
  </svg>
)

/**
 * The tray shown while adding electrical items, on the plan and in 3D: big
 * buttons for the everyday items, and a line saying how the next one is wired.
 */
export function ItemTray(props: { onNewCircuit: () => void }) {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const building = p.buildings.find((b) => b.id === ui.buildingId) ?? p.buildings[0]
  const level = building?.levels.find((l) => l.id === ui.levelId) ?? building?.levels[0]
  const boardTool = ui.tool === 'board'
  const in3d = ui.mode !== '2d'
  const active = p.circuits.find((c) => c.id === ui.activeCircuitId)
  const manual = !ui.autoWire && active ? active : undefined
  const plan = useMemo(
    () => (ui.autoWire && building && level ? planFor(p, ui.placeKind, { buildingId: building.id, levelId: level.id }) : undefined),
    [p, ui.autoWire, ui.placeKind, building, level],
  )
  const joins = plan?.circuitId ? p.circuits.find((c) => c.id === plan.circuitId) : undefined
  const tint = boardTool ? 'var(--text)' : (manual?.color ?? joins?.color ?? 'var(--accent)')
  const loose = useMemo(() => loosePoints(p).length, [p])
  // out on the grounds the everyday items are columns, bollards and posts; indoors, sockets and lights
  const onGrounds = !!building?.grounds
  const usual = onGrounds ? (p.kind === 'site' ? [...SITE_KINDS, ...QUICK_KINDS.filter((q) => ['outside-light', 'floodlight', 'isolator', 'jb'].includes(q.id))] : GARDEN_KINDS) : QUICK_KINDS
  const every = [...ui.recentKinds.filter((k) => !usual.some((q) => q.id === k)).map((id) => ({ id, name: kindName(id) })), ...usual]
  // looking at a wall, only what goes on a wall; looking at a ceiling, what goes on it comes first
  const face = !in3d && !onGrounds ? ui.face : 'plan'
  const kinds =
    face === 'wall'
      ? every.filter((k) => pointKind(k.id).mount === 'wall')
      : face === 'ceiling'
        ? [...every.filter((k) => pointKind(k.id).mount === 'ceiling'), ...every.filter((k) => pointKind(k.id).mount !== 'ceiling')]
        : every
  const noBoard = p.boards.length === 0

  // keep the held item in sight in the strip, and let the app know the tray is up
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = strip.current
    const on = box?.querySelector<HTMLElement>('.tray-item.on')
    if (!box || !on) return
    const left = on.offsetLeft - box.offsetLeft
    if (left < box.scrollLeft + 8) box.scrollLeft = Math.max(0, left - 40)
    else if (left + on.offsetWidth > box.scrollLeft + box.clientWidth - 8) box.scrollLeft = left + on.offsetWidth - box.clientWidth + 40
  }, [ui.placeKind, boardTool, kinds.length])
  useEffect(() => {
    document.body.classList.add('tray-open')
    return () => document.body.classList.remove('tray-open')
  }, [])

  let status: ReactNode
  if (boardTool) status = onGrounds ? 'Tap where the feeder pillar stands' : noBoard ? 'Tap a wall where the consumer unit is' : 'Tap a wall where the board is'
  else if (manual) {
    const from = ui.chainFrom ?? chainTail(p, manual.id)
    status = (
      <>
        <span className="swatch" style={{ background: manual.color }} />
        <span className="ellipsis">Wired from {from ? nodeName(p, from) : 'the board'}</span>
      </>
    )
  } else if (!ui.autoWire) status = 'Placed without any wiring'
  else if (plan?.none === 'elv') status = 'Data, TV and alarm points are not put on a circuit'
  else if (plan?.none === 'no-board') status = loose ? `${loose} item${loose === 1 ? '' : 's'} waiting for a consumer unit` : 'No consumer unit yet — items wait unwired'
  else if (joins)
    status = (
      <>
        <span className="swatch" style={{ background: joins.color }} />
        <span className="ellipsis">
          Joins {circuitRef(p, joins)}. {joins.name}
        </span>
      </>
    )
  else if (plan?.create)
    status = (
      <>
        <Zap size={14} style={{ flex: '0 0 auto' }} />
        <span className="ellipsis">Starts a circuit: {plan.create.name}</span>
      </>
    )

  return (
    <div className="float tray" role="toolbar" aria-label="Electrical items">
      {in3d && <div className="tray-hint">{placeHint(boardTool ? 'board' : ui.placeKind, true)}</div>}
      <div
        className="tray-items"
        ref={strip}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        <button className={`tray-item ${boardTool ? 'on' : ''} ${noBoard && !boardTool ? 'nudge' : ''}`} onClick={() => setUi({ tool: 'board', chainFrom: undefined, selection: null })} title={onGrounds ? 'Feeder pillar' : 'Consumer unit or distribution board'}>
          <BoardIcon pillar={onGrounds} />
          {onGrounds ? 'Feeder pillar' : noBoard ? 'Consumer unit' : 'Board'}
        </button>
        <span className="tray-sep" />
        {kinds.map((k) => {
          const on = !boardTool && ui.placeKind === k.id
          return (
            <button key={k.id} className={`tray-item ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => pickKind(k.id)} title={pointKind(k.id).label}>
              <KindIcon kind={k.id} color={on ? tint : 'var(--text)'} size={30} />
              {k.name}
            </button>
          )
        })}
        <button className="tray-item" onClick={() => setUi({ panel: 'palette' })} title="Every kind of item">
          <LayoutGrid size={24} style={{ margin: '3px 0' }} />
          All items
        </button>
      </div>
      <div className="tray-foot">
        <select
          className="input tray-wiring"
          value={ui.autoWire ? '__auto' : (manual?.id ?? '__none')}
          aria-label="How new items are wired"
          onChange={(e) => {
            const val = e.target.value
            if (val === '__new') props.onNewCircuit()
            else if (val === '__auto') setUi({ autoWire: true, chainFrom: undefined })
            else if (val === '__none') setUi({ autoWire: false, activeCircuitId: undefined, chainFrom: undefined })
            else setUi({ autoWire: false, activeCircuitId: val, chainFrom: undefined })
          }}
        >
          <option value="__auto">Wire automatically</option>
          {p.boards.map((b) => (
            <optgroup key={b.id} label={`Onto a circuit — ${b.name}`}>
              {p.circuits
                .filter((c) => c.boardId === b.id)
                .sort((a, c) => a.way - c.way)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {circuitRef(p, c)}. {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
          {!noBoard && <option value="__new">＋ New circuit…</option>}
          <option value="__none">Don’t wire</option>
        </select>
        <div className="tray-status">{status}</div>
        {noBoard && !boardTool && (
          <button className="btn sm primary" style={{ flex: '0 0 auto' }} onClick={() => setUi({ tool: 'board', chainFrom: undefined, selection: null })}>
            Add consumer unit
          </button>
        )}
        {!noBoard && ui.autoWire && loose > 0 && (
          <button className="btn sm primary" style={{ flex: '0 0 auto' }} onClick={wireLooseNow}>
            Wire {loose} loose item{loose === 1 ? '' : 's'}
          </button>
        )}
        {manual && ui.chainFrom && (
          <button className="btn sm" style={{ flex: '0 0 auto' }} onClick={() => setUi({ chainFrom: undefined })} title="Go back to wiring from the end of the circuit">
            End spur <X size={13} />
          </button>
        )}
        {manual?.kind === 'ring' && ringTail(p, manual.id) && (
          <button className="btn sm primary" style={{ flex: '0 0 auto' }} onClick={() => ringToBoard(manual.id)} title="Run the second leg of the ring from its last socket back to the board">
            Ring back to board
          </button>
        )}
        <button className="btn sm" style={{ flex: '0 0 auto' }} onClick={() => setUi({ tool: 'select', chainFrom: undefined })} title="Finish adding items (Esc)">
          Done
        </button>
      </div>
    </div>
  )
}

/** Every kind of item, with a search box. */
export function PalettePanel() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const [q, setQ] = useState('')
  const active = p.circuits.find((c) => c.id === ui.activeCircuitId)
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const match = (k: (typeof POINT_KINDS)[number]) => {
    const hay = `${k.label} ${kindName(k.id)} ${k.group} ${k.short}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  }
  const found = POINT_KINDS.filter(match)
  return (
    <Modal title="All items" wide onClose={() => setUi({ panel: 'none' })}>
      <label className="search-box">
        <Search size={16} />
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search — socket, switch, smoke, fan…" aria-label="Search items" />
      </label>
      {found.length === 0 && <div className="muted small">Nothing matches “{q}”.</div>}
      {POINT_GROUPS.map((g) => {
        const list = found.filter((k) => k.group === g)
        if (!list.length) return null
        return (
          <div key={g} style={{ marginBottom: 14 }}>
            <div className="section-title">{g}</div>
            <div className="palette-grid">
              {list.map((k) => (
                <button key={k.id} className={`palette-item ${ui.placeKind === k.id ? 'on' : ''}`} onClick={() => pickKind(k.id)}>
                  <KindIcon kind={k.id} color={active && ui.placeKind === k.id ? active.color : 'var(--text)'} size={30} />
                  {k.label}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </Modal>
  )
}
