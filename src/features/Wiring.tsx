import { AlertTriangle, Check, CircleHelp, Fan, Hand, Lightbulb, Minus, MousePointerClick, Pencil, Plus, RefreshCw, Route as RouteIcon, ShieldCheck, Sparkles, ToggleLeft, TreePine, Undo2, X } from 'lucide-react'
import { workFrom } from '../model/operate'
import { calcAll } from '../elec/calc'
import { CABLE_TYPE } from '../elec/bs7671'
import { cableSize, mergeSpec } from '../elec/cables'
import { OUTSIDE_RUN, OUTSIDE_RUNS, WALL_H, nodeItem, nodeName, routeCorners, routeKey, routeKind, routeOf, type Route, type RouteIssue, type Where } from '../elec/routes'
import {
  CORE_COUNTS,
  JOINTS,
  LIGHT_WIRING,
  addGang,
  cableMakeup,
  canSwitch,
  canTakeGang,
  clearCores,
  coreChoices,
  dropTo,
  groupLetter,
  groupOfFan,
  groupOfLight,
  groupsOfSwitch,
  isLamp,
  isLighting,
  isSwitch,
  layAgain,
  lightingIssues,
  neutralAt,
  relay,
  removeSwitchFrom,
  setCore,
  setCores,
  setFanGroup,
  setJoint,
  setLightGroup,
  setNeutralAt,
  setSize,
  switchSummary,
  terminations,
  wayOf,
  wireKey,
  wireKind,
  wiringOf,
  type Core,
  type CoreColour,
  type LightWiring,
  type LightingIssue,
  type Terminal,
} from '../model/lighting'
import { pointKind } from '../model/catalog'
import { clearRoute, legsOf, setLeg } from '../model/legs'
import { ringIfRound, ringTail, setCable } from '../model/ops'
import { ringToBoard, startCable } from '../model/placing'
import { useHints, useProject, useStore } from '../model/store'
import type { Cable, Circuit, ID, JoinType, Leg, OutsideRun, Project, RouteMode } from '../model/types'
import { useState } from 'react'
import { Field, Modal, Seg, Select, Toggle } from '../ui/kit'
import { Size, SizeInput } from '../ui/size'
import { isAway } from '../model/away'
import { Heed, RidButton, type What } from '../ui/Heed'

const act = () => useStore.getState()

// ───────── Cores ─────────

const CORE_HEX: Record<CoreColour, string> = {
  brown: '#8b5a2b',
  blue: '#2b6fe0',
  black: '#14171b',
  grey: '#9aa3ad',
  white: '#e9ecef',
  earth: 'repeating-linear-gradient(135deg, #2fa84f 0 4px, #f2d21b 4px 8px)',
}
const CORE_NAME: Record<CoreColour, string> = { brown: 'Brown', blue: 'Blue', black: 'Black', grey: 'Grey', white: 'White', earth: 'Earth' }

/** A short length of one core, with its sleeving on the end if it has any. */
export function CoreMark({ core }: { core: Core }) {
  return (
    <span className="core" style={{ background: CORE_HEX[core.colour] }}>
      {core.sleeve && <i style={{ background: CORE_HEX[core.sleeve] }} />}
    </span>
  )
}

const coreWords = (c: Core) => `${c.no ? `Core ${c.no}` : CORE_NAME[c.colour]}${c.sleeve ? ` (${c.sleeve} sleeve)` : ''}`

/**
 * Every core of a cable, with a button for each thing it can be: phase,
 * permanent live, switched live, neutral, earth or not used. The same whether it
 * is opened from the cable or from an accessory at either end.
 */
