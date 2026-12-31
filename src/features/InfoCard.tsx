import { Lightbulb, BrickWall, Cable as CableIcon, Check, ClipboardList, Footprints, Grid2x2, MapPin, Network, TriangleAlert } from 'lucide-react'
import { workFrom } from '../model/operate'
import type { ReactNode } from 'react'
import { OCPD_TYPE, REF_METHOD, isOpen, readingText } from '../elec/bs7671'
import { cableSize, sizeText } from '../elec/cables'
import { boardZdb, calcAll, judgeZs } from '../elec/calc'
import { expectations, isExpected, legRows, over } from '../elec/readings'
import { cableLength, findLevel, nodeName } from '../elec/routes'
import { andAttics, headAt, storeys } from '../geom/attic'
import { findRoofWindow } from '../model/attic'
import { bbox, fmtM, polyArea, roomNameAt, spotsIn, stairCount, stairRise, stairShape } from '../geom/geom'
import { openRoof, underGlass } from '../geom/glass'
import { enclosedRooms, floorArea, levelFootprint, regionArea } from '../geom/regions'
import { partSummary, roofForm } from '../geom/roof'
import { typeName } from '../model/assets'
import { BOARD_KIND_LABEL, kindName, pointKind, ROOM_TYPE } from '../model/catalog'
import { faceFor } from '../model/faces'
import { GROUND_KIND } from '../model/ground'
import { JOINT, cableMakeup, coreLetters, canSwitch, groupOfLight, groupsOfSwitch, isSwitch, switchSummary, worked } from '../model/lighting'
import { NOTE_KIND, obsWhere, placeWords, subjectOf } from '../model/notes'
import { circuitRef, findOpening, findRoom, findStair, findWall, itemName, roomContents, sameNode, today } from '../model/ops'
import { ROAD_KIND, buildingCode, isLinked } from '../model/site'
import { useProject, useStore, useUi, type Target } from '../model/store'
import type { Asset, Circuit, ID, Placed, Point, Project, Selection } from '../model/types'
import { ItemIcon, OBS_COLOR } from '../plan/symbols'
import { fmtDate, fmtOhm } from '../ui/kit'
import { Finishes } from './FinishRow'
import { NotesOn } from './NoteBits'
import { OpenShut } from './Openings'
import { PhotosOn } from './Photos'
import { ThingRows } from './ThingRows'

const act = () => useStore.getState()

const MAIN_WORDS: Record<string, string> = { switch: 'main switch', rcd: 'RCD main switch', mcb: 'main circuit-breaker', mccb: 'main MCCB', fuse: 'main fuse' }
const CONDITION: Record<Asset['condition'], { label: string; cls: string }> = {
  good: { label: 'Good', cls: 'ok' },
  fair: { label: 'Fair', cls: '' },
  poor: { label: 'Poor', cls: 'warn' },
  defective: { label: 'Defective', cls: 'bad' },
}
const SHAPE_WORDS: Record<string, string> = {
  straight: 'Straight flight',
  'l-left': 'Quarter turn to the left',
  'l-right': 'Quarter turn to the right',
  'u-left': 'Half turn to the left',
  'u-right': 'Half turn to the right',
  custom: 'Flights and turns',
}

/** A protective device in a few words: "32 A type B RCBO, 30 mA". */
export function deviceWords(c: Circuit): string {
  const t = OCPD_TYPE[c.ocpd.type]
  const name = c.ocpd.type === 'MCB' ? 'circuit-breaker' : c.ocpd.type === 'RCBO' ? 'RCBO' : c.ocpd.type === 'MCCB' ? 'MCCB' : `${t?.fuse ? 'fuse' : 'circuit-breaker'} (${t?.bs ?? c.ocpd.type})`
  const curve = t?.curves ? ` type ${c.ocpd.curve}` : ''
  const rcd = c.rcd ? `, ${c.rcdIdn} mA RCD` : ''
  return `${c.ocpd.rating} A${curve} ${name}${rcd}`
}

