// Where one of the library's things is on a job, each place with the name that it goes by there.

import { kindName } from '../../model/catalog'
import { openingName } from '../../model/openstyles'
import type { Target } from '../../model/store'
import type { ID, Project } from '../../model/types'
import { placeName, type RoomPart } from '../../model/finishing'

export interface Place {
  key: string
  label: string
  target: Target
}
const PARTS: RoomPart[] = ['floor', 'walls', 'ceiling']

/** All of the places that something is in: each of what stands about or is wired in, each door and window, and all that has it for a finish. */
export function placesOn(p: Project, id: ID): Place[] {
  const out: Place[] = []
  const add = (label: string, target: Target, more = '') => out.push({ key: `${target.t}:${target.id}:${more}`, label, target })
  for (const a of p.assets) if (a.lib === id && !a.pointId) add(a.tag || a.name, { t: 'asset', id: a.id })
  for (const x of p.points) if (x.lib === id) add(p.assets.find((a) => a.pointId === x.id)?.tag || x.label || kindName(x.kind), { t: 'point', id: x.id })
  for (const b of p.buildings) {
    if (b.clad === id) add(placeName(p, { t: 'building', id: b.id }), { t: 'building', id: b.id })
    if (b.roof?.cover === id || b.roofParts?.some((r) => r.roof.cover === id)) add(placeName(p, { t: 'roof', id: b.id, part: 0 }), { t: 'roof', id: b.id, part: 0 })
    for (const l of b.levels) {
      for (const r of l.rooms) {
        for (const part of PARTS) if (r[part] === id) add(placeName(p, { t: 'room', id: r.id, part }), { t: 'room', id: r.id }, part)
        if (r.built === id || r.roof?.cover === id) add(r.name, { t: 'room', id: r.id }, 'built')
      }
      for (const w of l.walls) if (w.clad === id) add(`A wall of ${l.name}`, { t: 'wall', id: w.id })
      if (l.facings?.some((w) => w.clad === id)) add(`Outside of ${l.name}`, { t: 'level', id: l.id }, 'facing')
      for (const o of l.openings) if (o.lib === id) add(openingName(o), { t: 'opening', id: o.id })
    }
  }
  for (const g of p.ground ?? []) if (g.look === id) add(g.name || 'The ground', { t: 'ground', id: g.id })
  for (const r of p.roads ?? []) if (r.look === id) add(r.name || 'The road', { t: 'road', id: r.id })
  return out
}
