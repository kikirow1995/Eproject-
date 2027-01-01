// Where on a build things are, and what of the screen still stands once the build has changed under it. The store goes by these,
// and only with a build open: so they come with the rest of what that takes (withjob.ts).

import { stairCount, stairLayout, stairRise } from '../geom/geom'
import { roofForm } from '../geom/roof'
import { findRoofWindow } from './attic'
import { noteAt, subjectOf } from './notes'
import { findOpening, findWall } from './ops'
import { groundsOf } from './site'
import type { Target, UI } from './store'
import type { About, ID, NodeRef, Project, Selection, Vec2 } from './types'
import { wishesOf } from './wishes'

/** Whether what is selected is still there. */
export function there(p: Project, sel: NonNullable<Selection>): boolean {
  const has = (list?: { id: ID }[]) => !!list?.some((x) => x.id === sel.id)
  switch (sel.t) {
    case 'point':
      return has(p.points)
    case 'board':
      return has(p.boards)
    case 'cable':
      return has(p.cables)
    case 'asset':
      return has(p.assets)
    case 'obs':
      return has(p.observations)
    case 'note':
      return has(p.notebook)
    case 'wish':
      return wishesOf(p).some((x) => x.id === sel.id)
    case 'building':
      return has(p.buildings)
    case 'roof':
      // a conservatory has a roof of its own whether or not one has been chosen for the house
      return p.buildings.some((b) => b.id === sel.id && (b.roof || roofForm(b)?.parts[sel.part]))
    case 'road':
      return has(p.roads)
    case 'ground':
      return has(p.ground)
    case 'tail':
      return has(p.tails)
    default:
      return p.buildings.some((b) => b.levels.some((l) => has(sel.t === 'room' ? l.rooms : sel.t === 'wall' ? l.walls : sel.t === 'stair' ? l.stairs : sel.t === 'opening' ? l.openings : l.roofWindows)))
  }
}

/** Where each of the things that can be shown by itself is kept. */
const ON_LIST: Partial<Record<About['t'], 'points' | 'boards' | 'assets' | 'cables' | 'circuits'>> = { point: 'points', board: 'boards', asset: 'assets', cable: 'cables', circuit: 'circuits' }

/**
 * The screen after the build has changed under it: nothing is left pointing at
 * something that has gone — a circuit shown on its own that has been deleted
 * would leave the plan bare, and a half-drawn cable needs the item it starts at.
 */
export function stillStands(ui: UI, p: Project): UI {
  const circuit = (id?: ID) => !id || p.circuits.some((c) => c.id === id)
  const node = (n?: NodeRef) => !n || (n.t === 'b' ? p.boards : p.points).some((x) => x.id === n.id)
  const out: Partial<UI> = {}
  if (!circuit(ui.solo)) out.solo = undefined
  // with nothing selected, Delete has nothing to delete, and nothing to offer to take back
  if (ui.selection && !there(p, ui.selection)) out.selection = null
  if (!circuit(ui.activeCircuitId)) out.activeCircuitId = undefined
  if (!circuit(ui.circuitDetail)) out.circuitDetail = undefined
  if (!node(ui.chainFrom)) out.chainFrom = undefined
  if (ui.cableDraft && (!node(ui.cableDraft.from) || (ui.cableDraft.tailId && !p.tails?.some((t) => t.id === ui.cableDraft!.tailId)))) out.cableDraft = undefined
  if (ui.pickGroup && !p.switching.some((g) => g.id === ui.pickGroup)) out.pickGroup = undefined
  if (ui.opAt && !(ui.opAt.t === 'board' ? p.boards : p.points).some((x) => x.id === ui.opAt!.id)) out.opAt = undefined
  if (ui.askOutside && !p.cables.some((k) => k.id === ui.askOutside)) out.askOutside = undefined
  if (ui.certId && !p.certificates.some((c) => c.id === ui.certId)) out.certId = undefined
  if (ui.highlightCables.length && !ui.highlightCables.every((id) => p.cables.some((k) => k.id === id))) out.highlightCables = ui.highlightCables.filter((id) => p.cables.some((k) => k.id === id))
  if (!node(ui.legFrom)) out.legFrom = undefined
  // a job that is gone, or has fewer scenes than it had
  const job = ui.through && p.explains?.find((x) => x.id === ui.through!.id)
  if (ui.through && !job?.steps.length) Object.assign(out, { through: undefined, legFrom: undefined, ...(ui.tool === 'explain' ? { tool: 'select' } : {}) })
  else if (ui.through && ui.through.i >= job!.steps.length) out.through = { ...ui.through, i: job!.steps.length - 1 }
  if (ui.only && !ui.only.lit.some((x) => (x.t === 'leg' ? node(x.a) && node(x.b) : x.t === 'place' || p[ON_LIST[x.on.t] ?? 'points'].some((y) => y.id === x.on.id)))) out.only = undefined
  const b = p.buildings.find((x) => x.id === ui.buildingId)
  if (!b?.levels.some((l) => l.id === ui.levelId)) {
    const home = b ?? p.buildings[0]
    if (home) {
      out.buildingId = home.id
      out.levelId = home.levels[0]?.id ?? ''
    }
  }
  return Object.keys(out).length ? { ...ui, ...out } : ui
}

