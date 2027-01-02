// What a place is finished in now, as a picture and in words. Where nobody has chosen anything the 3D makes what is there in its own way, as
// it always has: for those, what is here is the nearest that a finish can say to each of them.

import { clearRoof } from '../geom/oneroof'
import { roofForm } from '../geom/roof'
import { WALL_FINISH } from '../model/catalog'
import { OWN_TONE } from '../model/fabric'
import { colour } from '../model/fields'
import { byItself, finishAt, placesOf, seenAt, usedFor, type FinishOn } from '../model/finishing'
import { findRoom } from '../model/ops'
import { surfaceOf, type Look, type Surface } from '../model/surfaces'
import type { GroundKind, ID, Project, Road, WallFinish } from '../model/types'
import { floorOf, type FloorFinish } from '../model/underfoot'
import { PLAIN } from './swatch'

const face = (id: string, base: string, look: Look = { kind: 'plain' }): Surface => ({ id, name: '', t: 'texture', use: [], base, look })
const grains = (many: number, min: number, max: number, ...colours: string[]): Look => ({ kind: 'grains', colours, many, min, max })
const slabs = (w: number, h: number, joint: number, joints: string, ...tones: string[]): Look => ({ kind: 'units', w, h, joint, joints, tones, bond: w === h ? 'stack' : 'stretcher', vary: 0.3 })
const planks = (w: number, up: boolean, gaps: string, ...tones: string[]): Look => ({ kind: 'boards', w, gap: 0.004, gaps, tones, grain: 0.5, ...(up ? { up: true } : { long: 1.8 }) })

const WHITE = face('usual-white', '#f1efe9')
const SLATES = face('usual-slates', '#5a616c', slabs(0.3, 0.22, 0.006, '#3b4048', '#5a616c', '#636a75', '#525964'))
const FELT = face('usual-felt', '#6d7177', grains(9000, 0.003, 0.008, '#7a7e84', '#5f6369'))

const FLOORS: Record<FloorFinish['pattern'], (tone: string) => Surface> = {
  boards: (id) => face(id, '#b98f60', planks(0.15, false, '#7d5d3b', '#b98f60', '#c39a6b', '#ae8455')),
  tiles: (tone) => face(`usual-tiles${tone}`, tone, slabs(0.4, 0.4, 0.008, '#a7a298', tone)),
  carpet: (tone) => face(`usual-carpet${tone}`, tone, grains(16000, 0.004, 0.009, '#ffffff', '#8c867c')),
  concrete: (tone) => face(`usual-concrete${tone}`, tone, { kind: 'clouds', to: '#ffffff', deep: 0.3, size: 0.8 }),
  lawn: () => GROUND.lawn!,
  patio: () => GROUND.patio!,
  decking: () => GROUND.decking!,
  paving: () => GROUND.paving!,
  gravel: () => GROUND.gravel!,
}
const GROUND: Partial<Record<GroundKind, Surface>> = {
  lawn: face('usual-lawn', '#6aa152', grains(14000, 0.006, 0.014, '#5c9147', '#7cb263', '#629a4c')),
  patio: face('usual-patio', '#c9c3b6', slabs(0.6, 0.6, 0.012, '#8d877a', '#c9c3b6', '#d1cbbf', '#bfb9ab')),
  decking: face('usual-decking', '#b08a5c', planks(0.14, false, '#3d2a16', '#b08a5c', '#ba9567', '#a47e51')),
  paving: face('usual-paving', '#b8846a', slabs(0.2, 0.1, 0.006, '#6a4a3d', '#b8846a', '#c4937a', '#a97559')),
  gravel: face('usual-gravel', '#cfc6ad', grains(12000, 0.01, 0.024, '#a69c82', '#b9af95', '#e2dac4', '#8f866e')),
  bed: face('usual-bed', '#6b4a2e', grains(9000, 0.01, 0.024, '#543820', '#83603f')),
  steps: face('usual-steps', '#a9a69c'),
  fence: face('usual-fence', '#8b6a45', planks(0.12, true, '#5f4628', '#8b6a45', '#947350', '#80603d')),
  gwall: face('usual-gwall', '#a5614b', slabs(0.225, 0.075, 0.01, '#b9b2a6', '#a5614b', '#b06a53', '#985743')),
}
const ROADS: Record<Road['kind'], Surface> = {
  road: face('usual-road', '#3d434c', grains(9000, 0.004, 0.01, '#4b525c', '#32373f')),
  path: face('usual-path', '#a9adb3', grains(9000, 0.004, 0.01, '#b8bcc1', '#999da3')),
  parking: face('usual-parking', '#4a5059', grains(9000, 0.004, 0.01, '#586069', '#3e444c')),
}

