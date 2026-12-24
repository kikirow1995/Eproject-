import { isStartingBs, MAIN_BS, mainBsOf } from '../certs/mainDevice'
import { ArrowLeftRight, Box, BrickWall, Cable as CableIcon, Grid2x2, Spline, ChevronDown, ChevronUp, ClipboardList, Copy, Ellipsis, FlipHorizontal2, FlipVertical2, Footprints, LandPlot, Link2, MapPin, Network, Plus, RotateCw, Route, Tag, Trash2, Trees, X, Zap } from 'lucide-react'
import { PartRoof, RoofControls, seeRoof, SeeRoof } from './Roof'
import { GardenEditor } from './GardenEditor'
import { andAttics, storeys } from '../geom/attic'
import { newRoofWindow } from '../geom/roofwindows'
import { findRoofWindow, placeInSlope } from '../model/attic'
import { roofForm, roofOver } from '../geom/roof'
import { limitOhm, ReadingInput } from './Reading'
import { CableCores, CableWiring, CorePick, LightCard, RingOffer, RingOpen, SwitchCard, Terminals } from './Wiring'
import { useEffect, useState, type ReactNode } from 'react'
import { holdStill } from '../platform/keyboard'
import { CableCard } from './CablePick'
import { MEASURED_ZS_FACTOR, R20, REF_METHOD, isOpen } from '../elec/bs7671'
import { cableSize, ownSize, sizeText } from '../elec/cables'
import { boardDemand, boardZdb, calcAll, feedsItself, judgeZs, pointExpectations } from '../elec/calc'
import { isExpected, over, putReading, reworkZs } from '../elec/readings'
import { cableLength, nodeName } from '../elec/routes'
import { STAIR_MAX_STEPS, add, bbox, fmtM, mul, norm, polyArea, reverseStair, round, shapeTurns, stairCount, stairLayout, stairRise, stairShape, stairSteps, stairTo, sub, v, type StairShape } from '../geom/geom'
import { floorArea } from '../geom/regions'
import { deleteSelection } from '../model/actions'
import { setAssetType } from '../model/assets'
import { addGrid, assignCircuit, familyOf, wireAuto } from '../model/auto'
import { floorType, roomJoists } from '../geom/voids'
import { ASSET_CATEGORIES, POINT_GROUPS, POINT_KINDS, ROOM_TYPE, ROOM_TYPES, kindName, pointKind } from '../model/catalog'
import { faceAt, faceFor, roomSides, type WallFace } from '../model/faces'
import { legLabel } from '../model/legs'
import { cableMakeup, relay } from '../model/lighting'
import { landTail, removeTail, resumeTail, tailNear } from '../model/placing'
import { addLevelLike, circuitRef, feedBoard, findOpening, findRoom, findStair, findWall, roomContents, rotateStair, sameNode, seatStair, setBoardPhases, syncSpaces, today } from '../model/ops'
import { ASSET_TYPES, ROAD_KIND, ROAD_KINDS, buildingCode, isLinked, setBuildingCode } from '../model/site'
import { swapKind } from '../model/place'
import { readOnly, useProject, useStore, useUi, type Target } from '../model/store'
import type { Asset, Board, Cable, Circuit, ID, JoistDir, ObsCode, Observation, Opening, Point, Project, Road, RoofWindow, RoomType, Selection, Stair, StairTurn } from '../model/types'
import { KindIcon, OBS_COLOR } from '../plan/symbols'
import { useTourFolds } from '../tour/state'
import { Field, Num, Seg, Select, Text, Toggle, fmtOhm, useIsPhone } from '../ui/kit'
import { roomNameOf } from './Diagram'
import { pickKind } from './ItemTray'
import { InfoBody } from './InfoCard'
import { NotesOn } from './NoteBits'
import { PhotosOn } from './Photos'
import { StairGlyph, StairShapePicker, Stepper } from './StairShapes'
import { holdWalls, moveWalls } from '../model/carry'
import { fitOpening, keepOpenings } from '../model/openings'
import { copyRoom } from '../model/copying'
import { CopyCard, RepeatCard } from './CopyBits'
import { WALL_THICKNESS, roomSize, setRoomSize } from '../model/rooms'
import { turnBuilding } from '../model/storeys'
import { BIG_UP, BIG_WALL, Size, Turn } from '../ui/size'
import { Heed } from '../ui/Heed'
import { useFloating } from '../ui/floating'

const act = () => useStore.getState()

/** `of` is what Delete takes away where that may not be what is selected on the plan: a thing opened in a dialog. */
function Actions(props: { target?: Target; of?: Selection; children?: ReactNode }) {
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
      {props.target && (
        <button className="btn sm" onClick={() => act().goTo(props.target!, true)} title="Walk to this in 3D">
          <Footprints size={15} /> Walk to it
        </button>
      )}
      {props.children}
      <span className="grow" />
      <button className="btn sm danger" onClick={() => void deleteSelection(props.of)}>
        <Trash2 size={15} /> Delete
      </button>
    </div>
  )
}

/** Turn to the wall something is on, square-on: there it can be put at any height, and cables drawn up, down and along the wall. */
function SeeOnWall({ at, wall, label }: { at: { buildingId: ID; levelId: ID }; wall: (l: Project['buildings'][number]['levels'][number]) => WallFace | undefined; label?: string }) {
  const p = useProject()
  const ui = useUi()
  const b = p.buildings.find((x) => x.id === at.buildingId)
  const l = b?.levels.find((x) => x.id === at.levelId)
  if (!b || !l || b.grounds) return null
  if (ui.mode === '2d' && ui.face === 'wall')
    return (
      <button className="btn sm" onClick={() => act().setUi({ face: 'plan' })} title="Back to the floor plan">
        <Grid2x2 size={15} /> See it on the plan
      </button>
    )
  const w = wall(l)
  if (!w) return null
  return (
    <button
      className="btn sm"
      onClick={() => act().setUi({ mode: '2d', buildingId: b.id, levelId: l.id, face: 'wall', elev: w, tool: 'select', pickWall: false })}
      title="Look at this wall square-on: set heights exactly, and draw cables up, down and along it"
    >
      <BrickWall size={15} /> {label ?? 'See it on the wall'}
    </button>
  )
}

/** A run left part-way: where it has got to, and what can be done with it. */
function TailEditor({ id }: { id: ID }) {
  const p = useProject()
  const t = (p.tails ?? []).find((x) => x.id === id)
  if (!t) return null
  const near = tailNear(p, id)
  return (
    <>
      <dl className="kv">
        <dt>From</dt>
        <dd>{nodeName(p, t.from)}</dd>
        <dt>Corners</dt>
        <dd>{t.pts.length}</dd>
        <dt>Left</dt>
        <dd>{t.end ? legLabel(p, t.end) : 'In the ceiling void'}</dd>
      </dl>
      <div className="tiny faint">A loose end stays on every drawing — plan, ceiling, under the floor and the wall it is at — until it is carried on to an item or joined to another loose end. With the Cable tool, tap one and then the other to join them.</div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
        {near && (
          <button className="btn sm primary" onClick={() => landTail(id, near)}>
            <Link2 size={15} /> Connect to {nodeName(p, near)}
          </button>
        )}
        <button className={`btn sm ${near ? '' : 'primary'}`} onClick={() => resumeTail(id)}>
          <Spline size={15} /> Carry it on
        </button>
        <span className="grow" />
        <button className="btn sm danger" onClick={() => removeTail(id)}>
          <Trash2 size={15} /> Remove
        </button>
      </div>
    </>
  )
}

export function CircuitSelect(props: { p: Project; value: ID | undefined; onChange: (id: ID | undefined) => void; label?: string; none?: string }) {
  const { p } = props
  return (
    <Field label={props.label ?? 'Circuit'}>
      <select value={props.value ?? ''} onChange={(e) => props.onChange(e.target.value || undefined)}>
        <option value="">{props.none ?? 'Not wired'}</option>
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
      </select>
    </Field>
  )
}

// ───────── Room ─────────

