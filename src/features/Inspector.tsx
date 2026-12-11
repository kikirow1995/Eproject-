import { ArrowLeftRight, BrickWall, Cable as CableIcon, ClipboardList, Footprints, Link2, MapPin, Network, Plus, RotateCw, Tag, Trash2, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { MEASURED_ZS_FACTOR, REF_METHOD } from '../elec/bs7671'
import { boardDemand, boardZdb, calcAll, pointExpectations } from '../elec/calc'
import { cableLength, nodeName } from '../elec/routes'
import { add, fmtM, levelAbove, mul, norm, polyArea, round, stairRise, stairSteps, sub, v } from '../geom/geom'
import { deleteSelection } from '../model/actions'
import { ASSET_CATEGORIES, POINT_GROUPS, POINT_KINDS, ROOM_TYPE, ROOM_TYPES, pointKind } from '../model/catalog'
import { addLevelLike, assignCircuit, circuitRef, findOpening, findRoom, findStair, findWall, hostedOn, jointAt, moveHosted, moveJoint, roomContents, sameNode, seatStair, syncSpaces } from '../model/ops'
import { useProject, useStore, useUi, type Target } from '../model/store'
import type { Asset, Board, Cable, ID, ObsCode, Observation, Opening, Point, Project, RoomType, RouteMode, Stair } from '../model/types'
import { KindIcon, OBS_COLOR } from '../plan/symbols'
import { Field, Num, NumInput, Seg, Select, Text, Toggle, fmtOhm } from '../ui/kit'
import { roomNameOf } from './Diagram'

const act = () => useStore.getState()

function Actions(props: { target?: Target; children?: ReactNode }) {
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
      {props.target && (
        <button className="btn sm" onClick={() => act().goTo(props.target!, true)} title="Walk to this in 3D">
          <Footprints size={15} /> Walk to it
        </button>
      )}
      {props.children}
      <span className="grow" />
      <button className="btn sm danger" onClick={() => void deleteSelection()}>
        <Trash2 size={15} /> Delete
      </button>
    </div>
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
  const f = findRoom(p, id)
  if (!f) return null
  const { r, l } = f
  /** `walls` re-works the level's walls and spaces afterwards, for changes that add or remove walls. */
  const set = (fn: (r: NonNullable<ReturnType<typeof findRoom>>['r']) => void, key?: string, walls = false) =>
    act().mutate((d) => {
      const x = findRoom(d, id)
      if (!x) return
      fn(x.r)
      if (walls) syncSpaces(x.l)
    }, key)
  const per = r.poly.reduce((a, q, i) => a + Math.hypot(q.x - r.poly[(i + 1) % r.poly.length].x, q.y - r.poly[(i + 1) % r.poly.length].y), 0)
  const inside = roomContents(p, l.id, l, r.id)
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
      <dl className="kv">
        <dt>Floor area</dt>
        <dd>{polyArea(r.poly).toFixed(1)} m²</dd>
        <dt>{r.open || r.source === 'zone' ? 'Boundary' : 'Wall length'}</dt>
        <dd>{fmtM(per, 1)}</dd>
        <dt>In this room</dt>
        <dd>
          {inside.points.length} points · {inside.boards.length} boards · {inside.assets.length} assets
        </dd>
      </dl>
      {!r.source && <Toggle label="Open area (no walls)" checked={!!r.open} onChange={(v) => set((x) => void (x.open = v), undefined, true)} />}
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
      <Text label="Notes" value={r.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `rnotes${id}`)} />
      <div className="tiny faint">
        {r.source === 'walls'
          ? 'This space follows the walls around it. To reshape it, tap one of its walls and drag the wall or its ends.'
          : r.source === 'zone'
            ? 'A labelled area with no walls of its own. Drag a corner to reshape it or an edge to push or pull it.'
            : 'Drag a corner to reshape, drag an edge to push or pull the wall, double-tap an edge handle to add a corner.'}
      </div>
      <Actions target={{ t: 'room', id }}>
        <button className="btn sm" onClick={() => act().setUi({ labelRoom: id })} title="Pick a name from the list">
          <Tag size={15} /> Label
        </button>
      </Actions>
    </>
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

// ───────── Opening ─────────

// ───────── Wall ─────────

const WALL_THICKNESS = [
  { value: 0, label: 'Automatic — outside 225, inside 100 mm' },
  { value: 0.075, label: '75 mm — thin partition' },
  { value: 0.1, label: '100 mm — stud or single block' },
  { value: 0.15, label: '150 mm' },
  { value: 0.225, label: '225 mm — one-brick solid' },
  { value: 0.3, label: '300 mm — cavity wall' },
  { value: 0.45, label: '450 mm — thick stone' },
]

function WallEditor({ id }: { id: ID }) {
  const p = useProject()
  const f = findWall(p, id)
  if (!f) return null
  const { w, l } = f
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)
  const setLength = (len: number) =>
    act().mutate((d) => {
      const x = findWall(d, id)
      if (!x || len < 0.1) return
      // stretch from the first end; whatever is joined to the far end goes with it
      const to = add(x.w.a, mul(norm(sub(x.w.b, x.w.a)), len))
      const joint = jointAt(x.l, x.w.b)
      const hosted = hostedOn(d, x.l, joint.map((j) => j.wallId))
      moveJoint(x.l, joint, v(round(to.x, 0.001), round(to.y, 0.001)))
      moveHosted(d, x.l, hosted)
      syncSpaces(x.l)
    }, `wlen${id}`)
  const beside = l.rooms.filter((r) => r.source === 'walls' && r.poly.some((q, i) => onSeg(q, r.poly[(i + 1) % r.poly.length], w.a, w.b)))
  return (
    <>
      <Num label="Length" unit="m" value={round(L, 0.01)} dp={2} min={0.1} required onChange={(n) => setLength(n!)} />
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
      <div className="tiny faint">Drag the wall to move it, or drag either end to stretch or swing it. Walls that meet at a corner stay joined, and doors, windows and anything fixed to the wall move with it.</div>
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
  /** `seat` slides the flight back against the wall beside it after a change of width. */
  const set = (fn: (x: Stair) => void, key?: string, seat = false) =>
    act().mutate((d) => {
      const x = findStair(d, id)
      if (!x) return
      fn(x.s)
      if (seat) seatStair(x.l, x.s)
    }, key)
  const up = levelAbove(b, l)
  const rise = stairRise(b, l)
  const steps = stairSteps(rise)
  const going = s.kind === 'dogleg' ? (s.run - Math.min(s.width / 2, s.run * 0.4)) / Math.max(1, Math.ceil(steps / 2) - 1) : s.run / Math.max(1, steps - 1)
  return (
    <>
      <Text label="Name" value={s.name} onChange={(n) => set((x) => void (x.name = n), `stn${id}`)} />
      <Field label="Shape">
        <Seg<Stair['kind']>
          value={s.kind}
          onChange={(k) =>
            set(
              (x) => {
                // a dog-leg is two flights side by side, so it wants about twice the width and less length;
                // the bottom step stays where it is
                const d = { x: Math.cos(x.angle), y: Math.sin(x.angle) }
                const foot = { x: x.x - (d.x * x.run) / 2, y: x.y - (d.y * x.run) / 2 }
                if (k === 'dogleg' && x.kind !== 'dogleg') {
                  x.width = round(Math.max(x.width * 2, 1.8), 0.05)
                  x.run = round(Math.max(2.2, x.run * 0.7), 0.05)
                } else if (k === 'straight' && x.kind === 'dogleg') {
                  x.width = round(Math.max(0.8, x.width / 2), 0.05)
                  x.run = round(x.run / 0.7, 0.05)
                }
                x.kind = k
                x.x = round(foot.x + (d.x * x.run) / 2, 0.01)
                x.y = round(foot.y + (d.y * x.run) / 2, 0.01)
              },
              undefined,
              true,
            )
          }
          options={[
            { value: 'straight', label: 'Straight flight' },
            { value: 'dogleg', label: 'Dog-leg (half landing)' },
          ]}
        />
      </Field>
      <div className="grid c2">
        <Num label="Length on plan" unit="m" value={s.run} dp={2} min={0.8} required onChange={(n) => set((x) => void (x.run = Math.max(0.8, n!)), `strun${id}`)} />
        <Num label={s.kind === 'dogleg' ? 'Overall width' : 'Width'} unit="m" value={s.width} dp={2} min={0.5} required onChange={(n) => set((x) => void (x.width = Math.max(0.5, n!)), `stw${id}`, true)} />
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => set((x) => void (x.angle = Math.atan2(Math.sin(x.angle + Math.PI / 2), Math.cos(x.angle + Math.PI / 2))))} title="Turn a quarter turn">
          <RotateCw size={15} /> Turn
        </button>
        <button className="btn sm" onClick={() => set((x) => void (x.angle = Math.atan2(Math.sin(x.angle + Math.PI), Math.cos(x.angle + Math.PI))))} title="Swap which end is the bottom">
          <ArrowLeftRight size={15} /> Swap ends
        </button>
      </div>
      <dl className="kv">
        <dt>Climbs</dt>
        <dd>
          {rise.toFixed(2)} m in {steps} steps
        </dd>
        <dt>Each step</dt>
        <dd>
          {Math.round((rise / steps) * 1000)} mm rise · {Math.round(going * 1000)} mm going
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
      <Text label="Notes" value={s.notes} area rows={2} onChange={(n) => set((x) => void (x.notes = n), `stno${id}`)} />
      <div className="tiny faint">Drag the stairs on the plan to move them. The arrow points up the flight. In Walk mode you can climb them to the next level; the floor above is opened up over the flight automatically.</div>
      <Actions target={{ t: 'stair', id }} />
    </>
  )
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
        <Num label="Width" unit="m" value={o.width} min={0.3} required onChange={(v) => set((x) => void (x.width = v!))} />
        <Num label="Height" unit="m" value={o.height} min={0.3} required onChange={(v) => set((x) => void (x.height = v!))} />
        <Num label="Sill" unit="m" value={o.sill} min={0} required onChange={(v) => set((x) => void (x.sill = v!))} />
      </div>
      <div className="tiny faint">Drag it along the wall on the plan to reposition.</div>
      <Actions />
    </>
  )
}

