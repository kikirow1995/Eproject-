// The tools, the same on the plan, in 3D and on foot. They are always on the screen: down the side on a
// laptop or a tablet, along the bottom on a phone — gathered there under a few
// tabs so that none of them is ever off the edge — and can be folded away to a
// single button when the whole screen is wanted for the drawing.

import { Armchair, Box, BrickWall, CirclePlay, ChevronsDown, ChevronsLeft, CircuitBoard, ClipboardPlus, DoorOpen, Ellipsis, Hammer, HandHelping, Image as ImageIcon, LandPlot, Lightbulb, MousePointer2, Pentagon, Plug, RectangleHorizontal, Route, Ruler, Spline, Square, SquareDashed, StickyNote, Tag, Trees, TriangleAlert, Undo2, Wrench, Zap } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { isLuminaire } from '../model/catalog'
import { ensureGrounds, outsideCalled } from '../model/site'
import { useProject, useStore, useUi, type Tool } from '../model/store'
import type { Selection } from '../model/types'
import { openTourMenu } from '../tour/state'
import { placeIcon } from '../ui/Kind'
import { useIsPhone } from '../ui/kit'
import { sayRoom } from '../ui/room'
import { takesLike } from '../model/doorway'
import { isGarageDoor } from '../model/openstyles'
import { ConservatoryIcon } from './Conservatory'
import { GarageIcon } from './Openings'
import { PartIcon } from './Parts'
import { startExplaining } from './explaining'
import { useScene } from './scene'
import { pickKind } from './ItemTray'
import { RoofIcon } from './Roof'
import { builtInHand, menuUp, moreLike, openThings, takeBuilt } from './things'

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

const PillarIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 4h18M4 20h16M6.5 7.5h11M8 7.5V20M16 7.5V20" />
  </svg>
)
const SectionIcon = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 4h18v16H3z" />
    <path d="M8 8h9v8H8zM8 12h9M12.5 8v4M10.5 12v4M15 12v4" strokeWidth={1.5} />
  </svg>
)

export type ToolGroup = 'select' | 'build' | 'garden' | 'elec' | 'more'

export interface ToolDef {
  id: Tool
  label: string
  icon: ReactNode
  hint: string
  group: ToolGroup
  /** The letter on a keyboard that takes it up. */
  key?: string
}

