// Keeping the stretches of a hand-drawn cable route in step with its corners.
//
// `via` holds the corners; `legs` says where each stretch between them is run.
// There is always one more stretch than there are corners.

import type { Cable, Leg, Level, Project, RouteMode, Vec2 } from './types'

/** Every stretch of a cable, filled out to one for each run between corners. */
export function legsOf(c: Cable): (Leg | null)[] {
  return Array.from({ length: c.via.length + 1 }, (_, i) => c.legs?.[i] ?? null)
}

function store(c: Cable, legs: (Leg | null)[]) {
  if (legs.some(Boolean)) c.legs = legs
  else delete c.legs
}

/** Two stretches are run in the same place, at the same height. */
export const sameRun = (a: Leg | null | undefined, b: Leg | null | undefined): boolean => a?.in === b?.in && a?.levelId === b?.levelId && a?.h === b?.h

/** Put a corner into stretch `i`: both halves stay where the stretch was run. */
export function insertCorner(c: Cable, i: number, at: Vec2) {
  const legs = legsOf(c)
  c.via.splice(i, 0, at)
  legs.splice(i, 0, legs[i] ? { ...legs[i]! } : null)
  store(c, legs)
}

/** Take a corner out: the two stretches it joined become one, run where the second was. */
export function removeCorner(c: Cable, i: number) {
  if (i < 0 || i >= c.via.length) return
  const legs = legsOf(c)
  c.via.splice(i, 1)
  legs.splice(i, 1)
  store(c, legs)
}

/** Say where one stretch is run. Null puts it back to wherever the cable as a whole is run. */
export function setLeg(c: Cable, i: number, leg: Leg | null) {
  const legs = legsOf(c)
  if (i < 0 || i >= legs.length) return
  legs[i] = leg
  store(c, legs)
}

/** Back to a route worked out by the app: the corners and their stretches go. */
export function clearRoute(c: Cable) {
  c.manual = false
  c.via = []
  delete c.legs
}

/** The stretch the Cable tool would draw next, from what is chosen on its bar. */
export function legFor(route: RouteMode, levelId: string, h: number | undefined): Leg | null {
  if (route === 'auto') return null
  if (route === 'ceiling' || route === 'floor') return { in: route, levelId }
  return { in: route, levelId, h }
}

/** Where a cable can be run, in the words used for it everywhere. */
export const ROUTE_NAME: Record<RouteMode, string> = { auto: 'The usual place', ceiling: 'Above the ceiling', floor: 'Under the floor', wall: 'In the wall', direct: 'On the surface' }
export const ROUTES = (Object.keys(ROUTE_NAME) as RouteMode[]).map((value) => ({ value, label: ROUTE_NAME[value] }))

/** A stretch in a few words: "In the wall, 1.20 m up (First floor)". */
export function legLabel(p: Project, leg: Leg | null | undefined, home?: Level): string {
  if (!leg) return 'As the cable'
  let where = ROUTE_NAME[leg.in]
  if ((leg.in === 'wall' || leg.in === 'direct') && leg.h !== undefined) where += `, ${leg.h.toFixed(2)} m up`
  if (leg.levelId && leg.levelId !== home?.id) {
    for (const b of p.buildings) {
      const l = b.levels.find((x) => x.id === leg.levelId)
      if (l) where += ` (${l.name})`
    }
  }
  return where
}
