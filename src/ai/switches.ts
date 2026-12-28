// Which lights a switch works, as it is said to the app in one go: one lot, or a lot for each switch on the plate. A light
// that another switch works already is worked by the two of them from then on. All of a set is on one circuit, so whatever
// was on another comes over, and it is said.

import { roomNameAt } from '../geom/geom'
import { assignCircuit } from '../model/auto'
import { kindName } from '../model/catalog'
import { GANGS, groupOfLight, isSwitch, mostGangs, relay, worked } from '../model/lighting'
import { inWords, uid } from '../model/ops'
import type { ID, Point, Project } from '../model/types'
import { refsOf } from './refs'

/** What is to be worked by each switch on a plate, from a plain list or a list for each. */
export function gangsSaid(p: Project, plate: Point, list: (ID | ID[])[]): ID[][] {
  if (list.some(Array.isArray)) return list.map((x) => (Array.isArray(x) ? x : [x])).filter((x) => x.length)
  const lights = list as ID[]
  if ((GANGS[plate.kind] ?? 1) < 2 || lights.length < 2) return lights.length ? [lights] : []
  // a plain list on a plate with more than one switch: what comes on together now stays together, and each room has its own
  const room = (id: ID) => {
    const x = p.points.find((q) => q.id === id)!
    return `${x.levelId} ${roomNameAt(p.buildings.find((b) => b.id === x.buildingId)?.levels.find((l) => l.id === x.levelId), x) ?? ''}`
  }
  const lots = new Map<string, ID[]>()
  for (const id of lights) {
    const key = groupOfLight(p, id)?.id ?? room(id)
    lots.set(key, [...(lots.get(key) ?? []), id])
  }
  return [...lots.values()]
}

interface Lot {
  id: ID
  lights: ID[]
  switches: ID[]
  fans?: ID[]
}

/** Has a plate work what it is given, a lot for each switch on it. `keep`: it stays on the circuit it is on, and the rest comes to it. */
export function setWorks(p: Project, plate: Point, gangs: ID[][], keep = false): { said: string[]; wrong?: string } {
  const at = new Map(p.points.map((x) => [x.id, x]))
  const ref = refsOf(p)
  const call = (id: ID) => ref('item', id)
  if (gangs.length > mostGangs(plate.kind)) return { said: [], wrong: `a ${kindName(plate.kind).toLowerCase()} has not ${gangs.length} switches on it: change its kind first` }
  const working = (list: Lot[]) => new Set(list.filter((g) => g.lights.length || g.fans?.length).flatMap((g) => g.switches))
  const lit = (list: Lot[]) => new Set(list.filter((g) => g.switches.length).flatMap((g) => g.lights))
  const was: Lot[] = p.switching.map((g) => ({ id: g.id, lights: [...g.lights], switches: [...g.switches], ...(g.fans ? { fans: [...g.fans] } : {}) }))
  const [wasWorking, wasLit] = [working(was), lit(was)]

  // the sets as they are to be
  let sets = was.map((g) => ({ ...g, switches: g.switches.filter((q) => q !== plate.id) }))
  const made: Lot[] = []
  const done = new Set<ID>()
  for (const asked of gangs) {
    const lights = [...new Set(asked)].filter((q) => !done.has(q))
    if (!lights.length) continue
    lights.forEach((q) => done.add(q))
    // the ones that another switch works, all of them asked for: it goes on working them, and this one does as well
    const whole = sets.filter((g) => g.lights.length && g.switches.length && g.lights.every((q) => lights.includes(q)))
    const into = whole[0]
    const g: Lot = { id: into?.id ?? uid(), lights, switches: [...new Set([...whole.flatMap((x) => x.switches), plate.id])] }
    const fans = whole.flatMap((x) => x.fans ?? [])
    if (fans.length) g.fans = [...new Set(fans)]
    sets = [...sets.filter((x) => !whole.includes(x)).map((x) => ({ ...x, lights: x.lights.filter((q) => !lights.includes(q)) })), g]
    made.push(g)
  }
  sets = sets.filter((g) => g.switches.length && (g.lights.length || g.fans?.length))

  // everything on the plates that these are on goes with them: it is all of it on one circuit
  const all = new Set<ID>(made.length ? made.flatMap((g) => [...g.lights, ...g.switches]) : [])
  for (let more = true; more; ) {
    more = false
    for (const g of sets) {
      const has = [...worked(g), ...g.switches]
      if (!has.some((q) => all.has(q)) || has.every((q) => all.has(q))) continue
      has.forEach((q) => all.add(q))
      more = true
    }
  }
  const said: string[] = []
  if (made.length) {
    const on = (q: ID) => at.get(q)?.circuitId
    const count = new Map<ID, number>()
    for (const q of made.flatMap((g) => g.lights)) if (on(q)) count.set(on(q)!, (count.get(on(q)!) ?? 0) + 1)
    const most = [...count].sort((x, y) => y[1] - x[1])[0]?.[0]
    const to = plate.circuitId && (keep || count.has(plate.circuitId)) ? plate.circuitId : (most ?? plate.circuitId ?? [...all].map(on).find(Boolean))
    if (!to) return { said: [], wrong: `neither it nor ${inWords(made[0].lights.map(call))} is wired: put them on a circuit first, with wire` }
    const over = [...all].filter((q) => on(q) !== to)
    // the lights before the switches, so that nothing is left waiting for the other
    for (const q of [...over].sort((x, y) => Number(isSwitch(at.get(x)!.kind)) - Number(isSwitch(at.get(y)!.kind)))) assignCircuit(p, q, to)
    if (over.length) said.push(`${inWords(over.map(call))} put on ${p.circuits.find((c) => c.id === to)?.name ?? 'its circuit'} with ${over.length > 1 || !over.includes(plate.id) ? 'the rest' : 'them'}, as one set of lights and its switches share a circuit`)
  }
  // moving things from circuit to circuit pairs them up by the room they are in: this is what was asked for
  p.switching = [...sets.map((g) => ({ ...g })), ...p.switching.filter((g) => !sets.some((x) => x.id === g.id) && !g.switches.some((q) => all.has(q) || q === plate.id) && !worked(g).some((q) => all.has(q)) && g.switches.length)]
  relay(p)

  said.unshift(
    made.length
      ? `works ${made
          .map((g) => {
            const now = p.switching.find((x) => x.id === g.id)
            const others = (now?.switches ?? []).filter((q) => q !== plate.id)
            return `${inWords(g.lights.map(call))}${others.length ? ` two-way with ${inWords(others.map(call))}` : ''}`
          })
          .join(', and separately ')}`
      : 'works nothing now',
  )
  const [nowWorking, nowLit] = [working(p.switching), lit(p.switching)]
  const idle = [...wasWorking].filter((q) => q !== plate.id && !nowWorking.has(q))
  const dark = [...wasLit].filter((q) => !nowLit.has(q))
  if (idle.length) said.push(`${inWords(idle.map(call))} ${idle.length > 1 ? 'work' : 'works'} nothing now`)
  if (dark.length) said.push(`${inWords(dark.map(call))} ${dark.length > 1 ? 'have' : 'has'} no switch now`)
  return { said }
}