/** What something has been finished in: nothing where nobody has said. */
const chosen = (p: Project, ...of: (ID | undefined)[]): ReactNode => {
  const has = of.filter((x): x is ID => !!x)
  return has.length ? <Finishes p={p} of={has} /> : ''
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)
  if (!shown.length) return null
  return (
    <dl className="kv facts">
      {shown.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function Where({ p, at, room }: { p: Project; at: Pick<Placed, 'buildingId' | 'levelId'>; room?: string }) {
  const loc = findLevel(p, at.buildingId, at.levelId)
  const words = placeWords(p, loc?.b, loc?.l, room)
  if (!words) return null
  return (
    <div className="small muted">
      <MapPin size={12} style={{ verticalAlign: -1 }} /> {words}
    </div>
  )
}

/** The circuit something is on: tap to see the whole of it lit up, with its diagram. */
function CircuitRow({ p, c, onGo }: { p: Project; c: Circuit; onGo?: () => void }) {
  const board = p.boards.find((b) => b.id === c.boardId)
  return (
    <button className="info-circuit" onClick={() => (onGo?.(), act().goTo({ t: 'circuit', id: c.id }))} title="Show the whole circuit, with its wiring diagram">
      <span className="swatch" style={{ background: c.color }} />
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="bold ellipsis" style={{ display: 'block' }}>
          {circuitRef(p, c)} · {c.name}
        </span>
        <span className="tiny muted ellipsis" style={{ display: 'block' }}>
          {deviceWords(c)}
          {board ? ` · ${board.name}` : ''}
        </span>
      </span>
      <Network size={16} className="muted" />
    </button>
  )
}

function Remark({ text }: { text?: string }) {
  if (!text?.trim()) return null
  return (
    <div className="info-remark">
      <div className="section-title" style={{ margin: 0 }}>
        Remarks
      </div>
      <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
        {text}
      </div>
    </div>
  )
}

function Go({ target, circuit, children }: { target?: Target; circuit?: ID; children?: ReactNode }) {
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
      {target && (
        <button className="btn sm primary" onClick={() => act().goTo(target, true)} title="Stand in front of this in 3D">
          <Footprints size={15} /> Walk to it
        </button>
      )}
      {circuit && (
        <button className="btn sm" onClick={() => act().goTo({ t: 'circuit', id: circuit })} title="Show the whole circuit, with its wiring diagram">
          <Network size={15} /> Wiring diagram
        </button>
      )}
      {children}
    </div>
  )
}

/** Turn to the wall something is fixed to, or back to the plan. */
function WallButton({ at }: { at: Placed }) {
  const p = useProject()
  const ui = useUi()
  const loc = findLevel(p, at.buildingId, at.levelId)
  if (!loc || loc.b.grounds) return null
  if (ui.mode === '2d' && ui.face === 'wall')
    return (
      <button className="btn sm" onClick={() => act().setUi({ face: 'plan' })}>
        <Grid2x2 size={15} /> See it on the plan
      </button>
    )
  const w = faceFor(loc.l, at)
  if (!w) return null
  return (
    <button className="btn sm" onClick={() => act().setUi({ mode: '2d', buildingId: loc.b.id, levelId: loc.l.id, face: 'wall', elev: w, tool: 'select', pickWall: false })}>
      <BrickWall size={15} /> See it on the wall
    </button>
  )
}

/** One reading: what was measured beside what it should be. */
function Reading({ label, value, unit, expect, limit, bad, only }: { /** Only the expected figure, not measured. */ only?: boolean; label: string; value?: number; unit: string; expect?: number; limit?: string; bad?: boolean }) {
  // a customer has the figure, and not what the app makes of it
  const theirs = useStore((s) => !!s.project?.shared)
  return (
    <div className={`info-reading ${value === undefined || only ? 'none' : theirs ? '' : bad ? 'bad' : 'ok'}`}>
      <div className="tiny muted">{label}</div>
      <div className="mono bold">
        {value === undefined ? '—' : readingText(unit === 'MΩ' ? 'ir' : 'ohm', value)} <span className="tiny muted">{unit}</span>
        {value !== undefined && !only && !theirs && (bad ? <TriangleAlert size={13} style={{ verticalAlign: -2, marginLeft: 4 }} /> : <Check size={13} style={{ verticalAlign: -2, marginLeft: 4 }} />)}
      </div>
      {only ? <div className="tiny exp-mark">expected, not measured</div> : (expect !== undefined || limit) && <div className="tiny muted">{limit ?? `expected ${fmtOhm(expect)}`}</div>}
    </div>
  )
}

/** What is kept about an asset, to be read. `sheet`: in a sheet of its own, with where it is; its tests are beside it there, and the sheet is put away on going to its circuit. */
export function AssetFacts({ a, sheet }: { a: Asset; sheet?: { where: string; onGo: () => void } }) {
  const p = useProject()
  const overdue = !!a.nextDue && a.nextDue < today()
  const cond = CONDITION[a.condition]
  const type = typeName(a, p)
  const c = p.circuits.find((x) => x.id === a.circuitId)
  const pat = [...(a.pat ?? [])].sort((x, y) => y.date.localeCompare(x.date))
  return (
    <>
      <Facts
        rows={[
          [a.plain ? 'Number' : 'Asset number', a.tag ? <span className="mono bold">{a.tag}</span> : ''],
          ['What it is', type],
          ['Where it is', sheet?.where],
          ['Make and model', [a.make, a.model].filter(Boolean).join(' ')],
          ['Serial number', a.serial],
          ['Installed', a.installed ? fmtDate(a.installed) : ''],
          ['Last serviced', a.lastService ? fmtDate(a.lastService) : ''],
          ['Next due', a.nextDue ? <span className={overdue ? 'bad-text bold' : ''}>{fmtDate(a.nextDue)}{overdue ? ' — overdue' : ''}</span> : ''],
          ['Condition', !a.plain && <span className={`chip ${cond.cls}`}>{cond.label}</span>],
        ]}
      />
      {c && <CircuitRow p={p} c={c} onGo={sheet?.onGo} />}
      {pat.length > 0 && !sheet && (
        <div className="col gap4">
          <div className="section-title" style={{ margin: 0 }}>
            Appliance tests
          </div>
          {pat.slice(0, 4).map((r, i) => (
            <div key={i} className="row small" style={{ gap: 8 }}>
              <span className={`chip ${r.result === 'pass' ? 'ok' : 'bad'}`}>{r.result === 'pass' ? 'Pass' : 'Fail'}</span>
              <span className="grow">{fmtDate(r.date)}</span>
              <span className="muted tiny">{[`Class ${r.cls}`, r.by].filter(Boolean).join(' · ')}</span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function PointInfo({ pt }: { pt: Point }) {
  const p = useProject()
  const k = pointKind(pt.kind)
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  const res = c ? calcAll(p).get(c.id) : undefined
  const exp = res ? expectations(p, res).get(`p:${pt.id}`) : undefined
  const loc = findLevel(p, pt.buildingId, pt.levelId)
  const room = loc ? roomNameAt(loc.l, pt) : undefined
  const asset = p.assets.find((a) => a.pointId === pt.id)
  const me = { t: 'p' as const, id: pt.id }
  const cables = p.cables.filter((x) => sameNode(x.a, me) || sameNode(x.b, me))
  const lamp = canSwitch(pt.kind) ? groupOfLight(p, pt.id) : undefined
  const works = isSwitch(pt.kind) ? groupsOfSwitch(p, pt.id) : []
  const name = (id: ID) => {
    const x = p.points.find((q) => q.id === id)
    return x ? itemName(p, x) : ''
  }
  const mR = pt.test.r1r2
  const mZ = pt.test.zs
  const limit = res?.zsMaxMeasured
  const zs = res && judgeZs(res, mZ)
  const any = mR !== undefined || mZ !== undefined || pt.test.polarity !== undefined
  return (
    <>
      <Where p={p} at={pt} room={room} />
      <Facts
        rows={[
          ['What it is', pt.label && pt.label !== k.label ? k.label : kindName(pt.kind) !== k.label ? k.label : ''],
          ['Height', k.mount === 'ceiling' ? 'On the ceiling' : k.mount === 'floor' && pt.h < 0.05 ? 'At ground level' : `${fmtM(pt.h)} above the floor`],
          ['Switching', isSwitch(pt.kind) ? switchSummary(p, pt) : ''],
          ['Works', works.length ? works.map((g) => worked(g).map(name).filter(Boolean).join(', ')).filter(Boolean).join(' · ') : ''],
          ['Switched from', lamp ? lamp.switches.map(name).filter(Boolean).join(', ') : ''],
          ['Joined in', Object.entries(pt.joins ?? {}).filter(([, j]) => j.type !== 'terminal').map(([k2, j]) => `${k2 === 'N' ? 'neutral' : k2 === 'E' ? 'earth' : 'live'}: ${JOINT[j.type].label.toLowerCase()}${j.note ? `, ${j.note}` : ''}`).join(' · ')],
          ['Cable from the board', exp?.connected ? `${exp.routeLength.toFixed(1)} m` : ''],
          ['Asset number', asset?.tag ? <span className="mono bold">{asset.tag}</span> : ''],
        ]}
      />
      {works.some((g) => worked(g).length) && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => workFrom(pt.id)}>
          <Lightbulb size={14} /> Work this switch
        </button>
      )}
      {c ? <CircuitRow p={p} c={c} /> : !p.shared && <div className="small muted">Not on a circuit.</div>}
      {c && exp?.connected && (
        <div className="card tight col gap4" style={{ borderLeft: `3px solid ${c.color}` }}>
          <div className="row between">
            <div className="section-title" style={{ margin: 0 }}>
              Readings here
            </div>
            {exp.onSpur && <span className="chip">spur</span>}
          </div>
          <div className="info-readings">
            <Reading label="R1+R2" value={mR} only={isExpected(pt.test, 'r1r2')} unit="Ω" expect={exp.r1r2} bad={isOpen(mR) || (!!res && over(res, mR, exp.r1r2))} />
            <Reading label="Earth loop, Zs" value={mZ} only={isExpected(pt.test, 'zs')} unit="Ω" limit={limit !== undefined ? `limit ${fmtOhm(limit)}` : `expected ${fmtOhm(exp.zs)}`} bad={zs?.level === 'fail'} />
          </div>
          {zs?.level === 'warn' && !p.shared && <div className="tiny muted">Above the limit for the breaker, so it is the {res?.rcd?.idn} mA RCD that disconnects.</div>}
          {exp.viaSwitch !== undefined && <div className="tiny muted">R1+R2 here includes {exp.viaSwitch.toFixed(1)} m of line to the switch and back.</div>}
          {pt.test.polarity !== undefined && (
            <div className={`small ${pt.test.polarity ? '' : 'bad-text'}`}>
              {pt.test.polarity ? <Check size={13} style={{ verticalAlign: -2 }} /> : <TriangleAlert size={13} style={{ verticalAlign: -2 }} />} Polarity {pt.test.polarity ? 'correct' : 'wrong'}
            </div>
          )}
          {!any && <div className="tiny muted">Nothing measured at this point. By design it should read R1+R2 {fmtOhm(exp.r1r2)} Ω and Zs {fmtOhm(exp.zs)} Ω.</div>}
          {pt.test.note && <div className="small">{pt.test.note}</div>}
        </div>
      )}
      {cables.length > 0 && (
        <div className="col gap4">
          <div className="section-title" style={{ margin: 0 }}>
            Cables here
          </div>
          {cables.map((cb) => {
            const other = sameNode(cb.a, me) ? cb.b : cb.a
            const cc = p.circuits.find((x) => x.id === cb.circuitId)
            return (
              <div key={cb.id} className="tree-row" style={{ paddingLeft: 4 }} onClick={() => act().select({ t: 'cable', id: cb.id })}>
                <CableIcon size={14} color={cc?.color} />
                <div className="grow ellipsis small">
                  {nodeName(p, other)} <span className="muted">· {coreLetters(p, cb)}</span>
                </div>
                <span className="mono tiny muted">{cableLength(p, cb, cc).toFixed(1)} m</span>
              </div>
            )
          })}
        </div>
      )}
      {asset && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => act().select({ t: 'asset', id: asset.id })}>
          <ClipboardList size={15} /> Asset record{asset.tag ? ` ${asset.tag}` : ''}
        </button>
      )}
      <Remark text={pt.notes} />
      <NotesOn on={{ t: 'point', id: pt.id }} />
      <Go target={{ t: 'point', id: pt.id }} circuit={c?.id}>
        {k.mount === 'wall' && <WallButton at={pt} />}
      </Go>
    </>
  )
}

/**
 * What a client sees of the thing they have tapped: what it is, where it is, the circuit it is on,
 * what was measured there, and the ways to go and look at it. Nothing here can be changed.
 */
export function InfoBody({ sel }: { sel: NonNullable<Selection> }) {
  const p = useProject()
  switch (sel.t) {
    case 'point': {
      const pt = p.points.find((x) => x.id === sel.id)
      return pt ? <PointInfo pt={pt} /> : null
    }
    case 'board': {
      const b = p.boards.find((x) => x.id === sel.id)
      if (!b) return null
      const z = boardZdb(p, b)
      const circuits = p.circuits.filter((c) => c.boardId === b.id).sort((x, y) => x.way - y.way)
      const feed = b.fedBy === 'origin' ? undefined : p.circuits.find((c) => c.id === b.fedBy)
      const asset = p.assets.find((a) => a.boardId === b.id)
      const loc = findLevel(p, b.buildingId, b.levelId)
      return (
        <>
          <Where p={p} at={b} room={loc ? roomNameAt(loc.l, b) : undefined} />
          <Facts
            rows={[
              ['What it is', [BOARD_KIND_LABEL[b.kind] ?? 'Board', b.make].filter(Boolean).join(' · ')],
              ['Main switch', b.mainRating ? `${b.mainRating} A ${MAIN_WORDS[b.mainType] ?? 'main switch'}${b.mainType === 'rcd' && b.mainIdn ? `, ${b.mainIdn} mA` : ''}` : ''],
              ['Supply', `${b.phases === 3 ? 'Three-phase' : 'Single-phase'}${b.fedBy === 'origin' ? ` · ${p.supply.earthing}` : ''}`],
              ['Supplied from', feed ? `${feed.name} (${p.boards.find((x) => x.id === feed.boardId)?.name ?? 'board'})` : 'The incoming supply'],
              ['Earth loop here', `${fmtOhm(z.z)} Ω${z.source === 'measured' ? ' measured' : z.source === 'origin' ? ' at the origin' : ' by calculation'}`],
              ['Fault current', b.ipf !== undefined ? `${b.ipf} kA measured` : ''],
              ['Surge protection', b.spd ? `Fitted${b.spdType ? ` · ${b.spdType}` : ''}` : ''],
              ['Height', `${fmtM(b.h)} above the floor`],
              ['Asset number', asset?.tag ? <span className="mono bold">{asset.tag}</span> : ''],
            ]}
          />
          {circuits.length > 0 && (
            <div className="col gap4">
              <div className="section-title" style={{ margin: 0 }}>
                Circuits · {circuits.length}
              </div>
              {circuits.map((c) => (
                <CircuitRow key={c.id} p={p} c={c} />
              ))}
            </div>
          )}
          <Remark text={b.notes} />
          <NotesOn on={{ t: 'board', id: b.id }} />
          <Go target={{ t: 'board', id: b.id }}>
            <WallButton at={b} />
          </Go>
        </>
      )
    }
    case 'room': {
      const f = findRoom(p, sel.id)
      if (!f) return null
      const bb = bbox(f.r.poly)
      const inside = roomContents(p, f.l.id, f.l, f.r.id)
      const kinds = new Map<string, number>()
      for (const pt of inside.points) kinds.set(pt.kind, (kinds.get(pt.kind) ?? 0) + 1)
      const circuits = [...new Set(inside.points.map((x) => x.circuitId).filter(Boolean))].map((id) => p.circuits.find((c) => c.id === id)).filter((c): c is Circuit => !!c)
      const highest = () => fmtM(Math.max(...spotsIn(f.r.poly, 14).map((q) => headAt(f.b, f.l, q))))
      return (
        <>
          <div className="small muted">
            <MapPin size={12} style={{ verticalAlign: -1 }} /> {placeWords(p, f.b, f.l)}
          </div>
          <Facts
            rows={[
              ['Kind of room', ROOM_TYPE[f.r.type]?.label],
              ['Floor area', `${floorArea(f.l, f.r).toFixed(1)} m²`],
              ['Size', `${fmtM(bb.maxX - bb.minX)} × ${fmtM(bb.maxY - bb.minY)}`],
              ['Floor', chosen(p, f.r.floor)],
              ['Walls', chosen(p, f.r.walls) || (f.r.make && 'Glass')],
              ['Ceiling', chosen(p, f.r.ceiling)],
              // a conservatory has no ceiling to say the height of
              f.l.attic ? ['Headroom', `${highest()} at the most, under the slope`] : openRoof(f.b, f.l, f.r) ? ['Height', `${highest()} at the most, under the ${underGlass(f.b, f.l, f.r) ? 'glass' : 'roof'}`] : ['Ceiling height', fmtM(f.l.height)],
            ]}
          />
          {(inside.boards.length > 0 || kinds.size > 0 || inside.assets.length > 0) && (
            <div className="col gap4">
              <div className="section-title" style={{ margin: 0 }}>
                In this room
              </div>
              {inside.boards.map((b) => (
                <div key={b.id} className="tree-row" style={{ paddingLeft: 4 }} onClick={() => act().goTo({ t: 'board', id: b.id })}>
                  <span className="chip accent">DB</span>
                  <div className="grow ellipsis small">{b.name}</div>
                </div>
              ))}
              {inside.points.map((pt) => {
                const c = p.circuits.find((x) => x.id === pt.circuitId)
                return (
                  <div key={pt.id} className="tree-row" style={{ paddingLeft: 4 }} onClick={() => act().goTo({ t: 'point', id: pt.id })}>
                    <ItemIcon p={p} pt={pt} color={c?.color ?? 'var(--muted)'} size={18} />
                    <div className="grow ellipsis small">{itemName(p, pt)}</div>
                    {c && <span className="tiny muted ellipsis">{c.name}</span>}
                  </div>
                )
              })}
              <ThingRows list={inside.assets.filter((a) => !isLinked(a) && !a.plain)} />
              <ThingRows list={inside.assets.filter((a) => a.plain)} />
            </div>
          )}
          {circuits.length > 0 && (
            <div className="col gap4">
              <div className="section-title" style={{ margin: 0 }}>
                Circuits in this room
              </div>
              {circuits.map((c) => (
                <CircuitRow key={c.id} p={p} c={c} />
              ))}
            </div>
          )}
          <Remark text={f.r.notes} />
          <NotesOn on={{ t: 'room', id: f.r.id }} />
          <Go target={{ t: 'room', id: f.r.id }} />
        </>
      )
    }
    case 'cable': {
      const cb = p.cables.find((x) => x.id === sel.id)
      if (!cb) return null
      const c = p.circuits.find((x) => x.id === cb.circuitId)
      const res = c ? calcAll(p).get(c.id) : undefined
      const row = res ? legRows(p, res).find((r) => r.cable.id === cb.id) : undefined
      const bad = (m: number, x: number) => isOpen(m) || (!!res && over(res, m, x))
      const t = cb.test ?? {}
      const measured = cb.measured !== undefined || t.r1 !== undefined || t.rn !== undefined || t.r2 !== undefined || t.ir !== undefined
      return (
        <>
          {c && <CircuitRow p={p} c={c} />}
          <Facts
            rows={[
              ['From', nodeName(p, cb.a)],
              ['To', nodeName(p, cb.b)],
              ['Cable', c ? `${sizeText(cableSize(c, cb))} ${cableMakeup(p, cb).name.toLowerCase()}` : ''],
              ['Cores', coreLetters(p, cb)],
              ['Length', `${cableLength(p, cb, c).toFixed(1)} m`],
              ['How it is run', c ? REF_METHOD[c.method]?.label.split(' — ')[1] : ''],
            ]}
          />
          {row && (
            <div className="card tight col gap4" style={{ borderLeft: `3px solid ${c?.color ?? 'var(--line)'}` }}>
              <div className="row between">
                <div className="section-title" style={{ margin: 0 }}>
                  Readings on this leg
                </div>
                {row.status === 'ok' && !p.shared && <span className="chip ok">as expected</span>}
                {row.status === 'high' && !p.shared && <span className="chip bad">reads high</span>}
                {row.status === 'open' && !p.shared && <span className="chip bad">open circuit</span>}
                {row.status === 'low-ir' && !p.shared && <span className="chip bad">low insulation</span>}
              </div>
              {measured ? (
                <div className="info-readings">
                  {cb.measured !== undefined && <Reading label="Line and earth" value={cb.measured} unit="Ω" expect={row.r1r2} bad={bad(cb.measured, row.r1r2)} />}
                  {t.r1 !== undefined && <Reading label="Line" value={t.r1} unit="Ω" expect={row.r1} bad={bad(t.r1, row.r1)} />}
                  {t.rn !== undefined && <Reading label="Neutral" value={t.rn} unit="Ω" expect={row.rn} bad={bad(t.rn, row.rn)} />}
                  {t.r2 !== undefined && <Reading label="Earth" value={t.r2} unit="Ω" expect={row.r2} bad={bad(t.r2, row.r2)} />}
                  {t.ir !== undefined && <Reading label="Insulation" value={t.ir} unit="MΩ" limit="at least 1" bad={t.ir < 1} />}
                </div>
              ) : (
                <div className="tiny muted">Nothing measured on this leg. End to end it should read about {fmtOhm(row.r1r2)} Ω, line and earth together.</div>
              )}
              {t.note && <div className="small">{t.note}</div>}
            </div>
          )}
          <NotesOn on={{ t: 'cable', id: cb.id }} />
          <Go target={{ t: 'cable', id: cb.id }} circuit={c?.id} />
        </>
      )
    }
    case 'asset': {
      const a = p.assets.find((x) => x.id === sel.id)
      if (!a) return null
      const loc = findLevel(p, a.buildingId, a.levelId)
      return (
        <>
          <Where p={p} at={a} room={loc ? roomNameAt(loc.l, a) : undefined} />
          <AssetFacts a={a} />
          <Remark text={a.notes} />
          <NotesOn on={{ t: 'asset', id: a.id }} />
          <Go target={{ t: 'asset', id: a.id }} />
        </>
      )
    }
    case 'stair': {
      const f = findStair(p, sel.id)
      if (!f) return null
      return (
        <>
          <div className="small muted">
            <MapPin size={12} style={{ verticalAlign: -1 }} /> {placeWords(p, f.b, f.l)}
          </div>
          <Facts
            rows={[
              ['Shape', SHAPE_WORDS[stairShape(f.s)] ?? 'Staircase'],
              ['Steps', String(stairCount(f.s, stairRise(f.b, f.l, f.s)))],
              ['Width', fmtM(f.s.width)],
            ]}
          />
          <Remark text={f.s.notes} />
          <NotesOn on={{ t: 'stair', id: f.s.id }} />
          <Go target={{ t: 'stair', id: f.s.id }} />
        </>
      )
    }
    case 'wall': {
      const f = findWall(p, sel.id)
      if (!f) return null
      return (
        <>
          <Facts rows={[['Length', fmtM(Math.hypot(f.w.b.x - f.w.a.x, f.w.b.y - f.w.a.y))], ['Thickness', f.w.thickness ? `${Math.round(f.w.thickness * 1000)} mm` : ''], ['Outside', chosen(p, f.w.clad)]]} />
          <NotesOn on={{ t: 'wall', id: f.w.id }} />
        </>
      )
    }
    case 'opening': {
      const f = findOpening(p, sel.id)
      if (!f) return null
      return (
        <>
          <OpenShut id={f.o.id} />
          <Facts
            rows={[
              ['Width', fmtM(f.o.width)],
              ['Height', fmtM(f.o.height)],
              ['Sill', f.o.kind === 'window' ? `${fmtM(f.o.sill)} above the floor` : ''],
            ]}
          />
          <NotesOn on={{ t: 'opening', id: f.o.id }} />
        </>
      )
    }
    case 'roofwin': {
      const f = findRoofWindow(p, sel.id)
      if (!f) return null
      return (
        <>
          <Facts
            rows={[
              ['Width', fmtM(f.w.width)],
              [f.w.kind === 'dormer' ? 'Headroom at the front' : 'Length up the slope', fmtM(f.w.height)],
            ]}
          />
          <NotesOn on={{ t: 'roofwin', id: f.w.id }} />
        </>
      )
    }
    case 'obs': {
      const o = p.observations.find((x) => x.id === sel.id)
      if (!o) return null
      const c = p.circuits.find((x) => x.id === o.circuitId)
      return (
        <>
          <div className="row" style={{ gap: 8 }}>
            <span className="dot" style={{ background: OBS_COLOR[o.code || 'NOTE'], width: 12, height: 12 }} />
            <span className="bold">{o.code === 'NOTE' ? 'Note' : o.code ? `Code ${o.code}` : 'No code yet'}</span>
            {o.resolved && <span className="chip ok">put right</span>}
          </div>
          <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
            {o.text}
          </div>
          <Facts rows={[['Where', obsWhere(p, o)]]} />
          {c && <CircuitRow p={p} c={c} />}
        </>
      )
    }
    case 'note': {
      const n = p.notebook?.find((x) => x.id === sel.id)
      if (!n) return null
      return (
        <>
          <div className="row" style={{ gap: 8 }}>
            <span className="dot" style={{ background: NOTE_KIND[n.kind].color, width: 12, height: 12 }} />
            <span className="bold">{n.kind === 'waiting' && n.who ? `Waiting on ${n.who}` : NOTE_KIND[n.kind].label}</span>
            {n.done && <span className="chip ok">done</span>}
          </div>
          <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
            {n.text}
          </div>
          <Facts rows={[['About', n.on.t === 'job' ? '' : subjectOf(p, n.on, n.at)?.name]]} />
          <PhotosOn on={{ t: 'note', id: n.id }} />
        </>
      )
    }
    case 'building': {
      const b = p.buildings.find((x) => x.id === sel.id)
      if (!b) return null
      const rooms = b.levels.flatMap(enclosedRooms)
      const boards = p.boards.filter((x) => x.buildingId === b.id)
      const circuits = p.circuits.filter((c) => boards.some((x) => x.id === c.boardId))
      return (
        <>
          <Facts
            rows={[
              ['Code', p.kind === 'site' && !b.grounds ? <span className="mono bold">{buildingCode(p, b)}</span> : ''],
              ['Storeys', b.grounds ? '' : storeys(b).length + andAttics(b)],
              ['Rooms', rooms.length ? String(rooms.length) : ''],
              ['Floor area', rooms.length ? `${b.levels.reduce((s, l) => s + regionArea(levelFootprint(l)), 0).toFixed(0)} m²` : ''],
              ['Outside walls', chosen(p, b.clad ?? b.finish, ...b.levels.flatMap((l) => [...(l.walls ?? []), ...(l.facings ?? [])].map((x) => x.clad)))],
              ['Roof', chosen(p, b.roof?.cover)],
              ['Boards', boards.length ? boards.map((x) => x.name).join(', ') : ''],
              ['Circuits', circuits.length ? String(circuits.length) : ''],
              ['Electrical items', String(p.points.filter((x) => x.buildingId === b.id).length || '')],
            ]}
          />
          <Remark text={b.notes} />
          <NotesOn on={{ t: 'building', id: b.id }} />
          <Go target={{ t: 'building', id: b.id }} />
        </>
      )
    }
    case 'roof': {
      const part = roofForm(p.buildings.find((x) => x.id === sel.id)!)?.parts[sel.part]
      return part ? (
        <>
          <Facts
            rows={[
              ['What it is', partSummary(part)],
              ['Covering', chosen(p, part.cover)],
              ['Over', part.over],
              ['Overhang', `${Math.round(part.roof.overhang * 1000)} mm`],
              ['Highest point', `${part.top.toFixed(1)} m above the ground`],
            ]}
          />
          <NotesOn on={{ t: 'roof', id: sel.id, part: sel.part }} />
        </>
      ) : null
    }
    case 'road': {
      const r = (p.roads ?? []).find((x) => x.id === sel.id)
      if (!r) return null
      const k = ROAD_KIND[r.kind]
      let len = 0
      for (let i = 1; i < r.pts.length; i++) len += Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y)
      return (
        <>
          <Facts
            rows={[
              ['What it is', k?.label],
              ['Code', r.code ? <span className="mono bold">{r.code}</span> : ''],
              k?.area ? ['Area', `${polyArea(r.pts).toFixed(0)} m²`] : ['Length', fmtM(len)],
              ['Width', k?.area ? '' : fmtM(r.width)],
              ['Finish', chosen(p, r.look)],
            ]}
          />
          <Remark text={r.notes} />
          <NotesOn on={{ t: 'road', id: r.id }} />
          <Go target={{ t: 'road', id: r.id }} />
        </>
      )
    }
    case 'ground': {
      const g = (p.ground ?? []).find((x) => x.id === sel.id)
      if (!g) return null
      const k = GROUND_KIND[g.kind]
      let len = 0
      for (let i = 1; i < g.pts.length; i++) len += Math.hypot(g.pts[i].x - g.pts[i - 1].x, g.pts[i].y - g.pts[i - 1].y)
      return (
        <>
          <Facts
            rows={[
              ['What it is', k?.label],
              k?.line ? ['Length', fmtM(len)] : ['Area', `${polyArea(g.pts).toFixed(0)} m²`],
              k?.line ? ['Height', fmtM(g.level)] : ['Level', g.level ? `${g.level > 0 ? 'Raised' : 'Sunk'} ${fmtM(Math.abs(g.level))}` : ''],
              ['Finish', chosen(p, g.look)],
            ]}
          />
          <Remark text={g.notes} />
          <NotesOn on={{ t: 'ground', id: g.id }} />
          <Go target={{ t: 'ground', id: g.id }} />
        </>
      )
    }
    case 'tail':
      return <div className="small muted">A cable run that has not been finished yet.</div>
  }
  return null
}
