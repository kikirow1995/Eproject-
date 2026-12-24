// The tools of the plan. They are always on the screen: down the side on a
// laptop or a tablet, along the bottom on a phone — gathered there under a few
// tabs so that none of them is ever off the edge — and can be folded away to a
// single button when the whole screen is wanted for the drawing.

import { Box, BrickWall, CirclePlay, ChevronsDown, ChevronsLeft, CircuitBoard, DoorOpen, Ellipsis, Hammer, House, Image as ImageIcon, LandPlot, Lightbulb, MousePointer2, Pentagon, Plug, RectangleHorizontal, Route, Ruler, Spline, Square, Tag, Trees, TriangleAlert, Undo2, Wrench, Zap } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { isLuminaire } from '../model/catalog'
import { ensureGrounds } from '../model/site'
import { useProject, useStore, useUi, type Tool } from '../model/store'
import { openTourMenu } from '../tour/state'
import { useIsPhone } from '../ui/kit'
import { sayRoom } from '../ui/room'
import { RoofIcon } from './Roof'

const StairsIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 20h5v-5h5v-5h5V5h3" />
  </svg>
)

const RooflightIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 20 13 4l8.5 13" />
    <path d="m13.5 9 4 6" strokeWidth={4.5} />
  </svg>
)
const DormerIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 21 12.5 4l3.5 5" />
    <path d="M10.5 12.5h10.5M12 12.5V21h7.5v-8.5" />
  </svg>
)

export type ToolGroup = 'select' | 'build' | 'garden' | 'elec' | 'more'

export interface ToolDef {
  id: Tool
  label: string
  icon: ReactNode
  hint: string
  group: ToolGroup
}

export const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 size={19} />, hint: '', group: 'select' },
  { id: 'ground', label: 'Garden', icon: <Trees size={19} />, hint: 'Choose below what to lay, then tap each corner of it', group: 'garden' },
  { id: 'road', label: 'Road', icon: <Route size={19} />, hint: 'Tap along the line of the road, then Finish. Choose below between a road, a footpath and a car park or yard', group: 'garden' },
  { id: 'wall', label: 'Wall', icon: <BrickWall size={19} />, hint: 'Tap corner to corner to draw walls — closed areas become spaces', group: 'build' },
  { id: 'room', label: 'Room', icon: <Square size={19} />, hint: 'Drag out a room — rooms snap to each other and share walls', group: 'build' },
  { id: 'poly', label: 'Shape', icon: <Pentagon size={19} />, hint: 'Tap each corner of the room, then Finish', group: 'build' },
  { id: 'door', label: 'Door', icon: <DoorOpen size={19} />, hint: 'Tap a wall to fit a door', group: 'build' },
  { id: 'window', label: 'Window', icon: <RectangleHorizontal size={19} />, hint: 'Tap a wall to fit a window', group: 'build' },
  { id: 'rooflight', label: 'Skylight', icon: <RooflightIcon />, hint: 'Tap the slope to let a window into the roof', group: 'build' },
  { id: 'dormer', label: 'Dormer', icon: <DormerIcon />, hint: 'Tap the slope where the front of the dormer is to stand', group: 'build' },
  { id: 'stairs', label: 'Stairs', icon: <StairsIcon />, hint: 'Pick a shape, then tap where the bottom step is — or drag from it in the direction you climb', group: 'build' },
  { id: 'label', label: 'Label', icon: <Tag size={19} />, hint: 'Tap a space to name it — or drag a box for an open area', group: 'build' },
  { id: 'trace', label: 'Trace', icon: <ImageIcon size={19} />, hint: '', group: 'build' },
  { id: 'point', label: 'Electrics', icon: <Plug size={19} />, hint: '', group: 'elec' },
  { id: 'board', label: 'Board', icon: <CircuitBoard size={19} />, hint: '', group: 'elec' },
  { id: 'connect', label: 'Cable', icon: <Spline size={19} />, hint: 'Tap the item the cable starts at, then where it ends. For your own route, tap each corner on the way or drag to draw it — and choose below where each stretch runs', group: 'elec' },
  { id: 'asset', label: 'Asset', icon: <Box size={19} />, hint: 'Tap where the asset is', group: 'more' },
  { id: 'obs', label: 'Note', icon: <TriangleAlert size={19} />, hint: 'Tap where the defect or note applies', group: 'more' },
  { id: 'measure', label: 'Measure', icon: <Ruler size={19} />, hint: 'Drag between two places to measure', group: 'more' },
  { id: 'site', label: 'Site', icon: <LandPlot size={19} />, hint: 'Tap a building, then drag it to where it stands · its panel has its name and which way it is turned', group: 'more' },
]

