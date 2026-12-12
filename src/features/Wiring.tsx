import { AlertTriangle, CircleHelp, Hand, Lightbulb, MousePointerClick, Pencil, Plus, RefreshCw, Route as RouteIcon, ShieldCheck, Sparkles, ToggleLeft, TreePine, Undo2, X } from 'lucide-react'
import { CABLE_TYPE } from '../elec/bs7671'
import { OUTSIDE_RUN, OUTSIDE_RUNS, WALL_H, nodeItem, nodeName, routeCorners, routeOf, type Route, type Where } from '../elec/routes'
import {
  LIGHT_WIRING,
  ROLE_LABEL,
  addGang,
  cableMakeup,
  canTakeGang,
  groupLetter,
  groupOfLight,
  groupsOfSwitch,
  isLamp,
  isLighting,
  isSwitch,
  lightingIssues,
  relay,
  removeSwitchFrom,
  rewireLighting,
  roleFor,
  setLightGroup,
  switchSummary,
  terminations,
  wayOf,
  wiringOf,
  type Core,
  type CoreColour,
  type LightWiring,
  type Makeup,
} from '../model/lighting'
import { pointKind } from '../model/catalog'
import { clearRoute, legsOf, setLeg } from '../model/legs'
import { normaliseCable, ringTail } from '../model/ops'
import { ringToBoard, startCable } from '../model/placing'
import { useProject, useStore } from '../model/store'
import type { Cable, CableRole, Circuit, ID, Leg, OutsideRun, Project, RouteMode } from '../model/types'
import { Field, Modal, Num, NumInput, Seg, Select } from '../ui/kit'

const act = () => useStore.getState()

// ───────── Cores ─────────

const CORE_HEX: Record<CoreColour, string> = {
  brown: '#8b5a2b',
  blue: '#2b6fe0',
  black: '#14171b',
  grey: '#9aa3ad',
  earth: 'repeating-linear-gradient(135deg, #2fa84f 0 4px, #f2d21b 4px 8px)',
}
const CORE_NAME: Record<CoreColour, string> = { brown: 'Brown', blue: 'Blue', black: 'Black', grey: 'Grey', earth: 'Earth' }

/** A short length of one core, with its sleeving on the end if it has any. */
export function CoreMark({ core }: { core: Core }) {
  return (
    <span className="core" style={{ background: CORE_HEX[core.colour] }}>
      {core.sleeve && <i style={{ background: CORE_HEX[core.sleeve] }} />}
    </span>
  )
}

export function CoreList({ m }: { m: Makeup }) {
  return (
    <div className="cores">
      {m.conductors.map((c, i) => (
        <div key={i} className="core-row">
          <CoreMark core={c} />
          <span className="small">
            <b>{CORE_NAME[c.colour]}</b>
            {c.sleeve ? `, sleeved ${c.sleeve}` : ''} — {c.colour === 'earth' ? 'cpc, sleeved green-and-yellow at each end' : c.use}
          </span>
        </div>
      ))}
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

const isArmoured = (c: Circuit | undefined) => c?.cable === 'swa70' || c?.cable === 'swa90'

function armour(circuitId: ID, outside: OutsideRun) {
  act().mutate((d) => {
    const x = d.circuits.find((q) => q.id === circuitId)
    if (!x) return
    x.cable = 'swa90'
    x.method = outside === 'buried' ? 'D2' : outside === 'duct' ? 'D1' : outside === 'catenary' ? 'E' : 'C'
    normaliseCable(x)
  })
  act().toast('The whole circuit is now armoured cable. Check its size on the Circuits tab.')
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
          <Num
            label={`${info.atLabel} ${r.outside === 'buried' || r.outside === 'duct' ? 'below ground' : 'above ground'}`}
            unit="m"
            dp={2}
            min={info.min}
            required
            value={cb.outsideAt ?? info.at}
            onChange={(v) => set((x) => void (x.outsideAt = v ?? info.at), `oa${cb.id}`)}
          />
          <div className="tiny muted">{info.advice}</div>
        </>
      )}
      {c && !isArmoured(c) && r.issues.some((i) => i.code === 'armour' || i.code === 'sunlight') && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => armour(c.id, r.outside)}>
          <ShieldCheck size={15} /> Change the whole circuit to armoured (SWA)
        </button>
      )}
    </>
  )
}

function Issues({ list }: { list: { level: 'fail' | 'warn' | 'info'; text: string }[] }) {
  return (
    <>
      {list.map((i, n) => (
        <div key={n} className={`issue ${i.level}`}>
          {i.level !== 'info' && <AlertTriangle size={14} style={{ flex: '0 0 auto', marginTop: 1 }} />}
          <span>{i.text}</span>
        </div>
      ))}
    </>
  )
}

