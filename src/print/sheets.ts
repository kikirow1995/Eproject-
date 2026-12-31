// Which drawings there are to print. Kept apart from the drawing of them, which is only fetched when one is made.

import { goingUp, levelPoints } from '../geom/geom'
import { untouched } from '../model/attic'
import { today } from '../model/ops'
import { groundsOf, isLinked } from '../model/site'
import type { Building, DrawingInfo, ID, Level, Project } from '../model/types'

export interface PlanOpts {
  paper: 'a4' | 'a3'
  cables: boolean
  /** The size of each room under its name. */
  sizes: boolean
  /** The number of its circuit beside each item. */
  numbers: boolean
  /** The furniture and the appliances, in thin grey lines under everything else, and the equipment with its names. */
  furniture?: boolean
  /** The storeys to draw. Undefined: every one with something on it. */
  levels?: ID[]
  /** Who drew it, where the job does not say. */
  by?: string
}
export const defaultPlanOpts = (): PlanOpts => ({ paper: 'a3', cables: true, sizes: true, numbers: true, furniture: true })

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

/**
 * Every storey with something to show, bottom to top, and the grounds of a site last. An attic that came with the roof
 * and has had nothing put in it since is only there to be asked for (`all`).
 */
export function sheets(p: Project, all = false): Sheet[] {
  const several = p.buildings.filter((b) => !b.grounds).length > 1
  const on = (id: ID) => p.points.some((x) => x.levelId === id) || p.boards.some((x) => x.levelId === id)
  const out: Sheet[] = []
  for (const b of p.buildings) {
    if (b.grounds) continue
    for (const l of [...b.levels].sort(goingUp))
      if (l.attic ? l.rooms.length && (all || !untouched(p, l)) : levelPoints(l, b).length || on(l.id)) out.push({ b, l, title: [several ? b.name : '', l.name].filter(Boolean).join(' — ') })
  }
  const g = groundsOf(p)
  if (g && (p.points.some((x) => x.buildingId === g.id) || p.boards.some((x) => x.buildingId === g.id) || p.roads?.length || p.ground?.length || p.assets.some((x) => x.buildingId === g.id && !isLinked(x)))) out.push({ b: g, l: g.levels[0], title: g.name })
  return out
}

/** What is written in the corner of the drawings of a job: what was typed in for it, or what most of them start with. */
export function drawnAs(p: Pick<Project, 'drawings' | 'ref'>, by = ''): Required<DrawingInfo> {
  const d = p.drawings
  return { no: d?.no?.trim() || [p.ref.trim(), 'E1'].filter(Boolean).join('-'), rev: d?.rev?.trim() || 'A', date: d?.date || today(), by: d?.by?.trim() || by }
}

/** The revision after this one: B after A, 2 after 1, P3 after P2. */
export function nextRev(rev: string): string {
  const [, start, end] = /^(.*?)(\d+|[a-z]?)$/i.exec(rev.trim())!
  if (/\d/.test(end)) return start + (Number(end) + 1)
  if (!end) return `${start}A`
  return /z/i.test(end) ? `${start}${end === 'z' ? 'aa' : 'AA'}` : start + String.fromCharCode(end.charCodeAt(0) + 1)
}
