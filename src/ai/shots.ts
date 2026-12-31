// What something in the library looks like: for the AI, which has only said what it is made of and has yet to see it, and for the line in the
// chat that says that it is there. A model is seen from in front and from behind, a finish from close to and from further off, and a piece of
// building where it would be: in a wall, or against a house.

import { v } from '../geom/geom'
import { addConservatory, setWallMake } from '../model/conservatory'
import { loadShelf, type LibThing, type ModelSpec, type PartSpec } from '../model/library'
import { bake, picture, type Look3, type V3 } from '../model/look3'
import { addLevel, addOpening, addRoom, addWall, newProject } from '../model/ops'
import { addPiece } from '../model/pieces'
import { ofStyle } from '../model/setin'
import { surfaceFrom, type Surface } from '../model/surfaces'
import type { Project, Vec3 } from '../model/types'
import type { Picture } from '../platform/pictures'
import { sampleWidth, surfacePart } from '../three/drawSurface'
import type { Photo } from '../three/photos'

/** Two pictures side by side, each this many dots across and as many high: enough to see a handle by, and about a quarter of a cent to be looked at. */
const SIDE = 480
/** What a model is seen against: white things show up on it, and so do black ones. */
const PAPER: V3 = [206, 213, 219]

interface Dots {
  px: Uint8ClampedArray<ArrayBuffer>
  w: number
  h: number
}
/** Side by side on one sheet. */
function beside(each: Uint8ClampedArray[], side: number): Dots {
  const w = side * each.length
  const px = new Uint8ClampedArray(w * side * 4).fill(255)
  each.forEach((got, k) => {
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        // a line between them, for one of a finish would run on into the next
        if (k && x < 3) continue
        const [i, j] = [(y * side + x) * 4, (y * w + x + k * side) * 4]
        for (let c = 0; c < 3; c++) px[j + c] = got[i + 3] ? got[i + c] : PAPER[c]
      }
  })
  return { px, w, h: side }
}

/** A model from its front and a little to one side, and from behind it, with a rod beside it that is as high as it is and changes colour every half metre. */
export function pair(s: ModelSpec, side = SIDE): Dots & { rod: boolean } {
  const rod = s.ht > 0.3 && s.ht < 8
  const thin = Math.max(0.006, Math.min(0.03, s.ht * 0.015))
  const x = s.w / 2 + Math.max(0.03, Math.min(0.2, s.w * 0.2))
  const lengths = rod ? Array.from({ length: Math.ceil(s.ht / 0.5 - 0.01) }, (_, i) => [i * 0.5, Math.min(s.ht, (i + 1) * 0.5)]) : []
  const rule: Look3 = { parts: lengths.map(([low, high], i) => ({ s: 'box', size: [thin, high - low, thin], at: [x, (low + high) / 2, 0], tone: i % 2 ? '#ffffff' : '#d0342c' })) }
  const forms = [...bake(s), ...bake(rule)]
  const views: V3[] = [[0.55, 0.42, 1], [-0.8, 0.62, -1]]
  return { ...beside(views.map((from) => picture(forms, side, side, from)), side), rod }
}

/** A finish as it is close to, and from where a wall or a floor of it is seen all at once. */
export function swatches(s: Surface, side = SIDE): Dots & { near: number; far: number } {
  const near = Math.round(sampleWidth(s.look) * 100) / 100
  const far = Math.max(2.4, Math.round(near * 4 * 10) / 10)
  return { ...beside([near, far].map((across) => surfacePart(s, across, side, side).data()), side), near, far }
}

const corners = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Vec3[] => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => ({ x, y, z }))))

/** What an outside door goes under. */
const OUTSIDE = /front|back|patio|garage|shop|entrance|outside|external/i
/** A door that goes between two rooms: what it is filed under says so, or nobody has said a colour for it, as nobody has for a plain white one inside. In an outside wall it would be painted as a front door is, and be another door. */
export const indoors = ({ group, spec }: Pick<LibThing, 'group' | 'spec'>): boolean => spec.t === 'part' && spec.of === 'door' && (group === 'Inside doors' || (!spec.colour && !OUTSIDE.test(group)))