export const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 size={19} />, hint: '', group: 'select', key: 'v' },
  { id: 'ground', label: 'Garden', icon: <Trees size={19} />, hint: 'Choose below what to lay, then tap each corner of it', group: 'garden' },
  { id: 'road', label: 'Road', icon: <Route size={19} />, hint: 'Tap along the line of the road, then Finish. Choose below between a road, a footpath and a car park or yard', group: 'garden' },
  { id: 'wall', label: 'Wall', icon: <BrickWall size={19} />, hint: 'Tap corner to corner to draw walls — closed areas become spaces', group: 'build', key: 'w' },
  { id: 'room', label: 'Room', icon: <Square size={19} />, hint: 'Drag out a room — rooms snap to each other and share walls', group: 'build', key: 'r' },
  { id: 'poly', label: 'Shape', icon: <Pentagon size={19} />, hint: 'Tap each corner of the room, then Finish', group: 'build', key: 'p' },
  { id: 'conservatory', label: 'Conservatory', icon: <ConservatoryIcon />, hint: 'Tap the outside wall that it goes against', group: 'build', key: 'g' },
  { id: 'door', label: 'Door', icon: <DoorOpen size={19} />, hint: 'Tap a wall to fit a door', group: 'build', key: 'd' },
  { id: 'garage', label: 'Garage door', icon: <GarageIcon />, hint: 'Choose one below, then tap the wall that it goes in', group: 'build', key: 'u' },
  { id: 'window', label: 'Window', icon: <RectangleHorizontal size={19} />, hint: 'Tap a wall to fit a window', group: 'build', key: 'n' },
  { id: 'part', label: 'Ready-made', icon: <PartIcon />, hint: 'Choose a building part below, then tap where it goes', group: 'build', key: 'y' },
  { id: 'rooflight', label: 'Skylight', icon: <RooflightIcon />, hint: 'Tap the slope to let a window into the roof', group: 'build' },
  { id: 'dormer', label: 'Dormer', icon: <DormerIcon />, hint: 'Tap the slope where the front of the dormer is to stand', group: 'build' },
  { id: 'stairs', label: 'Stairs', icon: <StairsIcon />, hint: 'Choose a shape, then tap where the bottom step is — or drag from it the way you climb', group: 'build', key: 's' },
  { id: 'area', label: 'Area', icon: <SquareDashed size={19} />, hint: 'No walls needed: drag a box round part of the floor, or tap each corner of it, and name it', group: 'build', key: 'k' },
  { id: 'label', label: 'Label', icon: <Tag size={19} />, hint: 'Tap a space to name it', group: 'build', key: 'l' },
  { id: 'trace', label: 'Trace', icon: <ImageIcon size={19} />, hint: '', group: 'build' },
  { id: 'point', label: 'Electrics', icon: <Plug size={19} />, hint: '', group: 'elec', key: 'e' },
  { id: 'board', label: 'Board', icon: <CircuitBoard size={19} />, hint: '', group: 'elec', key: 'b' },
  { id: 'connect', label: 'Cable', icon: <Spline size={19} />, hint: 'Tap the item the cable starts at, then where it ends. For your own route, tap each corner on the way or drag to draw it — and choose below where each stretch runs', group: 'elec', key: 'c' },
  { id: 'wish', label: 'Propose', icon: <HandHelping size={19} />, hint: '', group: 'elec', key: 'q' },
  { id: 'asset', label: 'Asset', icon: <Box size={19} />, hint: 'Tap where the asset is', group: 'more', key: 'a' },
  { id: 'obs', label: 'Observation', icon: <TriangleAlert size={19} />, hint: 'For the report: tap the item it is about, or the place', group: 'more', key: 'o' },
  { id: 'note', label: 'Note', icon: <StickyNote size={19} />, hint: 'Tap what it is about: an item, a cable, a wall, a window, the floor, the ceiling, the roof — or any place', group: 'more', key: 't' },
  { id: 'explain', label: 'New job', icon: <ClipboardPlus size={19} />, hint: '', group: 'more', key: 'x' },
  { id: 'measure', label: 'Measure', icon: <Ruler size={19} />, hint: 'Drag between two places to measure', group: 'more', key: 'm' },
  { id: 'site', label: 'Site', icon: <LandPlot size={19} />, hint: 'Tap a building, then drag it to where it stands · its panel has its name and which way it is turned', group: 'more' },
]

/** Tools that work on a wall looked at square-on. */
export const WALL_TOOLS: Tool[] = ['select', 'point', 'board', 'connect', 'asset', 'obs', 'note', 'explain', 'wish']
/** Tools that something in hand goes in with. It stays in hand from the plan to 3D, to be put in from either; what is drawn with is put down. */
export const IN_HAND: Tool[] = ['point', 'board', 'connect', 'conservatory', 'part', 'door', 'garage', 'window', 'asset', 'obs', 'note', 'explain', 'wish', 'measure']
/** Tools for the fabric of a building: no use out on the grounds. */
export const STRUCTURE: Tool[] = ['wall', 'room', 'poly', 'conservatory', 'door', 'garage', 'window', 'rooflight', 'dormer', 'stairs', 'area', 'label', 'trace']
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

/** Take a tool up afresh. Where the buildings of a site stand is seen from over it, and not on foot inside one of them. */
export function takeUp(tool: Tool, more: Partial<ReturnType<typeof useStore.getState>['ui']> = {}) {
  const { ui, setUi } = useStore.getState()
  if (tool === 'explain') return startExplaining()
  // what came out of the menu of furniture goes back into that, and a ready-made piece onto its shelf, and the next door is like no other in particular. The menu is put away for anything that is not furniture
  const back = { placeLib: undefined, placeTints: undefined, placePart: undefined, placeArch: undefined, openingLike: undefined, ...(ui.panel === 'things' && tool !== 'select' && { panel: 'none' as const }) }
  setUi({ tool, chainFrom: undefined, placeH: undefined, ...back, ...(tool === 'site' && ui.mode === 'walk' && { mode: '3d' as const }), ...more })
  // what was said about the last thing done goes: its Undo is not to be under a finger that has begun on the next
  if (tool !== 'select') useStore.setState({ said: undefined })
}