export function CorePick({ id, counts: withCount = true }: { id: ID; counts?: boolean }) {
  const p = useProject()
  const cb = p.cables.find((x) => x.id === id)
  if (!cb) return null
  const c = p.circuits.find((x) => x.id === cb.circuitId)
  const m = cableMakeup(p, cb)
  const choices = coreChoices(c)
  const cores = m.conductors.slice(0, -1)
  const counts = c && cableSize(c, cb).type === 'te' ? CORE_COUNTS.filter((n) => n <= 4) : CORE_COUNTS
  const fewer = [...counts].reverse().find((n) => n < m.cores)
  const more = counts.find((n) => n > m.cores)
  const resize = (n: number | undefined) =>
    n &&
    act().mutate((d) => {
      const k = d.cables.find((x) => x.id === id)
      if (!k) return
      setCores(d, k, n)
      k.drawn = true
    })
  return (
    <div className="cores">
      {cores.map((core, i) => {
        const name = core.no ? `Core ${core.no}` : CORE_NAME[core.colour]
        return (
          <div key={i} className={`core-row ${choices.length > 6 ? 'long' : ''}`}>
            <CoreMark core={core} />
            <span className="core-name">
              {name}
              {core.sleeve && <small>{core.sleeve} sleeve</small>}
            </span>
            <div className="core-fns" role="radiogroup" aria-label={`What the ${name.toLowerCase()} core is`}>
              {choices.map((f) => (
                <button key={f.id} role="radio" aria-checked={core.as === f.id} aria-label={f.label} title={f.label} className={`core-fn ${core.as === f.id ? 'on' : ''} ${f.id === 'spare' ? 'none' : ''}`} onClick={() => core.as !== f.id && act().mutate((d) => setCore(d, id, i, f.id))}>
                  {f.short}
                </button>
              ))}
            </div>
          </div>
        )
      })}
      <div className="row gap6 core-foot">
        <span className="tiny muted grow">+ earth</span>
        {(cb.uses || cb.roleSet) && (
          <button className="btn sm ghost" onClick={() => act().mutate((d) => clearCores(d, id))} title="Put the cores back to what they would usually be for this cable">
            <RefreshCw size={13} /> Usual
          </button>
        )}
        {withCount && <div className="core-count" role="group" aria-label="Cores, besides the earth">
          <button className="icon-btn sm" disabled={!fewer} onClick={() => resize(fewer)} aria-label="One core fewer">
            <Minus size={14} />
          </button>
          <span className="tiny bold">
            {m.cores} core{m.cores === 1 ? '' : 's'}
          </span>
          <button className="icon-btn sm" disabled={!more} onClick={() => resize(more)} aria-label="One core more">
            <Plus size={14} />
          </button>
        </div>}
      </div>
    </div>
  )
}

// ───────── Cable: what is in it, where it runs ─────────

export const ROUTES: { value: RouteMode; label: string }[] = [
  { value: 'auto', label: 'The usual place — worked out for you' },
  { value: 'ceiling', label: 'Above the ceiling' },
  { value: 'floor', label: 'Under the floor' },
  { value: 'wall', label: 'In the wall, at accessory height' },
  { value: 'direct', label: 'On the surface, straight across' },
]

const WHERE_LABEL: Record<Where, string> = {
  drop: 'Up and down the walls',
  ceiling: 'Above the ceiling',
  floor: 'Under the floor',
  wall: 'Along the wall',
  direct: 'On the surface',
  buried: 'Buried in the ground',
  duct: 'In a buried duct',
  catenary: 'Overhead on a catenary',
  surface: 'On an outside wall',
}

function stretches(r: Route): { where: Where; m: number }[] {
  const by = new Map<Where, number>()
  for (let i = 0; i < r.where.length; i++) {
    const a = r.path[i]
    const b = r.path[i + 1]
    by.set(r.where[i], (by.get(r.where[i]) ?? 0) + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z))
  }
  return [...by.entries()].filter(([, m]) => m > 0.05).map(([where, m]) => ({ where, m }))
}

const isArmoured = (c: Circuit | undefined, cb?: Cable) => !!c && cableSize(c, cb).type.startsWith('swa')

function armour(circuitId: ID, outside: OutsideRun) {
  act().mutate((d) => {
    const x = d.circuits.find((q) => q.id === circuitId)
    if (!x) return
    setCable(x, { cable: 'swa90' })
    x.method = outside === 'buried' ? 'D2' : outside === 'duct' ? 'D1' : outside === 'catenary' ? 'E' : 'C'
  })
  act().toastUndo('The whole circuit is now armoured cable. Check its size on the Circuits tab.')
}