function RoomEditor({ id }: { id: ID }) {
  const p = useProject()
  const [copying, setCopying] = useState(false)
  /** The size last typed that could not be had: the wall would have gone past the next one. */
  const [stopped, setStopped] = useState<'x' | 'y'>()
  const f = findRoom(p, id)
  if (!f) return null
  const { r, l } = f
  const b = p.buildings.find((x) => x.levels.some((q) => q.id === l.id))
  /** `walls` re-works the level's walls and spaces afterwards, for changes that add or remove walls. */
  const set = (fn: (r: NonNullable<ReturnType<typeof findRoom>>['r']) => void, key?: string, walls = false) =>
    act().mutate((d) => {
      const x = findRoom(d, id)
      if (!x) return
      if (!walls) return fn(x.r)
      // with its walls gone, a door that was in one has nothing to be in
      keepOpenings(x.l, () => {
        fn(x.r)
        syncSpaces(x.l)
      })
    }, key)
  const size = roomSize(r)
  const resize = (axis: 'x' | 'y') => (n: number, visit: number) => {
    let went = true
    act().mutate(
      (d) => {
        const x = findRoom(d, id)
        const now = x && roomSize(x.r)[axis === 'x' ? 'width' : 'depth']
        if (x) went = setRoomSize(d, x.b, x.l, x.r, axis, n) || Math.abs((now ?? n) - n) < 0.001
      },
      `rs${axis}${id}:${visit}`,
      true,
    )
    setStopped(went ? undefined : axis)
  }
  const past = 'That would go past the next wall'
  const per = r.poly.reduce((a, q, i) => a + Math.hypot(q.x - r.poly[(i + 1) % r.poly.length].x, q.y - r.poly[(i + 1) % r.poly.length].y), 0)
  const inside = roomContents(p, l.id, l, r.id)
  // a porch, an extension or a wing has a roof of its own to choose
  const over = b && !r.open && r.source !== 'zone' ? roofOver(b, l.id, r.poly) : undefined
  return (
    <>
      <Text
        label={r.source === 'zone' ? 'Area name' : r.source ? 'Space name' : 'Room name'}
        value={r.name}
        onChange={(v) =>
          set((x) => {
            x.name = v
            x.named = true
          }, `rn${id}`)
        }
      />
      <Select
        label="Type"
        value={r.type}
        onChange={(v) =>
          set(
            (x) => {
              x.type = v as RoomType
              if (!x.source) x.open = ROOM_TYPE[v as RoomType].open
            },
            undefined,
            !r.source,
          )
        }
        options={ROOM_TYPES.map((t) => ({ value: t.id, label: t.label }))}
      />
      {(size.width !== undefined || size.depth !== undefined) && (
        <div className="grid c2">
          {size.width !== undefined && <Size label="Width" value={size.width} min={0.3} big={BIG_WALL} hint={stopped === 'x' ? past : 'Moves its right-hand wall'} onChange={resize('x')} />}
          {size.depth !== undefined && <Size label="Depth" value={size.depth} min={0.3} big={BIG_WALL} hint={stopped === 'y' ? past : 'Moves its bottom wall'} onChange={resize('y')} />}
        </div>
      )}
      <dl className="kv">
        <dt>Floor area</dt>
        <dd>{floorArea(l, r).toFixed(1)} m²</dd>
        <dt>{r.open || r.source === 'zone' ? 'Boundary' : 'Wall length'}</dt>
        <dd>{fmtM(per, 1)}</dd>
        <dt>In this room</dt>
        <dd>
          {inside.points.length} points · {inside.boards.length} boards · {inside.assets.length} assets
        </dd>
      </dl>
      {!r.source && <Toggle label="Open area (no walls)" checked={!!r.open} onChange={(v) => set((x) => void (x.open = v), undefined, true)} />}
      {b && floorType(b, l) === 'timber' && !r.open && r.source !== 'zone' && (
        <Field label="Floor joists run" hint={r.joists ? 'Set for this room only.' : 'Following the rest of the floor. Change it here if this room differs.'}>
          <Seg
            value={roomJoists(l, r)}
            onChange={(v) => set((x) => void (x.joists = v as JoistDir))}
            options={[
              { value: 'x', label: 'Left to right' },
              { value: 'y', label: 'Front to back' },
            ]}
          />
        </Field>
      )}
      {b && over && (
        <div className="col gap4">
          <div className="section-title">Roof over this {over.lower ? 'part' : 'wing'}</div>
          <PartRoof buildingId={b.id} part={over} named={false} />
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => seeRoof(b.id)}>
            <Box size={15} /> See it in 3D
          </button>
        </div>
      )}
      {(inside.points.length > 0 || inside.assets.length > 0 || inside.boards.length > 0) && (
        <div className="col gap4">
          <div className="section-title">Contents</div>
          {inside.boards.map((b) => (
            <ItemRow key={b.id} icon={<span className="chip accent">DB</span>} name={b.name} target={{ t: 'board', id: b.id }} />
          ))}
          {inside.assets.map((a) => (
            <ItemRow key={a.id} icon={<span className="chip blue">{a.tag || 'A'}</span>} name={a.name} target={{ t: 'asset', id: a.id }} />
          ))}
          {inside.points.slice(0, 40).map((pt) => {
            const c = p.circuits.find((x) => x.id === pt.circuitId)
            return (
              <ItemRow
                key={pt.id}
                icon={<KindIcon kind={pt.kind} color={c?.color ?? 'var(--muted)'} size={20} />}
                name={pt.label || pointKind(pt.kind).label}
                sub={c ? c.name : 'not wired'}
                target={{ t: 'point', id: pt.id }}
              />
            )
          })}
        </div>
      )}
      <RoomAdd id={id} />
      <Text label="Remarks" value={r.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `rnotes${id}`)} />
      <div className="tiny faint">
        {r.source === 'walls'
          ? 'This space follows the walls around it. To reshape it, tap one of its walls and drag the wall or its ends.'
          : r.source === 'zone'
            ? 'A labelled area with no walls of its own. Drag a corner to reshape it or an edge to push or pull it.'
            : 'Drag a corner to reshape, drag an edge to push or pull the wall, double-tap an edge handle to add a corner.'}
      </div>
      <NotesOn on={{ t: 'room', id }} />
      {copying && (
        <CopyCard
          what="room"
          onCopy={({ mirror, wiring }) => {
            let nid: ID | undefined
            act().mutate((d) => {
              if (wiring !== 'walls') nid = copyRoom(d, id, { mirror, wiring })
            })
            setCopying(false)
            if (!nid) return
            // out of the way, with all of the floor in view: the copy is beside the room or, where there was no space, past the others
            act().setUi({ selection: null, fitNonce: (act().ui.fitNonce ?? 0) + 1 })
            act().toastUndo('Room copied. Tap it, then drag it to where it goes')
          }}
        />
      )}
      <Actions target={{ t: 'room', id }}>
        <button className={`btn sm ${copying ? 'on' : ''}`} aria-expanded={copying} onClick={() => setCopying(!copying)} title="Another room the same, with what is in it">
          <Copy size={15} /> Copy
        </button>
        <button className="btn sm" onClick={() => act().setUi({ labelRoom: id })} title="Pick a name from the list">
          <Tag size={15} /> Label
        </button>
        {!r.open && r.source !== 'zone' && (
          <SeeOnWall
            at={{ buildingId: f.b.id, levelId: f.l.id }}
            label="Look at its walls"
            wall={() => {
              const sides = roomSides(r)
              return sides.length ? { ...sides[0], roomId: r.id, side: 0 } : undefined
            }}
          />
        )}
      </Actions>
    </>
  )
}

const GRID_KINDS = ['downlight', 'light', 'batten', 'smoke']

/** Quick ways to put electrics in a room: pick an item to tap in, or lay lights out in a grid. */
function RoomAdd({ id }: { id: ID }) {
  const [kind, setKind] = useState('downlight')
  const [rows, setRows] = useState(2)
  const [per, setPer] = useState(3)
  const n = rows * per
  const name = kindName(kind).toLowerCase()
  return (
    <div className="col gap4">
      <div className="section-title">Add to this room</div>
      <div className="label-picks">
        {['socket2', 'light', 'switch1', 'smoke'].map((k) => (
          <button key={k} className="label-pick" onClick={() => pickKind(k)} title={`Tap where each ${kindName(k).toLowerCase()} goes`}>
            <KindIcon kind={k} color="var(--text)" size={20} /> {kindName(k)}
          </button>
        ))}
      </div>
      <div className="card tight col gap4">
        <div className="row" style={{ gap: 8 }}>
          <span className="small bold" style={{ flex: '0 0 auto' }}>
            Lay out a grid of
          </span>
          <select className="input grow" style={{ height: 34, minWidth: 0 }} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Item to lay out">
            {GRID_KINDS.map((k) => (
              <option key={k} value={k}>
                {kindName(k)}s
              </option>
            ))}
          </select>
        </div>
        <Stepper label="Rows" value={rows} min={1} max={40} onChange={setRows} />
        <Stepper label="In each row" value={per} min={1} max={40} onChange={setPer} />
        <button
          className="btn primary"
          onClick={() => {
            const st = act()
            let res: { placed: number; circuitName?: string } = { placed: 0 }
            st.mutate((d) => {
              const f = findRoom(d, id)
              if (f) res = addGrid(d, f.b.id, f.l.id, f.r.poly.map((q) => ({ x: q.x, y: q.y })), kind, rows, per, st.ui.autoWire)
            })
            st.toast(
              res.placed
                ? `${res.placed} ${name}${res.placed === 1 ? '' : 's'} added${res.circuitName ? ` on ${res.circuitName}` : st.ui.autoWire && !st.project?.boards.length ? ' — wired when the consumer unit goes in' : ''}`
                : 'Nothing fitted in this room',
            )
          }}
        >
          <Plus size={16} /> Add {n} {name}
          {n === 1 ? '' : 's'}
        </button>
      </div>
    </div>
  )
}

