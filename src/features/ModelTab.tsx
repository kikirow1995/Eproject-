import {
  Box,
  BrickWall,
  Building2,
  ChevronDown,
  CircuitBoard,
  Copy,
  DoorOpen,
  Eye,
  EyeOff,
  LandPlot,
  Layers as LayersIcon,
  ListFilter,
  Menu,
  MousePointer2,
  Network,
  Pentagon,
  Plug,
  Plus,
  RectangleHorizontal,
  Redo2,
  Ruler,
  Spline,
  Square,
  Tag,
  Trash2,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { twice } from '../ui/lazy'
import { StairShapePicker } from './StairShapes'
import { RoofIcon, RoofSheet } from './Roof'
import { roofSummary } from '../geom/roof'
import { calcAll } from '../elec/calc'
import { levelTags } from '../geom/geom'
import { nodeName } from '../elec/routes'
import { deleteSelection } from '../model/actions'
import { ASSET_CATEGORIES, POINT_GROUPS, POINT_KINDS, ROOM_TYPES, pointKind } from '../model/catalog'
import { addBuilding, addLevel, addLevelLike, chainTail, circuitRef, closeRing, isRingClosed, removeLevel } from '../model/ops'
import { useProject, useStore, useUi, type Layers, type Mode, type Tool } from '../model/store'
import type { ID } from '../model/types'
import { PlanView } from '../plan/PlanView'
import { KindIcon } from '../plan/symbols'
import { confirmDialog, Drawer, Modal, NumInput, Seg, Toggle } from '../ui/kit'
import { DiagramHud } from './Diagram'
import { Explorer } from './Explorer'
import { Inspector } from './Inspector'
import { LabelSheet } from './LabelSheet'
import { NewCircuitModal } from './NewCircuit'

const View3D = lazy(() => twice(() => import('../three/View3D')).then((m) => ({ default: m.View3D })))

const StairsIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 20h5v-5h5v-5h5V5h3" />
  </svg>
)

const TOOLS: { id: Tool; label: string; icon: ReactNode; hint: string; sep?: boolean }[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 size={19} />, hint: '' },
  { id: 'wall', label: 'Wall', icon: <BrickWall size={19} />, hint: 'Tap corner to corner to draw walls — closed areas become spaces', sep: true },
  { id: 'room', label: 'Room', icon: <Square size={19} />, hint: 'Drag out a room — rooms snap to each other and share walls' },
  { id: 'poly', label: 'Shape', icon: <Pentagon size={19} />, hint: 'Tap each corner of the room, then Finish' },
  { id: 'door', label: 'Door', icon: <DoorOpen size={19} />, hint: 'Tap a wall to fit a door' },
  { id: 'window', label: 'Window', icon: <RectangleHorizontal size={19} />, hint: 'Tap a wall to fit a window' },
  { id: 'stairs', label: 'Stairs', icon: <StairsIcon />, hint: 'Pick a shape, then tap where the bottom step is — or drag from it in the direction you climb' },
  { id: 'label', label: 'Label', icon: <Tag size={19} />, hint: 'Tap a space to name it — or drag a box for an open area' },
  { id: 'board', label: 'Board', icon: <CircuitBoard size={19} />, hint: 'Tap a wall to mount a consumer unit or distribution board', sep: true },
  { id: 'point', label: 'Wire', icon: <Plug size={19} />, hint: '' },
  { id: 'connect', label: 'Cable', icon: <Spline size={19} />, hint: 'Tap one point, then another, to run a cable between them' },
  { id: 'asset', label: 'Asset', icon: <Box size={19} />, hint: 'Tap where the asset is', sep: true },
  { id: 'obs', label: 'Note', icon: <TriangleAlert size={19} />, hint: 'Tap where the defect or note applies' },
  { id: 'measure', label: 'Measure', icon: <Ruler size={19} />, hint: 'Drag between two places to measure' },
  { id: 'site', label: 'Site', icon: <LandPlot size={19} />, hint: 'Drag a building to position it on the site · tap one to rename or rotate it' },
]