/** The outdoor part of a cable: how it is run, how deep or high, and what that asks for. */
function OutsideControls({ cb, c, r }: { cb: Cable; c: Circuit | undefined; r: Route }) {
  const info = OUTSIDE_RUN[r.outside]
  const set = (fn: (x: Cable) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.cables.find((q) => q.id === cb.id)
      if (x) fn(x)
    }, key)
  return (
    <>
      <div className="out-choices">
        {OUTSIDE_RUNS.map((o) => (
          <button
            key={o.id}
            className={`out-choice ${cb.outside === o.id ? 'on' : ''}`}
            onClick={() =>
              set((x) => {
                x.outside = o.id
                x.outsideAt = o.at
              })
            }
          >
            <span className="bold small">{o.label}</span>
            <span className="tiny muted">
              {o.atLabel} {o.at >= 1 ? `${o.at} m` : `${Math.round(o.at * 1000)} mm`} to start with
            </span>
          </button>
        ))}
      </div>
      {cb.outside && (
        <>
          <Size
            label={`${info.atLabel} ${r.outside === 'buried' || r.outside === 'duct' ? 'below ground' : 'above ground'}`}
            min={info.min}
            value={cb.outsideAt ?? info.at}
            onChange={(v, visit) => set((x) => void (x.outsideAt = v), `oa${cb.id}:${visit}`)}
          />
          <div className="tiny muted">{info.advice}</div>
        </>
      )}
      {c && !isArmoured(c, cb) && r.issues.some((i) => i.code === 'armour' || i.code === 'sunlight') && (
        <div className="row gap6 wrap">
          <button
            className="btn sm"
            onClick={() =>
              act().mutate((d) => {
                const x = d.cables.find((q) => q.id === cb.id)
                const cc = d.circuits.find((q) => q.id === c.id)
                if (!x || !cc) return
                x.spec = mergeSpec(cc, x.spec, { type: 'swa90' })
                x.drawn = true
              })
            }
          >
            <ShieldCheck size={15} /> Make this cable armoured (SWA)
          </button>
          <button className="btn sm" onClick={() => armour(c.id, r.outside)}>
            The whole circuit
          </button>
        </div>
      )}
    </>
  )
}

type Said = What & { level: 'fail' | 'warn' | 'info' }
/** The remarks on how a cable is run, and on how a lighting circuit is wired, each with what it is put away under. */
const onRoute = (title: string, cable: ID, list: RouteIssue[]): Said[] => list.map((i) => ({ k: routeKey(cable, i), kind: routeKind(i), title, text: i.text, level: i.level }))
const onWires = (title: string, circuit: ID, list: LightingIssue[]): Said[] => list.map((i) => ({ k: wireKey(circuit, i), kind: wireKind(i), title, text: i.text, level: i.level }))

function Issues({ list }: { list: Said[] }) {
  return (
    <>
      {list.map((i) => (
        <Heed key={i.k + i.text} {...i} lead={i.level !== 'info' && <AlertTriangle size={14} style={{ flex: '0 0 auto', marginTop: 1 }} />} />
      ))}
    </>
  )
}

/** A cable's cores, in its own panel. */
export function CableCores({ id }: { id: ID }) {
  const p = useProject()
  const hints = useHints()
  const cb = p.cables.find((x) => x.id === id)
  if (!cb) return null
  const wrong = hints && isLighting(p.circuits.find((x) => x.id === cb.circuitId)) ? lightingIssues(p, cb.circuitId).filter((i) => i.cableId === id) : []
  return (
    <div className="card tight col gap6">
      <div className="section-title" style={{ margin: 0 }}>
        What each core is
      </div>
      <CorePick id={id} counts={false} />
      <div className="tiny faint">A core is one wire: what you set here is what it is at both ends. It can be set from the accessory at either end as well.</div>
      <Issues list={onWires(`Cable from ${nodeName(p, cb.a)} to ${nodeName(p, cb.b)}`, cb.circuitId, wrong)} />
    </div>
  )
}

