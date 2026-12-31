// Working the job's own switches: which lights come on, which fans turn and
// what goes dead, from how it is wired. Nothing here changes the job — where
// each switch stands is part of the screen, not of the drawing.

import { calcAll } from '../elec/calc'
import { lengthsFrom } from '../elec/network'
import { isLuminaire } from './catalog'
import { tapDoor } from './doorway'
import { groupOfFan, groupOfLight, groupsOfSwitch, isCeilingFan, isSwitch, worked } from './lighting'
import { readOnly, useStore } from './store'
import type { Part, Schematic } from '../sim/types'
import type { Circuit, ID, Point, Project, SwitchGroup } from './types'

export type Positions = Record<string, boolean>

/** One gang of one switch: the set it is on, and the plate. */
export const gangKey = (group: ID, switchId: ID) => `${group}:${switchId}`
/** Whether the gang is pressed the other way from how it was left. */
export const isPressed = (pos: Positions | undefined, group: ID, switchId: ID) => !!pos?.[gangKey(group, switchId)]
/** Whether the switches of a set, as they stand, let the live through: any one of them changes it over. */
export const setIsOn = (g: SwitchGroup, pos: Positions | undefined) => g.switches.reduce((on, s) => on !== isPressed(pos, g.id, s), false)

export const givesLight = (kind: string) => (isLuminaire(kind) && !isSwitch(kind)) || kind === 'ceiling-fan-light'
/** Fittings with a battery of their own, that light when the supply fails. A sign is lit all the time; an emergency light only then. */
const onBattery = (kind: string) => kind === 'emergency-light' || kind === 'exit-sign'
const turns = (kind: string) => isCeilingFan(kind) || kind === 'extractor'

export interface Working {
  /** Lights that are on. */
  lit: Set<ID>
  /** Fans that are running. */
  spin: Set<ID>
  /** Circuits with no supply: switched off at their board, or at one before it. */
  dead: Set<ID>
  /** Items a live reaches, whatever is switched. */
  live: Set<ID>
  /** Cables carrying the switched live of something that is on. */
  hot: Set<ID>
  /** Lights and fans switched on that nothing reaches: they are not wired through their switch. */
  unwired: Set<ID>
}

/** Circuits with nothing on them, from what has been switched off: a circuit, or a whole board by its main switch. */
export function deadCircuits(p: Project, off: Record<ID, boolean> | undefined): Set<ID> {
  const out = new Set<ID>()
  if (!off || !Object.values(off).some(Boolean)) return out
  const boards = new Map(p.boards.map((b) => [b.id, b]))
  const circuits = new Map(p.circuits.map((c) => [c.id, c]))
  const isDead = (c: Circuit, trail: ID[]): boolean => {
    if (off[c.id] || off[c.boardId]) return true
    const b = boards.get(c.boardId)
    const feeder = !b || b.fedBy === 'origin' || trail.includes(b.id) ? undefined : circuits.get(b.fedBy)
    return !!feeder && isDead(feeder, [...trail, b!.id])
  }
  for (const c of p.circuits) if (isDead(c, [])) out.add(c.id)
  return out
}

let last: { p: Project; pos?: Positions; off?: Record<ID, boolean>; out: Working } | undefined

export function workingOf(p: Project, pos: Positions | undefined, off: Record<ID, boolean> | undefined): Working {
  if (last && last.p === p && last.pos === pos && last.off === off) return last.out
  const out: Working = { lit: new Set(), spin: new Set(), dead: deadCircuits(p, off), live: new Set(), hot: new Set(), unwired: new Set() }
  const res = calcAll(p)
  const points = new Map<ID, Point[]>()
  for (const pt of p.points) {
    if (!pt.circuitId) continue
    const at = points.get(pt.circuitId)
    if (at) at.push(pt)
    else points.set(pt.circuitId, [pt])
  }
  for (const c of p.circuits) {
    const mine = points.get(c.id) ?? []
    const dead = out.dead.has(c.id)
    if (dead) {
      for (const pt of mine) if (onBattery(pt.kind)) out.lit.add(pt.id)
      continue
    }
    const r = res.get(c.id)
    if (!r || r.graph.board < 0) continue
    const g = r.graph
    const far = lengthsFrom(g, g.board)
    for (const pt of mine) {
      const i = g.index.get(`p:${pt.id}`)
      const reached = i !== undefined && isFinite(far[i])
      if (reached) out.live.add(pt.id)
      const light = givesLight(pt.kind)
      const fan = turns(pt.kind)
      if (!light && !fan) continue
      const run = i === undefined ? undefined : r.lamps?.get(i)
      /** On, if this set works it; with no set, whenever there is a live to it. */
      const goes = (set: SwitchGroup | undefined) => {
        if (pt.kind === 'emergency-light') return false
        if (!set?.switches.length || onBattery(pt.kind)) return reached
        if (!setIsOn(set, pos)) return false
        // on a lighting circuit the live has been followed through the switches; elsewhere being joined up is enough
        if (r.lamps ? !run : !reached) {
          out.unwired.add(pt.id)
          return false
        }
        for (const k of run?.cables ?? []) out.hot.add(k.id)
        return true
      }
      const set = groupOfLight(p, pt.id)
      const fanSet = groupOfFan(p, pt.id)
      if (light && goes(set)) out.lit.add(pt.id)
      if (fan && goes(fanSet ?? set)) out.spin.add(pt.id)
    }
  }
  last = { p, pos, off, out }
  return out
}

