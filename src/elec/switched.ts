// What the line conductor goes through on its way to a lamp.
//
// The earth of a lamp comes with the supply, but the line does not: it goes
// down to the switch and back up again, and out to the other switches of a
// two-way pair and back. R1+R2 at the lamp, its Zs and its volt drop all
// include that, so it is worked out here for every lamp on a circuit.

import { cableMakeup, worked } from '../model/lighting'
import type { Cable, Circuit, ID, Project, SwitchGroup } from '../model/types'
import { R20 } from './bs7671'
import { cableSize, ownSize } from './cables'
import { lengthsFrom, pathEdges, pathsFrom, weighted, type CircuitGraph } from './network'

export interface LampRun {
  /** Metres of line conductor beyond the supply run to the lamp, in the circuit's own size. */
  extra: number
  /** The same as it adds to the volt drop: one conductor of the two, carrying only what this switch works. */
  drop: number
  /** Every cable the line goes through, nearest the board first. */
  cables: Cable[]
}

interface Step {
  cost: number
  cables: Cable[]
}

/** Cheapest way from a set of starts to everything the given cables reach. */
function spread(starts: Map<string, Step>, legs: { a: string; b: string; len: number; k: Cable }[]): Map<string, Step> {
  const best = new Map(starts)
  // these are a handful of cables, so going round until nothing improves is quick enough
  for (let more = true, guard = legs.length + 2; more && guard > 0; guard--) {
    more = false
    for (const l of legs)
      for (const [from, to] of [
        [l.a, l.b],
        [l.b, l.a],
      ]) {
        const at = best.get(from)
        if (!at) continue
        const cost = at.cost + l.len
        const had = best.get(to)
        if (!had || cost < had.cost - 1e-9) {
          best.set(to, { cost, cables: [...at.cables, l.k] })
          more = true
        }
      }
  }
  return best
}

const keyOf = (n: { t: string; id: ID }) => `${n.t}:${n.id}`