/** Take up another like the one selected: an item goes at the height that one is, and an asset is the same sort of thing. Gives back whether there is a tool for it. */
export function another(sel: Selection): boolean {
  const { project: p, ui, setUi } = useStore.getState()
  const by = <T extends { id: string }>(list: readonly T[] | undefined) => list?.find((x) => x.id === sel?.id)
  if (!p || !sel) return false
  if (sel.t === 'point') {
    const pt = by(p.points)
    if (!pt) return false
    pickKind(pt.kind)
    setUi({ placeH: { kind: pt.kind, h: pt.h } })
    return true
  }
  const kit = sel.t === 'asset' ? by(p.assets) : undefined
  if (kit?.lib) {
    moreLike(kit.id)
    return true
  }
  const o = sel.t === 'opening' ? p.buildings.flatMap((b) => b.levels).map((l) => by(l.openings)).find((x) => x) : undefined
  const tool = sel.t === 'board' || sel.t === 'asset' ? sel.t : o && o.kind !== 'gap' ? (isGarageDoor(o) ? 'garage' : o.kind) : undefined
  // nothing of the building itself goes onto a wall seen square-on
  if (!tool || (ui.mode === '2d' && ui.face === 'wall' && !WALL_TOOLS.includes(tool))) return false
  takeUp(tool)
  setUi({ selection: null, panel: 'none', ...(sel.t === 'asset' ? { placeAsset: kit?.kind ?? 'other' } : {}), ...(o && takesLike(o)) })
  return true
}

/** The building last worked in, to go back to from the garden. */
let lastIndoors: { buildingId: string; levelId: string } | undefined