/** Tools that work on a wall looked at square-on. */
export const WALL_TOOLS: Tool[] = ['select', 'point', 'board', 'connect', 'asset']
/** Tools for the fabric of a building: no use out on the grounds. */
export const STRUCTURE: Tool[] = ['wall', 'room', 'poly', 'door', 'window', 'rooflight', 'dormer', 'stairs', 'label', 'trace']
/** Tools for the slopes of a roof: only for an attic, which has no storey above it for stairs to go to. */
const SLOPES: Tool[] = ['rooflight', 'dormer']
/** Tools for the ground out of doors: no use inside a building. */
export const OUTDOORS: Tool[] = ['road', 'ground']

const GROUPS: { id: ToolGroup; label: string; icon: ReactNode }[] = [
  { id: 'build', label: 'Build', icon: <Hammer size={19} /> },
  { id: 'garden', label: 'Garden', icon: <Trees size={19} /> },
  { id: 'elec', label: 'Electrics', icon: <Zap size={19} /> },
  { id: 'more', label: 'More', icon: <Ellipsis size={19} /> },
]

/** The building last worked in, to go back to from the garden. */
let lastIndoors: { buildingId: string; levelId: string } | undefined

/** Out into the garden — the grounds of a site — making it the first time it is wanted. */
function goOutdoors(tool: Tool = 'ground', more: Partial<ReturnType<typeof useStore.getState>['ui']> = {}) {
  const st = useStore.getState()
  if (!st.project) return
  if (!st.project.buildings.some((b) => b.grounds)) st.mutate((d) => void ensureGrounds(d))
  const g = useStore.getState().project?.buildings.find((b) => b.grounds)
  if (!g) return
  st.setUi({ mode: '2d', buildingId: g.id, levelId: g.levels[0].id, tool, selection: null, face: 'plan', pickWall: false, dockGroup: 'garden', ...more })
}

/** Back indoors: to the building last worked in. */
function goIndoors() {
  const st = useStore.getState()
  const p = st.project
  if (!p) return
  const real = p.buildings.filter((b) => !b.grounds)
  const b = real.find((x) => x.id === lastIndoors?.buildingId) ?? real[0]
  if (!b) return
  const l = b.levels.find((x) => x.id === lastIndoors?.levelId) ?? b.levels[0]
  st.setUi({ buildingId: b.id, levelId: l.id, tool: 'select', selection: null, dockGroup: undefined })
}

/** Whether the screen is too short for a column of tools: a phone on its side. */
function useShort(): boolean {
  const q = '(max-height: 520px)'
  const [short, setShort] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(q).matches : false))
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setShort(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return short
}

interface Btn {
  key: string
  label: string
  icon: ReactNode
  on?: boolean
  title?: string
  disabled?: boolean
  tour?: string
  sep?: boolean
  act: () => void
}

/** Buttons in a column that takes a second column, and a third, when there is not the height for one. `fits`: how many go in a column. */
function Column({ items, fits, seps }: { items: Btn[]; fits: number; seps?: boolean }) {
  // each line between two groups takes up a little of the height as well
  const lines = seps ? items.filter((b) => b.sep).length * 0.2 : 0
  const one = items.length + lines <= fits
  const cols = Math.max(one ? 1 : 2, Math.ceil(items.length / Math.floor(fits)))
  const each = Math.ceil(items.length / cols)
  return (
    <div className={`dock-col ${one ? 'one' : ''}`} style={one ? undefined : { gridTemplateRows: `repeat(${each}, auto)` }}>
      {items.map((b) => (
        <span key={b.key} style={{ display: 'contents' }}>
          {seps && one && b.sep && <div className="tool-sep" />}
          <ToolBtn b={b} />
        </span>
      ))}
    </div>
  )
}

function ToolBtn({ b, tab }: { b: Btn; tab?: boolean }) {
  return (
    <button className={`tool ${tab ? 'tab' : ''} ${b.on ? 'on' : ''}`} onClick={b.act} title={b.title ?? b.label} aria-pressed={b.on} disabled={b.disabled} data-tour={b.tour}>
      {b.icon}
      <span>{b.label}</span>
    </button>
  )
}