/** The line's way to every switched lamp of a circuit, by its place in the network. Lamps with no switch, or whose switch nothing reaches, are left out. */
export function lampRuns(p: Project, g: CircuitGraph, cables: readonly Cable[], c: Circuit, lengthOf: (k: Cable) => number): Map<number, LampRun> {
  const out = new Map<number, LampRun>()
  if (g.board < 0 || !g.edges.length) return out
  const has = (id: ID) => g.index.has(`p:${id}`)
  const sets = (p.switching ?? []).filter((s) => s.switches.some(has) && worked(s).some(has))
  if (!sets.length) return out
  /** Length of the line in a cable, as it counts against the circuit's own size. */
  const line = (k: Cable) => {
    const L = Math.max(0.01, lengthOf(k))
    if (!k.spec || !ownSize(c, k)) return L
    const own = R20[c.csa]
    const its = R20[cableSize(c, k).csa]
    return own && its ? (L * its) / own : L
  }
  const own = new Map<ID, Cable[]>()
  for (const k of cables) {
    if (!k.group || k.role === 'feed' || k.role === 'link') continue
    const at = own.get(k.group)
    if (at) at.push(k)
    else own.set(k.group, [k])
  }
  // where the supply gets to by itself
  const gl = weighted(g, 'line')
  const notFeed = new Set<number>()
  g.edges.forEach((e, i) => {
    if (e.cable.role !== 'feed') notFeed.add(i)
  })
  const supply = lengthsFrom(gl, g.board, notFeed)
  const natural = lengthsFrom(gl, g.board)
  const feedOnly: CircuitGraph = { ...gl, adj: gl.adj.map((list) => list.filter((e) => !notFeed.has(e))) }
  const tree = pathsFrom(feedOnly, g.board)
  const fed = (key: string): Step | undefined => {
    const i = g.index.get(key)
    if (i === undefined || !isFinite(supply[i])) return undefined
    return { cost: supply[i], cables: pathEdges(feedOnly, tree, i).map((e) => g.edges[e].cable) }
  }
  const everyLamp = new Set(sets.flatMap((s) => worked(s).filter(has))).size
  /** Switches a live has been brought to, for a set on the same plate that takes its live from there. */
  const liveAt = new Map<string, Step>()

  const work = (s: SwitchGroup): boolean => {
    const mine = own.get(s.id) ?? []
    const leg = (k: Cable) => ({ a: keyOf(k.a), b: keyOf(k.b), len: line(k), k })
    const straps = mine.filter((k) => k.role === 'strap').map(leg)
    const drops = mine.filter((k) => k.role === 'switch').map(leg)
    const others = mine.filter((k) => k.role === 'switched').map(leg)
    const switches = s.switches.filter(has).map((id) => `p:${id}`)

    // how the live gets to the switches: with the supply, down from a light, or by way of another gang
    let entry: { sw: string; at: Step } | undefined
    let from: { key: string; down: Step; cost: number; way: typeof drops } | undefined
    for (const sw of switches) {
      const at = fed(sw)
      if (at && (!entry || at.cost < entry.at.cost)) entry = { sw, at }
    }
    // down from a light first of all; failing that by any cable of the set with a live in it
    const carriers = () => [...drops, ...others.filter((o) => cableMakeup(p, o.k).conductors.some((x) => x.as === 'L' || x.as === 'PL'))]
    for (const pick of [() => drops, carriers]) {
      if (entry) break
      const way = pick()
      const tops = new Set(way.flatMap((d) => [d.a, d.b]).filter((k) => !switches.includes(k)))
      for (const top of tops) {
        const at = fed(top)
        if (!at) continue
        const down = spread(new Map([[top, { cost: 0, cables: [] }]]), way)
        for (const sw of switches) {
          const d = down.get(sw)
          if (d && (!entry || at.cost + d.cost < entry.at.cost)) {
            entry = { sw, at: { cost: at.cost + d.cost, cables: [...at.cables, ...d.cables] } }
            from = { key: top, down: d, cost: at.cost, way }
          }
        }
      }
    }
    if (!entry)
      for (const sw of switches) {
        const at = liveAt.get(sw)
        if (at && (!entry || at.cost < entry.at.cost)) entry = { sw, at }
      }
    if (!entry) return false
    for (const sw of [entry.sw]) if (!liveAt.has(sw)) liveAt.set(sw, entry.at)

    // it goes through every switch of the set, and comes out where the cable on to the light leaves
    const across = spread(new Map([[entry.sw, { cost: 0, cables: [] }]]), straps)
    const all = straps.reduce((t, x) => t + x.len, 0)
    const through = straps.map((x) => x.k)
    const starts = new Map<string, Step>()
    for (const sw of switches) {
      const d = across.get(sw)
      if (d) starts.set(sw, { cost: entry.at.cost + Math.max(0, 2 * all - d.cost), cables: [...entry.at.cables, ...through] })
    }
    if (from) {
      // it comes back up the way the live went down, and can be taken off at the top or anywhere it is joined on the way
      let here = from.key
      let left = from.down.cost
      starts.set(here, { cost: from.cost + from.down.cost + left + 2 * all, cables: [...entry.at.cables, ...through] })
      for (const k of from.down.cables) {
        const l = from.way.find((x) => x.k === k)!
        here = l.a === here ? l.b : l.a
        left -= l.len
        if (!starts.has(here)) starts.set(here, { cost: from.cost + from.down.cost + left + 2 * all, cables: [...entry.at.cables, ...through] })
      }
    }
    // on to the lamps: along the cables that carry the switched live, or a drop that is not the one the live came down
    const onward = [...others, ...drops.filter((d) => !from?.down.cables.includes(d.k))]
    const reached = spread(starts, onward)
    const lamps = worked(s).filter(has)
    for (const id of lamps) {
      const i = g.index.get(`p:${id}`)!
      const r = reached.get(`p:${id}`)
      if (!r || !isFinite(natural[i])) continue
      const extra = Math.max(0, r.cost - natural[i])
      const was = out.get(i)
      if (was && was.extra >= extra) continue
      out.set(i, { extra, drop: (extra / 2) * (lamps.length / Math.max(1, everyLamp)), cables: [...new Set(r.cables)] })
    }
    return true
  }
  // the ones that take their live from another gang wait until that one is done
  const later = sets.filter((s) => !work(s))
  for (const s of later) work(s)
  return out
}