const made = new Map<string, Surface>()
/** The same one for the same thing, so that its picture is only drawn the once. */
const floor = (f: FloorFinish): Surface => {
  const key = `${f.pattern}#${f.tone.toString(16).padStart(6, '0')}`
  const s = made.get(key) ?? FLOORS[f.pattern](`#${f.tone.toString(16).padStart(6, '0')}`)
  made.set(key, s)
  return s
}

/** What a place has by itself: a wall what the rest of them have, a lower roof what is on the main one, and anything else what it always had. */
export function faceByItself(p: Project, on: FinishOn): Surface | undefined {
  switch (on.t) {
    case 'room': {
      const at = findRoom(p, on.id)
      if (on.part === 'floor') return at && floor(floorOf(at.r))
      return on.part === 'walls' && at?.r.make ? faceNow(p, { t: 'building', id: at.b.id }) : WHITE
    }
    case 'roof': {
      const b = p.buildings.find((x) => x.id === on.id)
      const part = b && roofForm(b)?.parts[on.part]
      const flat = part?.roof.kind === 'flat'
      const main = b?.roof && !part?.main && !clearRoof(b.roof) && (b.roof.kind === 'flat') === flat ? b.roof.cover : undefined
      return main ? faceOf(main, p) : flat ? FELT : b?.finish === 'metal' ? PLAIN.metal : SLATES
    }
    case 'ground':
      return GROUND[p.ground?.find((g) => g.id === on.id)?.kind ?? 'lawn']
    case 'road':
      return ROADS[p.roads?.find((r) => r.id === on.id)?.kind ?? 'road']
    case 'asset': {
      const a = p.assets.find((x) => x.id === on.id)
      const tone = a && (colour(a.tints?.[0]) ?? OWN_TONE[a.lib ?? ''])
      if (tone) return face(`usual-own${tone}`, tone)
      return usedFor(p, on) === 'inside' || !a ? WHITE : faceNow(p, { t: 'building', id: a.buildingId })
    }
    default: {
      const [whole] = placesOf(p, on, 'all')
      return whole && faceOf(finishAt(p, whole), p)
    }
  }
}

export const isOld = (id: ID | WallFinish | undefined): id is WallFinish => !!id && id in WALL_FINISH
/** What goes by an id, as it is drawn: one out of the library, or one of the five plain facings. */
export const faceOf = (id: ID | WallFinish | undefined, p?: Pick<Project, 'lib'>): Surface | undefined => (isOld(id) ? PLAIN[id] : surfaceOf(id, p))
/** And what a place looks like now. */
export const faceNow = (p: Project, on: FinishOn): Surface | undefined => {
  const seen = seenAt(p, on)
  return seen ? faceOf(seen, p) : faceByItself(p, on)
}
/** What one of them is called. */
export const nameOf = (id: ID | WallFinish, p: Pick<Project, 'lib'>): string => (isOld(id) ? WALL_FINISH[id].label : (surfaceOf(id, p)?.name ?? 'One that is not on this device'))
/** What it has, in words: what was chosen for it, or else what it goes by. */
export function wornNow(p: Project, on: FinishOn): string {
  const own = finishAt(p, on)
  if (own) return nameOf(own, p)
  const seen = faceOf(seenAt(p, on), p)?.name
  return seen ? `${byItself(p, on)}: ${seen.toLowerCase()}` : byItself(p, on)
}
/** Whether what it has is one that has to be fetched before it can be drawn. */
export const isFetched = (p: Project, on: FinishOn): boolean => {
  const seen = seenAt(p, on)
  return !!seen && !isOld(seen)
}