function ItemRow(props: { icon: ReactNode; name: string; sub?: string; target: Target }) {
  return (
    <div className="tree-row" style={{ paddingLeft: 4 }} onClick={() => act().goTo(props.target)}>
      {props.icon}
      <div className="grow ellipsis small">
        {props.name}
        {props.sub && <span className="faint"> · {props.sub}</span>}
      </div>
    </div>
  )
}

// ───────── Wall ─────────

function WallEditor({ id }: { id: ID }) {
  const p = useProject()
  const f = findWall(p, id)
  if (!f) return null
  const { w, l } = f
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)
  const setLength = (len: number, visit: number) =>
    act().mutate(
      (d) => {
        const x = findWall(d, id)
        if (!x || len < 0.1) return
        // stretch from the first end; whatever is joined to the far end goes with it
        const to = add(x.w.a, mul(norm(sub(x.w.b, x.w.a)), len))
        syncSpaces(x.l, moveWalls(d, x.l, holdWalls(d, x.l, [x.w.b]), [v(round(to.x, 0.001), round(to.y, 0.001))]))
      },
      `wlen${id}:${visit}`,
      true,
    )
  const beside = l.rooms.filter((r) => r.source === 'walls' && r.poly.some((q, i) => onSeg(q, r.poly[(i + 1) % r.poly.length], w.a, w.b)))
  return (
    <>
      <Size label="Length" value={L} min={0.1} big={BIG_WALL} onChange={setLength} />
      <Select
        label="Thickness"
        value={w.thickness ?? 0}
        onChange={(t) =>
          act().mutate((d) => {
            const x = findWall(d, id)
            if (x) x.w.thickness = t || undefined
          })
        }
        options={WALL_THICKNESS}
      />
      <dl className="kv">
        <dt>Between</dt>
        <dd>{beside.length ? beside.map((r) => r.name).join(' · ') : 'Not closing anything in yet'}</dd>
      </dl>
      <div className="tiny faint">Drag the wall to move it, or drag either end to stretch or swing it. Walls that meet at a corner stay joined, partitions that stop against it stay against it, and doors, windows and anything fixed to it move with it.</div>
      <Actions />
    </>
  )
}

/** Does the stretch ab lie along the wall cd? */
function onSeg(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, d: { x: number; y: number }) {
  const L = Math.hypot(d.x - c.x, d.y - c.y)
  if (L < 1e-6) return false
  const off = (q: { x: number; y: number }) => Math.abs(((q.x - c.x) * (d.y - c.y) - (q.y - c.y) * (d.x - c.x)) / L)
  const t = (q: { x: number; y: number }) => ((q.x - c.x) * (d.x - c.x) + (q.y - c.y) * (d.y - c.y)) / (L * L)
  if (off(a) > 0.02 || off(b) > 0.02) return false
  return Math.min(Math.max(t(a), t(b)), 1) - Math.max(Math.min(t(a), t(b)), 0) > 0.02 / L
}

// ───────── Stairs ─────────

function StairEditor({ id }: { id: ID }) {
  const p = useProject()
  const f = findStair(p, id)
  if (!f) return null
  const { s, l, b } = f
  const up = stairTo(b, l, s)
  const rise = stairRise(b, l, s)
  const n = stairCount(s, rise)
  const lay = stairLayout(s, n)
  /**
   * `seat` slides the staircase back against the wall beside its bottom steps after a change of shape or width. `over`:
   * a number still being typed, worked out from where the stairs were before the first figure of it.
   */
  const set = (fn: (x: Stair) => void, key?: string, seat = false, over = false) =>
    act().mutate(
      (d) => {
        const x = findStair(d, id)
        if (!x) return
        fn(x.s)
        if (seat) seatStair(x.l, x.s, stairCount(x.s, stairRise(x.b, x.l, x.s)))
      },
      key,
      over,
    )
  const shape = stairShape(s)
  const setShape = (sh: Exclude<StairShape, 'custom'>) =>
    set(
      (x) => {
        const dir = sh.endsWith('left') ? 'left' : 'right'
        const first = x.turns[0]
        if (sh === 'straight') x.turns = []
        else if (sh.startsWith('l')) x.turns = first ? [{ after: first.after, dir, steps: first.steps || 1 }] : shapeTurns(sh, n)
        else {
          const fresh = shapeTurns(sh, n)
          // keep "so many steps, then the turn" if it was already set, as long as steps are left for the way back
          x.turns = first && first.after + 2 <= n - 1 ? [{ after: first.after, dir, steps: first.steps || 1 }, fresh[1]] : fresh
        }
      },
      undefined,
      true,
    )
  const setTurn = (k: number, fn: (t: StairTurn) => void) =>
    set((x) => {
      if (x.turns[k]) fn(x.turns[k])
    }, `sttn${id}${k}`)
  // what each part of the climb is, in the order it is met
  const parts: string[] = []
  const steps = (k: number) => `${k} step${k === 1 ? '' : 's'}`
  lay.runs.forEach((k, i) => {
    if (k > 0) parts.push(steps(k))
    const t = lay.turns[i]
    if (t) parts.push(t.steps === 0 ? `landing carries on ${t.dir}` : t.steps === 1 ? `landing, turn ${t.dir}` : `${t.steps} winders ${t.dir}`)
  })
  const dropped = s.turns.length - lay.turns.length
  const bb = bbox(lay.outline.map((q) => ({ x: (q.x - s.x) * Math.cos(-s.angle) - (q.y - s.y) * Math.sin(-s.angle), y: (q.x - s.x) * Math.sin(-s.angle) + (q.y - s.y) * Math.cos(-s.angle) })))
  return (
    <>
      <Text label="Name" value={s.name} onChange={(v) => set((x) => void (x.name = v), `stn${id}`)} />
      <Field label="Shape">
        <StairShapePicker value={shape} onChange={setShape} />
      </Field>

      {s.turns.map((t, k) => {
        const made = lay.turns[k]
        const follows = k > 0 && t.after === 0
        return (
          <div className="turn-card" key={k}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="bold small">{s.turns.length > 1 ? `Turn ${k + 1}` : 'The turn'}</span>
              <button className="icon-btn sm" onClick={() => set((x) => void x.turns.splice(k, 1), undefined, true)} aria-label="Remove this turn" title="Remove this turn">
                <X size={15} />
              </button>
            </div>
            <Stepper
              label={k === 0 ? 'Steps before the turn' : 'Steps since the last turn'}
              value={t.after}
              min={0}
              max={Math.max(0, n - 2)}
              onChange={(v) =>
                setTurn(k, (x) => {
                  x.after = v
                  // a landing can only carry on level straight after another turn
                  if (v > 0 && x.steps === 0) x.steps = 1
                })
              }
            />
            <Seg<StairTurn['dir']>
              value={t.dir}
              onChange={(v) => setTurn(k, (x) => void (x.dir = v))}
              options={[
                { value: 'left', label: 'Turns left' },
                { value: 'right', label: 'Turns right' },
              ]}
            />
            <Seg<string>
              value={String(t.steps)}
              onChange={(v) => setTurn(k, (x) => void (x.steps = Number(v) as StairTurn['steps']))}
              options={[
                ...(follows ? [{ value: '0', label: 'Same landing' }] : []),
                { value: '1', label: 'Landing' },
                { value: '2', label: '2 winders' },
                { value: '3', label: '3 winders' },
              ]}
            />
            {!made && <div className="tiny" style={{ color: 'var(--warn)' }}>There are not enough steps left for this turn.</div>}
          </div>
        )
      })}
      {s.turns.length < 3 && (
        <button
          className="btn sm"
          style={{ alignSelf: 'flex-start' }}
          onClick={() =>
            set((x) => {
              const last = x.turns[x.turns.length - 1]
              x.turns.push({ after: last ? Math.max(1, Math.min(3, lay.runs[lay.runs.length - 1] - 2)) : Math.min(3, Math.max(0, n - 3)), dir: last?.dir ?? 'left', steps: 1 })
            })
          }
        >
          <Plus size={15} /> {s.turns.length ? 'Add another turn' : 'Add a turn'}
        </button>
      )}
      <div className="stair-summary">
        <StairGlyph stair={s} n={n} size={84} />
        <div className="small">
          <div className="bold">Going up: {parts.join(' · ') || 'no steps'}</div>
          <div className="muted">then one last step up onto {up ? up.name.toLowerCase() : 'the floor above'}.</div>
          {dropped > 0 && <div style={{ color: 'var(--warn)' }}>Not every turn fits — use fewer steps before a turn, or add steps.</div>}
        </div>
      </div>

      <div className="grid c2">
        <Num
          label="Number of steps"
          value={s.steps}
          dp={0}
          min={2}
          placeholder={`${stairSteps(rise)} auto`}
          hint="Every step up, counting the last one onto the floor above. Empty: worked out from the storey height."
          onChange={(v) => set((x) => void (x.steps = v === undefined ? undefined : Math.max(2, Math.min(STAIR_MAX_STEPS, Math.round(v)))), `stc${id}`)}
        />
        <Size label="Width" value={s.width} min={0.3} onChange={(v, visit) => set((x) => void (x.width = v), `stw${id}:${visit}`, true, true)} />
        <Num
          label="Depth of each step"
          unit="mm"
          value={Math.round(s.going * 1000)}
          dp={0}
          min={50}
          required
          hint="As deep as you like — a deep step makes a long, easy flight."
          onChange={(v) => set((x) => void (x.going = Math.max(0.05, Math.min(10, v! / 1000))), `stg${id}`)}
        />
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => set((x) => rotateStair(x, n))} title="Turn the whole staircase a quarter turn">
          <RotateCw size={15} /> Rotate
        </button>
        {s.turns.length > 0 && (
          <button className="btn sm" onClick={() => set((x) => x.turns.forEach((t) => void (t.dir = t.dir === 'left' ? 'right' : 'left')), undefined, true)} title="Swap left turns for right turns">
            <FlipHorizontal2 size={15} /> Mirror
          </button>
        )}
        <button className="btn sm" onClick={() => set((x) => void Object.assign(x, reverseStair(x, n)))} title="Make the top the bottom">
          <ArrowLeftRight size={15} /> Swap ends
        </button>
      </div>
      <dl className="kv">
        <dt>Climbs</dt>
        <dd>
          {rise.toFixed(2)} m in {n} steps
        </dd>
        <dt>Each step</dt>
        <dd>
          {Math.round((rise / n) * 1000)} mm rise · {Math.round(s.going * 1000)} mm deep
        </dd>
        <dt>Size on plan</dt>
        <dd>
          {(bb.maxX - bb.minX).toFixed(2)} × {(bb.maxY - bb.minY).toFixed(2)} m
        </dd>
        <dt>From → to</dt>
        <dd>
          {l.name} → {up ? up.name : 'no level above yet'}
        </dd>
      </dl>
      {!up && (
        <button
          className="btn"
          onClick={() => {
            let nid = ''
            act().mutate((d) => {
              nid = addLevelLike(d, b.id, l.id)?.id ?? ''
            })
            if (nid) act().toast('Level added above with the same walls — the stairs now lead up to it')
          }}
        >
          <Plus size={16} /> Add the level these stairs lead to
        </button>
      )}
      <Text label="Remarks" value={s.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `stno${id}`)} />
      <div className="tiny faint">Drag the stairs on the plan to move them; the dot is the bottom step and the arrow points up. Steps are numbered on the plan while the stairs are selected. In Walk mode you can climb them to the next level.</div>
      <NotesOn on={{ t: 'stair', id }} />
      <Actions target={{ t: 'stair', id }} />
    </>
  )
}