/** Where a cable runs. */
export function CableWiring({ id }: { id: ID }) {
  const p = useProject()
  const hints = useHints()
  const cb = p.cables.find((x) => x.id === id)
  if (!cb) return null
  const c = p.circuits.find((x) => x.id === cb.circuitId)
  const r = routeOf(p, cb, c)
  const set = (fn: (x: Cable) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.cables.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  return (
    <>
      <div className="card tight col gap6">
        <div className="row between">
          <div className="section-title" style={{ margin: 0 }}>
            Route
          </div>
          <Seg
            value={cb.manual ? 'hand' : 'auto'}
            onChange={(v) =>
              act().mutate((d) => {
                const x = d.cables.find((q) => q.id === id)
                if (!x) return
                if (v === 'hand') {
                  // start from where it runs now, so nothing jumps
                  x.via = routeCorners(d, x, d.circuits.find((q) => q.id === x.circuitId))
                  x.manual = true
                } else clearRoute(x)
              })
            }
            options={[
              {
                value: 'auto',
                label: (
                  <>
                    <Sparkles size={13} /> Automatic
                  </>
                ),
              },
              {
                value: 'hand',
                label: (
                  <>
                    <Hand size={13} /> By hand
                  </>
                ),
              },
            ]}
          />
        </div>
        <Select label={cb.manual ? 'Run in (where a stretch below does not say)' : 'Run it'} value={cb.route} onChange={(v) => set((x) => void (x.route = v))} options={ROUTES} />
        <div className="tiny muted">
          {cb.manual
            ? `${cb.via.length} corner${cb.via.length === 1 ? '' : 's'} set by hand. On the plan, drag a square handle to move a corner, a round one to add another, and tap a corner twice to take it out.`
            : 'On the plan, drag the round handle on any stretch to bend the cable where you want it — it then stays where you put it.'}
        </div>
        {cb.manual && <Stretches cb={cb} />}
        <dl className="kv">
          {stretches(r).map((s) => (
            <div key={s.where} style={{ display: 'contents' }}>
              <dt>{WHERE_LABEL[s.where]}</dt>
              <dd>{s.m.toFixed(1)} m</dd>
            </div>
          ))}
          {r.joists > 0 && (
            <>
              <dt>Joists crossed</dt>
              <dd>{r.joists}</dd>
            </>
          )}
        </dl>
        {r.joists > 0 && (
          <div className="tiny muted">
            Across joists the cable goes through holes drilled on the centre line — no bigger than a quarter of the joist’s depth, between a quarter and four-tenths of the span from a bearing, and at least 50 mm from the top and bottom
            edges. Running along the joists needs no drilling.
          </div>
        )}
        {hints && <Issues list={onRoute(`Cable from ${nodeName(p, cb.a)} to ${nodeName(p, cb.b)}`, cb.id, r.issues.filter((i) => i.code !== 'ask-outside' || !cb.outside))} />}
      </div>

      {r.outdoor > 0.3 && (
        <div className="card tight col gap6">
          <div className="row between">
            <div className="section-title" style={{ margin: 0 }}>
              <TreePine size={12} style={{ verticalAlign: -1 }} /> Outside
            </div>
            <span className="chip">{r.outdoor.toFixed(1)} m out of doors</span>
          </div>
          <OutsideControls cb={cb} c={c} r={r} />
        </div>
      )}
    </>
  )
}

const LEG_IN: { value: Leg['in'] | 'same'; label: string }[] = [
  { value: 'same', label: 'As the cable' },
  { value: 'ceiling', label: 'Ceiling void' },
  { value: 'floor', label: 'Under the floor' },
  { value: 'wall', label: 'In the wall' },
  { value: 'direct', label: 'On the surface' },
]

/** A hand-drawn route, stretch by stretch: where each one is run, how high, and on which storey. */
function Stretches({ cb }: { cb: Cable }) {
  const p = useProject()
  const a = nodeItem(p, cb.a)
  const b = nodeItem(p, cb.b)
  const legs = legsOf(cb)
  const levels = p.buildings.filter((x) => x.id === a?.buildingId || x.id === b?.buildingId).flatMap((bd) => bd.levels.map((l) => ({ value: l.id, label: a?.buildingId === b?.buildingId ? l.name : `${bd.name} · ${l.name}` })))
  const put = (i: number, leg: Leg | null) =>
    act().mutate((d) => {
      const x = d.cables.find((q) => q.id === cb.id)
      if (x) setLeg(x, i, leg)
    }, `leg:${cb.id}:${i}`)
  return (
    <div className="col gap6">
      <div className="tiny bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>
        Stretch by stretch
      </div>
      {legs.map((leg, i) => {
        const from = i === 0 ? nodeName(p, cb.a) : `corner ${i}`
        const to = i === legs.length - 1 ? nodeName(p, cb.b) : `corner ${i + 1}`
        const onWall = leg?.in === 'wall' || leg?.in === 'direct'
        return (
          <div key={i} className="leg-row">
            <span className="leg-no" style={{ background: leg ? `var(--leg-${leg.in})` : 'var(--faint)' }}>
              {i + 1}
            </span>
            <div className="col gap6 grow" style={{ minWidth: 0 }}>
              <div className="tiny muted ellipsis">
                {from} → {to}
              </div>
              <div className="row gap6 wrap">
                <select
                  className="input sm"
                  style={{ flex: '1 1 130px', minWidth: 0 }}
                  value={leg?.in ?? 'same'}
                  aria-label={`Where stretch ${i + 1} is run`}
                  onChange={(e) => {
                    const v = e.target.value as Leg['in'] | 'same'
                    if (v === 'same') return put(i, null)
                    const levelId = leg?.levelId ?? a?.levelId
                    put(i, v === 'wall' || v === 'direct' ? { in: v, levelId, h: leg?.h ?? (i === legs.length - 1 ? b?.h : a?.h) ?? WALL_H } : { in: v, levelId })
                  }}
                >
                  {LEG_IN.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {leg && levels.length > 1 && (
                  <select className="input sm" style={{ flex: '1 1 110px', minWidth: 0 }} value={leg.levelId ?? a?.levelId ?? ''} aria-label={`Storey of stretch ${i + 1}`} onChange={(e) => put(i, { ...leg, levelId: e.target.value })}>
                    {levels.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
                {leg && onWall && (
                  <span className="with-unit" style={{ flex: '0 0 104px' }}>
                    <SizeInput className="input sm" value={leg.h ?? WALL_H} onChange={(h) => put(i, { ...leg, h: Math.max(0, h) })} min={0} title={`Height of stretch ${i + 1} above the floor`} />
                    <span className="unit">m up</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        )
      })}
      <div className="tiny muted">The cable goes up or down in the wall at each corner where the height changes. The numbers match those on the plan.</div>
    </div>
  )
}

/** Asked as soon as a cable is taken out of doors. */
export function OutsidePrompt() {
  const p = useProject()
  const id = useStore((s) => s.ui.askOutside)
  const cb = id ? p.cables.find((x) => x.id === id) : undefined
  if (!cb) return null
  const c = p.circuits.find((x) => x.id === cb.circuitId)
  const r = routeOf(p, cb, c)
  const hints = act().settings.hints
  const close = () => {
    act().setUi({ askOutside: undefined })
    act().select({ t: 'cable', id: cb.id })
  }
  return (
    <Modal
      title="This cable goes outside"
      onClose={close}
      footer={
        <>
          {!cb.outside && (
            <button className="btn" onClick={close}>
              Decide later
            </button>
          )}
          <span className="grow" />
          <button className="btn primary" onClick={close} disabled={!cb.outside}>
            Done
          </button>
        </>
      }
    >
      <div className="col gap8">
        <div className="small">
          <b>{r.outdoor.toFixed(1)} m</b> of the run from {nodeName(p, cb.a)} to {nodeName(p, cb.b)} is out of doors{c ? `, in ${CABLE_TYPE[cableSize(c, cb).type].short}` : ''}. How is it going to be run?
        </div>
        <OutsideControls cb={cb} c={c} r={r} />
        {cb.outside && hints && <Issues list={onRoute(`Cable from ${nodeName(p, cb.a)} to ${nodeName(p, cb.b)}`, cb.id, r.issues.filter((i) => i.code !== 'ask-outside' && i.code !== 'well' && i.code !== 'solid' && i.code !== 'blocked'))} />}
      </div>
    </Modal>
  )
}

// ───────── Switches and lights ─────────

const ptName = (p: Project, id: ID) => {
  const o = p.points.find((x) => x.id === id)
  return o ? o.label || pointKind(o.kind).label : '—'
}

/** "Pendant, Downlight × 3" */
function names(p: Project, ids: ID[]): string {
  const count = new Map<string, number>()
  for (const id of ids) {
    const n = ptName(p, id)
    count.set(n, (count.get(n) ?? 0) + 1)
  }
  return [...count.entries()].map(([n, k]) => (k > 1 ? `${n} × ${k}` : n)).join(', ')
}

const WAY_LABEL = { 'one-way': 'One-way', 'two-way': 'Two-way', intermediate: 'Intermediate' } as const

/** Start choosing what a set works, on the plan of the storey its first switch is on. */
function pick(groupId: ID) {
  const st = act()
  const g = st.project?.switching.find((x) => x.id === groupId)
  const sw = st.project?.points.find((x) => x.id === g?.switches[0])
  // on the plan: looking at one wall there may be no light to tap
  st.setUi({ pickGroup: groupId, mode: '2d', tool: 'select', face: 'plan', pickWall: false, diagram: false, ...(sw ? { buildingId: sw.buildingId, levelId: sw.levelId } : {}) })
}

/** A switch plate: each gang, what it works and with which other switches. */
export function SwitchCard({ id }: { id: ID }) {
  const p = useProject()
  const pt = p.points.find((x) => x.id === id)
  if (!pt || !isSwitch(pt.kind)) return null
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  if (!c) return <div className="tiny muted">Put this switch on a circuit to choose what it works.</div>
  const groups = groupsOfSwitch(p, id)
  const drop = dropTo(p, id)
  const neutral = neutralAt(p, id)
  const always = neutral && (!drop || cableMakeup(p, { ...drop, spec: undefined, uses: undefined }).conductors.some((x) => x.fn === 'N'))
  const joint = pt.joins?.N?.type ?? 'strip'
  return (
    <div className="card tight col gap6 tie-card">
      <div className="section-title" style={{ margin: 0 }}>
        <ToggleLeft size={12} style={{ verticalAlign: -1 }} /> What this switch works
      </div>
      <div className="row" style={{ gap: 8 }}>
        <span className="chip" style={{ minWidth: 0 }}>
          {switchSummary(p, pt)}
        </span>
        <span className="grow" />
        {groups.some(setSize) && (
          <button className="btn sm" onClick={() => workFrom(id)} title="Press it, and see what comes on">
            <Lightbulb size={14} /> Work it
          </button>
        )}
      </div>
      {groups.map((g) => {
        const others = g.switches.filter((s) => s !== id)
        return (
          <div key={g.id} className="gang">
            <span className="gang-letter">{groupLetter(p, g)}</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="small bold">
                {WAY_LABEL[wayOf(g, id)]}
                {others.length > 0 && <span className="muted"> · with {names(p, others)}</span>}
              </div>
              <div className="tiny muted">{setSize(g) ? [names(p, g.lights), g.fans?.length ? `the fan of ${names(p, g.fans)}` : ''].filter(Boolean).join(', ') : 'Nothing yet'}</div>
            </div>
            <button className="btn sm" onClick={() => pick(g.id)} title="Tap lights, fans or anything else on the plan to add or take them off this gang">
              <MousePointerClick size={14} /> Choose
            </button>
            {(groups.length > 1 || setSize(g) > 0) && (
              <button className="icon-btn sm" aria-label="Take this switch off these" title="Take this switch off these" onClick={() => act().mutate((d) => removeSwitchFrom(d, g.id, id))}>
                <X size={14} />
              </button>
            )}
          </div>
        )
      })}
      {groups.length === 0 && <div className="small muted">This switch does not work anything yet.</div>}
      {canTakeGang(p, pt) && (
        <button
          className="btn sm"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => {
            let made: ID | undefined
            act().mutate((d) => {
              made = addGang(d, id)?.id
            })
            if (made) pick(made)
          }}
        >
          <Plus size={14} /> {groups.length ? 'Add a gang for something else' : 'Choose what it works'}
        </button>
      )}
      {(drop || neutral) && (
        <div className="neutral-row col gap6">
          {always ? (
            <div className="small">There is a neutral at this switch.</div>
          ) : (
            <Toggle
              label="Neutral at this switch"
              checked={neutral}
              onChange={(v) =>
                act().mutate((d) => {
                  setNeutralAt(d, id, v)
                  const k = dropTo(d, id)
                  if (k) k.drawn = true
                })
              }
            />
          )}
          {neutral && (
            <div className="row gap6">
              <span className="small muted">Joined in</span>
              <JointPick pointId={id} of="N" type={joint} />
            </div>
          )}
        </div>
      )}
      <div className="tiny faint">“Choose” lets you tap things on the plan. Tap another switch there to make the set two-way; a third makes an intermediate. Or draw a cable from the switch to whatever it is to work.</div>
    </div>
  )
}

/** A light, a fan or anything else on the end of a switch: which switches work it. */
export function LightCard({ id }: { id: ID }) {
  const p = useProject()
  const pt = p.points.find((x) => x.id === id)
  if (!pt || !canSwitch(pt.kind)) return null
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  if (!c) return null
  const g = groupOfLight(p, id)
  // anything can be switched, but only what usually is has the question asked of it
  if (!g && !(isLighting(c) && isLamp(pt.kind))) return null
  const sets = p.switching.filter((x) => p.points.find((q) => q.id === x.switches[0])?.circuitId === c.id)
  const way = g ? (g.switches.length === 1 ? 'one-way' : g.switches.length === 2 ? 'two-way' : `two-way with ${g.switches.length - 2} intermediate`) : ''
  const combined = pt.kind === 'ceiling-fan-light'
  const fan = combined ? groupOfFan(p, id) : undefined
  const setWords = (s: (typeof sets)[number]) => `${groupLetter(p, s)} — ${names(p, s.switches)}${s.lights.length ? ` (with ${s.lights.length})` : ''}`
  const plates = combined ? p.points.filter((x) => x.circuitId === c.id && isSwitch(x.kind) && canTakeGang(p, x)) : []
  return (
    <div className="card tight col gap6 tie-card">
      <div className="row between">
        <div className="section-title" style={{ margin: 0 }}>
          <Lightbulb size={12} style={{ verticalAlign: -1 }} /> Switched by
        </div>
        {g && <span className="gang-letter">{groupLetter(p, g)}</span>}
      </div>
      <Field label={combined ? (fan ? 'The light' : 'The fan and light') : 'Switch'}>
        <select value={g?.id ?? ''} onChange={(e) => act().mutate((d) => setLightGroup(d, id, e.target.value || undefined))}>
          <option value="">Not switched — on with the circuit</option>
          {sets.map((s) => (
            <option key={s.id} value={s.id}>
              {setWords(s)}
            </option>
          ))}
        </select>
      </Field>
      {combined && (
        <Field label={<><Fan size={12} style={{ verticalAlign: -2 }} /> The fan</>}>
          <select
            value={fan?.id ?? ''}
            onChange={(e) =>
              act().mutate((d) => {
                const v = e.target.value
                if (v.startsWith('new:')) setFanGroup(d, id, addGang(d, v.slice(4))?.id)
                else setFanGroup(d, id, v || undefined)
              })
            }
          >
            <option value="">With the light</option>
            {sets
              .filter((s) => s.id !== g?.id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {setWords(s)}
                </option>
              ))}
            {plates.map((x) => (
              <option key={x.id} value={`new:${x.id}`}>
                A gang of its own on {ptName(p, x.id)}
              </option>
            ))}
          </select>
        </Field>
      )}
      {g && (
        <div className="small">
          {names(p, g.switches)} · <span className="muted">{way}</span>
          {g.lights.length > 1 && <span className="muted"> · with {g.lights.length - 1} other{g.lights.length === 2 ? '' : 's'}</span>}
        </div>
      )}
      {g && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => pick(g.id)}>
          <MousePointerClick size={14} /> Change what’s on this switch
        </button>
      )}
      {!g && sets.length === 0 && <div className="tiny muted">Add a switch to this circuit, or draw a cable from here to one.</div>}
    </div>
  )
}

/** How a set of conductors is joined: on the terminal, in a connector block, in a lever connector… */
function JointPick({ pointId, of, type }: { pointId: ID; of: Terminal['of']; type: JoinType }) {
  return (
    <select
      className={`input sm joint-pick ${type === 'terminal' ? '' : 'on'}`}
      value={type}
      aria-label="How these are joined"
      title="How these are joined"
      onChange={(e) =>
        act().mutate((d) => {
          const was = d.points.find((x) => x.id === pointId)?.joins?.[of]
          setJoint(d, pointId, of, { ...was, type: e.target.value as JoinType })
        })
      }
    >
      {JOINTS.map((j) => (
        <option key={j.id} value={j.id}>
          {j.label}
        </option>
      ))}
    </select>
  )
}

/** What lands on each terminal at a light or a switch. */
export function Terminals({ id }: { id: ID }) {
  const p = useProject()
  const blocks = terminations(p, id)
  if (!blocks.length) return null
  return (
    <div className="col gap6">
      <div className="section-title" style={{ marginBottom: 0 }}>
        <RouteIcon size={12} style={{ verticalAlign: -1 }} /> Connections at this point
      </div>
      {blocks.map((b, i) => (
        <div key={i} className="card tight col gap4">
          <div className="small bold">{b.title}</div>
          {b.note && <div className="tiny muted">{b.note}</div>}
          {b.terminals.map((t, k) => (
            <div key={k} className="terminal">
              <div className="terminal-head">
                <div className="terminal-name">{t.name}</div>
                <JointPick pointId={id} of={t.of} type={t.joint.type} />
              </div>
              {t.joint.type !== 'terminal' && (
                <input
                  className="input sm"
                  value={t.joint.note ?? ''}
                  placeholder="Size or make, if it matters"
                  aria-label={`Size or make of the connector: ${t.name}`}
                  onChange={(e) => act().mutate((d) => setJoint(d, id, t.of, { type: t.joint.type, ...(e.target.value ? { note: e.target.value } : {}) }), `jn${id}${t.of}`)}
                />
              )}
              <div className="col" style={{ gap: 3 }}>
                {t.wires.map((w, n) => (
                  <button key={n} className="wire" onClick={() => act().select({ t: 'cable', id: w.cableId })} title="Show this cable">
                    <CoreMark core={w.core} />
                    <span className="tiny">
                      {coreWords(w.core)} <span className="muted">· cable to {w.to}</span>
                    </span>
                  </button>
                ))}
                {t.note && <div className="tiny faint">{t.note}</div>}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** How a lighting circuit is looped, with a check of its wiring for whenever one is wanted. */
export function LightingMethod({ circuitId, checks = true }: { circuitId: ID; checks?: boolean }) {
  const p = useProject()
  const hints = useHints()
  const [asked, setAsked] = useState<ID | null>(null)
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return null
  const now = wiringOf(c)
  const show = checks && (hints || asked === circuitId)
  const issues = show ? lightingIssues(p, circuitId) : []
  const left = issues.filter((i) => !isAway(p, wireKey(circuitId, i), wireKind(i)))
  const byHand = now === 'hand' || !!c.cut?.length || p.cables.some((k) => k.circuitId === circuitId && (k.drawn || k.roleSet))
  return (
    <div className="col gap6">
      <Select
        label="How the lighting is wired"
        value={now}
        onChange={(v) =>
          act().mutate((d) => {
            const x = d.circuits.find((q) => q.id === circuitId)
            if (!x) return
            x.lightWiring = v as LightWiring
            // what is there now becomes what was drawn: nothing goes when the app stops laying it out
            if (v === 'hand') for (const k of d.cables) if (k.circuitId === circuitId) k.drawn = true
            relay(d)
          })
        }
        options={LIGHT_WIRING.map((w) => ({ value: w.id, label: w.label }))}
      />
      <div className="tiny muted">
        <CircleHelp size={11} style={{ verticalAlign: -1 }} /> {LIGHT_WIRING.find((w) => w.id === now)?.detail}
      </div>
      <Issues list={onWires(c.name, circuitId, issues)} />
      {show && !left.length && issues.length > 0 && <div className="small muted">What was found here has been put away. It is listed at the end of Notes.</div>}
      {show && issues.length === 0 && (
        <div className="small muted">
          <Check size={13} style={{ verticalAlign: -2 }} /> Everything is joined up.
        </div>
      )}
      <div className="row gap6 wrap">
        {checks && !hints && (
          <button className="btn sm" onClick={() => setAsked(asked === circuitId ? null : circuitId)}>
            <ShieldCheck size={15} /> {asked === circuitId ? 'Hide the check' : 'Check this wiring'}
          </button>
        )}
        {byHand && (
          <button
            className="btn sm"
            title="Let the app lay every cable of this circuit out again. Undo brings back what you drew."
            onClick={() => {
              act().mutate((d) => layAgain(d, circuitId))
              act().toastUndo('Laid out again')
            }}
          >
            <RefreshCw size={15} /> Lay it out for me again
          </button>
        )}
      </div>
    </div>
  )
}

// ───────── Ring finals ─────────

/** A circuit put in as a radial that goes out from its board and back to it: one press makes it the ring it is. */
export function RingOffer({ circuitId }: { circuitId: ID | undefined }) {
  const p = useProject()
  const c = p.circuits.find((x) => x.id === circuitId)
  const r = c && calcAll(p).get(c.id)
  if (!c || !r?.looped || isAway(p, `d:${c.id}:looped`, 'd:looped')) return null
  const said = 'It goes out from the board and comes back to it, so it is worked out as a ring. Make it a ring final, and r1, rn and r2 go on its tests and its certificate.'
  return (
    <div className="tie-card col gap6">
      <div className="small row" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <b>This radial is wired as a ring.</b> {said}
        </div>
        <RidButton k={`d:${c.id}:looped`} kind="d:looped" title={c.name} text={`This radial is wired as a ring. ${said}`} />
      </div>
      <div className="row gap6 wrap">
        <button
          className="btn sm primary"
          onClick={() => {
            act().mutate((d) => void ringIfRound(d, c.id))
            act().toastUndo(`${c.name} is a ring final now`)
          }}
        >
          <Undo2 size={15} /> Make it a ring final
        </button>
      </div>
    </div>
  )
}

/** Shown wherever a ring final has not yet been brought back to its board, with the two ways of doing it. */
export function RingOpen({ circuitId }: { circuitId: ID | undefined }) {
  const p = useProject()
  const c = p.circuits.find((x) => x.id === circuitId)
  const tail = c ? ringTail(p, c.id) : undefined
  const pt = tail ? p.points.find((x) => x.id === tail.id) : undefined
  if (!c || !tail || !pt || isAway(p, `d:${c.id}:ring-open`, 'd:ring-open')) return null
  const said = `Its last socket is ${nodeName(p, tail)}: the second leg has to run from there to ${p.boards.find((b) => b.id === c.boardId)?.name ?? 'the board'}.`
  return (
    <div className="tie-card col gap6">
      <div className="small row" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <b>This ring is not back at the board yet.</b> {said}
        </div>
        <RidButton k={`d:${c.id}:ring-open`} kind="d:ring-open" title={c.name} text={`This ring is not back at the board yet. ${said}`} />
      </div>
      <div className="row gap6 wrap">
        <button className="btn sm primary" onClick={() => ringToBoard(c.id)}>
          <Undo2 size={15} /> Take it back to the board
        </button>
        <button
          className="btn sm"
          title="Draw the run back to the board yourself, corner by corner"
          onClick={() => {
            act().jump({ tab: 'model', mode: '2d', tool: 'connect', buildingId: pt.buildingId, levelId: pt.levelId, selection: null, circuitDetail: undefined, activeCircuitId: c.id })
            // once the Cable tool is up
            setTimeout(() => startCable(tail))
          }}
        >
          <Pencil size={15} /> Draw the run myself
        </button>
      </div>
    </div>
  )
}