// ───────── Point ─────────

function PointEditor({ id }: { id: ID }) {
  const p = useProject()
  const pt = p.points.find((x) => x.id === id)
  if (!pt) return null
  const k = pointKind(pt.kind)
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  const res = c ? calcAll(p).get(c.id) : undefined
  const exp = res ? pointExpectations(p, res).get(`p:${id}`) : undefined
  const set = (fn: (x: Point) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.points.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const me = { t: 'p' as const, id }
  const cables = p.cables.filter((x) => sameNode(x.a, me) || sameNode(x.b, me))
  const zsLimit = res?.zsMaxMeasured
  const mR = pt.test.r1r2
  const mZ = pt.test.zs
  const rBad = mR !== undefined && exp?.connected && (!isFinite(mR) || mR - exp.r1r2 > Math.max(0.05, exp.r1r2 * 0.25))
  const zBad = mZ !== undefined && zsLimit !== undefined && mZ > zsLimit
  return (
    <>
      <Text label="Label" value={pt.label} placeholder={k.label} onChange={(v) => set((x) => void (x.label = v), `pl${id}`)} />
      <div className="grid c2">
        <Field label="Accessory">
          <select value={pt.kind} onChange={(e) => set((x) => void (x.kind = e.target.value))}>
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
        <Num label="Height" unit="m" value={pt.h} dp={2} min={0} required onChange={(v) => set((x) => void (x.h = v!), `ph${id}`)} />
      </div>
      <CircuitSelect p={p} value={pt.circuitId} onChange={(cid) => act().mutate((d) => assignCircuit(d, id, cid))} />
      <div className="tiny muted">
        <MapPin size={11} style={{ verticalAlign: -1 }} /> {roomNameOf(p, pt)}
      </div>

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
                <dd>{fmtOhm(exp.r1r2)} Ω</dd>
                <dt>Expected Zs</dt>
                <dd>{fmtOhm(exp.zs)} Ω</dd>
                {zsLimit !== undefined && (
                  <>
                    <dt>Max measured Zs ({Math.round(MEASURED_ZS_FACTOR * 100)} %)</dt>
                    <dd>{fmtOhm(zsLimit)} Ω</dd>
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
                <Field label="Measured R1+R2">
                  <div className="with-unit">
                    <NumInput value={mR} dp={2} min={0} onChange={(v) => set((x) => void (x.test.r1r2 = v), `pr${id}`)} />
                    <span className="unit" style={{ color: mR === undefined ? undefined : rBad ? 'var(--bad)' : 'var(--ok)' }}>
                      Ω
                    </span>
                  </div>
                </Field>
                <Field label="Measured Zs">
                  <div className="with-unit">
                    <NumInput value={mZ} dp={2} min={0} onChange={(v) => set((x) => void (x.test.zs = v), `pz${id}`)} />
                    <span className="unit" style={{ color: mZ === undefined ? undefined : zBad ? 'var(--bad)' : 'var(--ok)' }}>
                      Ω
                    </span>
                  </div>
                </Field>
              </div>
              {rBad && <div className="issue fail">R1+R2 is {(mR! - exp.r1r2).toFixed(2)} Ω above the model — look for a loose or high-resistance joint between here and the previous point.</div>}
              {zBad && <div className="issue fail">Measured Zs exceeds the {fmtOhm(zsLimit)} Ω limit for this device.</div>}
            </>
          ) : (
            <div className="small muted">This point is on the circuit but has no cable to the board yet. Use “Wire” to join it.</div>
          )}
        </div>
      )}

      {cables.length > 0 && (
        <div className="col gap4">
          <div className="section-title">Connections</div>
          {cables.map((cb) => {
            const other = sameNode(cb.a, me) ? cb.b : cb.a
            const cc = p.circuits.find((x) => x.id === cb.circuitId)
            return (
              <div key={cb.id} className="tree-row" style={{ paddingLeft: 4 }} onClick={() => act().select({ t: 'cable', id: cb.id })}>
                <CableIcon size={14} color={cc?.color} />
                <div className="grow ellipsis small">
                  {cb.role === 'switch' ? 'Switch drop · ' : ''}
                  {nodeName(p, other)}
                </div>
                <span className="mono tiny muted">{cableLength(p, cb, cc).toFixed(1)} m</span>
              </div>
            )
          })}
        </div>
      )}
      <Text label="Notes" value={pt.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `pn${id}`)} />
      <Actions target={{ t: 'point', id }}>
        {c && (
          <>
            <button
              className="btn sm"
              title="Carry on wiring this circuit from here"
              onClick={() => act().setUi({ tool: 'point', activeCircuitId: c.id, chainFrom: me, mode: '2d', selection: null })}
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
  const set = (fn: (x: Board) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.boards.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const z = boardZdb(p, { ...b, zdb: undefined })
  const dem = boardDemand(p, id)
  const circuits = p.circuits.filter((c) => c.boardId === id)
  const feeders = p.circuits.filter((c) => c.kind === 'distribution' && c.boardId !== id)
  return (
    <>
      <Text label="Board name" value={b.name} onChange={(v) => set((x) => void (x.name = v), `bn${id}`)} />
      <div className="grid c2">
        <Select
          label="Type"
          value={b.kind}
          onChange={(v) => set((x) => void (x.kind = v))}
          options={[
            { value: 'consumer-unit', label: 'Consumer unit' },
            { value: 'distribution-board', label: 'Distribution board' },
            { value: 'switch-fuse', label: 'Switch-fuse' },
            { value: 'isolator', label: 'Isolator' },
            { value: 'meter', label: 'Meter / intake' },
          ]}
        />
        <Select
          label="Phases"
          value={b.phases}
          onChange={(v) => set((x) => void (x.phases = v as 1 | 3))}
          options={[
            { value: 1, label: 'Single phase' },
            { value: 3, label: 'Three phase' },
          ]}
        />
        <Num label="Ways" value={b.ways} min={1} required onChange={(v) => set((x) => void (x.ways = Math.round(v!)))} />
        <Num label="Mounting height" unit="m" value={b.h} dp={2} min={0} required onChange={(v) => set((x) => void (x.h = v!), `bh${id}`)} />
        <Select
          label="Main device"
          value={b.mainType}
          onChange={(v) => set((x) => void (x.mainType = v))}
          options={[
            { value: 'switch', label: 'Main switch' },
            { value: 'rcd', label: 'RCD' },
            { value: 'mcb', label: 'MCB' },
            { value: 'mccb', label: 'MCCB' },
            { value: 'fuse', label: 'Fuse' },
          ]}
        />
        <Num label="Rating" unit="A" value={b.mainRating} min={1} required onChange={(v) => set((x) => void (x.mainRating = v!))} />
      </div>
      <Field label="Supplied from">
        <select value={b.fedBy} onChange={(e) => set((x) => void (x.fedBy = e.target.value))}>
          <option value="origin">Origin of the installation</option>
          {feeders.map((c) => (
            <option key={c.id} value={c.id}>
              {p.boards.find((q) => q.id === c.boardId)?.name} — {circuitRef(p, c)}. {c.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid c2">
        <Num label="Measured Zdb" unit="Ω" value={b.zdb} dp={2} min={0} placeholder={z.z.toFixed(2)} hint={`Model: ${z.z.toFixed(2)} Ω`} onChange={(v) => set((x) => void (x.zdb = v), `bz${id}`)} />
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
        <dd>{dem.diversified.toFixed(0)} A after diversity</dd>
        <dt>Location</dt>
        <dd>{roomNameOf(p, b)}</dd>
      </dl>
      <Text label="Make / notes" value={b.make} onChange={(v) => set((x) => void (x.make = v), `bm${id}`)} />
      <Actions target={{ t: 'board', id }}>
        <button className="btn sm" onClick={() => act().setUi({ tab: 'circuits' })}>
          <ClipboardList size={15} /> Schedule
        </button>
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
  const overdue = a.nextDue && a.nextDue < new Date().toISOString().slice(0, 10)
  return (
    <>
      <Text label="Asset name" value={a.name} onChange={(v) => set((x) => void (x.name = v), `an${id}`)} />
      <div className="grid c2">
        <Text label="Tag / ID" value={a.tag} onChange={(v) => set((x) => void (x.tag = v), `at${id}`)} />
        <Select label="Category" value={a.category} onChange={(v) => set((x) => void (x.category = v))} options={ASSET_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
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
      {overdue && <div className="issue warn">Inspection or service is overdue.</div>}
      <CircuitSelect p={p} value={a.circuitId} onChange={(cid) => set((x) => void (x.circuitId = cid))} label="Supplied by" none="Not recorded" />
      <div className="grid c3">
        <Num label="Width" unit="m" value={a.w} dp={2} min={0.05} required onChange={(v) => set((x) => void (x.w = v!), `aw${id}`)} />
        <Num label="Depth" unit="m" value={a.d} dp={2} min={0.05} required onChange={(v) => set((x) => void (x.d = v!), `ad${id}`)} />
        <Num label="Height" unit="m" value={a.ht} dp={2} min={0.05} required onChange={(v) => set((x) => void (x.ht = v!), `aht${id}`)} />
      </div>
      <div className="tiny muted">
        <MapPin size={11} style={{ verticalAlign: -1 }} /> {roomNameOf(p, a)}
      </div>
      <Actions target={{ t: 'asset', id }}>
        <button className="btn sm" onClick={() => act().setUi({ tab: 'assets', assetId: id })}>
          <ClipboardList size={15} /> Full record
        </button>
      </Actions>
    </>
  )
}

// ───────── Cable ─────────

const ROUTES: { value: RouteMode; label: string }[] = [
  { value: 'auto', label: 'Automatic (by circuit)' },
  { value: 'ceiling', label: 'Through the ceiling void' },
  { value: 'floor', label: 'Under the floor' },
  { value: 'direct', label: 'Surface — straight between points' },
  { value: 'buried', label: 'Buried underground' },
]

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
  const r1 = res ? (L * res.r1m) / 1000 : undefined
  const r2 = res ? (L * res.r2m) / 1000 : undefined
  const expLeg = r1 !== undefined && r2 !== undefined ? r1 + r2 : undefined
  const bad = cb.measured !== undefined && expLeg !== undefined && (!isFinite(cb.measured) || cb.measured - expLeg > Math.max(0.05, expLeg * 0.3))
  return (
    <>
      {c && (
        <div className="row">
          <span className="swatch" style={{ background: c.color }} />
          <div className="grow">
            <div className="bold">{c.name}</div>
            <div className="tiny muted">
              {c.csa}/{c.cpc} mm² · method {c.method} · {REF_METHOD[c.method]?.label.split(' — ')[1]}
            </div>
          </div>
        </div>
      )}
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
      <Select label="Route" value={cb.route} onChange={(v) => set((x) => void (x.route = v))} options={ROUTES} />
      <div className="grid c2">
        <Num label="Measured length" unit="m" value={cb.lengthOverride} dp={1} min={0} placeholder="from model" onChange={(v) => set((x) => void (x.lengthOverride = v), `cl${id}`)} />
        <Num label="Measured L–cpc leg" unit="Ω" value={cb.measured} dp={2} min={0} onChange={(v) => set((x) => void (x.measured = v), `cm${id}`)} />
      </div>
      {bad && <div className="issue fail">This leg reads {(cb.measured! - expLeg!).toFixed(2)} Ω above its expected value — suspect a joint or damage along this run.</div>}
      <Select
        label="Role"
        value={cb.role}
        onChange={(v) => set((x) => void (x.role = v))}
        options={[
          { value: 'feed', label: 'Circuit feed' },
          { value: 'switch', label: 'Switch drop' },
          { value: 'link', label: 'Link / interconnect' },
        ]}
      />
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
      <Text label="Observation" value={o.text} area rows={4} placeholder="What did you find?" onChange={(v) => set((x) => void (x.text = v), `ot${id}`)} />
      <Text label="Location" value={o.where} placeholder="e.g. Kitchen, left of sink" onChange={(v) => set((x) => void (x.where = v), `ow${id}`)} />
      <CircuitSelect p={p} value={o.circuitId} onChange={(cid) => set((x) => void (x.circuitId = cid))} label="Related circuit" none="None" />
      <Toggle label="Resolved / remedied" checked={o.resolved} onChange={(v) => set((x) => void (x.resolved = v))} />
      <Actions target={o.x !== undefined ? { t: 'obs', id } : undefined} />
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
  return (
    <>
      <Text label="Building name" value={b.name} onChange={(v) => set((x) => void (x.name = v), `bdn${id}`)} />
      <div className="grid c3">
        <Num label="Site X" unit="m" value={b.origin.x} dp={2} required onChange={(v) => set((x) => void (x.origin.x = v!), `bdx${id}`)} />
        <Num label="Site Y" unit="m" value={b.origin.y} dp={2} required onChange={(v) => set((x) => void (x.origin.y = v!), `bdy${id}`)} />
        <Num label="Rotation" unit="°" value={b.rotation} dp={0} required onChange={(v) => set((x) => void (x.rotation = v!), `bdr${id}`)} />
      </div>
      <dl className="kv">
        <dt>Levels</dt>
        <dd>{b.levels.length}</dd>
        <dt>Rooms</dt>
        <dd>{b.levels.reduce((a, l) => a + l.rooms.length, 0)}</dd>
      </dl>
      <Text label="Notes" value={b.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `bdno${id}`)} />
      <div className="tiny faint">In Site mode, drag a building to position it on the site.</div>
      <Actions target={{ t: 'building', id }} />
    </>
  )
}

// ───────── Shell ─────────

export function Inspector() {
  const p = useProject()
  const ui = useUi()
  const sel = ui.selection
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
      body = <RoomEditor id={sel.id} />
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
    case 'point': {
      const pt = p.points.find((x) => x.id === sel.id)
      if (!pt) return null
      const c = p.circuits.find((x) => x.id === pt.circuitId)
      title = pt.label || pointKind(pt.kind).label
      icon = <KindIcon kind={pt.kind} color={c?.color ?? 'var(--muted)'} size={24} />
      body = <PointEditor id={sel.id} />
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
      body = <BuildingEditor id={sel.id} />
      break
    }
  }
  return (
    <div className="float inspector" key={`${sel.t}:${sel.id}`}>
      <div className="head">
        {icon}
        <h3 className="grow ellipsis">{title}</h3>
        <button className="icon-btn sm" onClick={() => act().select(null)} aria-label="Close">
          <X size={16} />
        </button>
      </div>
      <div className="body">{body}</div>
    </div>
  )
}
