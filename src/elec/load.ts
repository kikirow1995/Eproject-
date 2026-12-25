// What the things on a circuit take, going by what has been typed in off their
// plates. The usual figure for a kind of item is only a guess, and a good
// circuit must not fail on a guess: until there is a figure for everything on
// it, a circuit goes by its device.

import { CIRCUIT_TEMPLATES, isLuminaire, pointKind } from '../model/catalog'
import type { Circuit, ID, Point, Project } from '../model/types'
import { COOKER_SOCKET, afterDiversity } from './tools'

/** What the supply goes through on its way to the appliance: asked about only where the appliance itself has not been put in. */
const THROUGH = new Set(['cooker-switch', 'cooker-outlet', 'dp-switch', 'pull-cord-45', 'grid-switch', 'isolator', 'pv-isolator', 'contactor', 'fcu', 'fcu-unsw', 'flex-outlet'])
/** Heating appliances are marked in kilowatts at 240 V, and take that much only there: a 9.5 kW shower is the 40 A it is sold for. */
const HEATS = new Set(['shower', 'immersion', 'water-heater', 'heater', 'towel-rail', 'ufh', 'hand-dryer', 'hob', 'cooker-switch', 'cooker-outlet', 'dp-switch', 'pull-cord-45'])
const PLATE_V = 240
/** What car chargers come rated at, amps. */
const CHARGERS = [6, 8, 10, 13, 16, 20, 25, 32, 40, 48, 63, 80]

export const isSocket = (kind: string) => kind.startsWith('socket') || kind === 'commando'
const isCharger = (kind: string) => kind === 'ev' || kind === 'ev-post'

/** Circuits whose load is what is fixed to them. What is plugged into sockets is anybody's guess, and lights and alarms take next to nothing. */
const FIXED = new Set<Circuit['kind']>(['radial', 'cooker', 'shower', 'immersion', 'heating', 'ev', 'motor', 'solar', 'other'])

/** Circuits that are for one thing. */
const ONE = new Set<Circuit['kind']>(['cooker', 'shower', 'immersion', 'ev', 'motor'])

/** The items on a circuit that a figure off the plate can be put in for. */
export function platesOn(c: Pick<Circuit, 'kind'>, pts: readonly Point[]): Point[] {
  if (!FIXED.has(c.kind) || pts.some((x) => isSocket(x.kind) || x.kind === 'hook-up')) return []
  const own = pts.filter((x) => !THROUGH.has(x.kind) && !pointKind(x.kind).control && !isLuminaire(x.kind) && pointKind(x.kind).watts > 0)
  if (own.length) return own
  const last = pts.filter((x) => THROUGH.has(x.kind))
  // a circuit for one appliance has one plate, however many switches and outlets are on the way to it
  return ONE.has(c.kind) ? (last.filter((x) => x.kind === 'cooker-outlet')[0] ? last.filter((x) => x.kind === 'cooker-outlet').slice(0, 1) : last.slice(-1)) : last
}

/** The voltage the kilowatts on its plate go with. */
export const plateVolts = (kind: string, u0: number): number => (HEATS.has(kind) ? Math.max(PLATE_V, u0) : u0)

/** What an item takes going by its plate, amps for each phase. Undefined where nobody has typed anything in. */
export function plateAmps(pt: Pick<Point, 'kind' | 'kw' | 'amps'>, phases: 1 | 3, u0: number): number | undefined {
  if (pt.amps) return pt.amps
  if (!pt.kw) return undefined
  const a = (pt.kw * 1000) / phases / plateVolts(pt.kind, u0)
  // 7 kW and 7.4 kW are both what a 32 A charger is called
  return isCharger(pt.kind) ? (CHARGERS.find((x) => x >= a - 0.5) ?? a) : a
}

/** What a cooker comes to when it is cooking: 10 A, three tenths of the rest, and 5 A for a socket on its switch (On-Site Guide, Table A1). */
export const cookerAmps = (full: number, socket: boolean | undefined): number => afterDiversity('cooking', [full]) + (socket ? COOKER_SOCKET : 0)

export interface PlateLoad {
  /** With everything on, and as the circuit is worked out for, amps for each phase. */
  full: number
  amps: number
}

/** What a circuit carries going by the plates of what is on it. Undefined until each of them has a figure. */
export function plateLoad(c: Pick<Circuit, 'kind' | 'phase' | 'cookerSocket'>, pts: readonly Point[], u0: number): PlateLoad | undefined {
  const on = platesOn(c, pts)
  if (!on.length) return undefined
  let full = 0
  for (const pt of on) {
    const a = plateAmps(pt, c.phase === '3P' ? 3 : 1, u0)
    if (a === undefined) return undefined
    full += a
  }
  return { full, amps: c.kind === 'cooker' ? cookerAmps(full, c.cookerSocket) : full }
}

/** A circuit that only ever gives: solar panels, with nothing on it that takes. A battery takes as much to fill as it gives. */
export const onlyGives = (c: Pick<Circuit, 'kind' | 'name'>, pts: readonly Point[]): boolean => {
  const on = pts.filter((x) => !THROUGH.has(x.kind) && pointKind(x.kind).watts > 0)
  return on.length ? on.every((x) => x.kind === 'inverter') : c.kind === 'solar' && !/batter|storage/i.test(c.name)
}

/** Whether power comes back along a circuit to its board: from solar panels, or out of a battery. */
export const givesBack = (c: Pick<Circuit, 'kind'>, pts: readonly Point[]): boolean => c.kind === 'solar' || pts.some((x) => x.kind === 'inverter' || x.kind === 'battery')

/** What goes on a circuit for sockets without being one: fused connections, and what is usually fed through one. */
const WITH_SOCKETS = new Set(['fcu', 'fcu-unsw', 'grid-switch', 'flex-outlet', 'cooker-hood', 'hand-dryer', 'alarm-panel', 'data-cabinet'])
/** Whether a circuit is one of those for sockets, which are never all in full use at once. A radial with nothing on it yet is taken to be; one with a machine on it, or lamp posts, is not. */
export const forSockets = (c: Pick<Circuit, 'kind'>, pts: readonly Point[]): boolean => c.kind === 'ring' || (c.kind === 'radial' && (!pts.length || pts.some((x) => isSocket(x.kind) || WITH_SOCKETS.has(x.kind))))

/**
 * Put in what these items are rated at, off their plates: kilowatts or amps, whichever it is marked in.
 * Once there is a figure for everything on the circuit it goes by them, in place of the usual one it began with.
 */
export function setPlate(p: Project, ids: ID[], x: Pick<Point, 'kw' | 'amps'>) {
  const on = new Set<ID>()
  for (const pt of p.points) {
    if (!ids.includes(pt.id)) continue
    for (const k of ['kw', 'amps'] as const) {
      if (x[k]) pt[k] = x[k]
      else delete pt[k]
    }
    if (pt.circuitId) on.add(pt.circuitId)
  }
  for (const c of p.circuits) {
    if (!on.has(c.id) || !CIRCUIT_TEMPLATES.some((t) => t.kind === c.kind && t.ib === c.ib)) continue
    if (plateLoad(c, p.points.filter((q) => q.circuitId === c.id), p.supply.u0)) delete c.ib
  }
}