/** How something stands, in a few words: what it is doing, and why. */
export function stateOf(p: Project, pt: Point, w: Working, pos: Positions | undefined): { on: boolean; text: string } {
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  if (!c) return { on: false, text: 'Not on a circuit yet.' }
  if (w.dead.has(c.id)) return onBattery(pt.kind) ? { on: true, text: 'Its circuit is off, so it is running on its battery.' } : { on: false, text: 'Dead: its circuit is off.' }
  const reached = w.live.has(pt.id)
  if (isSwitch(pt.kind)) return { on: reached, text: reached ? '' : 'Not wired back to a board yet.' }
  const light = givesLight(pt.kind)
  const fan = turns(pt.kind)
  if (!light && !fan) return reached ? { on: true, text: 'Live.' } : { on: false, text: 'Not wired back to a board yet.' }
  if (pt.kind === 'emergency-light' && reached) return { on: false, text: 'Healthy and charging. It comes on when its circuit is off.' }
  if (w.unwired.has(pt.id)) return { on: false, text: 'Switched on, but the cables do not carry the live through its switch to here.' }
  const says = (on: boolean, set: SwitchGroup | undefined, what: string) => {
    if (on) return `${what} on${set?.switches.length ? '' : ' all the time: nothing switches it'}`
    if (!reached && !set?.switches.length) return `${what} off: not wired back to a board yet`
    return `${what} off${set && setIsOn(set, pos) ? '' : ' at the switch'}`
  }
  const set = groupOfLight(p, pt.id)
  const parts: string[] = []
  if (light) parts.push(says(w.lit.has(pt.id), set, fan ? 'Light' : 'It is'))
  if (fan) parts.push(says(w.spin.has(pt.id), groupOfFan(p, pt.id) ?? set, light ? 'fan' : 'It is'))
  return { on: w.lit.has(pt.id) || w.spin.has(pt.id), text: `${parts.join(', ')}.` }
}

/** Positions that put every set on, or every one off. */
export function allTo(p: Project, on: boolean): Positions {
  const out: Positions = {}
  if (on) for (const g of p.switching) if (g.switches.length && worked(g).length) out[gangKey(g.id, g.switches[0])] = true
  return out
}

/**
 * How the parts of a diagram of one of the job's circuits stand, by where its own switches and breakers do: 1 is pressed,
 * or off. A board that is off, here or before it, leaves nothing at the supply.
 */
export function standing(p: Project, s: Schematic, pos: Positions | undefined, off: Record<ID, boolean> | undefined): Record<string, number> {
  const c = s.circuitId
  const dead = !!c && deadCircuits(p, { ...off, [c]: false }).has(c)
  return Object.fromEntries(s.parts.flatMap((q) => (q.kind === 'supply' ? [[q.id, dead ? 1 : 0]] : q.job ? [[q.id, (q.kind === 'mcb' ? off : pos)?.[q.job] ? 1 : 0]] : [])))
}

// ───────────────────────── On the screen ─────────────────────────

const st = () => useStore.getState()

/** Start or stop working the switches, in the plan or in 3D. */
export function setOperate(on: boolean) {
  const { ui, setUi } = st()
  if (!on) return setUi({ operate: false, opAt: undefined })
  setUi({ operate: true, opAt: undefined, doors: readOnly(st()) ? ui.doors : undefined, tool: 'select', selection: null, diagram: false, pickGroup: undefined, pickWall: false, panel: 'none', chainFrom: undefined, ...(ui.face === 'wall' ? { face: 'plan' as const } : {}) })
}

/** Press one gang of a switch. */
export function flip(group: ID, switchId: ID) {
  const { ui, setUi } = st()
  const key = gangKey(group, switchId)
  setUi({ sw: { ...ui.sw, [key]: !ui.sw?.[key] } })
}

/** Switch a circuit or a whole board off, or back on. */
export function breaker(id: ID) {
  const { ui, setUi } = st()
  setUi({ off: { ...ui.off, [id]: !ui.off?.[id] } })
}

/** Work a part of a diagram of one of the job's circuits, by what it is on the job. */
export function workPart(q: Part) {
  if (!q.job) return
  if (q.kind === 'mcb') return breaker(q.job)
  const [group, switchId] = q.job.split(':')
  flip(group, switchId)
}

/** Everything on such a diagram back as it was left: its switches unpressed, and its circuit on. */
export function resetParts(s: Schematic) {
  const { ui, setUi } = st()
  const mine = new Set(s.parts.map((q) => q.job))
  const rest = <T>(o: Record<string, T> | undefined) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !mine.has(k)))
  setUi({ sw: rest(ui.sw), off: rest(ui.off) })
}

/** Work the switches starting from this one, which is pressed. */
export function workFrom(id: ID) {
  setOperate(true)
  operateAt({ t: 'point', id })
}

/** Something has been tapped while the switches are being worked. */
export function operateAt(at: { t: string; id: ID } | null) {
  const { project: p, setUi } = st()
  if (!p) return
  if (at?.t === 'opening') tapDoor(at.id)
  if (!at || (at.t !== 'point' && at.t !== 'board')) return setUi({ opAt: undefined })
  setUi({ opAt: { t: at.t, id: at.id } })
  const pt = at.t === 'point' ? p.points.find((x) => x.id === at.id) : undefined
  if (!pt || !isSwitch(pt.kind)) return
  const sets = groupsOfSwitch(p, pt.id)
  // a plate with more than one gang: which of them is meant is asked in the panel
  if (sets.length === 1) flip(sets[0].id, pt.id)
}
