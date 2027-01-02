import { Armchair, ArrowLeft, ArrowLeftRight, Box, BrickWall, Cable as CableIcon, ChevronDown, ChevronUp, ClipboardList, Copy, Ellipsis, FlipHorizontal2, Footprints, Grid2x2, LandPlot, Link2, MapPin, Network, Plus, RotateCw, Route, Spline, SwatchBook, Tag, Trash2, Trees, X, Zap } from 'lucide-react'
import { PartRoof, RoofControls, RoofIcon, seeRoof, SeeRoof } from './Roof'
import { GardenEditor } from './GardenEditor'
import { AssetFields, PutOnRegister, RecordLink } from './AssetBits'
import { BoardForm } from './BoardEditor'
import { andAttics, storeys } from '../geom/attic'
import { newRoofWindow } from '../geom/roofwindows'
import { findRoofWindow, placeInSlope } from '../model/attic'
import { roofForm, roofOver } from '../geom/roof'
import { limitOhm, ReadingInput } from './Reading'
import { CableCores, CableWiring, CorePick, LightCard, RingOffer, RingOpen, SwitchCard, Terminals } from './Wiring'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { holdStill } from '../platform/keyboard'
import { CableCard } from './CablePick'
import { MEASURED_ZS_FACTOR, R20, REF_METHOD, isOpen } from '../elec/bs7671'
import { cableSize, ownSize, sizeText } from '../elec/cables'
import { boardDemand, calcAll, judgeZs, pointExpectations } from '../elec/calc'
import { isExpected, over, putReading } from '../elec/readings'
import { cableLength, nodeName } from '../elec/routes'
import { STAIR_MAX_STEPS, add, bbox, fmtM, mul, norm, polyArea, reverseStair, round, shapeTurns, stairCount, stairLayout, stairRise, stairShape, stairSteps, stairTo, sub, theStorey, v, type StairShape } from '../geom/geom'
import { cutMirrored, cutOf, cutSize } from '../geom/stairs'
import { floorArea } from '../geom/regions'
import { deleteSelection } from '../model/actions'
import { equipmentOf, inThings } from '../model/assets'
import { addGrid, assignCircuit, familyOf, wireAuto } from '../model/auto'
import { floorType, roomJoists } from '../geom/voids'
import { AREA_COLORS, POINT_GROUPS, POINT_KINDS, ROOM_TYPE, ROOM_TYPES, kindName, pointKind, roomColor } from '../model/catalog'
import { faceAt, faceFor, roomSides, type WallFace } from '../model/faces'
import { legLabel } from '../model/legs'
import { cableMakeup, relay } from '../model/lighting'
import { landTail, removeTail, resumeTail, tailNear } from '../model/placing'
import { count, several } from '../model/included'
import { addLevel, circuitRef, findOpening, findRoom, findStair, findWall, plural, roomContents, rotateStair, sameNode, seatStair, syncSpaces, today, waysUsed } from '../model/ops'
import { roadToGround } from '../model/roadbed'
import { ROAD_KIND, ROAD_KINDS, buildingCode, isLinked, setBuildingCode } from '../model/site'
import { NOTE_KIND } from '../model/notes'
import { OTHER, wishName } from '../model/wishes'
import { swapKind } from '../model/place'
import { readOnly, useProject, useStore, useUi, type Target } from '../model/store'
import type { Asset, Cable, Circuit, ID, JoistDir, Point, Project, Road, RoofWindow, RoomType, Selection, Stair, StairTurn } from '../model/types'
import { ItemIcon, KindIcon, OBS_COLOR } from '../plan/symbols'
import { useTourFolds } from '../tour/state'
import { Field, Fold, Num, Seg, SIDEWAYS, Select, Text, Toggle, fmtOhm, useIsPhone, useScreen } from '../ui/kit'
import { roomNameOf } from './Diagram'
import { dressed, undress } from './dress'
import { FinishRow } from './FinishRow'
import { partsOf, placeName } from '../model/finishing'
import { another } from './Dock'
import { pickKind } from './ItemTray'
import { ConservatoryPanel, MadeOf } from './Conservatory'
import { endsOf, setWallMake } from '../model/conservatory'
import { OpeningPanel } from './Openings'
import { openingName } from '../model/openstyles'
import { InfoBody } from './InfoCard'
import { KeepAsNote, NoteFields, NotesOn, PutOnReport, ShareThis } from './NoteBits'
import { StairGlyph, StairShapePicker, Stepper } from './StairShapes'
import { openThings } from './things'
import { ThingRows } from './ThingRows'
import { Furnish, FurnishRoom } from './Furnish'
import { UsualPoints } from './Usual'
import { WishIcon, WishPanel } from './Wishes'
import { ShowThis } from './ShowThis'
import { holdWalls, moveWalls } from '../model/carry'
import { keepOpenings } from '../model/openings'
import { copyRoom } from '../model/copying'
import { anotherBuilding, CopyCard, RepeatCard } from './CopyBits'
import { WALL_THICKNESS, roomSize, setRoomSize } from '../model/rooms'
import { turnBuilding } from '../model/storeys'
import { BIG_UP, BIG_WALL, Size, Turn } from '../ui/size'
import { Heed, OpenHere } from '../ui/Heed'
import { useFloating } from '../ui/floating'
import { soon } from '../ui/lazy'
import { UndoRedo } from '../ui/Undo'

