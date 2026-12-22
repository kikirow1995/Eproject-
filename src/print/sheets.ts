// Which drawings there are to print. Kept apart from the drawing of them, which is only fetched when one is made.

import { levelPoints } from '../geom/geom'
import { groundsOf } from '../model/site'
import type { Building, ID, Level, Project } from '../model/types'

export interface PlanOpts {
  paper: 'a4' | 'a3'
  cables: boolean
  /** The size of each room under its name. */
  sizes: boolean
  /** The number of its circuit beside each item. */
  numbers: boolean
  /** The storeys to draw. Undefined: every one with something on it. */
  levels?: ID[]
}
export const defaultPlanOpts = (): PlanOpts => ({ paper: 'a3', cables: true, sizes: true, numbers: true })

/** What goes on the chart for the door of a board. */
export interface ChartOpts {
  paper: 'a4' | 'a5'
  boards?: ID[]
  /** The rooms each circuit serves, beside its name. */
  rooms: boolean
  notices: boolean
}
export const defaultChartOpts = (): ChartOpts => ({ paper: 'a5', rooms: true, notices: true })

export interface Sheet {
  b: Building
  l: Level
  title: string
}

/** Every storey there is something to draw of, bottom to top, and the grounds of a site last. */
export function sheets(p: Project): Sheet[] {
  const several = p.buildings.filter((b) => !b.grounds).length > 1
  const out: Sheet[] = []
  for (const b of p.buildings) {
    if (b.grounds) continue
    for (const l of [...b.levels].sort((x, y) => x.elevation - y.elevation)) if (levelPoints(l, b).length && (!l.attic || l.rooms.length)) out.push({ b, l, title: [several ? b.name : '', l.name].filter(Boolean).join(' — ') })
  }
  const g = groundsOf(p)
  if (g && (p.points.some((x) => x.buildingId === g.id) || p.boards.some((x) => x.buildingId === g.id) || p.roads?.length || p.ground?.length)) out.push({ b: g, l: g.levels[0], title: g.name })
  return out
}