/** The storey that something is on, and the place on it: to go there, and have it looked at. What is nowhere in particular leaves things where they are. */
export function whereFor(p: Project, target: Target, from: { buildingId: ID; levelId: ID }): { buildingId: ID; levelId: ID; pos?: Vec2 } {
  let { buildingId, levelId } = from
  let pos: Vec2 | undefined
  const place = (it?: { buildingId?: ID; levelId?: ID; x?: number; y?: number }) => {
    if (it?.buildingId && it.levelId) {
      buildingId = it.buildingId
      levelId = it.levelId
      if (it.x !== undefined && it.y !== undefined) pos = { x: it.x, y: it.y }
    }
  }
  // a note with no mark of its own is where the thing is that it is about
  const about = target.t === 'note' ? p.notebook?.find((x) => x.id === target.id) : undefined
  const spot = (about && !noteAt(p, about) && subjectOf(p, about.on)?.target) || target
  if (spot.t === 'point') place(p.points.find((x) => x.id === spot.id))
  else if (spot.t === 'board') place(p.boards.find((x) => x.id === spot.id))
  else if (spot.t === 'asset') place(p.assets.find((x) => x.id === spot.id))
  else if (spot.t === 'obs') place(p.observations.find((x) => x.id === spot.id))
  else if (spot.t === 'wish') place(p.wishes?.find((x) => x.id === spot.id))
  else if (spot.t === 'note') {
    const n = p.notebook?.find((x) => x.id === spot.id)
    place(n && noteAt(p, n))
  } else if (spot.t === 'wall') {
    const f = findWall(p, spot.id)
    place(f && { buildingId: f.b.id, levelId: f.l.id, x: (f.w.a.x + f.w.b.x) / 2, y: (f.w.a.y + f.w.b.y) / 2 })
  } else if (spot.t === 'opening') {
    const f = findOpening(p, spot.id)
    place(f && { buildingId: f.b.id, levelId: f.l.id, x: f.o.x, y: f.o.y })
  } else if (spot.t === 'roofwin') {
    const f = findRoofWindow(p, spot.id)
    place(f && { buildingId: f.b.id, levelId: f.l.id, x: f.w.x, y: f.w.y })
  } else if (spot.t === 'roof') {
    const b = p.buildings.find((x) => x.id === spot.id)
    const part = b && roofForm(b)?.parts[spot.part ?? 0]
    place(part && { buildingId: b.id, levelId: part.levelId, x: part.at.x, y: part.at.y })
  } else if (spot.t === 'building') {
    const b = p.buildings.find((x) => x.id === spot.id)
    if (b) {
      buildingId = b.id
      levelId = b.levels[0]?.id ?? levelId
    }
  } else if (spot.t === 'room') {
    for (const b of p.buildings)
      for (const l of b.levels) {
        const r = l.rooms.find((x) => x.id === spot.id)
        if (r) {
          buildingId = b.id
          levelId = l.id
          const cx = r.poly.reduce((a, q) => a + q.x, 0) / r.poly.length
          const cy = r.poly.reduce((a, q) => a + q.y, 0) / r.poly.length
          pos = { x: cx, y: cy }
        }
      }
  } else if (spot.t === 'stair') {
    for (const b of p.buildings)
      for (const l of b.levels) {
        const st = (l.stairs ?? []).find((x) => x.id === spot.id)
        if (st) {
          buildingId = b.id
          levelId = l.id
          const bb = stairLayout(st, stairCount(st, stairRise(b, l, st))).outline
          pos = { x: bb.reduce((m, q) => m + q.x, 0) / bb.length, y: bb.reduce((m, q) => m + q.y, 0) / bb.length }
        }
      }
  } else if (spot.t === 'cable') {
    const c = p.cables.find((x) => x.id === spot.id)
    const n = c?.a.t === 'p' ? p.points.find((x) => x.id === c.a.id) : p.boards.find((x) => x.id === c?.a.id)
    place(n)
  } else if (spot.t === 'level') {
    for (const b of p.buildings)
      if (b.levels.some((l) => l.id === spot.id)) {
        buildingId = b.id
        levelId = spot.id
      }
  } else if (spot.t === 'ground' || spot.t === 'road') {
    // out of doors everything is on the grounds, in site coordinates
    const g = groundsOf(p)
    const pts = (spot.t === 'ground' ? (p.ground ?? []).find((x) => x.id === spot.id)?.pts : (p.roads ?? []).find((x) => x.id === spot.id)?.pts) ?? []
    if (g && pts.length) {
      buildingId = g.id
      levelId = g.levels[0].id
      pos = { x: pts.reduce((a, q) => a + q.x, 0) / pts.length - g.origin.x, y: pts.reduce((a, q) => a + q.y, 0) / pts.length - g.origin.y }
    }
  } else if (spot.t === 'circuit') {
    // a circuit is everywhere it runs: go to its first point where one is on show already, else to wherever it starts
    const mine = p.points.filter((x) => x.circuitId === spot.id)
    const c = p.circuits.find((x) => x.id === spot.id)
    place(mine.find((x) => x.levelId === levelId) ?? mine[0] ?? p.boards.find((x) => x.id === c?.boardId))
  }
  // it is somewhere in particular on the thing: where a cable goes under the building next door
  place(target.at)
  return { buildingId, levelId, ...(pos ? { pos } : {}) }
}