export function Dock({ onWall, onGrounds }: { onWall: boolean; onGrounds: boolean }) {
  const p = useProject()
  const ui = useUi()
  const past = useStore((s) => s.past.length)
  const { setUi, undo } = useStore.getState()
  const phone = useIsPhone()
  const short = useShort()
  const ref = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(600)
  const isSite = p.kind === 'site'
  /** Along the bottom, or down the side. */
  const bar = phone
  /** Under tabs, where there is not the room for every tool at once. */
  const grouped = phone || short
  const shut = !!ui.dockShut

  useEffect(() => {
    if (!onGrounds) lastIndoors = { buildingId: ui.buildingId, levelId: ui.levelId }
  }, [onGrounds, ui.buildingId, ui.levelId])

  // Everything else that floats over the plan keeps clear of the dock: it says how much room it is taking.
  useLayoutEffect(() => {
    const el = ref.current
    const ws = el?.closest('.workspace') as HTMLElement | null
    if (!el || !ws) return
    const tell = () => {
      sayRoom(ws)
      setRoom(ws.clientHeight)
    }
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    ro.observe(ws)
    return () => {
      ro.disconnect()
      sayRoom(ws, el)
    }
  }, [bar])

  const attic = !!p.buildings.find((b) => b.id === ui.buildingId)?.levels.find((l) => l.id === ui.levelId)?.attic
  const usable = (t: ToolDef) => (onWall ? WALL_TOOLS.includes(t.id) : onGrounds ? !STRUCTURE.includes(t.id) : !OUTDOORS.includes(t.id) && (attic ? t.id !== 'stairs' : !SLOPES.includes(t.id)))
  const tools = TOOLS.filter(usable)
  const active = TOOLS.find((t) => t.id === ui.tool) ?? TOOLS[0]
  const pick = (t: Tool) => setUi({ tool: t, chainFrom: undefined })
  const gardenName = isSite ? 'Grounds' : 'Garden'
  /** Out of doors the lights have a button of their own, and it is that one that is lit with a light in hand. */
  const lights = onGrounds && ui.tool === 'point' && isLuminaire(ui.placeKind)
  const houseName = isSite ? 'Buildings' : 'House'

  const btn = (t: ToolDef): Btn => {
    const pillar = onGrounds && t.id === 'board'
    // the rest of the electrics out of doors: with a light in hand it is put down for the first thing that is not one
    const act = onGrounds && t.id === 'point' && isLuminaire(ui.placeKind) ? () => setUi({ tool: 'point', placeKind: 'hook-up', chainFrom: undefined }) : () => pick(t.id)
    return { key: t.id, label: pillar ? 'Pillar' : t.id === 'ground' && isSite ? 'Ground' : t.label, icon: t.icon, on: ui.tool === t.id && !(ui.panel === 'roof') && !(lights && t.id === 'point'), title: pillar ? 'Feeder pillar' : t.id === 'trace' ? 'Trace a drawing: put a photo or a PDF under the plan and draw over it' : t.label, tour: `tool-${t.id}`, act }
  }
  const roofBtn: Btn = { key: 'roof', label: 'Roof', icon: <RoofIcon />, on: ui.panel === 'roof', tour: 'tool-roof', act: () => setUi({ panel: 'roof', tool: 'select', chainFrom: undefined }) }
  const lightsBtn: Btn = { key: 'lights', label: 'Lights', icon: <Lightbulb size={19} />, on: lights, title: 'Garden lights', tour: 'tool-lights', act: () => setUi({ tool: 'point', placeKind: isSite ? 'lamp-post' : 'spike-light', chainFrom: undefined }) }
  const outBtn: Btn = { key: 'out', label: gardenName, icon: <Trees size={19} />, title: `Go out to the ${gardenName.toLowerCase()}: lawns, patios, decking, fences and outdoor lights`, tour: 'tab-garden', sep: true, act: () => goOutdoors() }
  const inBtn: Btn = { key: 'in', label: houseName, icon: <House size={19} />, title: 'Back indoors', tour: 'tab-house', sep: true, act: goIndoors }
  const foldBtn: Btn = {
    key: 'fold',
    label: 'Hide',
    icon: bar ? <ChevronsDown size={19} /> : <ChevronsLeft size={19} />,
    title: 'Fold the tools away — one button brings them back',
    tour: 'dock-fold',
    act: () => setUi({ dockShut: true }),
  }
  const demoBtn: Btn = { key: 'demo', label: 'Demo', icon: <CirclePlay size={19} />, title: 'Guided demo — watch how everything is done', tour: 'demo', act: () => void openTourMenu() }
  const undoBtn: Btn = { key: 'undo', label: 'Undo', title: ui.drawing ? 'Back one corner' : 'Undo', icon: <Undo2 size={19} />, disabled: !past && !ui.drawing, tour: 'undo', act: undo }

  /** The tools of one group, as they stand here. */
  const inGroup = (g: ToolGroup): Btn[] => {
    const list = tools.filter((t) => t.group === g).map(btn)
    if (g === 'build' && !onWall && !onGrounds) list.splice(Math.max(0, list.findIndex((b) => b.key === 'label')), 0, roofBtn)
    if (g === 'garden' && onGrounds) list.push(lightsBtn)
    // on a phone the top bar has no room for it
    if (g === 'more' && phone) list.push(demoBtn)
    return list
  }

  const fits = Math.max(3, (room - 30) / 46)

  if (shut)
    return (
      <div ref={ref} className={`float toolbar dock ${bar ? 'dk-bar' : 'dk-side'} dk-shut`}>
        <button className="tool" onClick={() => setUi({ dockShut: false })} title="Show the tools" aria-label="Show the tools" data-tour="dock-open">
          <Wrench size={19} />
          <span>Tools</span>
        </button>
        {ui.tool !== 'select' && (
          <button className="tool on" onClick={() => setUi({ dockShut: false })} title={`${active.label} — show the tools`}>
            {active.icon}
            <span>{active.label}</span>
          </button>
        )}
        {bar && (
          <button className="tool" onClick={undo} disabled={!past && !ui.drawing} aria-label={ui.drawing ? 'Back one corner' : 'Undo'}>
            <Undo2 size={19} />
            <span>Undo</span>
          </button>
        )}
      </div>
    )

  if (!grouped) {
    // every tool, straight down the side
    const flat: Btn[] = []
    let last: ToolGroup | undefined
    for (const t of tools) {
      const b = btn(t)
      if (last && last !== t.group) b.sep = true
      last = t.group
      flat.push(b)
      if (t.id === (attic ? 'dormer' : 'stairs') && !onWall) flat.push(roofBtn)
    }
    if (onGrounds) flat.push(lightsBtn)
    if (!onWall) flat.push(onGrounds ? inBtn : outBtn)
    flat.push({ ...foldBtn, sep: true })
    return (
      <div ref={ref} className="float toolbar dock dk-side dk-flat" data-tour="dock">
        <Column items={flat} fits={fits} seps />
      </div>
    )
  }

  // Under tabs. The row of tools shown is the one last asked for, or else the one the tool in hand belongs to.
  const here = GROUPS.filter((g) => (g.id === 'garden' ? onGrounds : inGroup(g.id).length > 0))
  const asked = ui.dockGroup
  const open: ToolGroup | undefined = asked === 'none' ? undefined : here.some((g) => g.id === asked) ? (asked as ToolGroup) : active.group !== 'select' && here.some((g) => g.id === active.group) ? active.group : undefined
  const tabs: Btn[] = [
    { key: 'select', label: 'Select', icon: <MousePointer2 size={19} />, on: ui.tool === 'select' && ui.panel !== 'roof', tour: 'tool-select', act: () => setUi({ tool: 'select', chainFrom: undefined, dockGroup: 'none' }) },
    ...here.map(
      (g): Btn => ({
        key: g.id,
        label: g.id === 'garden' ? gardenName : g.label,
        icon: g.icon,
        on: open === g.id,
        tour: `tab-${g.id}`,
        act: () => setUi({ dockGroup: open === g.id ? 'none' : g.id }),
      }),
    ),
    ...(onWall ? [] : [onGrounds ? { ...inBtn, sep: false } : { ...outBtn, sep: false }]),
    undoBtn,
    foldBtn,
  ]
  const row = open ? inGroup(open) : []
  if (bar)
    return (
      <div ref={ref} className="float toolbar dock dk-bar dk-grouped" data-tour="dock">
        {row.length > 0 && (
          <div className="dock-row" role="group" aria-label={GROUPS.find((g) => g.id === open)?.label}>
            {row.map((b) => (
              <ToolBtn key={b.key} b={b} />
            ))}
          </div>
        )}
        <div className="dock-tabs" role="tablist" aria-label="Tools">
          {tabs.map((b) => (
            <ToolBtn key={b.key} b={b} tab />
          ))}
        </div>
      </div>
    )
  return (
    <div ref={ref} className="float toolbar dock dk-side dk-grouped" data-tour="dock">
      <Column items={tabs} fits={fits} />
      {row.length > 0 && (
        <>
          <div className="dock-div" />
          <Column items={row} fits={fits} />
        </>
      )}
    </div>
  )
}