export function CableWiring({ id }: { id: ID }) {
  const p = useProject()
  const cb = p.cables.find((x) => x.id === id)
  if (!cb) return null
  const c = p.circuits.find((x) => x.id === cb.circuitId)
  const m = cableMakeup(p, cb)
  const r = routeOf(p, cb, c)
  const set = (fn: (x: Cable) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.cables.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const lighting = isLighting(c)
  const wrong = lighting ? lightingIssues(p, cb.circuitId).filter((i) => i.cableId === id) : []
  const roles: CableRole[] = lighting ? ['feed', 'switch', 'switched', 'strap', 'link'] : ['feed', 'link']
  return (
    <>
      <div className="card tight col gap6">
        <div className="row between">
          <div className="section-title" style={{ margin: 0 }}>
            In this cable
          </div>
          <span className={`chip ${m.cores === 3 ? 'accent' : ''}`}>{m.name}</span>
        </div>
        <div className="small">
          {c ? `${c.csa} mm² ${m.cores === 3 || c.cable === 'te' ? m.name.toLowerCase() : CABLE_TYPE[c.cable].short}` : m.name} · {m.what}
        </div>
        <CoreList m={m} />
        <Select
          label="What it does"
          value={cb.role}
          onChange={(v) =>
            act().mutate((d) => {
              const x = d.cables.find((q) => q.id === id)
              if (!x) return
              x.role = v
              const job = roleFor(d, x.circuitId, x.a, x.b)
              x.group = v === 'feed' || v === 'link' ? undefined : (job.group ?? x.group)
            })
          }
          options={roles.map((q) => ({ value: q, label: ROLE_LABEL[q] }))}
        />
        <Issues list={wrong} />
        {wrong.length > 0 && (
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => act().mutate((d) => rewireLighting(d, cb.circuitId))}>
            <RefreshCw size={15} /> Rewire the circuit to match its switching
          </button>
        )}
      </div>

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
        <Issues list={r.issues.filter((i) => i.code !== 'ask-outside' || !cb.outside)} />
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
                    <NumInput className="input sm" value={leg.h ?? WALL_H} onChange={(h) => put(i, { ...leg, h: Math.max(0, h ?? WALL_H) })} step={0.05} min={0} dp={2} title={`Height of stretch ${i + 1} above the floor`} />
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
          <b>{r.outdoor.toFixed(1)} m</b> of the run from {nodeName(p, cb.a)} to {nodeName(p, cb.b)} is out of doors{c ? `, in ${CABLE_TYPE[c.cable].short}` : ''}. How is it going to be run?
        </div>
        <OutsideControls cb={cb} c={c} r={r} />
        {cb.outside && <Issues list={r.issues.filter((i) => i.code !== 'ask-outside' && i.code !== 'well' && i.code !== 'solid' && i.code !== 'blocked')} />}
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
  st.setUi({ pickGroup: groupId, mode: '2d', tool: 'select', diagram: false, ...(sw ? { buildingId: sw.buildingId, levelId: sw.levelId } : {}) })
}

/** A switch plate: each gang, what it works and with which other switches. */
export function SwitchCard({ id }: { id: ID }) {
  const p = useProject()
  const pt = p.points.find((x) => x.id === id)
  if (!pt || !isSwitch(pt.kind)) return null
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  if (!c || !isLighting(c)) return <div className="tiny muted">Put this switch on a lighting circuit to choose which lights it works.</div>
  const groups = groupsOfSwitch(p, id)
  return (
    <div className="card tight col gap6 tie-card">
      <div className="section-title" style={{ margin: 0 }}>
        <ToggleLeft size={12} style={{ verticalAlign: -1 }} /> What this switch works
      </div>
      <span className="chip" style={{ alignSelf: 'flex-start' }}>
        {switchSummary(p, pt)}
      </span>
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
              <div className="tiny muted">{g.lights.length ? names(p, g.lights) : 'Nothing yet'}</div>
            </div>
            <button className="btn sm" onClick={() => pick(g.id)} title="Tap lights on the plan to add or take them off this gang">
              <MousePointerClick size={14} /> Choose
            </button>
            {(groups.length > 1 || g.lights.length > 0) && (
              <button className="icon-btn sm" aria-label="Take this switch off these lights" title="Take this switch off these lights" onClick={() => act().mutate((d) => removeSwitchFrom(d, g.id, id))}>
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
          <Plus size={14} /> {groups.length ? 'Add a gang for other lights' : 'Choose its lights'}
        </button>
      )}
      <div className="tiny faint">“Choose” lets you tap lights on the plan. Tap another switch there to make the set two-way; a third makes an intermediate.</div>
    </div>
  )
}

/** A light: which switches work it. */
export function LightCard({ id }: { id: ID }) {
  const p = useProject()
  const pt = p.points.find((x) => x.id === id)
  if (!pt || !isLamp(pt.kind)) return null
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  if (!c || !isLighting(c)) return null
  const g = groupOfLight(p, id)
  const sets = p.switching.filter((x) => p.points.find((q) => q.id === x.switches[0])?.circuitId === c.id)
  const way = g ? (g.switches.length === 1 ? 'one-way' : g.switches.length === 2 ? 'two-way' : `two-way with ${g.switches.length - 2} intermediate`) : ''
  return (
    <div className="card tight col gap6 tie-card">
      <div className="row between">
        <div className="section-title" style={{ margin: 0 }}>
          <Lightbulb size={12} style={{ verticalAlign: -1 }} /> Switched by
        </div>
        {g && <span className="gang-letter">{groupLetter(p, g)}</span>}
      </div>
      <Field label="Switch">
        <select value={g?.id ?? ''} onChange={(e) => act().mutate((d) => setLightGroup(d, id, e.target.value || undefined))}>
          <option value="">Not switched — on with the circuit</option>
          {sets.map((s) => (
            <option key={s.id} value={s.id}>
              {groupLetter(p, s)} — {names(p, s.switches)}
              {s.lights.length ? ` (${s.lights.length} light${s.lights.length === 1 ? '' : 's'})` : ''}
            </option>
          ))}
        </select>
      </Field>
      {g && (
        <div className="small">
          {names(p, g.switches)} · <span className="muted">{way}</span>
          {g.lights.length > 1 && <span className="muted"> · with {g.lights.length - 1} other light{g.lights.length === 2 ? '' : 's'}</span>}
        </div>
      )}
      {g && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => pick(g.id)}>
          <MousePointerClick size={14} /> Change what’s on this switch
        </button>
      )}
      {!g && sets.length === 0 && <div className="tiny muted">Add a light switch to this circuit and it picks up the lights in its room.</div>}
    </div>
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
              <div className="terminal-name">{t.name}</div>
              <div className="col" style={{ gap: 3 }}>
                {t.wires.map((w, n) => (
                  <button key={n} className="wire" onClick={() => act().select({ t: 'cable', id: w.cableId })} title="Show this cable">
                    <CoreMark core={w.core} />
                    <span className="tiny">
                      {CORE_NAME[w.core.colour]}
                      {w.core.sleeve ? ` (sleeved ${w.core.sleeve})` : ''} <span className="muted">· cable to {w.to}</span>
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

/** How a lighting circuit is looped, and anything that would stop it working. */
export function LightingMethod({ circuitId, checks = true }: { circuitId: ID; checks?: boolean }) {
  const p = useProject()
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return null
  const now = wiringOf(c)
  const issues = checks ? lightingIssues(p, circuitId) : []
  const wiring = issues.some((i) => i.level === 'fail' || i.cableId)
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
            relay(d)
          })
        }
        options={LIGHT_WIRING.map((w) => ({ value: w.id, label: w.label }))}
      />
      <div className="tiny muted">
        <CircleHelp size={11} style={{ verticalAlign: -1 }} /> {LIGHT_WIRING.find((w) => w.id === now)?.detail}
      </div>
      <Issues list={issues} />
      {wiring && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => act().mutate((d) => rewireLighting(d, circuitId))}>
          <RefreshCw size={15} /> Rewire to match the switching
        </button>
      )}
    </div>
  )
}

// ───────── Ring finals ─────────

/** Shown wherever a ring final has not yet been brought back to its board, with the two ways of doing it. */
export function RingOpen({ circuitId }: { circuitId: ID | undefined }) {
  const p = useProject()
  const c = p.circuits.find((x) => x.id === circuitId)
  const tail = c ? ringTail(p, c.id) : undefined
  const pt = tail ? p.points.find((x) => x.id === tail.id) : undefined
  if (!c || !tail || !pt) return null
  return (
    <div className="tie-card col gap6">
      <div className="small">
        <b>This ring is not back at the board yet.</b> Its last socket is {nodeName(p, tail)}: the second leg has to run from there to {p.boards.find((b) => b.id === c.boardId)?.name ?? 'the board'}.
      </div>
      <div className="row gap6 wrap">
        <button className="btn sm primary" onClick={() => ringToBoard(c.id)}>
          <Undo2 size={15} /> Take it back to the board
        </button>
        <button
          className="btn sm"
          title="Draw the run back to the board yourself, corner by corner"
          onClick={() => {
            act().setUi({ tab: 'model', mode: '2d', tool: 'connect', buildingId: pt.buildingId, levelId: pt.levelId, selection: null, circuitDetail: undefined, activeCircuitId: c.id })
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
