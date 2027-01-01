// What is lit up on the drawing just now: what is pointed out in the scene of a job that is up, or the one thing that has been
// asked to be shown by itself. The plan, a wall, and 3D all go by this, so that it is the same in each of them.

import { lightsOf, litOf, type Lights } from '../model/scenes'
import { useProject, useUi, type UI } from '../model/store'
import type { ExplainStep, Lit, NodeRef, Project } from '../model/types'

/** The scene that is up. */
export const sceneNow = (p: Pick<Project, 'explains'>, ui: Pick<UI, 'through'>): ExplainStep | undefined => ui.through && p.explains?.find((e) => e.id === ui.through!.id)?.steps[ui.through.i]

/** What an end of a cable is, as a thing to be pointed out. */
export const litNode = (n: NodeRef): Lit => ({ id: 'from', t: 'thing', on: { t: n.t === 'b' ? 'board' : 'point', id: n.id } })

let last: { of: unknown[]; lights: Lights | undefined } | undefined

/** Worked out again only when something has changed that it hangs on: not for a word that is typed in the scene. */
export function lightsNow(p: Project, ui: Pick<UI, 'through' | 'only' | 'legFrom'>): Lights | undefined {
  const s = sceneNow(p, ui)
  const lit = s ? litOf(s) : ui.only?.lit
  const alone = s ? !!s.alone : !!ui.only
  const of = [lit, alone, ui.legFrom, p.points, p.boards, p.assets, p.cables, p.circuits, p.buildings, p.roads, p.ground]
  if (last?.of.every((x, i) => Object.is(x, of[i]))) return last.lights
  const all = ui.legFrom ? [...(lit ?? []), litNode(ui.legFrom)] : (lit ?? [])
  last = { of, lights: all.length ? lightsOf(p, all, alone) : undefined }
  return last.lights
}

export const useLights = (): Lights | undefined => lightsNow(useProject(), useUi())