/** Out into the garden — the grounds of a site — making it the first time it is wanted. */
function goOutdoors(tool: Tool = 'ground', more: Partial<ReturnType<typeof useStore.getState>['ui']> = {}) {
  const st = useStore.getState()
  if (!st.project) return
  if (!st.project.buildings.some((b) => b.grounds)) st.mutate((d) => void ensureGrounds(d))
  const g = useStore.getState().project?.buildings.find((b) => b.grounds)
  if (!g) return
  st.setUi({ buildingId: g.id, levelId: g.levels[0].id, tool, selection: null, face: 'plan', pickWall: false, dockGroup: 'garden', ...more })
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

/** A name too long for the button at the usual size is drawn a little closer, rather than cut short. */
const CLOSER = { fontSize: '0.92em', letterSpacing: '-0.035em' }
/** And the longest of them closer still. */
const CLOSEST = { fontSize: '0.86em', letterSpacing: '-0.045em' }

function ToolBtn({ b, tab }: { b: Btn; tab?: boolean }) {
  const long = b.label.length > 9
  return (
    <button className={`tool ${tab ? 'tab' : ''} ${b.on ? 'on' : ''}`} style={long ? { paddingInline: 0 } : undefined} onClick={b.act} title={b.title ?? b.label} aria-pressed={b.on} disabled={b.disabled} data-tour={b.tour}>
      {b.icon}
      <span style={long ? (b.label.length > 11 ? CLOSEST : CLOSER) : undefined}>{b.label}</span>
    </button>
  )
}

export function Dock({ onWall, onGrounds }: { onWall: boolean; onGrounds: boolean }) {
  const p = useProject()
  const ui = useUi()
  const folded = useScene((x) => !!x.folded)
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
  /** The menu of furniture and equipment is up. */
  const menu = menuUp(ui)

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
  const usable = (t: ToolDef) => (onWall ? WALL_TOOLS.includes(t.id) : onGrounds ? !STRUCTURE.includes(t.id) : !OUTDOORS.includes(t.id) && (attic ? t.id !== 'stairs' && t.id !== 'conservatory' && t.id !== 'part' && t.id !== 'garage' : !SLOPES.includes(t.id)))
  const tools = TOOLS.filter(usable)
  /** What is lit: a door off the shelf of ready-made pieces goes in with the tool for doors, and it is the shelf that it came from. */
  const inUse: Tool = ui.placePart ? 'part' : ui.tool
  /** A pillar, a section of a wall or an arch in hand. */
  const built = builtInHand(ui)
  const walled = built === 'section' || built === 'arch'
  const own = TOOLS.find((t) => t.id === inUse) ?? TOOLS[0]
  const active: ToolDef = built ? { ...own, label: walled ? 'Section' : 'Pillar', icon: walled ? <SectionIcon /> : <PillarIcon />, group: 'build' } : own
  const gardenName = isSite ? 'Grounds' : outsideCalled(p)
  /** Out of doors the lights have a button of their own, and it is that one that is lit with a light in hand. */
  const lights = onGrounds && ui.tool === 'point' && isLuminaire(ui.placeKind)
  const home = !isSite && p.premises === 'domestic'
  const houseName = isSite ? 'Buildings' : home ? 'House' : 'Building'
  const HouseIcon = placeIcon(isSite ? undefined : p.premises)

  /** The shelf of ready-made pieces, with the row of tools put away: there are pictures to choose by, and on a phone not the room for both. */
  const shelfUp = () => {
    takeUp('part')
    setUi({ dockGroup: 'none' })
  }
  const btn = (t: ToolDef): Btn => {
    const pillar = onGrounds && t.id === 'board'
    // the rest of the electrics out of doors: with a light in hand it is put down for the first thing that is not one
    const act = onGrounds && t.id === 'point' && isLuminaire(ui.placeKind) ? () => setUi({ tool: 'point', placeKind: 'hook-up', chainFrom: undefined }) : t.id === 'part' && grouped ? shelfUp : () => takeUp(t.id)
    const says = pillar ? 'Feeder pillar' : t.id === 'explain' ? 'New job: show what needs doing, scene by scene, and send it to whoever is to do it' : t.id === 'wish' ? 'Propose work: show what could go where, and quote for it, without it being on the drawing' : t.id === 'trace' ? 'Trace a drawing: put a photo or a PDF under the plan and draw over it' : t.id === 'select' ? 'Select — then drag a thing, or move it with the arrow keys' : t.label
    return { key: t.id, label: pillar ? 'Feeder' : t.id === 'ground' && !home ? 'Ground' : t.label, icon: t.icon, on: inUse === t.id && !built && !(ui.panel === 'roof') && !(lights && t.id === 'point') && !(menu && (t.id === 'asset' || t.id === 'select')), title: t.key ? `${says}  ( ${t.key.toUpperCase()} )` : says, tour: `tool-${t.id}`, act }
  }
  /** What can be of any size, one button for what holds something up and one for what is on a wall. There are pictures of them all to choose from, and on a phone not the room for the row of tools as well. */
  const takeOne = (id: string) => () => {
    takeBuilt(id)
    if (grouped) setUi({ dockGroup: 'none' })
  }
  const pillarBtn: Btn = { key: 'pillar', label: 'Pillar', icon: <PillarIcon />, on: !!built && !walled, title: 'Pillars, posts and steel columns to hold something up, beams, and ceilings open to the joists', tour: 'tool-pillar', act: takeOne('pillar-square') }
  const sectionBtn: Btn = { key: 'section', label: 'Section', icon: <SectionIcon />, on: walled, title: 'A section of a wall in another brick or render, a frame that stands out of it, and arches', tour: 'tool-section', act: takeOne('wall-section') }
  const thingsBtn: Btn = { key: 'things', label: 'Furniture', icon: <Armchair size={19} />, on: menu, title: 'Furniture and appliances: tables, beds, kitchen units, racking, computers  ( F )', tour: 'tool-things', sep: true, act: () => openThings() }
  const roofBtn: Btn = { key: 'roof', label: 'Roof', icon: <RoofIcon />, on: ui.panel === 'roof', tour: 'tool-roof', act: () => setUi({ panel: 'roof', tool: 'select', chainFrom: undefined }) }
  const lightsBtn: Btn = { key: 'lights', label: 'Lights', icon: <Lightbulb size={19} />, on: lights, title: home ? 'Garden lights' : 'Outside lights', tour: 'tool-lights', act: () => setUi({ tool: 'point', placeKind: isSite ? 'lamp-post' : 'spike-light', chainFrom: undefined }) }
  const outBtn: Btn = { key: 'out', label: gardenName, icon: <Trees size={19} />, title: `Go ${gardenName === 'Outside' ? 'outside' : `out to the ${gardenName.toLowerCase()}`}: lawns, patios, decking, fences and outdoor lights`, tour: 'tab-garden', sep: true, act: () => goOutdoors() }
  const inBtn: Btn = { key: 'in', label: houseName, icon: <HouseIcon size={19} />, title: 'Back indoors', tour: 'tab-house', sep: true, act: goIndoors }
  const foldBtn: Btn = {
    key: 'fold',
    label: 'Hide',
    icon: bar ? <ChevronsDown size={19} /> : <ChevronsLeft size={19} />,
    title: 'Fold the tools away — one button brings them back',
    tour: 'dock-fold',
    act: () => setUi({ dockShut: true }),
  }
  const demoBtn: Btn = { key: 'demo', label: 'Demo', icon: <CirclePlay size={19} />, title: 'Demos: watch how everything is done', tour: 'demo', act: () => void openTourMenu() }
  const undoBtn: Btn = { key: 'undo', label: 'Undo', title: ui.drawing ? 'Back one corner' : 'Undo', icon: <Undo2 size={19} />, disabled: !past && !ui.drawing, tour: 'undo', act: undo }

  /** The tools of one group, as they stand here. */
  const inGroup = (g: ToolGroup): Btn[] => {
    const list = tools.filter((t) => t.group === g).map(btn)
    if (g === 'build' && !onWall && !onGrounds) list.splice(Math.max(0, list.findIndex((b) => b.key === 'area')), 0, pillarBtn, sectionBtn, roofBtn)
    if (g === 'build' && (onWall || onGrounds)) list.push(onWall ? sectionBtn : pillarBtn)
    if (g === 'garden' && onGrounds) list.push(lightsBtn)
    // on a phone the top bar has no room for it
    if (g === 'more' && phone) list.push(demoBtn)
    return list
  }

  const fits = Math.max(3, (room - 30) / 46)

  // while a job is being made or gone through the drawing has the page, and what there is to press is all in the one bar (see ScenePanel.tsx). With
  // its words folded away the tools are there again. On a phone the menu of furniture is where the tools were, with what is needed of them in it
  if (ui.tool === 'explain' || (ui.through && !folded) || (menu && grouped)) return <div ref={ref} hidden className={`float toolbar dock ${bar ? 'dk-bar' : 'dk-side'}`} />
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
      if (t.group === 'more' && last !== 'more') flat.push(thingsBtn)
      last = t.group
      flat.push(b)
      if (t.id === (attic ? 'dormer' : 'stairs') && !onWall) flat.push(pillarBtn, sectionBtn, roofBtn)
      if (t.id === (onWall ? 'select' : 'part') && (onWall || onGrounds)) flat.push(onWall ? sectionBtn : pillarBtn)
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
    ...here.flatMap((g): Btn[] => [
      ...(g.id === 'more' ? [{ ...thingsBtn, sep: false }] : []),
      {
        key: g.id,
        label: g.id === 'garden' ? gardenName : g.label,
        icon: g.icon,
        on: open === g.id,
        tour: `tab-${g.id}`,
        act: () => {
          setUi({ dockGroup: open === g.id ? 'none' : g.id })
          // it is nearly always an item that is wanted: the tray of them comes up with the tools
          if (g.id === 'elec' && open !== 'elec' && active.group !== 'elec') takeUp('point')
        },
      },
    ]),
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