export function ModelTab() {
  const p = useProject()
  const ui = useUi()
  const past = useStore((s) => s.past.length)
  const future = useStore((s) => s.future.length)
  const { setUi, undo, redo } = useStore.getState()
  const [newCircuit, setNewCircuit] = useState(false)
  const building = p.buildings.find((b) => b.id === ui.buildingId) ?? p.buildings[0]
  const level = building?.levels.find((l) => l.id === ui.levelId) ?? building?.levels[0]

  // keep the selected building/level valid after deletes and undo
  useEffect(() => {
    if (!building || !level) return
    if (building.id !== ui.buildingId || level.id !== ui.levelId) setUi({ buildingId: building.id, levelId: level.id })
  }, [building, level, ui.buildingId, ui.levelId, setUi])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      const st = useStore.getState()
      if (st.ui.screen !== 'project' || st.ui.tab !== 'model') return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) st.redo()
        else st.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        st.redo()
        return
      }
      if (mod || e.altKey) return
      if (e.key === 'Escape') {
        if (st.ui.panel !== 'none') st.setUi({ panel: 'none' })
        else if (st.ui.tool !== 'select') st.setUi({ tool: 'select', chainFrom: undefined })
        else if (st.ui.selection) st.select(null)
        else if (st.ui.target) st.setUi({ target: undefined, highlightCables: [] })
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.ui.selection) {
        e.preventDefault()
        void deleteSelection()
        return
      }
      if (st.ui.mode !== '2d') return
      const map: Record<string, Tool> = { v: 'select', w: 'wall', r: 'room', p: 'poly', d: 'door', n: 'window', s: 'stairs', l: 'label', b: 'board', e: 'point', c: 'connect', m: 'measure' }
      const t = map[e.key.toLowerCase()]
      if (t) st.setUi({ tool: t })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!building || !level)
    return (
      <div className="page">
        <div className="page-inner">
          <div className="card col" style={{ gap: 10 }}>
            <div className="bold">This project has no building to show</div>
            <button
              className="btn primary"
              style={{ alignSelf: 'flex-start' }}
              onClick={() =>
                useStore.getState().mutate((d) => {
                  if (!d.buildings.length) addBuilding(d, 'Main building')
                  for (const b of d.buildings) if (!b.levels.length) addLevel(d, b.id)
                })
              }
            >
              Add a building
            </button>
          </div>
        </div>
      </div>
    )
  const is2d = ui.mode === '2d'
  const tool = TOOLS.find((t) => t.id === ui.tool)!
  const hasBar = is2d && (ui.tool === 'point' || ui.tool === 'room' || ui.tool === 'poly' || ui.tool === 'asset' || ui.tool === 'wall' || ui.tool === 'stairs')
  const active = p.circuits.find((c) => c.id === ui.activeCircuitId)
  const hiddenCount = Object.values(ui.hidden).filter(Boolean).length + (ui.solo ? 1 : 0)

  let hint = tool.hint
  if (is2d && ui.tool === 'point') {
    const k = pointKind(ui.placeKind)
    if (!active) hint = p.boards.length ? `Tap to place a ${k.label.toLowerCase()} — pick a circuit below to wire as you go` : 'Place a board first, then pick a circuit to wire as you go'
    else {
      const from = ui.chainFrom ?? chainTail(p, active.id)
      hint = `Tap to place a ${k.label.toLowerCase()} — wired from ${from ? nodeName(p, from) : 'the board'}`
    }
  }
  const empty = is2d && level.rooms.length === 0 && (level.walls ?? []).length === 0 && (level.stairs ?? []).length === 0 && ui.tool === 'select'

  return (
    <>
      <div className="topbar">
        <button className="icon-btn" onClick={() => setUi({ explorer: true })} aria-label="Site menu" title="Site menu — find and teleport to anything">
          <Menu size={19} />
        </button>
        <button className="btn ghost level-btn" onClick={() => setUi({ panel: 'levels' })} title="Buildings and levels" aria-label={`Buildings and levels — ${building.name}, ${level.name}`}>
          <Building2 size={16} className="desk-only" style={{ flex: '0 0 auto' }} />
          <span className="ellipsis">
            <span className="desk-only">{building.name} · </span>
            {level.name}
          </span>
          <ChevronDown size={14} style={{ flex: '0 0 auto' }} />
        </button>
        <span className="grow desk-only" />
        <Seg<Mode>
          value={ui.mode}
          onChange={(m) => setUi({ mode: m, tool: 'select' })}
          options={[
            { value: '2d', label: 'Plan' },
            { value: '3d', label: '3D' },
            { value: 'walk', label: 'Walk' },
          ]}
        />
        <span className="grow" />
        <button className="icon-btn desk-only" onClick={undo} disabled={!past} aria-label="Undo" title="Undo (Ctrl+Z)">
          <Undo2 size={18} />
        </button>
        <button className="icon-btn desk-only" onClick={redo} disabled={!future} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
          <Redo2 size={18} />
        </button>
        <button className={`icon-btn ${hiddenCount ? 'on' : ''}`} onClick={() => setUi({ panel: 'circuits' })} aria-label="Filter circuits" title="Show or hide circuits">
          <ListFilter size={18} />
        </button>
        <button className="icon-btn" onClick={() => setUi({ panel: 'layers' })} aria-label="Layers" title="Layers">
          <LayersIcon size={18} />
        </button>
      </div>

      <div className={`workspace ${hasBar ? 'has-wirebar' : ''} ${is2d ? 'plan2d' : ''}`}>
        {is2d ? (
          <PlanView />
        ) : (
          <Suspense fallback={<div className="canvas-fill row center muted">Loading 3D…</div>}>
            <View3D />
          </Suspense>
        )}

        {is2d && (
          <div className="float toolbar">
            <button className="tool phone-only" onClick={undo} disabled={!past} style={{ opacity: past ? 1 : 0.35 }} aria-label="Undo">
              <Undo2 size={19} />
              Undo
            </button>
            {TOOLS.map((t) => (
              <span key={t.id} style={{ display: 'contents' }}>
                {t.sep && <div className="tool-sep" />}
                <button className={`tool ${ui.tool === t.id ? 'on' : ''}`} onClick={() => setUi({ tool: t.id, chainFrom: undefined })} title={t.label}>
                  {t.icon}
                  {t.label}
                </button>
                {t.id === 'stairs' && (
                  <button className={`tool ${ui.panel === 'roof' ? 'on' : ''}`} onClick={() => setUi({ panel: 'roof', tool: 'select', chainFrom: undefined })} title="Roof">
                    <RoofIcon />
                    Roof
                  </button>
                )}
              </span>
            ))}
          </div>
        )}

        {is2d && hint && !ui.selection && <div className="float hint">{hint}</div>}

        {is2d && building.levels.length > 1 && ui.tool !== 'site' && (
          <div className="float levelpills" role="group" aria-label="Level">
            {[...building.levels]
              .sort((a, c) => c.elevation - a.elevation)
              .map((l) => (
                <button key={l.id} className={l.id === level.id ? 'on' : ''} title={l.name} aria-label={l.name} aria-pressed={l.id === level.id} onClick={() => setUi({ levelId: l.id, selection: null })}>
                  {levelTags(building).get(l.id)}
                </button>
              ))}
          </div>
        )}

        {empty && (
          <div className="float" style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)', padding: 18, maxWidth: 320, textAlign: 'center' }}>
            <div className="bold" style={{ fontSize: 15, marginBottom: 6 }}>
              {level.name} is empty
            </div>
            <div className="muted small" style={{ marginBottom: 12 }}>
              Start with the walls: tap from corner to corner and every area they close in becomes a space you can label. Or drag out whole rooms and they snap together.
            </div>
            <div className="row center" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn primary" onClick={() => setUi({ tool: 'wall' })}>
                <BrickWall size={16} /> Draw walls
              </button>
              <button className="btn" onClick={() => setUi({ tool: 'room' })}>
                <Square size={16} /> Drag out a room
              </button>
            </div>
          </div>
        )}

        {hasBar && (
          <div className="float wirebar">
            {ui.tool === 'point' && (
              <>
                <span className="swatch" style={{ background: active?.color ?? 'var(--line-2)', marginLeft: 6 }} />
                <select
                  className="input"
                  style={{ height: 36, maxWidth: 190, minWidth: 110 }}
                  value={ui.activeCircuitId ?? ''}
                  aria-label="Circuit to wire"
                  onChange={(e) => {
                    if (e.target.value === '__new') setNewCircuit(true)
                    else setUi({ activeCircuitId: e.target.value || undefined, chainFrom: undefined })
                  }}
                >
                  <option value="">No circuit</option>
                  {p.boards.map((b) => (
                    <optgroup key={b.id} label={b.name}>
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
                  <option value="__new">＋ New circuit…</option>
                </select>
                <button className="btn" style={{ flex: '0 0 auto' }} onClick={() => setUi({ panel: 'palette' })} title="Choose accessory">
                  <KindIcon kind={ui.placeKind} color={active?.color ?? 'var(--text)'} size={22} />
                  <span className="ellipsis" style={{ maxWidth: 120 }}>
                    {pointKind(ui.placeKind).label}
                  </span>
                  <ChevronDown size={14} />
                </button>
                {ui.chainFrom && (
                  <button className="btn sm" style={{ flex: '0 0 auto' }} onClick={() => setUi({ chainFrom: undefined })} title="Go back to wiring from the end of the circuit">
                    from {nodeName(p, ui.chainFrom)} <X size={13} />
                  </button>
                )}
                {active?.kind === 'ring' && !isRingClosed(p, active.id) && chainTail(p, active.id)?.t === 'p' && (
                  <button
                    className="btn primary"
                    style={{ flex: '0 0 auto' }}
                    onClick={() => {
                      useStore.getState().mutate((d) => void closeRing(d, active.id))
                      useStore.getState().toast('Ring closed back to the board')
                    }}
                  >
                    Close ring
                  </button>
                )}
              </>
            )}
            {(ui.tool === 'room' || ui.tool === 'poly') && (
              <>
                <span className="small muted" style={{ paddingLeft: 8, flex: '0 0 auto' }}>
                  Room type
                </span>
                <select className="input" style={{ height: 36, width: 170 }} value={ui.roomType} onChange={(e) => setUi({ roomType: e.target.value })} aria-label="Room type">
                  {ROOM_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </>
            )}
            {ui.tool === 'wall' && (
              <>
                <span className="small muted" style={{ paddingLeft: 8, flex: '0 0 auto' }}>
                  Wall
                </span>
                <select className="input" style={{ height: 36, width: 210 }} value={ui.wallThickness} onChange={(e) => setUi({ wallThickness: Number(e.target.value) })} aria-label="Wall thickness">
                  <option value={0}>Automatic thickness</option>
                  <option value={0.075}>75 mm partition</option>
                  <option value={0.1}>100 mm stud or block</option>
                  <option value={0.15}>150 mm</option>
                  <option value={0.225}>225 mm solid brick</option>
                  <option value={0.3}>300 mm cavity</option>
                  <option value={0.45}>450 mm stone</option>
                </select>
              </>
            )}
            {ui.tool === 'stairs' && (
              <>
                <span className="small muted" style={{ paddingLeft: 8, flex: '0 0 auto' }}>
                  Shape
                </span>
                <StairShapePicker compact value={ui.stairShape ?? 'straight'} onChange={(sh) => setUi({ stairShape: sh })} />
              </>
            )}
            {ui.tool === 'asset' && (
              <>
                <span className="small muted" style={{ paddingLeft: 8, flex: '0 0 auto' }}>
                  Asset type
                </span>
                <select className="input" style={{ height: 36, width: 190 }} value={ui.placeAsset} onChange={(e) => setUi({ placeAsset: e.target.value })} aria-label="Asset category">
                  {ASSET_CATEGORIES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        )}

        {is2d && ui.diagram && <DiagramHud />}
        {is2d && !ui.diagram && p.circuits.length > 0 && (
          <button
            className="float icon-btn"
            style={{ right: 10, bottom: 'calc(var(--zoombar-h, 126px) + 22px)' }}
            onClick={() => setUi({ diagram: true, activeCircuitId: ui.activeCircuitId ?? p.circuits[0].id })}
            title="Wiring diagram"
            aria-label="Wiring diagram"
          >
            <Network size={18} />
          </button>
        )}

        <Inspector />
        {ui.explorer && <Explorer />}
        {ui.panel === 'circuits' && <CircuitsPanel />}
        {ui.panel === 'layers' && <LayersPanel />}
      </div>

      {ui.panel === 'palette' && <PalettePanel />}
      {ui.panel === 'levels' && <LevelsPanel />}
      {ui.panel === 'roof' && <RoofSheet buildingId={building.id} />}
      {ui.labelRoom && <LabelSheet key={ui.labelRoom} roomId={ui.labelRoom} />}
      {newCircuit && <NewCircuitModal onClose={() => setNewCircuit(false)} />}
    </>
  )
}

// ───────── Circuit filter ─────────

function CircuitsPanel() {
  const p = useProject()
  const ui = useUi()
  const { setUi, setLayers } = useStore.getState()
  const res = calcAll(p)
  const close = () => setUi({ panel: 'none' })
  const allHidden = p.circuits.length > 0 && p.circuits.every((c) => ui.hidden[c.id])
  return (
    <Drawer title="Circuits on show" side="right" onClose={close}>
      <div className="row" style={{ gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => setUi({ hidden: {}, solo: undefined })}>
          <Eye size={15} /> Show all
        </button>
        <button className="btn sm" onClick={() => setUi({ hidden: Object.fromEntries(p.circuits.map((c) => [c.id, !allHidden])), solo: undefined })}>
          <EyeOff size={15} /> {allHidden ? 'Unhide all' : 'Hide all'}
        </button>
        <span className="grow" />
        <Toggle label="Cable runs" checked={ui.layers.cables} onChange={(v) => setLayers({ cables: v })} />
      </div>
      {p.boards.length === 0 && <div className="muted small">No boards yet. Place a board on the plan, then add circuits and wire points to it.</div>}
      {p.boards.map((b) => (
        <div key={b.id} style={{ marginBottom: 12 }}>
          <div className="section-title">{b.name}</div>
          {p.circuits
            .filter((c) => c.boardId === b.id)
            .sort((a, c) => a.way - c.way)
            .map((c) => {
              const hidden = ui.solo ? ui.solo !== c.id : !!ui.hidden[c.id]
              const r = res.get(c.id)
              return (
                <div key={c.id} className={`tree-row ${ui.activeCircuitId === c.id ? 'on' : ''}`} style={{ paddingLeft: 4, opacity: hidden ? 0.5 : 1 }} onClick={() => setUi({ activeCircuitId: c.id })}>
                  <button
                    className="icon-btn sm"
                    aria-label={hidden ? 'Show circuit' : 'Hide circuit'}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (ui.solo) setUi({ solo: undefined, hidden: { ...ui.hidden, [c.id]: false } })
                      else setUi({ hidden: { ...ui.hidden, [c.id]: !ui.hidden[c.id] } })
                    }}
                  >
                    {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                  <span className="swatch" style={{ background: c.color }} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="ellipsis small bold">
                      {circuitRef(p, c)}. {c.name}
                    </div>
                    <div className="tiny muted ellipsis">
                      {c.ocpd.curve}
                      {c.ocpd.rating} · {c.csa} mm² · {r ? `${r.totalLength.toFixed(0)} m` : ''}
                    </div>
                  </div>
                  {r && r.status !== 'pass' && <span className={`dot`} style={{ background: r.status === 'fail' ? 'var(--bad)' : 'var(--warn)' }} title={r.status === 'fail' ? 'Fails a check' : 'Has a warning'} />}
                  <button
                    className={`btn sm ${ui.solo === c.id ? 'on' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setUi({ solo: ui.solo === c.id ? undefined : c.id, activeCircuitId: c.id })
                    }}
                    title="Show only this circuit"
                  >
                    Solo
                  </button>
                  <button
                    className="icon-btn sm"
                    title="Wiring diagram"
                    onClick={(e) => {
                      e.stopPropagation()
                      setUi({ diagram: true, activeCircuitId: c.id, panel: 'none' })
                    }}
                  >
                    <Network size={15} />
                  </button>
                </div>
              )
            })}
        </div>
      ))}
    </Drawer>
  )
}

// ───────── Layers ─────────

const LAYERS: { id: keyof Layers; label: string; sub?: string }[] = [
  { id: 'cables', label: 'Cable runs' },
  { id: 'points', label: 'Accessories and boards' },
  { id: 'labels', label: 'Room and point labels' },
  { id: 'assets', label: 'Assets' },
  { id: 'obs', label: 'Observations and notes' },
  { id: 'dims', label: 'Dimensions', sub: 'Plan view' },
  { id: 'allLevels', label: 'Whole building', sub: '3D view — every storey and the roof, rather than a cut-away of the current level' },
  { id: 'roof', label: 'Roofs', sub: '3D — on when walking, and with Whole building' },
  { id: 'outside', label: 'Sky and grass', sub: '3D — off for a plain backdrop and a metre grid' },
  { id: 'ceilings', label: 'Ceilings', sub: '3D walk-through' },
  { id: 'xray', label: 'See-through walls', sub: '3D — follow cables through the fabric' },
]

function LayersPanel() {
  const ui = useUi()
  const { setUi, setLayers } = useStore.getState()
  return (
    <Drawer title="Layers" side="right" onClose={() => setUi({ panel: 'none' })}>
      <div className="col gap12">
        {LAYERS.map((l) => (
          <div key={l.id}>
            <Toggle label={l.label} checked={ui.layers[l.id]} onChange={(v) => setLayers({ [l.id]: v })} />
            {l.sub && (
              <div className="tiny faint" style={{ paddingLeft: 50 }}>
                {l.sub}
              </div>
            )}
          </div>
        ))}
      </div>
    </Drawer>
  )
}

// ───────── Accessory palette ─────────

function PalettePanel() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const active = p.circuits.find((c) => c.id === ui.activeCircuitId)
  return (
    <Modal title="Choose an accessory" wide onClose={() => setUi({ panel: 'none' })}>
      {POINT_GROUPS.map((g) => (
        <div key={g} style={{ marginBottom: 14 }}>
          <div className="section-title">{g}</div>
          <div className="palette-grid">
            {POINT_KINDS.filter((k) => k.group === g).map((k) => (
              <button key={k.id} className={`palette-item ${ui.placeKind === k.id ? 'on' : ''}`} onClick={() => setUi({ placeKind: k.id, panel: 'none', tool: 'point' })}>
                <KindIcon kind={k.id} color={active?.color ?? 'var(--text)'} size={30} />
                {k.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Modal>
  )
}

// ───────── Buildings & levels ─────────

function LevelsPanel() {
  const p = useProject()
  const ui = useUi()
  const { setUi, mutate, toast } = useStore.getState()
  const close = () => setUi({ panel: 'none' })
  const copyUp = (buildingId: ID, levelId: ID) => {
    let nid = ''
    mutate((d) => {
      nid = addLevelLike(d, buildingId, levelId)?.id ?? ''
    })
    if (nid) setUi({ buildingId, levelId: nid })
    toast('Level added with the same walls — use Label to name its spaces')
  }
  return (
    <Modal title="Buildings and levels" onClose={close}>
      <div className="col gap16">
        {p.buildings.map((b) => {
          const levels = [...b.levels].sort((a, c) => c.elevation - a.elevation)
          return (
            <div key={b.id} className="card tight">
              <div className="row" style={{ marginBottom: 8 }}>
                <Building2 size={17} color="var(--accent)" />
                <input
                  className="input grow"
                  style={{ height: 34, fontWeight: 650 }}
                  value={b.name}
                  aria-label="Building name"
                  onChange={(e) =>
                    mutate((d) => {
                      const x = d.buildings.find((q) => q.id === b.id)
                      if (x) x.name = e.target.value
                    }, `bname${b.id}`)
                  }
                />
                {p.buildings.length > 1 && (
                  <button
                    className="icon-btn sm"
                    title="Delete building"
                    onClick={() => {
                      useStore.getState().select({ t: 'building', id: b.id })
                      close()
                      void deleteSelection()
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              {levels.map((l) => {
                const on = ui.buildingId === b.id && ui.levelId === l.id
                const tag = levelTags(b).get(l.id)
                const setL = (fn: (x: (typeof b.levels)[number]) => void, key: string) =>
                  mutate((d) => {
                    const x = d.buildings.find((q) => q.id === b.id)?.levels.find((q) => q.id === l.id)
                    if (x) fn(x)
                  }, key)
                return (
                  <div key={l.id} className={`tree-row ${on ? 'on' : ''}`} style={{ paddingLeft: 6, gap: 6, flexWrap: 'wrap', height: 'auto', minHeight: 40, paddingTop: 4, paddingBottom: 4 }} onClick={() => setUi({ buildingId: b.id, levelId: l.id, selection: null })}>
                    <button className={`level-tag ${on ? 'on' : ''}`} title={on ? 'Showing this level' : 'Show this level'} aria-label={`Show ${l.name}`} aria-pressed={on}>
                      {tag}
                    </button>
                    <input
                      className="input"
                      style={{ height: 32, minWidth: 0, flex: '1 1 120px' }}
                      value={l.name}
                      aria-label="Level name"
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setL((x) => void (x.name = e.target.value), `ln${l.id}`)}
                    />
                    <label className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 4 }} title="Floor level above ground" onClick={(e) => e.stopPropagation()}>
                      FFL
                      <NumInput className="input mini" value={l.elevation} dp={2} allowEmpty={false} onChange={(v) => v !== undefined && setL((x) => void (x.elevation = v), `le${l.id}`)} />
                    </label>
                    <label className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 4 }} title="Ceiling height" onClick={(e) => e.stopPropagation()}>
                      H
                      <NumInput className="input mini" value={l.height} dp={2} min={1.5} allowEmpty={false} onChange={(v) => v !== undefined && setL((x) => void (x.height = v), `lh${l.id}`)} />
                    </label>
                    <button
                      className="icon-btn sm"
                      title="Add a level above with the same rooms"
                      onClick={(e) => {
                        e.stopPropagation()
                        copyUp(b.id, l.id)
                      }}
                    >
                      <Copy size={14} />
                    </button>
                    {b.levels.length > 1 && (
                      <button
                        className="icon-btn sm"
                        title="Delete level"
                        onClick={async (e) => {
                          e.stopPropagation()
                          if (!(await confirmDialog('Delete this level?', 'Its rooms, points, boards and assets will be removed. You can undo this.'))) return
                          mutate((d) => removeLevel(d, b.id, l.id))
                          const nb = useStore.getState().project?.buildings.find((x) => x.id === b.id)
                          if (nb) setUi({ buildingId: nb.id, levelId: nb.levels[0].id, selection: null })
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                )
              })}
              <button
                className="btn sm ghost"
                style={{ marginTop: 6 }}
                onClick={() => {
                  let nid = ''
                  mutate((d) => {
                    nid = addLevel(d, b.id)?.id ?? ''
                  })
                  if (nid) setUi({ buildingId: b.id, levelId: nid })
                }}
              >
                <Plus size={15} /> Add level
              </button>
              <button className="btn sm ghost" style={{ marginTop: 6, marginLeft: 6 }} onClick={() => setUi({ buildingId: b.id, levelId: ui.buildingId === b.id ? ui.levelId : b.levels[0].id, panel: 'roof' })}>
                <RoofIcon size={15} /> {b.roof ? roofSummary(b) : 'Add a roof'}
              </button>
            </div>
          )
        })}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn"
            onClick={() => {
              let bid = ''
              let lid = ''
              mutate((d) => {
                const b = addBuilding(d)
                bid = b.id
                lid = b.levels[0].id
              })
              setUi({ buildingId: bid, levelId: lid, selection: null })
            }}
          >
            <Plus size={16} /> Add building
          </button>
          <button
            className="btn"
            onClick={() => {
              setUi({ tool: 'site', mode: '2d', panel: 'none' })
            }}
          >
            <LandPlot size={16} /> Arrange the site
          </button>
        </div>
        <div className="tiny faint">FFL is the finished floor level in metres above the building datum; H is the floor-to-ceiling height.</div>
      </div>
    </Modal>
  )
}