const act = () => useStore.getState()
const FinishPicker = soon(() => import('./FinishPicker').then((m) => m.FinishPicker))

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
      <button className="btn sm danger" title="Delete  ( Del )" onClick={() => void deleteSelection(props.of)}>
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
  /** One of the four conservatories, which has its sizes and its roof with the rest of what it is. */
  const plain = !!endsOf(l, r)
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
      <ConservatoryPanel id={id} />
      {/* what a conservatory is finished in goes with its glass and its frames; in any other room what is to be put in it comes first */}
      {r.make && <RoomFinishes id={id} />}
      {!plain && (size.width !== undefined || size.depth !== undefined) && (
        <div className="grid c2">
          {size.width !== undefined && <Size label="Width" value={size.width} min={0.3} big={BIG_WALL} hint={stopped === 'x' ? past : `Moves its right-hand ${r.source === 'zone' ? 'side' : 'wall'}`} onChange={resize('x')} />}
          {size.depth !== undefined && <Size label="Depth" value={size.depth} min={0.3} big={BIG_WALL} hint={stopped === 'y' ? past : `Moves its bottom ${r.source === 'zone' ? 'side' : 'wall'}`} onChange={resize('y')} />}
        </div>
      )}
      <dl className="kv">
        <dt>Floor area</dt>
        <dd>{floorArea(l, r).toFixed(1)} m²</dd>
        <dt>{r.open || r.source === 'zone' ? 'Boundary' : 'Wall length'}</dt>
        <dd>{fmtM(per, 1)}</dd>
        <dt>{r.source === 'zone' ? 'In this area' : 'In this room'}</dt>
        <dd>{[inside.points.length && plural(inside.points.length, 'item'), inside.boards.length && plural(inside.boards.length, 'board'), ...inThings(inside.assets)].filter(Boolean).join(' · ') || 'Nothing yet'}</dd>
      </dl>
      <RoomAdd id={id} />
      {r.source !== 'walls' && (
        <Toggle
          label="Open area (no walls)"
          checked={!!r.open || r.source === 'zone'}
          onChange={(v) =>
            set(
              (x) => {
                // out of doors there is only the ground; indoors it is a part of the floor, marked out
                if (v && !ROOM_TYPE[x.type].open) return void ((x.source = 'zone'), (x.tint ??= AREA_COLORS[0]))
                x.open = v || undefined
                delete x.source
              },
              undefined,
              true,
            )
          }
        />
      )}
      {r.source === 'zone' && (
        <div className="field colours">
          <label>Colour on the drawing</label>
          <div>
            {AREA_COLORS.map((col) => (
              <button key={col} type="button" className="colour" aria-label={`Colour ${col}`} aria-pressed={r.tint === col} style={{ background: col }} onClick={() => set((x) => void (x.tint = col))} />
            ))}
          </div>
        </div>
      )}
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
      {!r.make && <RoomFinishes id={id} />}
      {b && over && (!r.make || (r.roof && !plain)) && (
        <div className="col gap4">
          <PartRoof buildingId={b.id} part={over} all={roofForm(b)!.parts.filter((x) => !x.fixed)} />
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
          <ThingRows list={inside.assets.filter((a) => !a.plain)} />
          {inside.points.slice(0, 40).map((pt) => {
            const c = p.circuits.find((x) => x.id === pt.circuitId)
            return (
              <ItemRow
                key={pt.id}
                icon={<ItemIcon p={p} pt={pt} color={c?.color ?? 'var(--muted)'} size={20} />}
                name={pt.label || pointKind(pt.kind).label}
                sub={c ? c.name : 'not wired'}
                target={{ t: 'point', id: pt.id }}
              />
            )
          })}
          <ThingRows list={inside.assets.filter((a) => a.plain)} />
        </div>
      )}

      <div className="tiny faint">
        {r.source === 'walls'
          ? 'This space follows the walls around it. To reshape it, tap one of its walls and drag the wall or its ends.'
          : r.source === 'zone'
            ? 'Marked out with no walls. Drag a corner to reshape it, drag an edge to push or pull it, double-tap an edge handle to add a corner.'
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
        <button className="btn sm" onClick={() => act().setUi({ labelRoom: id })} title="Choose a name from the list">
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

/** What its floor, its walls and its ceiling are finished in, where it has them. */
function RoomFinishes({ id }: { id: ID }) {
  const p = useProject()
  return (
    <div className="fin-rows">
      <div className="section-title">Finishes</div>
      {partsOf(p, id).map((part) => (
        <FinishRow key={part} on={{ t: 'room', id, part }} label={{ floor: 'Floor', walls: 'Walls', ceiling: 'Ceiling' }[part]} />
      ))}
    </div>
  )
}

const GRID_KINDS = ['downlight', 'light', 'batten', 'panel-light', 'high-bay', 'emergency-light', 'smoke']

/** Quick ways to put electrics in a room: pick an item to tap in, or lay lights out in a grid. */
function RoomAdd({ id }: { id: ID }) {
  const [kind, setKind] = useState('downlight')
  const area = useStore((s) => findRoom(s.project!, id)?.r.source === 'zone')
  const [rows, setRows] = useState(2)
  const [per, setPer] = useState(3)
  return (
    <div className="col gap4">
      <div className="section-title">Add to this {area ? 'area' : 'room'}</div>
      <UsualPoints id={id} />
      <div className="label-picks">
        {['socket2', 'light', 'switch1', 'smoke'].map((k) => (
          <button key={k} className="label-pick" onClick={() => pickKind(k)} title={`Tap where each ${kindName(k).toLowerCase()} goes`}>
            <KindIcon kind={k} color="var(--text)" size={20} /> {kindName(k)}
          </button>
        ))}
        <button className="label-pick" onClick={() => openThings(id)} title="Tables, chairs, beds, kitchen units, appliances: what goes in a room like this comes first">
          <Armchair size={20} /> Furniture
        </button>
      </div>
      <FurnishRoom id={id} />
      <div className="card tight col gap4">
        <Fold title="Lay out a grid" say="Rows of lights, evenly over the room">
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="What to set out">
            {GRID_KINDS.map((k) => (
              <option key={k} value={k}>
                {several(kindName(k))}
              </option>
            ))}
          </select>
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
              if (!res.placed) return st.toast('Nothing fitted in this room')
              st.toastUndo(`${count(res.placed, kindName(kind))} added${res.circuitName ? ` on ${res.circuitName}` : st.ui.autoWire && !st.project?.boards.length ? '. They are wired when the consumer unit goes in' : ''}`)
            }}
          >
            <Plus size={16} /> Add {count(rows * per, kindName(kind))}
          </button>
        </Fold>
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
      <MadeOf
        value={w.make}
        onChange={(make) =>
          act().mutate((d) => {
            const x = findWall(d, id)
            if (x) setWallMake(x.l, x.w, make)
          })
        }
      />
      <dl className="kv">
        <dt>Between</dt>
        <dd>{beside.length ? beside.map((r) => r.name).join(' · ') : 'Not closing anything in yet'}</dd>
      </dl>
      <div className="fin-rows">
        <FinishRow on={{ t: 'wall', id }} label="Outside" />
        {beside.map((r) => (
          <FinishRow key={r.id} on={{ t: 'room', id: r.id, part: 'walls' }} label={`${r.name} walls`} />
        ))}
      </div>
      <div className="tiny faint">Drag the wall to move it, or drag either end to stretch or swing it. Walls that meet at a corner stay joined, partitions that stop against it stay against it, and doors, windows and anything fixed to it move with it.</div>
      <NotesOn on={{ t: 'wall', id }} />
      <Actions target={{ t: 'wall', id }} />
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
  const { stages, start } = cutOf(b, l, s)
  const opening = up && cutSize(b, l, s)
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
          <button className="btn sm" onClick={() => set((x) => {
            for (const t of x.turns) t.dir = t.dir === 'left' ? 'right' : 'left'
            if (x.cut) x.cut = cutMirrored(x.cut)
          }, undefined, true)} title="Swap left turns for right turns">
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
          {l.name} → {up ? up.name : 'no storey above yet'}
        </dd>
      </dl>
      {up && (
        <div className="turn-card">
          <span className="bold small">Opening up into {theStorey(up)}</span>
          <Seg<string>
            value={typeof s.cut === 'object' ? ('shape' in s.cut ? 'own' : 'from') : (s.cut ?? 'usual')}
            onChange={(v) => set((x) => void (v === 'usual' ? delete x.cut : (x.cut = v as 'all' | 'none')))}
            options={[
              { value: 'usual', label: 'Where it’s needed' },
              { value: 'all', label: 'All the stairs' },
              { value: 'none', label: 'None' },
            ]}
          />
          {start !== undefined && stages.length > 1 && (
            <Stepper
              label="Starts over step"
              say={start > 0 && stages[start - 1].turn ? 'after the turn' : stages[start].turn ? 'at the turn' : undefined}
              value={stages[start].first}
              min={stages[0].first}
              max={stages[stages.length - 1].first}
              onChange={(v) => {
                // a turn is under the opening as a whole or not at all: on to the next of the steps it can start at
                const to = stages[start + (v > stages[start].first ? 1 : -1)]
                if (to) set((x) => void (x.cut = { from: to.first }), `stcut${id}`)
              }}
            />
          )}
          <div className="tiny muted">
            {opening ? `${opening.long.toFixed(2)} × ${opening.wide.toFixed(2)} m${typeof s.cut === 'object' && 'shape' in s.cut ? ', your own size' : ''}. ` : `The floor of ${theStorey(up)} carries on right over them. `}
            {opening && 'To make it any size, drag a side of the dashed line, on either floor.'}
          </div>
        </div>
      )}
      <div className="col" style={{ gap: 8 }}>
        <Toggle label="Banister up the sides with no wall" checked={!s.noBanister} onChange={(on) => set((x) => void (on ? delete x.noBanister : (x.noBanister = true)))} />
        {up && opening && <Toggle label={`Rail round the opening on ${theStorey(up)}`} checked={!s.noGuard} onChange={(on) => set((x) => void (on ? delete x.noGuard : (x.noGuard = true)))} />}
      </div>
      {!up && (
        <button
          className="btn"
          onClick={() => {
            let [nid, name] = ['', '']
            act().mutate((d) => {
              const made = addLevel(d, b.id)
              nid = made?.id ?? ''
              name = made?.name ?? ''
            })
            if (nid) act().toastUndo(`An empty ${name.toLowerCase()} added for these stairs to lead to`)
          }}
        >
          <Plus size={16} /> Add the storey these stairs lead to
        </button>
      )}

      <div className="tiny faint">Drag the stairs to move them. On the plan the dot is the bottom step and the arrow points up, and the steps are numbered while they are selected. In Walk you can climb them.</div>
      <NotesOn on={{ t: 'stair', id }} />
      <Actions target={{ t: 'stair', id }} />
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
          { value: 'window', label: 'Skylight' },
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
      <div className="tiny faint">Drag it to move it. {dormer ? 'On the plan the blue line is its front window; it runs back from there into the slope.' : ''}</div>
      <NotesOn on={{ t: 'roofwin', id }} />
      <Actions target={{ t: 'roofwin', id }} />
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
      {pt.lib && <WiredIn id={id} />}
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
              {rBad && <Heed k={`p:${id}:r`} kind="p:r" measured={!isOpen(mR)} level="fail" title={pt.label || k.label} text={isOpen(mR) ? 'R1+R2 reads open circuit here — look for a break, or a conductor out of its terminal, between here and the previous point.' : `R1+R2 is ${(mR! - exp.r1r2).toFixed(2)} Ω above what is expected — look for a loose or high-resistance joint between here and the previous point.`} />}
              {zs && <Heed k={`pz:${id}`} kind="pz" level={zs.level} title={pt.label || k.label} text={zs.text} />}
            </>
          ) : (
            <div className="small muted">This point is on the circuit, but no cable goes to it yet. Draw one to it with the Cable tool.</div>
          )}
        </div>
      )}

      <Terminals id={id} />

      <NotesOn on={{ t: 'point', id }} />
      {repeating && <RepeatCard id={id} onDone={() => setRepeating(false)} />}
      <Actions target={{ t: 'point', id }}>
        <button className="btn sm" title="Place more of the same, at the same height  ( Ctrl+D )" onClick={() => another({ t: 'point', id })}>
          <Plus size={15} /> Another
        </button>
        {onWall && (
          <button className={`btn sm ${repeating ? 'on' : ''}`} aria-expanded={repeating} title="More of the same along this wall, evenly spaced" onClick={() => setRepeating(!repeating)}>
            <Ellipsis size={15} /> Repeat along the wall
          </button>
        )}
        {pointKind(pt.kind).mount === 'wall' && <SeeOnWall at={pt} wall={(l) => faceFor(l, pt)} />}
        <PutOnRegister pointId={id} />
        {c && (
          <>
            <button
              className="btn sm"
              title="Carry on wiring this circuit from here, by hand"
              onClick={() => act().setUi({ tool: 'point', autoWire: false, activeCircuitId: c.id, chainFrom: me, selection: null })}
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

function BoardEditor({ id }: { id: ID }) {
  const p = useProject()
  const b = p.boards.find((x) => x.id === id)
  if (!b) return null
  const dem = boardDemand(p, id)
  const ways = waysUsed(p, b)
  return (
    <>
      <BoardForm id={id} under={<RecordLink p={p} boardId={id} />} />
      <dl className="kv">
        <dt>Circuits</dt>
        <dd>
          {ways.used} of {ways.of} ways
        </dd>
        <dt>Estimated demand</dt>
        <dd>
          {dem.diversified.toFixed(0)} A after diversity{b.phases === 3 ? ', busiest phase' : ''}
        </dd>
        <dt>Location</dt>
        <dd>{roomNameOf(p, b)}</dd>
      </dl>
      <NotesOn on={{ t: 'board', id }} />
      <Actions target={{ t: 'board', id }}>
        <button className="btn sm" onClick={() => act().jump({ tab: 'circuits' })}>
          <ClipboardList size={15} /> Schedule
        </button>
        {b.kind !== 'feeder-pillar' && <SeeOnWall at={b} wall={(l) => faceFor(l, b)} />}
        <PutOnRegister boardId={id} />
      </Actions>
    </>
  )
}

// ───────── Asset ─────────

const ThingCard = soon(() => import('./ThingCard').then((m) => m.default))
const WiredIn = soon(() => import('./ThingCard').then((m) => m.WiredIn))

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
      {a.lib && !linked ? <ThingCard id={id} /> : <AssetFields id={id} />}
      {overdue && <Heed k={`ad:${a.id}`} kind="ad" level="warn" title={[a.tag, a.name].filter(Boolean).join(' ')} text="Inspection or service is overdue." />}
      {!linked && !a.lib && (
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
      {(!a.lib || linked) && (
        <div className="tiny muted">
          <MapPin size={11} style={{ verticalAlign: -1 }} /> {bld?.grounds ? bld.name : `${p.kind === 'site' && bld ? `${bld.name} · ` : ''}${roomNameOf(p, a)}`}
        </div>
      )}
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
        <Num label="Measured length" unit="m" value={cb.lengthOverride} dp={1} min={0} placeholder="as drawn" onChange={(v) => set((x) => void (x.lengthOverride = v), `cl${id}`)} />
        <Num label="Measured L–cpc leg" unit="Ω" value={cb.measured} dp={2} min={0} onChange={(v) => set((x) => void (x.measured = v), `cm${id}`)} />
      </div>
      {bad && <Heed k={`l:${id}`} kind={isOpen(cb.measured) ? 'l:open' : 'l:high'} measured={!isOpen(cb.measured)} level="fail" title={`Cable from ${nodeName(p, cb.a)} to ${nodeName(p, cb.b)}`} text={isOpen(cb.measured) ? 'This leg reads open circuit end to end.' : `This leg reads ${(cb.measured! - expLeg!).toFixed(2)} Ω above its expected value — suspect a joint or damage along this run.`} />}
      <NotesOn on={{ t: 'cable', id }} />
      <Actions target={{ t: 'cable', id }} />
    </>
  )
}

// ───────── Observation ─────────

// the same boxes as on a report, fetched when one is opened
const JobObs = soon(() => import('../certs/ObsFields').then((m) => m.JobObs))

export function ObsEditor({ id }: { id: ID }) {
  const o = useProject().observations.find((x) => x.id === id)
  if (!o) return null
  return (
    <>
      <Suspense fallback={null}>
        <JobObs id={id} />
      </Suspense>
      <Toggle label="Resolved / remedied" checked={o.resolved} onChange={(v) => act().mutate((d) => d.observations.forEach((x) => x.id === id && (x.resolved = v)))} />
      <Actions target={o.x !== undefined ? { t: 'obs', id } : undefined} of={{ t: 'obs', id }}>
        <KeepAsNote id={id} />
      </Actions>
    </>
  )
}

/** A note put down on the plan. */
function NotePanel({ id }: { id: ID }) {
  return (
    <>
      <NoteFields id={id} />
      <Actions target={{ t: 'note', id }}>
        <ShareThis id={id} />
        <PutOnReport id={id} />
      </Actions>
    </>
  )
}

// ───────── Building ─────────

function BuildingEditor({ id }: { id: ID }) {
  const p = useProject()
  const [copying, setCopying] = useState(false)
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
        <NotesOn on={{ t: 'building', id }} />
        {/* a site is never without its grounds; the garden of a house can go again */}
        {!site && <Actions of={{ t: 'building', id }} />}
      </>
    )
  return (
    <>
      <Text label="Building name" value={b.name} onChange={(v) => set((x) => void (x.name = v), `bdn${id}`)} />
      {code}
      <div className="grid c2">
        <Num label="Across the plan" unit="m" value={b.origin.x} dp={2} required onChange={(v) => set((x) => void (x.origin.x = v!), `bdx${id}`)} />
        <Num label="Down the plan" unit="m" value={b.origin.y} dp={2} required onChange={(v) => set((x) => void (x.origin.y = v!), `bdy${id}`)} />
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
        <dt>Storeys</dt>
        <dd>{storeys(b).length + andAttics(b)}</dd>
        <dt>Rooms</dt>
        <dd>{b.levels.reduce((a, l) => a + l.rooms.length, 0)}</dd>
        {site && (
          <>
            <dt>Assets</dt>
            <dd>{equipmentOf(p).filter((a) => a.buildingId === id).length}</dd>
          </>
        )}
      </dl>
      <Furnish at={{ buildingId: id }} hint="Every room with what is usual in it. What is there already stays, and all of it can be moved, changed or taken out" />
      <div className="section-title">Roof and outside walls</div>
      <RoofControls buildingId={id} />
      <SeeRoof buildingId={id} />
      <div className="tiny faint">With the Site tool, drag a building to position it on the site.</div>
      <NotesOn on={{ t: 'building', id }} />
      {copying && <CopyCard what="building" onCopy={(o) => anotherBuilding(id, o)} />}
      <Actions target={{ t: 'building', id }}>
        <button className={`btn sm ${copying ? 'on' : ''}`} aria-expanded={copying} onClick={() => setCopying(!copying)} title="Another building the same">
          <Copy size={15} /> Copy
        </button>
        {site && (
          <button className="btn sm" onClick={() => act().jump({ tab: 'assets', assetBuilding: id })}>
            <ClipboardList size={15} /> Its assets
          </button>
        )}
      </Actions>
    </>
  )
}

// ───────── Roof ─────────

/** One of the roofs of a building, picked by tapping it: the main one brings the rest with it, and another is changed by itself. */
function RoofEditor({ id, part: at }: { id: ID; part: number }) {
  const p = useProject()
  const b = p.buildings.find((x) => x.id === id)
  if (!b) return null
  const parts = roofForm(b)?.parts ?? []
  const part = parts[at]
  const other = part && !part.main && !part.fixed
  return (
    <>
      {other ? <PartRoof buildingId={id} part={part} all={parts.filter((x) => !x.fixed)} /> : <RoofControls buildingId={id} />}
      {part && <NotesOn on={{ t: 'roof', id, part: at }} />}
      <Actions>
        {other && b.roof && (
          <button className="btn sm" onClick={() => act().select({ t: 'roof', id, part: parts.findIndex((x) => x.main) })}>
            <RoofIcon size={15} /> All the roofs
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
  const lift = (to: { level: number; to?: number; dir?: number }) => {
    let made: unknown
    act().mutate((d) => void (made = roadToGround(d, id, to)))
    if (!made) return act().toast('It goes round in a ring, and a ring cannot have a height. Draw it as two that meet.')
    act().select({ t: 'ground', id })
  }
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
      <Field label="Height" hint="It lies on the ground as that is. Given a height or a slope it is a piece of the ground itself, with a box for how high each end of it is. A minus is below ground.">
        <div className="row wrap" role="group" aria-label="Height">
          <button className="chip on">Ground level</button>
          <button className="chip" onClick={() => lift({ level: -0.2 })}>
            Lower, −200 mm
          </button>
          <button className="chip" onClick={() => lift({ level: 0.2 })}>
            Higher, +200 mm
          </button>
          <button className="chip" onClick={() => lift({ level: 0, to: 0.2, dir: 0 })}>
            Slopes
          </button>
        </div>
      </Field>
      <dl className="kv">
        <dt>{area ? 'Area' : 'Length'}</dt>
        <dd>{area ? `${Math.abs(polyArea(r.pts)).toFixed(0)} m²` : fmtM(len)}</dd>
        <dt>Corners</dt>
        <dd>{r.pts.length}</dd>
      </dl>
      <FinishRow on={{ t: 'road', id }} label="Finish" />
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
  const picking = !!ui.pickGroup
  const tourFolds = useTourFolds()
  const ro = useStore(readOnly)
  // what something is finished in is chosen in the place of its panel, whether or not it has one
  if (ui.panel === 'finishes' && ui.finishing && !ro && !picking)
    return (
      <Sheet
        key="finishes"
        name="finishes"
        title="Finishes"
        sub={placeName(p, ui.finishing)}
        icon={<SwatchBook size={18} />}
        startShut={false}
        onBack={sel ? dressed : undefined}
        onClose={undress}
        undo
      >
        <FinishPicker on={ui.finishing} />
      </Sheet>
    )
  if (!sel) return null
  let title = ''
  let icon: ReactNode = null
  let body: ReactNode = null
  switch (sel.t) {
    case 'room': {
      const f = findRoom(p, sel.id)
      if (!f) return null
      title = f.r.name
      icon = <span className="swatch" style={{ background: roomColor(f.r) }} />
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
      title = openingName(f.o)
      body = (
        <>
          <OpeningPanel id={sel.id} />
          <NotesOn on={{ t: 'opening', id: sel.id }} />
          <Actions target={{ t: 'opening', id: sel.id }}>
            {f.o.kind !== 'gap' && !(ui.mode === '2d' && ui.face === 'wall') && (
              <button className="btn sm" title="Each tap on a wall puts in another just like it  ( Ctrl+D )" onClick={() => another(sel)}>
                <Plus size={15} /> Another
              </button>
            )}
          </Actions>
        </>
      )
      break
    }
    case 'roofwin': {
      const f = findRoofWindow(p, sel.id)
      if (!f) return null
      title = f.w.kind === 'dormer' ? 'Dormer' : 'Skylight'
      body = <RoofWindowEditor id={sel.id} />
      break
    }
    case 'point': {
      const pt = p.points.find((x) => x.id === sel.id)
      if (!pt) return null
      const c = p.circuits.find((x) => x.id === pt.circuitId)
      title = pt.label || pointKind(pt.kind).label
      icon = <ItemIcon p={p} pt={pt} color={c?.color ?? 'var(--muted)'} size={24} />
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
      title = o.code === 'NOTE' ? 'Note' : `Observation ${o.code}`.trim()
      icon = <span className="dot" style={{ background: OBS_COLOR[o.code || 'NOTE'], width: 12, height: 12 }} />
      body = <ObsEditor id={sel.id} />
      break
    }
    case 'note': {
      const n = p.notebook?.find((x) => x.id === sel.id)
      if (!n) return null
      title = NOTE_KIND[n.kind].label
      icon = <span className="dot" style={{ background: NOTE_KIND[n.kind].color, width: 12, height: 12 }} />
      body = <NotePanel key={sel.id} id={sel.id} />
      break
    }
    case 'wish': {
      const w = p.wishes?.find((x) => x.id === sel.id)
      if (!w) return null
      title = w.kind === OTHER && !w.words?.trim() ? 'In your own words' : wishName(w)
      icon = <WishIcon kind={w.kind} />
      body = <WishPanel key={sel.id} id={sel.id} />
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
    case 'roof': {
      const b = p.buildings.find((x) => x.id === sel.id)
      if (!b || (!b.roof && !roofForm(b)?.parts[sel.part])) return null
      title = roofForm(b)?.parts[sel.part]?.title || 'Roof'
      icon = <RoofIcon size={18} />
      body = <RoofEditor id={sel.id} part={sel.part} />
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
  // out of the way while lights are being chosen
  if (picking) return null
  return (
    <Sheet key={`${sel.t}:${sel.id}:${sel.t === 'roof' ? sel.part : ''}:${tourFolds}`} title={title} icon={icon} startShut={sel.t !== 'wish' && (tourFolds || ui.mode !== '2d' || ui.tool === 'site' || ui.tool === 'road' || ui.tool === 'ground')}>
      {'id' in sel && !ro && <OpenHere t={sel.t} id={sel.id} />}
      <ShowThis sel={sel} />
      {ro && sel.t !== 'wish' ? <InfoBody sel={sel} /> : body}
    </Sheet>
  )
}

/**
 * The panel itself. On a phone it is a sheet over the bottom of the plan, so it can be folded down to its heading:
 * in 3D, and while buildings are being moved about the site, it starts folded, and what was tapped can be seen and moved.
 */
function Sheet({ title, sub, icon, startShut, name = 'details', onBack, onClose, undo, children }: { title: string; sub?: string; icon: ReactNode; startShut: boolean; name?: string; onBack?: () => void; onClose?: () => void; /** One thing after another is tried in it, and on a phone it lies over the button that takes the last of them back. */ undo?: boolean; children: ReactNode }) {
  const phone = useIsPhone()
  const sideways = useScreen(SIDEWAYS)
  const [shut, setShut] = useState(startShut)
  // on a phone it is a sheet along the bottom; anywhere else it can be put where it is wanted
  const f = useFloating(name, { off: phone, small: sideways && startShut })
  const folded = phone ? shut : f.shut
  const panel = f.ref
  useEffect(() => (panel.current ? holdStill(panel.current) : undefined), [panel])
  return (
    <div className={`float inspector ${name} ${folded ? 'shut' : ''}`} ref={f.ref}>
      <div className="head" {...f.head}>
        {f.grip}
        {onBack && (
          <button className="icon-btn sm" onClick={onBack} aria-label="Back" title="Back to its details">
            <ArrowLeft size={16} />
          </button>
        )}
        {icon}
        {phone ? (
          <button className="head-fold grow" onClick={() => setShut(!folded)} aria-expanded={!folded} aria-label={`${title} — ${folded ? 'show' : 'hide'} the details`}>
            <h3 className="grow ellipsis">
              {title}
              {sub && <small className="ellipsis">{sub}</small>}
            </h3>
            <span className="chip">{folded ? (sub ? 'Show' : 'Details') : 'Hide'}</span>
            {folded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        ) : (
          <h3 className="grow ellipsis">
            {title}
            {sub && <small className="ellipsis">{sub}</small>}
          </h3>
        )}
        {undo && phone && <UndoRedo />}
        {f.tools}
        <button className="icon-btn sm" onClick={onClose ?? (() => act().select(null))} aria-label="Close">
          <X size={16} />
        </button>
      </div>
      {!folded && <div className="body">{children}</div>}
      {f.corner}
    </div>
  )
}