/** A piece of building where it would be, and where to look at it from. Nothing, where it cannot be put up at all. `inside`: it is a door that goes between two rooms. */
export function setUp(spec: PartSpec, inside = false): { p: Project; photos: Photo[]; words: string } | undefined {
  const p = newProject('')
  const [b] = p.buildings
  const [l] = b.levels
  const at = { buildingId: b.id, levelId: l.id }
  if (spec.of === 'door' || spec.of === 'window') {
    const { t: _t, of: _of, style, ...made } = spec
    l.height = Math.max(2.4, Math.min(12, Math.round((made.sill + made.height + 0.3) * 100) / 100))
    const half = Math.max(1.6, made.width / 2 + 0.7)
    // deep enough for whoever looks at it from inside to stand in the room
    const deep = Math.max(made.width, made.height) * 1.3 + 2.5
    addRoom(p, b.id, l.id, [v(-half, -deep), v(half, -deep), v(half, 0), v(-half, 0)], 'other')
    if (inside) addRoom(p, b.id, l.id, [v(-half, 0), v(half, 0), v(half, deep), v(-half, deep)], 'other')
    // a door that has not been touched stands open, and what it is made like is only to be seen while it is shut
    addOpening(p, b.id, l.id, { ...ofStyle(l, { x: 0, y: 0, angle: 0 }, style, made), ...(spec.of === 'door' ? { open: 0 } : {}) })
    b.roof = { kind: 'flat', pitch: 0, overhang: 0.1 }
    const w = Math.max(made.width / 2 + 0.25, 0.7)
    const [low, high] = [Math.max(0, made.sill - 0.4), made.sill + made.height + 0.1]
    return { p, photos: [{ ...at, round: corners(-w, w, low, high, 0, 0.1), from: { x: -0.35, y: 0.12, z: 1 }, ...(inside ? {} : { whole: true }) }, { ...at, round: corners(-w, w, low, high, -0.3, 0), from: { x: 0.12, y: 0.12, z: -1 } }], words: `${inside ? 'It is between two rooms, seen from either side.' : 'On the left it is seen from outside, on the right from inside.'}${spec.of === 'door' ? ' It is drawn shut.' : ''}` }
  }
  if (spec.of === 'wall') {
    const { t: _t, of: _of, ...make } = spec
    if (make.tall) l.height = Math.max(2.4, make.tall)
    // on a floor with nothing else round it, for it would only be hidden by that
    const floor = addRoom(p, b.id, l.id, [v(-2.6, -1.3), v(2.6, -1.3), v(2.6, 1.3), v(-2.6, 1.3)], 'other')
    if (floor) floor.open = true
    const w = addWall(p, b.id, l.id, v(-2.2, 0), v(2.2, 0))
    const wall = l.walls?.find((q) => q.id === w?.id)
    if (!wall) return undefined
    setWallMake(l, wall, { ...make, glass: true })
    const round = corners(-2.25, 2.25, 0, make.tall ?? l.height, -0.2, 0.2)
    return { p, photos: [{ ...at, round, from: { x: -0.35, y: 0.25, z: 1 } }, { ...at, round, from: { x: 0.6, y: 0.5, z: -1 } }], words: 'There are 4.4 m of it, seen from either side.' }
  }
  const piece = 'rooms' in spec ? spec : undefined
  if (piece?.against === 'open') {
    const up = addPiece(p, { site: v(0, 0) }, piece, 'x')
    const own = typeof up !== 'string' && p.buildings.find((q) => q.id === up.id)
    if (!own) return undefined
    const pts = own.levels[0].rooms.flatMap((r) => r.poly)
    const [xs, ys] = [pts.map((q) => q.x + own.origin.x), pts.map((q) => q.y + own.origin.y)]
    const round = corners(Math.min(...xs), Math.max(...xs), 0, own.levels[0].height + 0.8, Math.min(...ys), Math.max(...ys))
    const here = { buildingId: own.id, levelId: own.levels[0].id, round, whole: true }
    return { p, photos: [{ ...here, from: { x: -0.7, y: 0.45, z: 1 } }, { ...here, from: { x: 0.7, y: 0.6, z: -1 } }], words: 'On the left it is seen from its front, on the right from behind.' }
  }
  const glass = spec.of === 'conservatory' ? spec : undefined
  if (!glass && !piece) return undefined
  const pts = piece?.rooms.flatMap((r) => r.poly) ?? []
  const [wide, deep] = glass ? [glass.width, glass.depth] : [2 * Math.max(...pts.map((q) => Math.abs(q.x))), Math.max(...pts.map((q) => q.y))]
  // a plain house with an upstairs, wide enough for some of it to be seen on either side
  addLevel(p, b.id)
  const half = wide / 2 + 1.4
  for (const q of b.levels) addRoom(p, b.id, q.id, [v(-half, -4), v(half, -4), v(half, 0), v(-half, 0)], 'other')
  const up = glass ? addConservatory(p, { ...at, at: v(0, 0.3) }, glass) : addPiece(p, { ...at, at: v(0, 0.3), site: v(b.origin.x, b.origin.y + 0.3) }, piece!, 'x')
  if (typeof up === 'string') return undefined
  const [x, z] = [b.origin.x, b.origin.y]
  const round = corners(x - wide / 2 - 0.3, x + wide / 2 + 0.3, 0, 3.4, z - 0.3, z + deep)
  return { p, photos: [{ ...at, round, from: { x: -0.75, y: 0.5, z: 1 }, whole: true }, { ...at, round, from: { x: 0.95, y: 0.85, z: 0.8 }, whole: true }], words: 'It is against the back of a plain house of two storeys, seen from either side.' }
}