const flipDoor = (p: Project, id: ID, what: 'hinge' | 'swing') => {
  const o = findOpening(p, id)?.o
  if (!o) return
  if (o[what]) delete o[what]
  else o[what] = 'other'
}

function OpeningEditor({ id }: { id: ID }) {
  const p = useProject()
  const f = findOpening(p, id)
  if (!f) return null
  const o = f.o
  const set = (fn: (o: Opening) => void) =>
    act().mutate((d) => {
      const x = findOpening(d, id)
      if (x) fn(x.o)
    }, `op${id}`)
  /** Give it a size, as big as its wall and its storey have room for, and keep all of it in the wall. */
  const size = (what: 'width' | 'height' | 'sill') => (n: number, visit: number) =>
    act().mutate(
      (d) => {
        const x = findOpening(d, id)
        if (!x) return
        const top = x.l.height
        if (what === 'height') x.o.height = Math.max(0.3, Math.min(n, top - x.o.sill))
        else if (what === 'sill') x.o.sill = Math.max(0, Math.min(n, top - x.o.height))
        else x.o.width = n
        if (what === 'width') Object.assign(x.o, fitOpening(x.l, x.o))
      },
      `op${what}${id}:${visit}`,
      true,
    )
  return (
    <>
      <Select
        label="Type"
        value={o.kind}
        onChange={(v) =>
          set((x) => {
            x.kind = v
            if (v === 'window') {
              x.sill = 0.9
              x.height = 1.2
            } else {
              x.sill = 0
              x.height = v === 'gap' ? f.l.height : 2.0
            }
          })
        }
        options={[
          { value: 'door', label: 'Door' },
          { value: 'window', label: 'Window' },
          { value: 'gap', label: 'Open archway' },
        ]}
      />
      <div className="grid c3">
        <Size label="Width" value={o.width} min={0.3} onChange={size('width')} />
        <Size label="Height" value={o.height} min={0.3} onChange={size('height')} />
        <Size label="Sill" value={o.sill} min={0} onChange={size('sill')} />
      </div>
      {o.kind === 'door' && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button className="btn sm" onClick={() => act().mutate((d) => flipDoor(d, id, 'hinge'))}>
            <FlipHorizontal2 size={15} /> Hinge other side
          </button>
          <button className="btn sm" onClick={() => act().mutate((d) => flipDoor(d, id, 'swing'))}>
            <FlipVertical2 size={15} /> Opens other way
          </button>
        </div>
      )}
      <div className="tiny faint">Drag it along its wall on the plan, or on the wall itself, to move it.</div>
      <Actions />
    </>
  )
}

function RoofWindowEditor({ id }: { id: ID }) {
  const p = useProject()
  const f = findRoofWindow(p, id)
  if (!f) return null
  const { b, l, w } = f
  const hole = roofForm(b)?.holes.find((x) => x.id === id)
  const dormer = w.kind === 'dormer'
  /** Make a change, sliding it along the roof if it no longer fits where it was. */
  const set = (fn: (x: RoofWindow) => void) =>
    act().mutate((d) => {
      const x = findRoofWindow(d, id)
      if (!x) return
      fn(x.w)
      const q = placeInSlope(b, l, { ...x.w })
      if (q) Object.assign(x.w, q)
    }, `rw${id}`)
  return (
    <>
      <Seg<RoofWindow['kind']>
        value={w.kind}
        onChange={(k) => set((x) => void Object.assign(x, newRoofWindow(k, l)))}
        options={[
          { value: 'window', label: 'In the slope' },
          { value: 'dormer', label: 'Dormer' },
        ]}
      />
      <div className="grid c2">
        <Size label="Width" value={w.width} min={0.3} onChange={(v) => set((x) => void (x.width = v))} />
        <Size label={dormer ? 'Headroom at the front' : 'Length up the slope'} value={w.height} min={0.3} onChange={(v) => set((x) => void (x.height = v))} />
      </div>
      {dormer && (
        <Seg<'flat' | 'gable'>
          value={w.roof ?? 'flat'}
          onChange={(k) => set((x) => void (x.roof = k))}
          options={[
            { value: 'gable', label: 'Pitched roof' },
            { value: 'flat', label: 'Flat roof' },
          ]}
        />
      )}
      {!hole ? (
        <div className="tiny" style={{ color: 'var(--warn)' }}>
          The roof has no room for this where it is now. Drag it to another part of the slope, make it smaller, or make the roof steeper.
        </div>
      ) : dormer && hole.eaves < l.elevation + w.height - 0.02 ? (
        <div className="tiny faint">Built at {fmtM(hole.eaves - l.elevation)}: it cannot stand higher than the ridge behind it.</div>
      ) : null}
      <div className="tiny faint">Drag it on the plan to move it. {dormer ? 'The blue line is its front window; it runs back from there into the slope.' : ''}</div>
      <Actions />
    </>
  )
}

// ───────── Point ─────────

/** "3C+E 1.5": what a cable is, small enough for a list. */
function CableTag({ p, cb, c }: { p: Project; cb: Cable; c: Circuit }) {
  const m = cableMakeup(p, cb)
  return (
    <span className={`chip ${m.cores > 2 || ownSize(c, cb) || cb.spec?.name ? 'accent' : ''}`}>
      {m.short} {cableSize(c, cb).csa}
    </span>
  )
}

