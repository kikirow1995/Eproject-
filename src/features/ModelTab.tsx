import { BrickWall, Building2, ChevronDown, ClipboardPlus, Copy, Eye, EyeOff, Frame, Grid2x2, Image as ImageIcon, LandPlot, Layers as LayersIcon, Lightbulb, ListFilter, Network, PanelBottom, PanelTop, Plug, Plus, Route, Search, Square, SquareDashed, Trash2, Trees, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { fetchTheRest, soon, twice } from '../ui/lazy'
import { StairShapePicker } from './StairShapes'
import { ConservatoryBar, MadeOf } from './Conservatory'
import { PartsBar } from './Parts'
import { OpeningBar } from './Openings'
import { AtticRow, RoofIcon, RoofSheet } from './Roof'
import { CablePen } from './CablePick'
import { another, Dock, IN_HAND, OUTDOORS, STRUCTURE, takeUp, TOOLS, WALL_TOOLS } from './Dock'
import { GROUND_KIND, GROUND_KINDS, laidOut } from '../model/ground'
import { roofSummary } from '../geom/roof'
import { ratedAs } from '../elec/bs7671'
import { calcAll } from '../elec/calc'
import { atticOf, storeys } from '../geom/attic'
import { fmtM, goingUp, levelTags, theStorey } from '../geom/geom'
import { ceilingJoists, floorJoists, floorType } from '../geom/voids'
import { deleteLevel, deleteSelection } from '../model/actions'
import { ROOM_TYPES, pointKind } from '../model/catalog'
import { faceAt, faceFor, faceOf, type Face } from '../model/faces'
import { ASSET_TYPES, ROAD_KINDS, buildingCode, setBuildingCode } from '../model/site'
import { addBuilding, addLevel, addLevelLike, circuitRef, inWords, outsideLike, plural, severalBuildings, wallsLike } from '../model/ops'
import { copyFloor } from '../model/copying'
import { placeHint } from '../model/place'
import { ARROWS, nudge, paceOf } from '../model/placing'
import { WALL_THICKNESS } from '../model/rooms'
import { addBasement, levelOf, setStoreyHeight } from '../model/storeys'
import { partHint } from '../model/putup'
import { chooseLayers, readOnly, useProject, useStore, useUi, type Layers, type Mode, type Tool } from '../model/store'
import type { Building, GroundKind, ID, JoistDir, Level, RouteMode } from '../model/types'
import { ElevationView, WallHead } from '../plan/ElevationView'
import { BackToWalk } from '../three/BackToWalk'
import { PlanView } from '../plan/PlanView'
import { DRAGGED } from '../plan/tools'
import { DrawingPicker, pickDrawing } from '../plan/Tracing'
import { dialogOpen, Drawer, Modal, NumInput, overPage, PHONE, Seg, SIDEWAYS, Toggle } from '../ui/kit'
import { nextOnDrawing } from '../platform/back'
import { useKept } from '../platform/kept'
import { allFine } from '../ui/Heed'
import { sayRoom } from '../ui/room'
import { SizeInput } from '../ui/size'
import { anotherBuilding, CopyCard, type FloorCopy } from './CopyBits'
import { DiagramHud } from './Diagram'
import { useSeen } from './faultList'
import { useScene } from './scene'
import { litFrom, newJob } from './explaining'
import { SceneBar, ScenePanel } from './ScenePanel'
import { aboutPicked } from './ShowThis'
import { LegStrip, OnlyStrip, sceneHint } from './SceneStrips'
import { leaveRound } from './goRound'
import { OperateHud } from './Operate'
import { setOperate } from '../model/operate'
import { Inspector } from './Inspector'
import { OutsidePrompt } from './Wiring'
import { LabelSheet } from './LabelSheet'
import { ItemTray, PalettePanel } from './ItemTray'
import { NewCircuitModal } from './NewCircuit'
import { UndoRedo } from '../ui/Undo'
import { useRole } from '../account/state'
import { OTHER } from '../model/wishes'
import { OfferBar, WishBar, WishTray } from './Wishes'
import { PopUp } from '../ui/ErrorBoundary'
import { BUILT_HINT, builtInHand, closeThings, menuUp, openThings } from './things'
import { putting } from '../model/atHand'

const Propose = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/Propose'))) : undefined
const Coming3D = () => <div className="canvas-fill row center muted">Loading 3D…</div>
// the biggest part of the app by far, and wanted only by somebody with a building to look at: it comes last of all, and is there by the time 3D is pressed
const View3D = soon(() => import('../three/View3D').then((m) => m.View3D), Coming3D, () => !!useStore.getState().project && !useStore.getState().project!.only)
// what it goes by is a good part of the rules: it comes when somebody goes round what they found
const RoundBar = soon(() => import('./Round').then((m) => m.RoundBar), () => null, () => !!useStore.getState().project && !useStore.getState().project!.shared)

/** What is shown of the menu of furniture until it is here. */
const MenuToCome = () => (
  <div className={`float things ${window.matchMedia(PHONE).matches ? 'foot' : window.matchMedia(SIDEWAYS).matches ? 'side' : 'beside'}`}>
    <div className="row" style={{ padding: '6px 4px 6px 14px' }}>
      <span className="grow small muted">Fetching the furniture…</span>
      <button className="icon-btn" onClick={closeThings} aria-label="Put the menu away">
        <X size={18} />
      </button>
    </div>
  </div>
)
const ThingsPanel = soon(() => import('./ThingsPanel').then((m) => m.default), MenuToCome, () => !!useStore.getState().project && !readOnly(useStore.getState()))

// with the pictures of them in it, which are drawn as those of the furniture are
const StructureBar = soon(() => import('./Structure').then((m) => m.default), () => <div className="built-bar" />, () => !!useStore.getState().project && !readOnly(useStore.getState()))

/** What a storey can be looked at as: its plan, its ceiling, what is under its floor, or any one wall. */
const FACES: { id: Face; label: string; short: string; icon: ReactNode; title: string }[] = [
  { id: 'plan', label: 'Floor plan', short: 'Plan', icon: <Grid2x2 size={15} />, title: 'The storey from above' },
  { id: 'ceiling', label: 'Ceiling', short: 'Ceiling', icon: <PanelTop size={15} />, title: 'What runs above the ceiling — and where each cable comes up into it' },
  { id: 'floor', label: 'Underfloor', short: 'Underfloor', icon: <PanelBottom size={15} />, title: 'What runs under the floor — and where each cable comes down into it' },
  { id: 'wall', label: 'Wall', short: 'Wall', icon: <BrickWall size={15} />, title: 'One wall, square-on: put things at the height you want and draw cables up, down and along it' },
]

const WALL_HINT: Partial<Record<Tool, string>> = {
  select: 'Tap something on the wall, then drag it along, up or down',
  point: 'Tap the wall where it goes — at the height you want',
  board: 'Tap the wall where the board goes',
  connect: 'Tap the item the cable starts at — or a loose end to carry it on',
  asset: 'Tap the wall where the asset is: its middle goes at the height you tap',
}

/** What to do with a tool where it is not done as it is on the plan. */
const HINT_3D: Partial<Record<Tool, string>> = {
  wall: 'Tap the floor from corner to corner',
  room: 'Drag a room out on the floor',
  area: 'Drag a box on the floor, or tap each corner, and name it',
  poly: 'Tap the floor at each corner of the room, then Finish',
  stairs: 'Choose a shape, then tap where the bottom step is — or drag from it the way you climb',
  measure: '',
}
/** With a tool that is drawn with, the view is turned another way than usual. */
const turnWith = (mode: Mode) => {
  const fingers = window.matchMedia('(pointer: coarse)').matches
  return `${fingers ? 'Use two fingers' : 'Hold the right mouse button'} to ${mode === 'walk' ? 'look round' : fingers ? 'move or turn the view' : 'turn the view'}`
}

const LEG_CHIPS: { value: RouteMode; label: string; title: string }[] = [
  { value: 'auto', label: 'Usual place', title: 'Wherever a cable to these would normally go — worked out for you' },
  { value: 'ceiling', label: 'Ceiling', title: 'In the void above this storey’s ceiling' },
  { value: 'floor', label: 'Under floor', title: 'In the void under this storey’s floor' },
  { value: 'wall', label: 'In wall', title: 'Buried in the wall, level, at the height chosen' },
  { value: 'direct', label: 'Surface', title: 'Clipped to the surface or in trunking, at the height chosen' },
]

export function ModelTab() {
  const p = useProject()
  const ui = useUi()
  const ro = useStore(readOnly)
  // somebody who can only look is told what a tap does until they have tapped something: after that it would only be in the way
  const [tip, setTip] = useKept('tap-tip', 'on', ['on', 'off'])
  const told = ro && ui.mode === '2d' && !!ui.selection && tip === 'on'
  useEffect(() => {
    if (told) setTip('off')
  })
  // the pages were fetched before there was a job to look at: 3D is fetched now that there is
  useEffect(() => void fetchTheRest(), [])
  // a customer with an account can show what they would like on their own copy, and send it
  const role = useRole()
  const proposes = !!Propose && role === 'customer' && !!p.shared
  const { setUi } = useStore.getState()
  const [newCircuit, setNewCircuit] = useState(false)
  const building = p.buildings.find((b) => b.id === ui.buildingId) ?? p.buildings[0]
  const level = building?.levels.find((l) => l.id === ui.levelId) ?? building?.levels[0]
  const onGrounds = !!building?.grounds
  const grounds = p.buildings.find((b) => b.grounds)
  const isSite = p.kind === 'site'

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
      if (st.ui.screen !== 'project' || st.ui.tab !== 'model' || dialogOpen()) return
      // while the 3D is only being looked at there are no tools
      if (st.ui.calm && e.key !== 'Escape') return
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'd' && !readOnly(st) && another(st.ui.selection)) return e.preventDefault()
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') {
        const next = overPage() ?? nextOnDrawing()
        if (next) next()
        else if (st.ui.looking) leaveRound()
        else if (st.ui.target) st.setUi({ target: undefined, highlightCables: [] })
        return
      }
      if (readOnly(st)) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.ui.selection) {
        e.preventDefault()
        void deleteSelection()
        return
      }
      // the furniture in hand, or the piece that is picked, goes round a quarter turn: the other way with Shift
      if (e.key.toLowerCase() === 'r' && (st.ui.tool === 'asset' ? st.ui.placeLib : st.ui.tool === 'select' && st.ui.selection?.t === 'asset')) return putting()?.turnHand(e.shiftKey ? -1 : 1)
      // on foot the arrows and the letters are for walking about with
      if (st.ui.mode === 'walk') return
      // with a job up there are no tools to take up
      if (st.ui.through && (st.ui.through.edit || !useScene.getState().folded)) return
      if (e.key.toLowerCase() === 'f') return openThings()
      const way = ARROWS[e.key]
      if (way) {
        // in the panel they go up and down it; and in 3D it is for the view to say which way is across the screen
        if (st.ui.mode === '2d' && st.ui.tool === 'select' && !el?.closest('.inspector') && nudge(way[0], way[1], paceOf(e))) e.preventDefault()
        return
      }
      const t = TOOLS.find((x) => x.key === e.key.toLowerCase())?.id
      // looking at a wall, only the tools that work on one
      if (t && (st.ui.mode !== '2d' || st.ui.face !== 'wall' || WALL_TOOLS.includes(t))) takeUp(t)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // out on the grounds there are no walls to draw; indoors there are no roads
  useEffect(() => {
    // and above an attic there is only the roof: no stairs go up from it
    if (onGrounds ? STRUCTURE.includes(ui.tool) : OUTDOORS.includes(ui.tool) || (!!level?.attic && (ui.tool === 'stairs' || ui.tool === 'conservatory' || ui.tool === 'part' || ui.tool === 'garage'))) setUi({ tool: 'select' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onGrounds, !!level?.attic, ui.tool])
  // Choosing lights is done with the Select tool: any other tool ends it.
  useEffect(() => {
    if (ui.pickGroup && ui.tool !== 'select') setUi({ pickGroup: undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.tool, ui.pickGroup])

  // The wall being looked at, if there is one to look at.
  const face: Face = !onGrounds && ui.tool !== 'site' ? ui.face : 'plan'
  const wallFace = face === 'wall' && level ? faceOf(level, ui.elev) : undefined
  const onWall = ui.mode === '2d' && !!wallFace
  useEffect(() => {
    // the wall has gone — another storey, out on the grounds, the wall taken down: back to the plan
    if (ui.face === 'wall' && !wallFace) setUi({ face: 'plan' })
    else if (onWall && !WALL_TOOLS.includes(ui.tool)) setUi({ tool: 'select' })
    if (ui.pickWall && (ui.mode !== '2d' || onGrounds || ui.tool === 'site')) setUi({ pickWall: false })
    // drawn on a ceiling or under a floor, a cable runs there
    if (ui.mode === '2d' && (face === 'ceiling' || face === 'floor') && ui.tool === 'connect' && ui.cableRoute !== face) setUi({ cableRoute: face, cableH: undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.face, !!wallFace, onWall, ui.tool, ui.mode, onGrounds, ui.pickWall, ui.cableRoute, face])

  // A wall belongs to its storey: going to another one (from the menu, or to something found there) goes back to the plan.
  const seen = useRef({ level: level?.id, elev: ui.elev })
  useEffect(() => {
    const was = seen.current
    seen.current = { level: level?.id, elev: ui.elev }
    if (level && was.level !== level.id && was.elev === ui.elev && ui.face === 'wall') setUi({ face: 'plan' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level?.id, ui.elev, ui.face])

  // in a copy that is only to look at there are no tools to say how much room there is; and it is said again in going from the plan to 3D
  const holder = useRef<HTMLDivElement>(null)
  const there = !!building && !!level
  useLayoutEffect(() => {
    const el = holder.current
    if (!el) return
    const tell = () => sayRoom(el)
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    return () => ro.disconnect()
  }, [there, ui.mode])

  if (!building || !level)
    return (
      <div className="page">
        <div className="page-inner">
          <div className="card col" style={{ gap: 10 }}>
            <div className="bold">There is no building here to show</div>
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
  const tool = TOOLS.find((t) => t.id === ui.tool)
  const voidFace = is2d && (face === 'ceiling' || face === 'floor') ? face : null
  /** A job is being made: what there is to point out is along the bottom, in place of what goes with a tool. */
  const making = !!ui.through?.edit && !ui.operate
  const toolBar =
    !ui.operate && (!!builtInHand(ui) || ui.tool === 'room' || ui.tool === 'poly' || (ui.tool === 'asset' && !ui.placeLib) || ui.tool === 'wall' || ui.tool === 'conservatory' || ui.tool === 'part' || ui.tool === 'door' || ui.tool === 'garage' || ui.tool === 'window' || ui.tool === 'stairs' || (ui.tool === 'connect' && !onWall) || ui.tool === 'road' || ui.tool === 'ground' || (ui.tool === 'site' && isSite))
  /** The storey has walls to look at, and a ceiling and a floor. */
  const showFaces = is2d && !onGrounds && ui.tool !== 'site' && (level.rooms.length > 0 || (level.walls ?? []).length > 0)

  /**
   * Look at the storey another way. A wall is asked for each time — tap the one wanted — unless what is
   * selected is itself on a wall (an item fixed to one, a door or window in one, or the wall itself).
   */
  const lookAt = (next: Face) => {
    if (next !== 'wall') {
      setUi({ face: next, pickWall: false, ...(next !== 'plan' && ui.tool === 'connect' ? { cableRoute: next, cableH: undefined } : {}) })
      return
    }
    // already choosing: give it up. Already at a wall: choose another
    if (ui.pickWall) return setUi({ pickWall: false })
    if (onWall) return setUi({ face: 'plan', pickWall: true, selection: null })
    const sel = ui.selection
    const it = sel?.t === 'point' ? p.points.find((x) => x.id === sel.id) : sel?.t === 'board' ? p.boards.find((x) => x.id === sel.id) : undefined
    let w = it && it.levelId === level.id && (sel?.t === 'board' || pointKind((it as { kind: string }).kind).mount === 'wall') ? faceFor(level, it) : undefined
    if (!w && sel?.t === 'wall') {
      const wl = (level.walls ?? []).find((x) => x.id === sel.id)
      // from the side a room is on, if there is one
      if (wl) {
        const mid = { x: (wl.a.x + wl.b.x) / 2, y: (wl.a.y + wl.b.y) / 2 }
        const L = Math.hypot(wl.b.x - wl.a.x, wl.b.y - wl.a.y) || 1
        const n = { x: (-(wl.b.y - wl.a.y) / L) * 0.2, y: ((wl.b.x - wl.a.x) / L) * 0.2 }
        const sides = [faceAt(level, { x: mid.x + n.x, y: mid.y + n.y }, 0.3), faceAt(level, { x: mid.x - n.x, y: mid.y - n.y }, 0.3)]
        w = sides.find((f) => f && !f.out) ?? sides.find((f) => !!f)
      }
    }
    if (!w && sel?.t === 'opening') {
      const o = level.openings.find((x) => x.id === sel.id)
      if (o) {
        const n = { x: -Math.sin(o.angle) * 0.2, y: Math.cos(o.angle) * 0.2 }
        const sides = [faceAt(level, { x: o.x + n.x, y: o.y + n.y }, 0.3), faceAt(level, { x: o.x - n.x, y: o.y - n.y }, 0.3)]
        w = sides.find((f) => f && !f.out) ?? sides.find((f) => !!f)
      }
    }
    if (!w) return setUi({ face: 'plan', pickWall: true, selection: null })
    setUi({
      face: 'wall',
      elev: w,
      pickWall: false,
      tool: WALL_TOOLS.includes(ui.tool) ? ui.tool : 'select',
      // a ceiling light cannot go on a wall: hold a socket instead
      ...(pointKind(ui.placeKind).mount !== 'wall' && ui.placeKind !== OTHER ? { placeKind: 'socket2' } : {}),
    })
  }
  /** Adding electrical items, on the plan or in 3D. */
  const wishing = ui.tool === 'wish'
  const shownRound = ui.mode === 'walk' && !!ui.round
  const tray = ui.tool === 'point' || ui.tool === 'board' || wishing
  const hiddenCount = Object.values(ui.hidden).filter(Boolean).length + (ui.solo ? 1 : 0)
  const solo = ui.solo ? p.circuits.find((c) => c.id === ui.solo) : undefined

  let hint = ro ? (tip === 'on' ? 'Tap anything to see what it is and what was measured there' : '') : (tool?.hint ?? '')
  if (tray) hint = placeHint(ui.tool === 'board' ? 'board' : ui.placeKind, !is2d, onGrounds, ui.placeH?.kind === ui.placeKind ? ui.placeH.h : undefined)
  if (!is2d && !ro) hint = HINT_3D[ui.tool] ?? hint
  if (ui.placePart || ui.tool === 'conservatory') hint = partHint() ?? hint
  const built = builtInHand(ui)
  if (onWall) hint = wishing ? (ui.placeKind === OTHER ? hint : (WALL_HINT.point ?? '')) : ro ? '' : (WALL_HINT[ui.tool] ?? '')
  else if (voidFace && ui.tool === 'select')
    hint = voidFace === 'ceiling' ? 'Above the ceiling. Runs up here are drawn in full, the rest dotted — a dot marks where each comes up a wall' : 'Under the floor. Runs down here are drawn in full, the rest dotted — a dot marks where each comes down'
  else if (voidFace && ui.tool === 'connect')
    hint = `Tap the item the cable starts at — or a loose end. What you draw here runs ${voidFace === 'ceiling' ? 'above the ceiling' : 'under the floor'}`
  if (built) hint = BUILT_HINT[built]
  // the same in every view, and for a customer on a copy that is only to look at
  if (ui.through || ui.tool === 'explain') hint = making ? sceneHint(p, ui) : ''
  // the menu says it, beside what is in hand
  const menu = !ro && !ui.operate && menuUp(ui)
  if (menu) hint = ''
  // with a drawing under it there is something to look at, and the card would be in the way
  const empty = !onGrounds && (!level.underlay || !!level.underlay.hidden) && level.rooms.length === 0 && (level.walls ?? []).length === 0 && (level.stairs ?? []).length === 0 && ui.tool === 'select' && !menu && !ui.through
  // the storey nearest to an empty one, the one below first, that has walls to start it from
  const like = empty ? [...building.levels].filter((l) => !l.attic && (l.walls.length > 0 || l.rooms.length > 0)).sort((a, b) => Math.abs(a.elevation - level.elevation) - Math.abs(b.elevation - level.elevation) || a.elevation - b.elevation)[0] : undefined
  /** Start an empty storey off with something of that one. */
  const startFrom = (what: (from: Level, to: Level) => void, said: string) => {
    const s = useStore.getState()
    s.mutate((d) => {
      const [from, to] = [like?.id, level.id].map((id) => (id ? levelOf(d, building.id, id)?.l : undefined))
      if (from && to) what(from, to)
    })
    s.toastUndo(said)
  }
  /** A job can be begun from wherever somebody is looking, where nothing else is being done there. What is picked is what it is about. */
  const newOne = !ro && ui.tool === 'select' && !ui.through && !ui.only && !ui.operate && !ui.looking && !shownRound && !ui.cableDraft && !ui.pickWall && !empty
  const begin = () => void newJob({ lit: [litFrom(p, aboutPicked(ui.selection))].filter((x) => !!x) })
  // on foot it would be in the way of the garden itself
  const bareGrounds = ui.mode !== 'walk' && onGrounds && ui.tool === 'select' && !ui.through && !(p.roads ?? []).length && !(p.ground ?? []).length && !p.points.some((x) => x.buildingId === building.id) && !p.boards.some((x) => x.buildingId === building.id)

  return (
    <>
      <div className="topbar">
        <button className="icon-btn" onClick={() => setUi({ explorer: true })} aria-label="Find" title="Find anything and go to it  ( / )" data-tour="find">
          <Search size={19} />
        </button>
        <button className="btn ghost level-btn" onClick={() => setUi({ panel: 'levels' })} title="Buildings and storeys" aria-label={`Buildings and storeys — ${building.name}, ${level.name}`}>
          <Building2 size={16} className="desk-only" style={{ flex: '0 0 auto' }} />
          <span className="ellipsis">
            {onGrounds ? (
              building.name
            ) : (
              <>
                <span className="desk-only">
                  {isSite && <b style={{ color: 'var(--accent)', marginRight: 6 }}>{buildingCode(p, building)}</b>}
                  {building.name} ·{' '}
                </span>
                {level.name}
              </>
            )}
          </span>
          <ChevronDown size={14} style={{ flex: '0 0 auto' }} />
        </button>
        <span className="grow desk-only" />
        <Seg<Mode>
          value={ui.mode}
          // on the plan of a copy that is only to look at there is nothing to put the tape measure down with
          onChange={(m) => setUi({ mode: m, tool: IN_HAND.includes(ui.tool) && !(ro && m === '2d' && ui.tool === 'measure') ? ui.tool : 'select' })}
          options={[
            { value: '2d', label: 'Plan' },
            { value: '3d', label: '3D' },
            { value: 'walk', label: 'Walk' },
          ]}
        />
        <span className="grow tb-gap" />
        {newOne && (
          <button className="btn primary job-top" onClick={begin} title="A new job on this build, shown scene by scene" data-tour="job-new">
            <ClipboardPlus size={17} /> New job
          </button>
        )}
        {/* the tools have it to hand on a phone */}
        <UndoRedo className={ui.operate ? '' : 'desk-only'} />
        <button className={`icon-btn ${hiddenCount ? 'on' : ''}`} onClick={() => setUi({ panel: 'circuits' })} aria-label="Filter circuits" title="Show or hide circuits">
          <ListFilter size={18} />
        </button>
        {/* the wiring is not lost when it was put out of sight on another day */}
        <button className={`icon-btn ${ui.layers.cables && ui.layers.points ? '' : 'on'}`} onClick={() => setUi({ panel: 'layers' })} aria-label="Layers" title={ui.layers.cables && ui.layers.points ? 'Layers' : `Layers — ${ui.layers.points ? 'cables' : ui.layers.cables ? 'accessories' : 'cables and accessories'} not shown`}>
          <LayersIcon size={18} />
        </button>
      </div>

      {hiddenCount > 0 && !ui.looking && (
        <div className="only-bar" role="status">
          <EyeOff size={15} />
          <span className="grow ellipsis">{solo ? `Showing only ${solo.name}` : `${hiddenCount} circuit${hiddenCount === 1 ? ' is' : 's are'} hidden`}</span>
          <button className="btn sm" onClick={() => setUi({ solo: undefined, hidden: {}, highlightCables: [] })}>
            Show all
          </button>
        </div>
      )}
      {/* not while being shown round the rooms, which has arrows of its own */}
      {ui.legFrom && !ui.through && <LegStrip from={ui.legFrom} />}
      {ui.only && !ui.through && <OnlyStrip lit={ui.only.lit} />}
      {!ro && !shownRound && !ui.through && <WishBar />}
      {p.shared && !shownRound && !ui.through && <OfferBar onQuote={proposes ? (o) => void import('../account/papers').then((m) => m.openPaper(o)) : undefined} />}
      <div ref={holder} className={`workspace ${toolBar || making ? 'has-wirebar' : ''} ${ui.through && !shownRound ? 'has-scene' : ''} ${making ? 'making-scene' : ''} ${tray ? 'has-tray' : ''} ${is2d ? 'plan2d' : ''} ${ui.mode === 'walk' ? 'walking' : ''} ${showFaces ? 'has-faces' : ''} ${onWall ? 'face-wall' : ''} ${ui.operate ? 'operating' : ''} ${ui.tool !== 'select' ? 'tool-out' : ''}`}>
        {is2d ? (
          onWall ? (
            <ElevationView />
          ) : (
            <PlanView />
          )
        ) : (
          <Suspense fallback={<Coming3D />}>
            <View3D />
          </Suspense>
        )}

        {proposes && !ui.operate && (
          <Suspense fallback={null}>
            <Propose />
          </Suspense>
        )}
        {!ro && !ui.operate && <Dock onWall={onWall} onGrounds={onGrounds} />}

        {showFaces && (
          <div className="float facebar" role="group" aria-label="What to look at">
            <div className="seg faces">
              {FACES.map((fc) => {
                const on = ui.pickWall ? fc.id === 'wall' : onWall ? fc.id === 'wall' : face === fc.id || (face === 'wall' && fc.id === 'plan')
                return (
                  <button key={fc.id} className={on ? 'on' : ''} aria-pressed={on} onClick={() => lookAt(fc.id)} title={fc.title}>
                    {fc.icon}
                    <span className="desk-only">{fc.label}</span>
                    <span className="phone-only">{fc.short}</span>
                  </button>
                )
              })}
            </div>
            {onWall && <WallHead />}
          </div>
        )}
        <BackToWalk />
        {/* where there is no room for it along the top */}
        {newOne && !ui.selection && !ui.diagram && ui.panel === 'none' && (
          <button className="job-pill" onClick={begin} title="A new job on this build, shown scene by scene" data-tour="job-pill">
            <ClipboardPlus size={16} /> New job
          </button>
        )}

        {(is2d || !ro || wishing || ui.tool === 'explain') && hint && !ui.selection && !ui.cableDraft && !ui.pickWall && !ui.operate && (
          <div className="float hint">
            {hint}
            {!is2d && !ro && DRAGGED.has(ui.tool) && <div className="muted">{turnWith(ui.mode)}</div>}
          </div>
        )}

        {is2d && building.levels.length > 1 && ui.tool !== 'site' && !onWall && (
          <div className="float levelpills" role="group" aria-label="Storey">
            {[...building.levels]
              .sort((a, c) => goingUp(c, a))
              .map((l) => (
                <button key={l.id} className={l.id === level.id ? 'on' : ''} title={l.name} aria-label={l.name} aria-pressed={l.id === level.id} onClick={() => setUi({ levelId: l.id, selection: null })}>
                  {levelTags(building).get(l.id)}
                </button>
              ))}
          </div>
        )}

        {bareGrounds && !ro && (
          <div className="float start-card">
            <div className="bold" style={{ fontSize: 15, marginBottom: 6 }}>
              {isSite ? 'The grounds of the site' : 'The garden'}
            </div>
            <div className="muted small" style={{ marginBottom: 12 }}>
              {isSite
                ? 'Everything out of doors goes here: roads, paths and car parks, lighting columns and bollards, feeder pillars, charge posts and gates — and the cables in the ground between them and the buildings.'
                : 'Everything out of doors goes here: the lawn, a patio, decking, beds, a pond, steps and banks at different heights, fences and hedges — and the garden lights, outdoor sockets and the cables buried between them and the house.'}
            </div>
            <div className="row center" style={{ gap: 8, flexWrap: 'wrap' }}>
              {isSite ? (
                <>
                  <button className="btn primary" onClick={() => setUi({ tool: 'road' })}>
                    <Route size={16} /> Draw a road
                  </button>
                  <button className="btn" onClick={() => setUi({ tool: 'point', placeKind: 'lamp-post' })}>
                    <Plug size={16} /> Stand a lighting column
                  </button>
                </>
              ) : (
                <>
                  <button className="btn primary" onClick={() => setUi({ tool: 'ground', groundKind: 'lawn', groundLevel: undefined })}>
                    <Trees size={16} /> Lay the lawn
                  </button>
                  <button className="btn" onClick={() => setUi({ tool: 'point', placeKind: 'spike-light' })}>
                    <Plug size={16} /> Garden lights
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {empty && !ro && (
          <div className="float start-card">
            <div className="bold" style={{ fontSize: 15, marginBottom: 6 }}>
              {level.name} is empty
            </div>
            <div className="muted small" style={{ marginBottom: 12 }}>
              {like
                ? `Lay it out however you like: draw it from nothing, or start with the outside walls or all the rooms of ${theStorey(like)}.`
                : 'Start with the walls: tap from corner to corner and every area they close in becomes a space you can label. Or drag out whole rooms and they snap together. Open plan? Mark out each area and name it: it needs no walls.'}
            </div>
            <div className="row center" style={{ gap: 8, flexWrap: 'wrap' }}>
              {like && (
                <button className="btn primary" onClick={() => startFrom(outsideLike, `Outside walls as on ${theStorey(like)}, with one open space inside. Draw walls to divide it up`)}>
                  <Frame size={16} /> Just the outside walls
                </button>
              )}
              <button className={`btn ${like ? '' : 'primary'}`} onClick={() => setUi({ tool: 'wall' })}>
                <BrickWall size={16} /> Draw walls
              </button>
              <button className="btn" onClick={() => setUi({ tool: 'room' })}>
                <Square size={16} /> Drag out a room
              </button>
              <button className="btn" onClick={() => setUi({ tool: 'area' })} title="For somewhere open plan: draw round each part of it and name it">
                <SquareDashed size={16} /> Mark out areas
              </button>
              {like && (
                <button className="btn" onClick={() => startFrom(wallsLike, `The same rooms as ${theStorey(like)}. Use Label to name them`)}>
                  <Copy size={16} /> The same rooms
                </button>
              )}
              <button className="btn" onClick={pickDrawing}>
                <ImageIcon size={16} /> Trace a drawing
              </button>
            </div>
          </div>
        )}

        {making && !shownRound && <SceneBar />}
        {ui.through && !shownRound && <ScenePanel />}
        {toolBar && (
          <div className="float wirebar">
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
                <select className="input" style={{ height: 36, width: 'auto', minWidth: 150 }} value={ui.wallThickness} onChange={(e) => setUi({ wallThickness: Number(e.target.value) })} aria-label="Wall thickness">
                  {WALL_THICKNESS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <MadeOf bar value={ui.wallMake} onChange={(wallMake) => setUi({ wallMake })} />
              </>
            )}
            {ui.tool === 'conservatory' && <ConservatoryBar />}
            {(ui.tool === 'part' || ui.placePart) && <PartsBar outside={onGrounds} />}
            {built && <StructureBar outside={onGrounds} wall={onWall} />}
            {(ui.tool === 'door' || ui.tool === 'garage' || ui.tool === 'window') && !ui.placePart && !built && <OpeningBar key={ui.tool} />}
            {ui.tool === 'connect' && <CablePen />}
            {ui.tool === 'connect' && voidFace && (
              <span className="small void-note">
                <i style={{ background: `var(--leg-${voidFace})` }} />
                <span className="desk-only">What you draw here runs {voidFace === 'ceiling' ? 'above this ceiling' : 'under this floor'}. For a stretch on a wall, look at the wall.</span>
                <span className="phone-only">Runs {voidFace === 'ceiling' ? 'above this ceiling' : 'under this floor'}</span>
              </span>
            )}
            {ui.tool === 'connect' && !voidFace && (
              <>
                <span className="small muted" style={{ paddingLeft: 8, flex: '0 0 auto' }}>
                  {ui.cableDraft ? 'Next stretch' : 'Run it'}
                </span>
                {LEG_CHIPS.map((r) => (
                  <button key={r.value} className={`chip leg-chip ${ui.cableRoute === r.value ? 'on' : ''}`} onClick={() => setUi({ cableRoute: r.value })} title={r.title} aria-pressed={ui.cableRoute === r.value}>
                    <i style={{ background: r.value === 'auto' ? 'var(--accent)' : `var(--leg-${r.value})` }} />
                    {r.label}
                  </button>
                ))}
                {(ui.cableRoute === 'wall' || ui.cableRoute === 'direct') && (
                  <select
                    className="input"
                    style={{ height: 36, width: 178, flex: '0 0 auto' }}
                    value={ui.cableH === undefined ? '' : String(ui.cableH)}
                    onChange={(e) => setUi({ cableH: e.target.value === '' ? undefined : Number(e.target.value) })}
                    aria-label="How high the stretch is run"
                  >
                    <option value="">Level with the item</option>
                    <option value="0.15">Skirting — 0.15 m</option>
                    <option value="0.45">Socket height — 0.45 m</option>
                    <option value="1.2">Switch height — 1.2 m</option>
                    <option value="1.8">High level — 1.8 m</option>
                    <option value={String(Math.round((level.height - 0.1) * 100) / 100)}>Top of the wall</option>
                  </select>
                )}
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
            {ui.tool === 'asset' && !ui.placeLib && (
              <>
                <span className="small muted" style={{ paddingLeft: 8, flex: '0 0 auto' }}>
                  Asset
                </span>
                <select className="input" style={{ height: 36, width: 230, minWidth: 150 }} value={ui.placeAsset} onChange={(e) => setUi({ placeAsset: e.target.value })} aria-label="What the asset is">
                  <optgroup label={onGrounds ? 'Out of doors' : 'In a building'}>
                    {ASSET_TYPES.filter((t) => !!t.outdoor === onGrounds).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} — {t.code}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={onGrounds ? 'In a building' : 'Out of doors'}>
                    {ASSET_TYPES.filter((t) => !!t.outdoor !== onGrounds).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} — {t.code}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </>
            )}
            {ui.tool === 'ground' && (() => {
              const gk = GROUND_KIND[ui.groundKind ?? 'lawn']
              return (
                <>
                  <span className="small muted" style={{ paddingLeft: 8, flex: '0 0 auto' }}>
                    Lay
                  </span>
                  <select className="input" style={{ width: 150, minWidth: 116 }} value={gk.id} onChange={(e) => setUi({ groundKind: e.target.value as GroundKind, groundLevel: undefined })} aria-label="What to lay" data-tour="garden-kind">
                    {GROUND_KINDS.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <span className="small muted" style={{ flex: '0 0 auto' }}>
                    {gk.line ? 'Tall' : 'Height'}
                  </span>
                  <span className="with-unit" style={{ width: 96, flex: '0 0 auto' }} data-tour="garden-height">
                    <NumInput className="input" value={Math.round((ui.groundLevel ?? gk.level) * 1000)} dp={0} allowEmpty={false} onChange={(v) => v !== undefined && setUi({ groundLevel: v / 1000 })} title={gk.line ? 'How tall it stands' : 'How far above the ground it is — a minus for below'} />
                    <span className="unit">mm</span>
                  </span>
                </>
              )
            })()}
            {ui.tool === 'road' && (
              <>
                <span className="small muted" style={{ paddingLeft: 8, flex: '0 0 auto' }}>
                  Draw a
                </span>
                {ROAD_KINDS.map((r) => (
                  <button key={r.id} className={`chip ${(ui.roadKind ?? 'road') === r.id ? 'on' : ''}`} onClick={() => setUi({ roadKind: r.id })} aria-pressed={(ui.roadKind ?? 'road') === r.id}>
                    {r.label}
                  </button>
                ))}
              </>
            )}
            {ui.tool === 'site' && isSite && (
              <>
                {ui.selection?.t === 'building' && !p.buildings.find((b) => b.id === (ui.selection as { id: ID }).id)?.grounds && (
                  <button className="btn primary sm" onClick={() => setUi({ tool: 'select', selection: null })}>
                    <Building2 size={15} /> Open {building.name}
                  </button>
                )}
                <button
                  className="btn sm"
                  onClick={() => {
                    let bid = ''
                    useStore.getState().mutate((d) => {
                      bid = addBuilding(d).id
                    })
                    const nb = useStore.getState().project?.buildings.find((b) => b.id === bid)
                    if (nb) setUi({ buildingId: nb.id, levelId: nb.levels[0].id, selection: { t: 'building', id: nb.id } })
                  }}
                >
                  <Plus size={15} /> Building
                </button>
                {grounds && (
                  <>
                    <button className="btn sm" onClick={() => setUi({ buildingId: grounds.id, levelId: grounds.levels[0].id, tool: 'road', selection: null })}>
                      <Route size={15} /> Roads
                    </button>
                    <button className="btn sm" onClick={() => setUi({ buildingId: grounds.id, levelId: grounds.levels[0].id, tool: 'point', placeKind: 'lamp-post', selection: null })}>
                      <Plug size={15} /> Outdoor items
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {tray && !wishing && <ItemTray onNewCircuit={() => setNewCircuit(true)} />}
        {wishing && !ro && <WishTray says="Not on the drawing yet" />}

        {is2d && ui.diagram && <DiagramHud />}
        {is2d && ui.operate && <OperateHud />}
        {is2d && !ui.diagram && !ui.operate && p.circuits.length > 0 && (
          <div className="float diagram-fab" style={{ right: 10, bottom: 'calc(var(--zoombar-h, 126px) + 22px)' }}>
            {p.points.some((x) => x.circuitId) && !onWall && ui.tool === 'select' && (
              <button className="icon-btn" onClick={() => setOperate(true)} title="Work the switches and see the lights come on" aria-label="Work the switches" data-tour="operate">
                <Lightbulb size={18} />
              </button>
            )}
            <button className="icon-btn" onClick={() => setUi({ diagram: true, activeCircuitId: ui.activeCircuitId ?? p.circuits[0].id })} title="Wiring diagram" aria-label="Wiring diagram">
              <Network size={18} />
            </button>
          </div>
        )}

        <Inspector />
        {menu && (
          <PopUp onGone={closeThings}>
            <ThingsPanel />
          </PopUp>
        )}
        {ui.panel === 'circuits' && <CircuitsPanel />}
        {ui.panel === 'layers' && <LayersPanel />}
      </div>
      {ui.looking && !shownRound && !p.shared && !ui.viewAs && <RoundBar />}

      {ui.panel === 'palette' && <PalettePanel />}
      {ui.panel === 'levels' && <LevelsPanel />}
      {ui.panel === 'roof' && <RoofSheet buildingId={building.id} />}
      {ui.labelRoom && <LabelSheet key={ui.labelRoom} roomId={ui.labelRoom} />}
      <DrawingPicker />
      <OutsidePrompt />
      {newCircuit && <NewCircuitModal onClose={() => setNewCircuit(false)} onCreated={() => setUi({ autoWire: false })} />}
    </>
  )
}

// ───────── Circuit filter ─────────

/** Which circuits are drawn. A customer has no mark beside one: that something about it is not met is not for them to be told. */
export function CircuitsPanel() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const res = calcAll(p)
  const lots = useSeen((s) => s.lots)
  const close = () => setUi({ panel: 'none' })
  const allHidden = p.circuits.length > 0 && p.circuits.every((c) => ui.hidden[c.id])
  return (
    <Drawer title="Circuits on show" side="right" onClose={close}>
      <div className="row" style={{ gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => setUi({ hidden: {}, solo: undefined })}>
          <Eye size={15} /> Show all
        </button>
        <button className="btn sm" disabled={allHidden} onClick={() => setUi({ hidden: Object.fromEntries(p.circuits.map((c) => [c.id, true])), solo: undefined })}>
          <EyeOff size={15} /> Hide all
        </button>
        <span className="grow" />
        <Toggle label="Cable runs" checked={ui.layers.cables} onChange={(v) => chooseLayers({ cables: v })} />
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
                <div key={c.id} className={`tree-row ${ui.activeCircuitId === c.id ? 'on' : ''}`} style={{ paddingLeft: 4, opacity: hidden ? 0.7 : 1 }} onClick={() => setUi({ activeCircuitId: c.id })}>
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
                    <div className="two-lines small bold">
                      {circuitRef(p, c)}. {c.name}
                    </div>
                    <div className="tiny muted two-lines">
                      {ratedAs(c.ocpd)} · {c.csa} mm² · {r ? `${r.totalLength.toFixed(0)} m` : ''}
                    </div>
                  </div>
                  {r && r.status !== 'pass' && !p.shared && !allFine(p, r, lots) && <span className={`dot`} style={{ background: r.status === 'fail' ? 'var(--bad)' : r.status === 'open' ? 'var(--faint)' : 'var(--warn)' }} title={r.status === 'fail' ? 'Fails a check' : r.status === 'open' ? 'Not wired back to the board yet' : 'Has a warning'} />}
                  <button
                    className={`btn sm ${ui.solo === c.id ? 'on' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setUi({ solo: ui.solo === c.id ? undefined : c.id, activeCircuitId: c.id })
                    }}
                    title="Show only this circuit"
                  >
                    Only this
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
  { id: 'plain', label: 'As it will look', sub: '3D — the finished build: no cables, names or markers, and white plates on the walls' },
  { id: 'cables', label: 'Cable runs' },
  { id: 'switching', label: 'Switch letters', sub: 'Plan — the same letter on a switch and the lights it works' },
  { id: 'structure', label: 'Joists', sub: 'Plan — which way the joists run. 3D — the floor boards and ceilings lifted to show the joists and the cables among them' },
  { id: 'finishes', label: 'Finishes', sub: 'Plan — floors and the ground in the colours of what has been chosen for them' },
  { id: 'points', label: 'Accessories and boards' },
  { id: 'labels', label: 'Room and point labels' },
  { id: 'assets', label: 'Assets', sub: 'Boilers, panels, machines and other equipment put down from the list' },
  { id: 'furniture', label: 'Furniture and appliances', sub: 'Off, none of it is drawn or tapped, and nothing is in the way when you walk' },
  { id: 'obs', label: 'Observations and notes' },
  { id: 'dims', label: 'Dimensions', sub: 'Plan view' },
  { id: 'allLevels', label: 'Whole building', sub: '3D view — every storey and the roof, rather than a cut-away of the one being worked on' },
  { id: 'roof', label: 'Roofs', sub: '3D — on when walking, and with Whole building' },
  { id: 'outside', label: 'Sky and grass', sub: '3D — off for a plain backdrop and a metre grid' },
  { id: 'ceilings', label: 'Ceilings', sub: '3D walk-through — off to look up into the joists' },
  { id: 'xray', label: 'See-through walls', sub: '3D — follow cables through the fabric' },
]

function LayersPanel() {
  const p = useProject()
  const ui = useUi()
  const { setUi, mutate } = useStore.getState()
  const traced = levelOf(p, ui.buildingId, ui.levelId)?.l
  return (
    <Drawer title="Layers" side="right" onClose={() => setUi({ panel: 'none' })}>
      <div className="col gap12">
        {LAYERS.map((l) => (
          <div key={l.id}>
            <Toggle label={l.label} checked={ui.layers[l.id]} onChange={(v) => chooseLayers({ [l.id]: v })} />
            {l.sub && (
              <div className="tiny faint" style={{ paddingLeft: 50 }}>
                {l.sub}
              </div>
            )}
          </div>
        ))}
        {traced?.underlay && (
          <Toggle
            label={`Drawing under ${traced.name}`}
            checked={!traced.underlay.hidden}
            onChange={(v) =>
              mutate((d) => {
                const u = levelOf(d, ui.buildingId, traced.id)?.l.underlay
                if (u) u.hidden = v ? undefined : true
              })
            }
          />
        )}
      </div>
    </Drawer>
  )
}

// ───────── Buildings & levels ─────────

/** The first line of a building in the list, or of the garden: its name, its code on a site, and a way to be rid of it. */
function BuildingHead({ b, onDelete }: { b: Building; onDelete: () => void }) {
  const p = useProject()
  const { mutate } = useStore.getState()
  const site = p.kind === 'site'
  // a job keeps one building, and a site its grounds
  const spare = b.grounds ? !site : severalBuildings(p)
  const Icon = b.grounds ? LandPlot : Building2
  return (
    <div className="row" style={{ marginBottom: 8 }}>
      <Icon size={17} color="var(--accent)" style={{ flex: '0 0 auto' }} />
      <input
        className="input grow"
        style={{ height: 34, minWidth: 0, fontWeight: 650 }}
        value={b.name}
        aria-label={b.grounds ? 'Name of the garden' : 'Building name'}
        onChange={(e) =>
          mutate((d) => {
            const x = d.buildings.find((q) => q.id === b.id)
            if (x) x.name = e.target.value
          }, `bname${b.id}`)
        }
      />
      {site && (
        <input
          className="input"
          style={{ height: 34, width: 76, fontWeight: 700, textAlign: 'center', flex: '0 0 auto' }}
          value={b.code ?? ''}
          placeholder={buildingCode(p, b)}
          maxLength={6}
          aria-label={`Code for ${b.name}`}
          title="Its assets are numbered under this code"
          onChange={(e) => mutate((d) => setBuildingCode(d, b.id, e.target.value), `bcode${b.id}`)}
        />
      )}
      {spare && (
        <button
          className="icon-btn sm"
          title={`Delete ${b.name}`}
          aria-label={`Delete ${b.name}`}
          onClick={() => {
            onDelete()
            void deleteSelection({ t: 'building', id: b.id })
          }}
        >
          <Trash2 size={15} />
        </button>
      )}
    </div>
  )
}

function LevelsPanel() {
  const p = useProject()
  const ui = useUi()
  const ro = useStore(readOnly)
  const { setUi, mutate, toastUndo } = useStore.getState()
  const close = () => setUi({ panel: 'none' })
  /** Somewhere has been chosen, or a storey made: there it is, with this out of the way. */
  const show = (buildingId: ID, levelId: ID) => setUi({ buildingId, levelId, selection: null, panel: 'none' })
  const [copying, setCopying] = useState<ID>()
  const copyUp = (buildingId: ID, levelId: ID, mirror: boolean, wiring: FloorCopy) => {
    let nid = ''
    mutate((d) => {
      nid = (wiring === 'walls' ? addLevelLike(d, buildingId, levelId)?.id : copyFloor(d, buildingId, levelId, { mirror, wiring })) ?? ''
    })
    if (!nid) return setCopying(undefined)
    show(buildingId, nid)
    toastUndo(wiring === 'walls' ? 'Storey added on top with the same walls. Use Label to name its spaces' : 'Storey added on top, the same as this one')
  }

  // a copy that cannot be changed: just the places to go
  if (ro)
    return (
      <Modal title="Buildings and storeys" onClose={close}>
        <div className="col gap8">
          {p.buildings.map((b) => {
            const tags = levelTags(b)
            return (
              <div key={b.id} className="card tight">
                <div
                  className={`tree-row ${b.grounds && ui.buildingId === b.id ? 'on' : ''}`}
                  style={{ paddingLeft: 6, gap: 8, height: 'auto', minHeight: 40 }}
                  onClick={() => setUi({ buildingId: b.id, levelId: ui.buildingId === b.id ? ui.levelId : b.levels[0].id, selection: null, tool: 'select', panel: 'none' })}
                >
                  {b.grounds ? <LandPlot size={17} color="var(--accent)" style={{ flex: '0 0 auto' }} /> : <Building2 size={17} color="var(--accent)" style={{ flex: '0 0 auto' }} />}
                  <div className="bold grow ellipsis">{b.name}</div>
                  {p.kind === 'site' && <span className="code-chip">{buildingCode(p, b)}</span>}
                </div>
                {!b.grounds &&
                  [...b.levels]
                    .sort((a, c) => goingUp(c, a))
                    .map((l) => {
                      const on = ui.buildingId === b.id && ui.levelId === l.id
                      const n = p.points.filter((x) => x.levelId === l.id).length
                      return (
                        <div key={l.id} className={`tree-row ${on ? 'on' : ''}`} style={{ paddingLeft: 6, gap: 8, minHeight: 40 }} onClick={() => setUi({ buildingId: b.id, levelId: l.id, selection: null, panel: 'none' })}>
                          <span className={`level-tag ${on ? 'on' : ''}`}>{tags.get(l.id)}</span>
                          <div className="grow ellipsis">{l.name}</div>
                          <span className="tiny muted">
                            {l.rooms.length} room{l.rooms.length === 1 ? '' : 's'}
                            {n ? ` · ${n} item${n === 1 ? '' : 's'}` : ''}
                          </span>
                        </div>
                      )
                    })}
              </div>
            )
          })}
        </div>
      </Modal>
    )
  return (
    <Modal title="Buildings and storeys" onClose={close}>
      <div className="col gap16">
        {p.buildings.map((b) => {
          const levels = [...b.levels].sort((a, c) => goingUp(c, a))
          if (b.grounds) {
            const n = p.points.filter((x) => x.buildingId === b.id).length + p.boards.filter((x) => x.buildingId === b.id).length
            const has = [...laidOut(p), ...(n ? [plural(n, 'item')] : [])]
            return (
              <div key={b.id} className="card tight">
                <BuildingHead b={b} onDelete={close} />
                <button className={`tree-row ${ui.buildingId === b.id ? 'on' : ''}`} style={{ paddingLeft: 6, gap: 8, height: 'auto', minHeight: 40, width: '100%', textAlign: 'left' }} onClick={() => setUi({ buildingId: b.id, levelId: b.levels[0].id, selection: null, tool: 'select', panel: 'none' })}>
                  <span className="level-tag">
                    <Trees size={14} />
                  </span>
                  <span className="grow small">{has.length ? `Out of doors: ${inWords(has)}` : 'Out of doors: nothing there yet'}</span>
                </button>
              </div>
            )
          }
          return (
            <div key={b.id} className="card tight">
              <BuildingHead b={b} onDelete={close} />
              {levels.map((l) => {
                const on = ui.buildingId === b.id && ui.levelId === l.id
                const tag = levelTags(b).get(l.id)
                const setL = (fn: (x: (typeof b.levels)[number]) => void, key: string, over = false) =>
                  mutate(
                    (d) => {
                      const x = d.buildings.find((q) => q.id === b.id)?.levels.find((q) => q.id === l.id)
                      if (x) fn(x)
                    },
                    key,
                    over,
                  )
                return (
                  <div key={l.id} className={`tree-row level-row ${on ? 'on' : ''}`} style={{ paddingLeft: 6, gap: 6, flexWrap: 'wrap', height: 'auto', minHeight: 40, paddingTop: 4, paddingBottom: 4 }} onClick={() => show(b.id, l.id)}>
                    <button className={`level-tag ${on ? 'on' : ''}`} title={on ? 'Showing this storey' : 'Show this storey'} aria-label={`Show ${l.name}`} aria-pressed={on}>
                      {tag}
                    </button>
                    <input
                      className="input"
                      style={{ height: 32, minWidth: 0, flex: '1 1 120px' }}
                      value={l.name}
                      aria-label="Storey name"
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setL((x) => void (x.name = e.target.value), `ln${l.id}`)}
                    />
                    {l.attic && (
                      <span className="tiny muted" title="Its floor and its height follow the roof">
                        Under the roof · {fmtM(l.height, 1)} to the ridge
                      </span>
                    )}
                    {!l.attic && <><label className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 4 }} title="Floor level above ground" onClick={(e) => e.stopPropagation()}>
                      FFL
                      <SizeInput className="input mini" value={l.elevation} onChange={(v, visit) => setL((x) => void (x.elevation = v), `le${l.id}:${visit}`, true)} />
                    </label>
                    <label className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 4 }} title="Ceiling height — the storeys above go up or down with it" onClick={(e) => e.stopPropagation()}>
                      H
                      <SizeInput
                        className="input mini"
                        value={l.height}
                        min={0.5}
                        onChange={(v, visit) =>
                          mutate(
                            (d) => {
                              const x = levelOf(d, b.id, l.id)
                              if (x) setStoreyHeight(d, x.b, x.l, v)
                            },
                            `lh${l.id}:${visit}`,
                            true,
                          )
                        }
                      />
                    </label></>}
                    <div className="level-fabric" onClick={(e) => e.stopPropagation()}>
                      <label className="tiny muted">
                        Floor
                        <select className="input mini" style={{ width: 'auto' }} value={floorType(b, l)} aria-label={`${l.name} floor`} onChange={(e) => setL((x) => void (x.floor = e.target.value as 'timber' | 'solid'), `lf${l.id}`)}>
                          <option value="timber">Timber on joists</option>
                          <option value="solid">Solid (concrete)</option>
                        </select>
                      </label>
                      {floorType(b, l) === 'timber' && (
                        <label className="tiny muted">
                          Joists
                          <select className="input mini" style={{ width: 'auto' }} value={floorJoists(l)} aria-label={`${l.name} floor joists run`} onChange={(e) => setL((x) => void (x.joists = e.target.value as JoistDir), `lj${l.id}`)}>
                            <option value="x">Left to right</option>
                            <option value="y">Front to back</option>
                          </select>
                        </label>
                      )}
                      {levels[0].id === l.id && !l.attic && (
                        <label className="tiny muted">
                          Ceiling joists
                          <select className="input mini" style={{ width: 'auto' }} value={ceilingJoists(l)} aria-label={`${l.name} ceiling joists run`} onChange={(e) => setL((x) => void (x.ceilingJoists = e.target.value as JoistDir), `lc${l.id}`)}>
                            <option value="x">Left to right</option>
                            <option value="y">Front to back</option>
                          </select>
                        </label>
                      )}
                    </div>
                    {!l.attic && <button
                      className="icon-btn sm"
                      title="Add a storey above with the same rooms"
                      aria-expanded={copying === l.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        setCopying(copying === l.id ? undefined : l.id)
                      }}
                    >
                      <Copy size={14} />
                    </button>}
                    {(l.attic || storeys(b).length > 1) && (
                      <button
                        className="icon-btn sm"
                        title="Delete storey"
                        onClick={(e) => {
                          e.stopPropagation()
                          void deleteLevel(b.id, l.id)
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                    {copying === l.id && (
                      <div style={{ flex: '1 1 100%', minWidth: 0 }} onClick={(e) => e.stopPropagation()}>
                        <CopyCard what="floor" onCopy={(o) => copyUp(b.id, l.id, o.mirror, o.wiring)} />
                      </div>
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
                  if (nid) show(b.id, nid)
                }}
              >
                <Plus size={15} /> Add storey
              </button>
              <button
                className="btn sm ghost"
                style={{ marginTop: 6, marginLeft: 6 }}
                title="Add a storey under the lowest one"
                onClick={() => {
                  let nid = ''
                  mutate((d) => {
                    const x = d.buildings.find((q) => q.id === b.id)
                    if (x) nid = addBasement(x).id
                  })
                  if (nid) show(b.id, nid)
                }}
              >
                <Plus size={15} /> Add basement
              </button>
              <button className="btn sm ghost" style={{ marginTop: 6, marginLeft: 6 }} onClick={() => setUi({ buildingId: b.id, levelId: ui.buildingId === b.id ? ui.levelId : b.levels[0].id, panel: 'roof' })}>
                <RoofIcon size={15} /> {b.roof ? roofSummary(b) : 'Add a roof'}
              </button>
              {!atticOf(b) && (
                <div style={{ display: 'inline-block', marginTop: 6, marginLeft: 6 }}>
                  <AtticRow buildingId={b.id} />
                </div>
              )}
              <button className={`btn sm ghost ${copying === b.id ? 'on' : ''}`} style={{ marginTop: 6, marginLeft: 6 }} aria-expanded={copying === b.id} title="Another building the same" onClick={() => setCopying(copying === b.id ? undefined : b.id)}>
                <Copy size={15} /> Copy building
              </button>
              {copying === b.id && (
                <div style={{ marginTop: 6 }}>
                  <CopyCard what="building" onCopy={(o) => anotherBuilding(b.id, o)} />
                </div>
              )}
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
              show(bid, lid)
            }}
          >
            <Plus size={16} /> Add building
          </button>
          <button
            className="btn"
            onClick={() => {
              setUi({ panel: 'none' })
              takeUp('site')
            }}
          >
            <LandPlot size={16} /> Arrange the site
          </button>
        </div>
        <div className="tiny faint">FFL is the finished floor level: how far that floor is above the ground. H is from the floor to the ceiling. Both are in metres.</div>
      </div>
    </Modal>
  )
}