// ───────────────────────── Drawn ─────────────────────────

export interface Shot {
  pic: Picture
  /** What can be seen in it. */
  words: string
}
/** One sheet as it is sent. Nothing, where there is nothing to draw on. */
function sheet(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Picture | undefined {
  const c = document.createElement('canvas')
  ;[c.width, c.height] = [w, h]
  const g = c.getContext('2d')
  if (!g) return undefined
  draw(g)
  return { data: c.toDataURL('image/jpeg', 0.85), w, h }
}
const ofDots = ({ px, w, h }: Dots) => sheet(w, h, (g) => g.putImageData(new ImageData(px, w, h), 0, 0))

async function draw({ spec, ...t }: LibThing): Promise<Shot | undefined> {
  if (spec.t === 'model') {
    const got = pair(spec)
    const pic = ofDots(got)
    return pic && { pic, words: `On the left it is seen from its front and a little to one side, on the right from behind.${got.rod ? ' The rod beside it changes colour every half metre.' : ''}` }
  }
  if (spec.t === 'texture') {
    const s = surfaceFrom({ spec, ...t })!
    // one of a photo is a photo, and that is on the device and nowhere else
    if (s.look.kind === 'picture') return undefined
    const got = swatches(s)
    const pic = ofDots(got)
    return pic && { pic, words: `On the left there are ${got.near} m of it from side to side, on the right ${got.far} m.` }
  }
  // what it is faced with may be off the shelf
  await loadShelf()
  const made = setUp(spec, indoors({ spec, ...t }))
  if (!made) return undefined
  const { photosOf } = await import('../three/photos')
  const got = await photosOf(made.p, made.photos, SIDE, SIDE)
  if (!got) return undefined
  const each = await Promise.all(got.map((q) => createImageBitmap(q)))
  const pic = sheet(SIDE * each.length, SIDE, (g) => each.forEach((im, i) => g.drawImage(im, i * SIDE, 0, SIDE, SIDE)))
  for (const im of each) im.close()
  return pic && { pic, words: made.words }
}

/** Those that have been drawn, the latest last: the one that the AI has just been shown is asked for again by the chat a moment later. */
const drawn = new Map<string, Promise<Shot | undefined>>()
const KEEP = 24

/** What one looks like, drawn once. Nothing, where it cannot be drawn here: it is tried again the next time, since that may have been for want of a signal. */
export function shotOf(t: LibThing): Promise<Shot | undefined> {
  const key = `${t.id} ${t.v} ${t.updated ?? ''}`
  const had = drawn.get(key)
  drawn.delete(key)
  const got: Promise<Shot | undefined> =
    had ??
    draw(t)
      .catch((e) => void console.warn('It could not be drawn:', e))
      .then((shot) => {
        if (!shot && drawn.get(key) === got) drawn.delete(key)
        return shot
      })
  drawn.set(key, got)
  if (drawn.size > KEEP) drawn.delete(drawn.keys().next().value!)
  return got
}