function PointEditor({ id }: { id: ID }) {
  const p = useProject()
  const [repeating, setRepeating] = useState(false)
  const pt = p.points.find((x) => x.id === id)
  if (!pt) return null
  const k = pointKind(pt.kind)
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  const res = c ? calcAll(p).get(c.id) : undefined
  const exp = res ? pointExpectations(p, res).get(`p:${id}`) : undefined
  const zs = res && judgeZs(res, p.points.find((x) => x.id === id)?.test.zs)
  const set = (fn: (x: Point) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.points.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const home = p.buildings.flatMap((q) => q.levels).find((q) => q.id === pt.levelId)
  const onWall = k.mount === 'wall' && !!home && !!faceFor(home, pt)
  const me = { t: 'p' as const, id }
  const cables = p.cables.filter((x) => sameNode(x.a, me) || sameNode(x.b, me))
  const zsLimit = res?.zsMaxMeasured
  const mR = pt.test.r1r2
  const mZ = pt.test.zs
  const rBad = mR !== undefined && exp?.connected && !!res && (isOpen(mR) || over(res, mR, exp.r1r2))
  const zBad = zs?.level === 'fail'
  return (
    <>
      <Text label="Label" value={pt.label} placeholder={k.label} onChange={(v) => set((x) => void (x.label = v), `pl${id}`)} />
      <RecordLink p={p} pointId={id} />
      <div className="grid c2">
        <Field label="Accessory">
          <select
            value={pt.kind}
            onChange={(e) =>
              act().mutate((d) => {
                const x = d.points.find((q) => q.id === id)
                if (!x) return
                swapKind(d, x, e.target.value)
                // a switch changed for a light, or a plate with fewer gangs, changes what the circuit needs
                relay(d)
              })
            }
          >
            {POINT_GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {POINT_KINDS.filter((q) => q.group === g).map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Size label="Height" value={pt.h} big={BIG_UP} min={0} onChange={(v, visit) => set((x) => void (x.h = v), `ph${id}:${visit}`)} />
      </div>
      <CircuitSelect p={p} value={pt.circuitId} onChange={(cid) => act().mutate((d) => assignCircuit(d, id, cid))} />
      {!pt.circuitId && familyOf(pt.kind) && p.boards.length > 0 && (
        <button
          className="btn sm primary"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => {
            let name = ''
            act().mutate((d) => {
              const x = d.points.find((q) => q.id === id)
              if (x) name = wireAuto(d, x).circuitName ?? ''
            })
            if (name) act().toast(`Wired onto ${name}`)
          }}
        >
          <Zap size={15} /> Wire it automatically
        </button>
      )}
      {!pt.circuitId && familyOf(pt.kind) && p.boards.length === 0 && <div className="tiny muted">Not wired yet — it connects itself as soon as there is a consumer unit.</div>}
      <div className="tiny muted">
        <MapPin size={11} style={{ verticalAlign: -1 }} /> {roomNameOf(p, pt)}
      </div>
      <SwitchCard id={id} />
      <LightCard id={id} />
      <RingOpen circuitId={c?.kind === 'ring' ? c.id : undefined} />
      <RingOffer circuitId={c?.id} />
      {cables.length > 0 && (
        <div className="col gap4">
          <div className="section-title">Cables here, and what each core is</div>
          {cables.map((cb) => {
            const other = sameNode(cb.a, me) ? cb.b : cb.a
            const cc = p.circuits.find((x) => x.id === cb.circuitId)
            return (
              <div key={cb.id} className="card tight col gap4 cable-here">
                <button className="cable-open" onClick={() => act().select({ t: 'cable', id: cb.id })} title="Open this cable">
                  <CableIcon size={14} color={cc?.color} />
                  <span className="grow ellipsis small bold">To {nodeName(p, other)}</span>
                  {cc && <CableTag p={p} cb={cb} c={cc} />}
                  <span className="mono tiny muted" style={{ whiteSpace: 'nowrap' }}>{cableLength(p, cb, cc).toFixed(1)} m</span>
                </button>
                <CorePick id={cb.id} />
              </div>
            )
          })}
          <div className="tiny faint">A core is one wire, so what you set here is what it is at the other end too.</div>
        </div>
      )}

      {c && res && exp && (
        <div className="card tight col gap4" style={{ borderLeft: `3px solid ${c.color}` }}>
          <div className="row between">
            <div className="section-title" style={{ margin: 0 }}>
              Readings here
            </div>
            {!exp.connected && <span className="chip warn">not wired</span>}
            {exp.onSpur && <span className="chip">spur</span>}
          </div>
          {exp.connected ? (
            <>
              <dl className="kv">
                <dt>Cable from board</dt>
                <dd>{exp.routeLength.toFixed(1)} m</dd>
                <dt>Expected R1+R2</dt>
                <dd>
                  {fmtOhm(exp.r1r2)} Ω{exp.viaSwitch !== undefined && <span className="muted"> · {exp.viaSwitch.toFixed(1)} m of it to the switch and back</span>}
                </dd>
                <dt>Expected Zs</dt>
                <dd>{fmtOhm(exp.zs)} Ω</dd>
                {zsLimit !== undefined && (
                  <>
                    <dt>Max measured Zs {res?.zsByRcd ? '(by RCD)' : `(${Math.round(MEASURED_ZS_FACTOR * 100)} %)`}</dt>
                    <dd>{limitOhm(zsLimit)} Ω</dd>
                  </>
                )}
                {exp.ringLN !== undefined && (
                  <>
                    <dt>Ring cross-connected L–N</dt>
                    <dd>{fmtOhm(exp.ringLN)} Ω</dd>
                    <dt>Ring cross-connected L–cpc</dt>
                    <dd>{fmtOhm(exp.ringLE)} Ω</dd>
                  </>
                )}
              </dl>
              <div className="grid c2">
                <Field label="Measured R1+R2" hint={isExpected(pt.test, 'r1r2') ? <span className="exp-mark">Expected, not measured yet</span> : undefined}>
                  <div className="with-unit">
                    <ReadingInput label="Measured R1+R2" value={mR} mark={pt.test.marks?.r1r2} onChange={(v) => set((x) => putReading(x.test, 'r1r2', v), `pr${id}`)} />
                    <span className="unit" style={{ color: mR === undefined ? undefined : rBad ? 'var(--bad)' : 'var(--ok)' }}>
                      Ω
                    </span>
                  </div>
                </Field>
                <Field label="Measured Zs" hint={isExpected(pt.test, 'zs') ? <span className="exp-mark">Expected, not measured yet</span> : undefined}>
                  <div className="with-unit">
                    <ReadingInput label="Measured Zs" value={mZ} mark={pt.test.marks?.zs} onChange={(v) => set((x) => putReading(x.test, 'zs', v), `pz${id}`)} />
                    <span className="unit" style={{ color: mZ === undefined ? undefined : zBad ? 'var(--bad)' : 'var(--ok)' }}>
                      Ω
                    </span>
                  </div>
                </Field>
              </div>
              {rBad && <Heed k={`p:${id}:r`} kind="p:r" measured={!isOpen(mR)} level="fail" title={pt.label || k.label} text={isOpen(mR) ? 'R1+R2 reads open circuit here — look for a break, or a conductor out of its terminal, between here and the previous point.' : `R1+R2 is ${(mR! - exp.r1r2).toFixed(2)} Ω above the model — look for a loose or high-resistance joint between here and the previous point.`} />}
              {zs && <Heed k={`pz:${id}`} kind="pz" level={zs.level} title={pt.label || k.label} text={zs.text} />}
            </>
          ) : (
            <div className="small muted">This point is on the circuit but has no cable to the board yet. Use “Wire” to join it.</div>
          )}
        </div>
      )}

      <Terminals id={id} />
      <Text label="Remarks" value={pt.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `pn${id}`)} />
      <NotesOn on={{ t: 'point', id }} />
      {repeating && <RepeatCard id={id} onDone={() => setRepeating(false)} />}
      <Actions target={{ t: 'point', id }}>
        <button className="btn sm" title="Place more of the same" onClick={() => pickKind(pt.kind)}>
          <Plus size={15} /> Another
        </button>
        {onWall && (
          <button className={`btn sm ${repeating ? 'on' : ''}`} aria-expanded={repeating} title="More of the same along this wall, evenly spaced" onClick={() => setRepeating(!repeating)}>
            <Ellipsis size={15} /> Repeat along the wall
          </button>
        )}
        {pointKind(pt.kind).mount === 'wall' && <SeeOnWall at={pt} wall={(l) => faceFor(l, pt)} />}
        {c && (
          <>
            <button
              className="btn sm"
              title="Carry on wiring this circuit from here, by hand"
              onClick={() => act().setUi({ tool: 'point', autoWire: false, activeCircuitId: c.id, chainFrom: me, mode: '2d', selection: null })}
            >
              <Link2 size={15} /> Wire on
            </button>
            <button className="btn sm" onClick={() => act().setUi({ diagram: true, activeCircuitId: c.id })}>
              <Network size={15} /> Diagram
            </button>
          </>
        )}
      </Actions>
    </>
  )
}

// ───────── Board ─────────

/** Where a wired item is also on the asset register: its code, and the way to its record. */
function RecordLink({ p, pointId, boardId }: { p: Project; pointId?: ID; boardId?: ID }) {
  const a = p.assets.find((x) => (pointId ? x.pointId === pointId : x.boardId === boardId))
  if (!a) return null
  return (
    <div className="row record-link">
      <span className="code-chip">{a.tag}</span>
      <span className="small muted grow ellipsis">On the asset register</span>
      <button className="btn sm" onClick={() => act().jump({ tab: 'assets', assetId: a.id })}>
        <ClipboardList size={15} /> Record
      </button>
    </div>
  )
}

function BoardEditor({ id }: { id: ID }) {
  const p = useProject()
  const b = p.boards.find((x) => x.id === id)
  if (!b) return null
  const set = (fn: (x: Board) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.boards.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const z = boardZdb(p, { ...b, zdb: undefined })
  const dem = boardDemand(p, id)
  const circuits = p.circuits.filter((c) => c.boardId === id)
  // never from a circuit that this board feeds itself; whatever is set already is shown
  const feeders = p.circuits.filter((c) => c.id === b.fedBy || (c.kind === 'distribution' && !feedsItself(p, id, c.id)))
  return (
    <>
      <Text label="Board name" value={b.name} onChange={(v) => set((x) => void (x.name = v), `bn${id}`)} />
      <RecordLink p={p} boardId={id} />
      <div className="grid c2">
        <Select
          label="Type"
          value={b.kind}
          onChange={(v) => set((x) => void (x.kind = v))}
          options={[
            { value: 'consumer-unit', label: 'Consumer unit' },
            { value: 'distribution-board', label: 'Distribution board' },
            { value: 'feeder-pillar', label: 'Feeder pillar (out of doors)' },
            { value: 'switch-fuse', label: 'Switch-fuse' },
            { value: 'isolator', label: 'Isolator' },
            { value: 'meter', label: 'Meter / intake' },
          ]}
        />
        <Select
          label="Phases"
          value={b.phases}
          onChange={(v) => {
            let cut = 0
            act().mutate((d) => void (cut = setBoardPhases(d, id, v as 1 | 3)))
            if (cut) act().toast(`${cut} three-phase circuit${cut === 1 ? ' is' : 's are'} now on one phase. Check the device and cable of ${cut === 1 ? 'it' : 'each'}.`)
          }}
          options={[
            { value: 1, label: 'Single phase' },
            { value: 3, label: 'Three phase' },
          ]}
        />
        <Num label="Ways" value={b.ways} min={1} required onChange={(v) => set((x) => void (x.ways = Math.round(v!)), `bw${id}`)} />
        <Size label="Mounting height" value={b.h} big={BIG_UP} min={0} onChange={(v, visit) => set((x) => void (x.h = v), `bh${id}:${visit}`)} />
        <Select
          label="Main device"
          value={b.mainType}
          onChange={(v) =>
            set((x) => {
              x.mainType = v
              // the standard goes with the kind of device, unless one was typed
              if (isStartingBs(x.mainBs)) x.mainBs = MAIN_BS[v]
            })
          }
          options={[
            { value: 'switch', label: 'Main switch' },
            { value: 'rcd', label: 'RCD' },
            { value: 'mcb', label: 'MCB' },
            { value: 'mccb', label: 'MCCB' },
            { value: 'fuse', label: 'Fuse' },
          ]}
        />
        <Num label="Rating" unit="A" value={b.mainRating} min={1} required onChange={(v) => set((x) => void (x.mainRating = v!), `br${id}`)} />
        <Text label="Main device BS (EN)" value={mainBsOf(b)} onChange={(v) => set((x) => void (x.mainBs = v), `bbs${id}`)} />
        {b.mainType === 'rcd' && (
          <>
            <Num label="RCD IΔn" unit="mA" value={b.mainIdn} min={1} onChange={(v) => set((x) => void (x.mainIdn = v), `bid${id}`)} />
            <Select label="RCD type" value={b.mainRcdType ?? ''} onChange={(v) => set((x) => void (x.mainRcdType = v || undefined))} options={[{ value: '', label: '—' }, 'AC', 'A', 'F', 'B']} />
            <Num label="RCD time delay" unit="ms" value={b.mainDelay} min={0} placeholder="None" onChange={(v) => set((x) => void (x.mainDelay = v), `bdl${id}`)} />
          </>
        )}
      </div>
      <Field label="Supplied from">
        <select value={b.fedBy} onChange={(e) => act().mutate((d) => feedBoard(d, id, e.target.value))}>
          <option value="origin">Origin of the installation</option>
          {feeders.map((c) => (
            <option key={c.id} value={c.id}>
              {p.boards.find((q) => q.id === c.boardId)?.name} — {circuitRef(p, c)}. {c.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid c2">
        <Num label="Measured Zdb" unit="Ω" value={b.zdb} dp={2} min={0} placeholder={z.missing ? '' : z.z.toFixed(2)} hint={z.missing ? 'The sub-main is not wired yet' : `Model: ${z.z.toFixed(2)} Ω`} onChange={(v) => act().mutate((d) => {
          const x = d.boards.find((q) => q.id === id)
          if (x) x.zdb = v
          reworkZs(d, id)
        }, `bz${id}`)} />
        <Num label="Measured Ipf" unit="kA" value={b.ipf} dp={2} min={0} onChange={(v) => set((x) => void (x.ipf = v), `bi${id}`)} />
      </div>
      <div className="row between">
        <Toggle label="Surge protection (SPD)" checked={b.spd} onChange={(v) => set((x) => void (x.spd = v))} />
        {b.spd && (
          <select className="input" style={{ width: 92, height: 32 }} value={b.spdType} onChange={(e) => set((x) => void (x.spdType = e.target.value))} aria-label="SPD type">
            {['T1', 'T2', 'T3', 'T1+2', 'T2+3'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
      </div>
      <dl className="kv">
        <dt>Circuits</dt>
        <dd>
          {circuits.length} of {b.ways} ways
        </dd>
        <dt>Estimated demand</dt>
        <dd>
          {dem.diversified.toFixed(0)} A after diversity{b.phases === 3 ? ', busiest phase' : ''}
        </dd>
        <dt>Location</dt>
        <dd>{roomNameOf(p, b)}</dd>
      </dl>
      <Text label="Make" value={b.make} placeholder="Maker and range" onChange={(v) => set((x) => void (x.make = v), `bm${id}`)} />
      <Text label="Remarks" value={b.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `bn${id}`)} />
      <NotesOn on={{ t: 'board', id }} />
      <Actions target={{ t: 'board', id }}>
        <button className="btn sm" onClick={() => act().jump({ tab: 'circuits' })}>
          <ClipboardList size={15} /> Schedule
        </button>
        {b.kind !== 'feeder-pillar' && <SeeOnWall at={b} wall={(l) => faceFor(l, b)} />}
      </Actions>
    </>
  )
}

// ───────── Asset ─────────

function AssetEditor({ id }: { id: ID }) {
  const p = useProject()
  const a = p.assets.find((x) => x.id === id)
  if (!a) return null
  const set = (fn: (x: Asset) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.assets.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const overdue = a.nextDue && a.nextDue < today()
  const linked = isLinked(a)
  const bld = p.buildings.find((b) => b.id === a.buildingId)
  return (
    <>
      {a.boardId ? (
        <div className="issue info">This is the record of a board. Its name and place follow the board.</div>
      ) : (
        <Text label="Asset name" value={a.name} onChange={(v) => set((x) => void (x.name = v), `an${id}`)} />
      )}
      <div className="grid c2">
        <Text label={`Asset code${p.kind === 'site' && bld ? ` — ${bld.name}` : ''}`} value={a.tag} onChange={(v) => set((x) => void (x.tag = v), `at${id}`)} />
        <Field label="What it is">
          <select
            value={a.kind ?? ''}
            disabled={linked}
            onChange={(e) => set((x) => setAssetType(p, x, e.target.value))}
          >
            {!a.kind && <option value="">{ASSET_CATEGORIES.find((c) => c.id === a.category)?.label ?? 'Not set'}</option>}
            <optgroup label="In a building">
              {ASSET_TYPES.filter((t) => !t.outdoor).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} — {t.code}
                </option>
              ))}
            </optgroup>
            <optgroup label="Out of doors">
              {ASSET_TYPES.filter((t) => t.outdoor).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} — {t.code}
                </option>
              ))}
            </optgroup>
          </select>
        </Field>
        <Text label="Make" value={a.make} onChange={(v) => set((x) => void (x.make = v), `am${id}`)} />
        <Text label="Model" value={a.model} onChange={(v) => set((x) => void (x.model = v), `amo${id}`)} />
        <Select
          label="Condition"
          value={a.condition}
          onChange={(v) => set((x) => void (x.condition = v))}
          options={[
            { value: 'good', label: 'Good' },
            { value: 'fair', label: 'Fair' },
            { value: 'poor', label: 'Poor' },
            { value: 'defective', label: 'Defective' },
          ]}
        />
        <Text label="Next due" type="date" value={a.nextDue} onChange={(v) => set((x) => void (x.nextDue = v))} />
      </div>
      {overdue && <Heed k={`ad:${a.id}`} kind="ad" level="warn" title={[a.tag, a.name].filter(Boolean).join(' ')} text="Inspection or service is overdue." />}
      {!linked && (
        <>
          <CircuitSelect p={p} value={a.circuitId} onChange={(cid) => set((x) => void (x.circuitId = cid))} label="Supplied by" none="Not recorded" />
          <div className="grid c3">
            <Size label="Width" value={a.w} min={0.05} onChange={(v, visit) => set((x) => void (x.w = v), `aw${id}:${visit}`)} />
            <Size label="Depth" value={a.d} min={0.05} onChange={(v, visit) => set((x) => void (x.d = v), `ad${id}:${visit}`)} />
            <Size label="Height" value={a.ht} min={0.05} onChange={(v, visit) => set((x) => void (x.ht = v), `aht${id}:${visit}`)} />
          </div>
          <Size label="Off the floor (to its underside)" value={a.h} big={BIG_UP} min={0} onChange={(v, visit) => set((x) => void (x.h = v), `ah${id}:${visit}`)} />
        </>
      )}
      <div className="tiny muted">
        <MapPin size={11} style={{ verticalAlign: -1 }} /> {bld?.grounds ? bld.name : `${p.kind === 'site' && bld ? `${bld.name} · ` : ''}${roomNameOf(p, a)}`}
      </div>
      <NotesOn on={{ t: 'asset', id }} />
      <Actions target={a.pointId ? { t: 'point', id: a.pointId } : a.boardId ? { t: 'board', id: a.boardId } : { t: 'asset', id }}>
        <button className="btn sm" onClick={() => act().jump({ tab: 'assets', assetId: id })}>
          <ClipboardList size={15} /> Full record
        </button>
        {!linked && <SeeOnWall at={a} wall={(l) => faceAt(l, v(a.x, a.y), Math.max(0.7, a.d))} />}
      </Actions>
    </>
  )
}

// ───────── Cable ─────────

function CableEditor({ id }: { id: ID }) {
  const p = useProject()
  const cb = p.cables.find((x) => x.id === id)
  if (!cb) return null
  const c = p.circuits.find((x) => x.id === cb.circuitId)
  const res = c ? calcAll(p).get(c.id) : undefined
  const set = (fn: (x: Cable) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.cables.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const L = cableLength(p, cb, c)
  const z = c ? cableSize(c, cb) : undefined
  const r1 = res && z ? (L * (R20[z.csa] ?? res.r1m)) / 1000 : undefined
  const r2 = res && z ? (L * (R20[z.cpc] ?? res.r2m)) / 1000 : undefined
  const expLeg = r1 !== undefined && r2 !== undefined ? r1 + r2 : undefined
  const bad = cb.measured !== undefined && expLeg !== undefined && !!res && (isOpen(cb.measured) || over(res, cb.measured, expLeg))
  return (
    <>
      {c && (
        <div className="row">
          <span className="swatch" style={{ background: c.color }} />
          <div className="grow">
            <div className="bold">{c.name}</div>
            <div className="tiny muted">
              {sizeText(cableSize(c, cb))} · method {c.method} · {REF_METHOD[c.method]?.label.split(' — ')[1]}
            </div>
          </div>
        </div>
      )}
      <CableCard id={id} />
      <CableCores id={id} />
      <dl className="kv">
        <dt>From</dt>
        <dd className="ellipsis">{nodeName(p, cb.a)}</dd>
        <dt>To</dt>
        <dd className="ellipsis">{nodeName(p, cb.b)}</dd>
        <dt>Length{cb.lengthOverride !== undefined ? ' (manual)' : ` (incl. ${p.slackPct} % slack)`}</dt>
        <dd>{L.toFixed(1)} m</dd>
        {r1 !== undefined && (
          <>
            <dt>Line conductor (this leg)</dt>
            <dd>{fmtOhm(r1, 3)} Ω</dd>
            <dt>cpc (this leg)</dt>
            <dd>{fmtOhm(r2, 3)} Ω</dd>
            <dt>R1+R2 (this leg)</dt>
            <dd>{fmtOhm(expLeg, 3)} Ω</dd>
          </>
        )}
      </dl>
      <CableWiring id={id} />
      <div className="grid c2">
        <Num label="Measured length" unit="m" value={cb.lengthOverride} dp={1} min={0} placeholder="from model" onChange={(v) => set((x) => void (x.lengthOverride = v), `cl${id}`)} />
        <Num label="Measured L–cpc leg" unit="Ω" value={cb.measured} dp={2} min={0} onChange={(v) => set((x) => void (x.measured = v), `cm${id}`)} />
      </div>
      {bad && <Heed k={`l:${id}`} kind={isOpen(cb.measured) ? 'l:open' : 'l:high'} measured={!isOpen(cb.measured)} level="fail" title={`Cable from ${nodeName(p, cb.a)} to ${nodeName(p, cb.b)}`} text={isOpen(cb.measured) ? 'This leg reads open circuit end to end.' : `This leg reads ${(cb.measured! - expLeg!).toFixed(2)} Ω above its expected value — suspect a joint or damage along this run.`} />}
      <NotesOn on={{ t: 'cable', id }} />
      <Actions target={{ t: 'cable', id }} />
    </>
  )
}

// ───────── Observation ─────────

const CODES: { id: ObsCode; label: string }[] = [
  { id: 'C1', label: 'C1 — Danger present' },
  { id: 'C2', label: 'C2 — Potentially dangerous' },
  { id: 'C3', label: 'C3 — Improvement recommended' },
  { id: 'FI', label: 'FI — Further investigation advised' },
  { id: 'NOTE', label: 'Note (not coded)' },
]

export function ObsEditor({ id }: { id: ID }) {
  const p = useProject()
  const o = p.observations.find((x) => x.id === id)
  if (!o) return null
  const set = (fn: (x: Observation) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.observations.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  return (
    <>
      <div className="outcomes" style={{ display: 'flex', gap: 4 }}>
        {CODES.map((c) => (
          <button
            key={c.id}
            className="btn sm"
            title={c.label}
            style={o.code === c.id ? { background: OBS_COLOR[c.id], borderColor: OBS_COLOR[c.id], color: '#111' } : undefined}
            onClick={() => set((x) => void (x.code = c.id))}
          >
            {c.id === 'NOTE' ? 'Note' : c.id}
          </button>
        ))}
      </div>
      <div className="tiny muted">{CODES.find((c) => c.id === o.code)?.label}</div>
      <Text label="What you found" value={o.text} area rows={4} placeholder="As it is to read on the report" onChange={(v) => set((x) => void (x.text = v), `ot${id}`)} />
      <Text label="Location" value={o.where} placeholder="e.g. Kitchen, left of sink" onChange={(v) => set((x) => void (x.where = v), `ow${id}`)} />
      <CircuitSelect p={p} value={o.circuitId} onChange={(cid) => set((x) => void (x.circuitId = cid))} label="Related circuit" none="None" />
      <Toggle label="Resolved / remedied" checked={o.resolved} onChange={(v) => set((x) => void (x.resolved = v))} />
      <PhotosOn on={{ t: 'obs', id }} />
      <Actions target={o.x !== undefined ? { t: 'obs', id } : undefined} of={{ t: 'obs', id }} />
    </>
  )
}

// ───────── Building ─────────

function BuildingEditor({ id }: { id: ID }) {
  const p = useProject()
  const b = p.buildings.find((x) => x.id === id)
  if (!b) return null
  const set = (fn: (x: (typeof p.buildings)[number]) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.buildings.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const site = p.kind === 'site'
  const code = site && (
    <Field label="Building code" hint={`Its assets are numbered under it: ${buildingCode(p, b)}-DB-001`}>
      <input value={b.code ?? ''} placeholder={buildingCode(p, b)} maxLength={6} style={{ fontWeight: 700 }} onChange={(e) => act().mutate((d) => setBuildingCode(d, id, e.target.value), `bdc${id}`)} />
    </Field>
  )
  if (b.grounds)
    return (
      <>
        <Text label="Name" value={b.name} onChange={(v) => set((x) => void (x.name = v), `bdn${id}`)} />
        {code}
        <dl className="kv">
          <dt>Roads, paths and yards</dt>
          <dd>{(p.roads ?? []).length}</dd>
          <dt>Items out of doors</dt>
          <dd>{p.points.filter((x) => x.buildingId === id).length + p.boards.filter((x) => x.buildingId === id).length}</dd>
        </dl>
        <Text label="Remarks" value={b.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `bdno${id}`)} />
      </>
    )
  return (
    <>
      <Text label="Building name" value={b.name} onChange={(v) => set((x) => void (x.name = v), `bdn${id}`)} />
      {code}
      <div className="grid c2">
        <Num label="Site X" unit="m" value={b.origin.x} dp={2} required onChange={(v) => set((x) => void (x.origin.x = v!), `bdx${id}`)} />
        <Num label="Site Y" unit="m" value={b.origin.y} dp={2} required onChange={(v) => set((x) => void (x.origin.y = v!), `bdy${id}`)} />
      </div>
      <Field label="Turned" hint="Clockwise, about the middle of the building.">
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <Turn value={b.rotation} onChange={(n, visit) => act().mutate((d) => void turnBuilding(d.buildings.find((q) => q.id === id)!, n), `bdr${id}:${visit}`, true)} />
          {[-15, 15, 90].map((n) => (
            <button key={n} type="button" className="btn sm" onClick={() => set((x) => turnBuilding(x, x.rotation + n))}>
              {n > 0 ? `+${n}°` : `−${-n}°`}
            </button>
          ))}
        </div>
      </Field>
      <dl className="kv">
        <dt>Levels</dt>
        <dd>{storeys(b).length + andAttics(b)}</dd>
        <dt>Rooms</dt>
        <dd>{b.levels.reduce((a, l) => a + l.rooms.length, 0)}</dd>
        {site && (
          <>
            <dt>Assets</dt>
            <dd>{p.assets.filter((a) => a.buildingId === id).length}</dd>
          </>
        )}
      </dl>
      <div className="section-title">Roof and outside walls</div>
      <RoofControls buildingId={id} />
      <SeeRoof buildingId={id} />
      <Text label="Remarks" value={b.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `bdno${id}`)} />
      <div className="tiny faint">In Site mode, drag a building to position it on the site.</div>
      <NotesOn on={{ t: 'building', id }} />
      <Actions target={{ t: 'building', id }}>
        {site && (
          <button className="btn sm" onClick={() => act().jump({ tab: 'assets', assetBuilding: id })}>
            <ClipboardList size={15} /> Its assets
          </button>
        )}
      </Actions>
    </>
  )
}

// ───────── Road, path or yard ─────────

function RoadEditor({ id }: { id: ID }) {
  const p = useProject()
  const r = (p.roads ?? []).find((x) => x.id === id)
  if (!r) return null
  const set = (fn: (x: Road) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.roads?.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const area = r.kind === 'parking'
  const len = r.pts.reduce((n, q, i) => (i ? n + Math.hypot(q.x - r.pts[i - 1].x, q.y - r.pts[i - 1].y) : 0), 0)
  return (
    <>
      <Text label="Name" value={r.name} onChange={(v) => set((x) => void (x.name = v), `rn${id}`)} />
      <div className="grid c2">
        <Select
          label="What it is"
          value={r.kind}
          onChange={(v) =>
            set((x) => {
              if (v === 'parking' && x.pts.length < 3) return act().toast('A car park or yard needs at least three corners.')
              x.kind = v
              if (v !== 'parking' && !x.width) x.width = ROAD_KIND[v].width
            })
          }
          options={ROAD_KINDS.map((k) => ({ value: k.id, label: k.label }))}
        />
        <Text label="Code" value={r.code ?? ''} onChange={(v) => set((x) => void (x.code = v.toUpperCase().slice(0, 6)), `rc${id}`)} />
        {!area && <Size label="Width" value={r.width} min={0.5} onChange={(v, visit) => set((x) => void (x.width = v), `rw${id}:${visit}`)} />}
      </div>
      <dl className="kv">
        <dt>{area ? 'Area' : 'Length'}</dt>
        <dd>{area ? `${Math.abs(polyArea(r.pts)).toFixed(0)} m²` : fmtM(len)}</dd>
        <dt>Corners</dt>
        <dd>{r.pts.length}</dd>
      </dl>
      <Text label="Remarks" value={r.notes ?? ''} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `rno${id}`)} />
      <NotesOn on={{ t: 'road', id }} />
      <div className="tiny faint">Drag a corner to move it. Drag a hollow handle half-way along to make a new corner.{area ? '' : ' A cable under a road needs to be at least 600 mm down, in a duct.'}</div>
      <div className="row" style={{ marginTop: 4 }}>
        {r.pts.length > (area ? 3 : 2) && (
          <button className="btn sm" onClick={() => set((x) => void x.pts.pop())}>
            Remove the last corner
          </button>
        )}
        <span className="grow" />
        <button className="btn sm danger" onClick={() => void deleteSelection()}>
          <Trash2 size={15} /> Delete
        </button>
      </div>
    </>
  )
}

// ───────── Shell ─────────

export function Inspector() {
  const p = useProject()
  const ui = useUi()
  const sel = ui.selection
  const picking = !!ui.pickGroup && ui.mode === '2d'
  const tourFolds = useTourFolds()
  const ro = useStore(readOnly)
  if (!sel) return null
  let title = ''
  let icon: ReactNode = null
  let body: ReactNode = null
  switch (sel.t) {
    case 'room': {
      const f = findRoom(p, sel.id)
      if (!f) return null
      title = f.r.name
      icon = <span className="swatch" style={{ background: ROOM_TYPE[f.r.type]?.color }} />
      body = <RoomEditor key={sel.id} id={sel.id} />
      break
    }
    case 'wall': {
      if (!findWall(p, sel.id)) return null
      title = 'Wall'
      icon = <BrickWall size={18} />
      body = <WallEditor id={sel.id} />
      break
    }
    case 'stair': {
      const f = findStair(p, sel.id)
      if (!f) return null
      title = f.s.name
      icon = <Footprints size={18} />
      body = <StairEditor id={sel.id} />
      break
    }
    case 'opening': {
      const f = findOpening(p, sel.id)
      if (!f) return null
      title = f.o.kind === 'door' ? 'Door' : f.o.kind === 'window' ? 'Window' : 'Archway'
      body = <OpeningEditor id={sel.id} />
      break
    }
    case 'roofwin': {
      const f = findRoofWindow(p, sel.id)
      if (!f) return null
      title = f.w.kind === 'dormer' ? 'Dormer' : 'Roof window'
      body = <RoofWindowEditor id={sel.id} />
      break
    }
    case 'point': {
      const pt = p.points.find((x) => x.id === sel.id)
      if (!pt) return null
      const c = p.circuits.find((x) => x.id === pt.circuitId)
      title = pt.label || pointKind(pt.kind).label
      icon = <KindIcon kind={pt.kind} color={c?.color ?? 'var(--muted)'} size={24} />
      body = <PointEditor key={sel.id} id={sel.id} />
      break
    }
    case 'board': {
      const b = p.boards.find((x) => x.id === sel.id)
      if (!b) return null
      title = b.name
      icon = <span className="chip accent">DB</span>
      body = <BoardEditor id={sel.id} />
      break
    }
    case 'asset': {
      const a = p.assets.find((x) => x.id === sel.id)
      if (!a) return null
      title = a.name
      icon = <span className="chip blue">{a.tag || 'Asset'}</span>
      body = <AssetEditor id={sel.id} />
      break
    }
    case 'cable': {
      if (!p.cables.some((x) => x.id === sel.id)) return null
      title = 'Cable run'
      icon = <CableIcon size={18} />
      body = <CableEditor id={sel.id} />
      break
    }
    case 'obs': {
      const o = p.observations.find((x) => x.id === sel.id)
      if (!o) return null
      title = o.code === 'NOTE' ? 'Note' : `Observation ${o.code}`
      icon = <span className="dot" style={{ background: OBS_COLOR[o.code], width: 12, height: 12 }} />
      body = <ObsEditor id={sel.id} />
      break
    }
    case 'building': {
      const b = p.buildings.find((x) => x.id === sel.id)
      if (!b) return null
      title = b.name
      icon = b.grounds ? <LandPlot size={18} /> : p.kind === 'site' ? <span className="code-chip">{buildingCode(p, b)}</span> : null
      body = <BuildingEditor id={sel.id} />
      break
    }
    case 'road': {
      const r = (p.roads ?? []).find((x) => x.id === sel.id)
      if (!r) return null
      title = r.name
      icon = <Route size={18} />
      body = <RoadEditor id={sel.id} />
      break
    }
    case 'ground': {
      const g = (p.ground ?? []).find((x) => x.id === sel.id)
      if (!g) return null
      title = g.name
      icon = <Trees size={18} />
      body = <GardenEditor id={sel.id} />
      break
    }
    case 'tail': {
      if (!(p.tails ?? []).some((x) => x.id === sel.id)) return null
      title = 'Loose end'
      icon = <Spline size={18} />
      body = <TailEditor id={sel.id} />
      break
    }
  }
  // out of the way while lights are being chosen on the plan
  if (picking) return null
  return (
    <Sheet key={`${sel.t}:${sel.id}:${tourFolds}`} title={title} icon={icon} startShut={tourFolds || ui.mode !== '2d' || ui.tool === 'site' || ui.tool === 'road' || ui.tool === 'ground'}>
      {ro ? <InfoBody sel={sel} /> : body}
    </Sheet>
  )
}

/**
 * The panel itself. On a phone it is a sheet over the bottom of the plan, so it can be folded down to its heading:
 * while buildings are being moved about the site it starts folded, leaving the plan and the site buttons clear.
 */
function Sheet({ title, icon, startShut, children }: { title: string; icon: ReactNode; startShut: boolean; children: ReactNode }) {
  const phone = useIsPhone()
  const [shut, setShut] = useState(startShut)
  // on a phone it is a sheet along the bottom; anywhere else it can be put where it is wanted
  const f = useFloating('details', { off: phone })
  const folded = phone ? shut : f.shut
  const panel = f.ref
  useEffect(() => (panel.current ? holdStill(panel.current) : undefined), [panel])
  return (
    <div className={`float inspector ${folded ? 'shut' : ''}`} ref={f.ref}>
      <div className="head" {...f.head}>
        {f.grip}
        {icon}
        {phone ? (
          <button className="head-fold grow" onClick={() => setShut(!folded)} aria-expanded={!folded} aria-label={`${title} — ${folded ? 'show' : 'hide'} the details`}>
            <h3 className="grow ellipsis">{title}</h3>
            <span className="chip">{folded ? 'Details' : 'Hide'}</span>
            {folded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        ) : (
          <h3 className="grow ellipsis">{title}</h3>
        )}
        {f.tools}
        <button className="icon-btn sm" onClick={() => act().select(null)} aria-label="Close">
          <X size={16} />
        </button>
      </div>
      {!folded && <div className="body">{children}</div>}
      {f.corner}
    </div>
  )
}
