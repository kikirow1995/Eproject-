// What things are faced with: brick, boards, tiles, carpet and the rest. Each pattern is drawn by the app itself, once,
// and kept: one thrown away with the wall it was on would simply have to be sent to the graphics card again.

import * as THREE from 'three'
import type { Room, RoomType, WallFinish } from '../model/types'

export function canvas(size: number, base: string): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, size, size)
  return [c, g]
}

/** A pattern that repeats every `tile` metres, on shapes whose patterns are measured in metres. */
export function tiled(c: HTMLCanvasElement, tile: number, sharp = 4): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.repeat.set(1 / tile, 1 / tile)
  t.anisotropy = sharp
  return t
}

export const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

/** Speckle that wraps cleanly at the edges of the tile. */
export function speckle(g: CanvasRenderingContext2D, size: number, n: number, seed: number, colours: string[], min = 1, max = 4) {
  const rnd = rng(seed)
  for (let i = 0; i < n; i++) {
    const x = rnd() * size
    const y = rnd() * size
    const r = min + rnd() * (max - min)
    g.fillStyle = colours[Math.floor(rnd() * colours.length)]
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) if (x + ox < size && x + ox + r > 0 && y + oy < size && y + oy + r > 0) g.fillRect(x + ox, y + oy, r, r)
  }
}

/** Something drawn at every side of the tile that it laps over, so that there is no seam when it repeats. */
function wrapped(size: number, x: number, y: number, w: number, h: number, draw: (x: number, y: number) => void) {
  for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) if (x + ox < size && x + ox + w > 0 && y + oy < size && y + oy + h > 0) draw(x + ox, y + oy)
}

/** Every pattern there is, wherever it is drawn. */
const kept: Map<string, THREE.CanvasTexture>[] = []
/** A place to keep a set of patterns that have been drawn. */
export function patterns<K extends string>(): Map<K, THREE.CanvasTexture> {
  const m = new Map<K, THREE.CanvasTexture>()
  kept.push(m)
  return m
}
/** The view they were drawn for has gone. They are kept, and sent to the graphics card again when next they are wanted. */
export function letGo() {
  for (const m of kept) for (const t of m.values()) t.dispose()
}

export type Pattern = 'planks' | 'planks-turned' | 'grass' | 'boards' | 'tiles' | 'carpet' | 'concrete' | 'roof' | `wall-${WallFinish}`
const DRAWN = patterns<Pattern>()
export function pattern(kind: Pattern): THREE.CanvasTexture {
  let t = DRAWN.get(kind)
  if (!t) DRAWN.set(kind, (t = drawn(kind)))
  return t
}

/** Size of one tile of the rough grass, metres. */
export const TURF = 6

function drawn(kind: Pattern): THREE.CanvasTexture {
  switch (kind) {
    case 'planks':
    case 'planks-turned': {
      // floorboards as they are seen with the floor covering off: planks about 150 mm wide, drawn a metre at a time
      const size = 128
      const [c, g] = canvas(size, '#c4a57a')
      const n = 6
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'
        g.fillRect(0, (i * size) / n, size, size / n)
        g.fillStyle = 'rgba(60,40,20,.55)'
        g.fillRect(0, (i * size) / n, size, 1.5)
        // board ends, staggered
        g.fillRect((i * 53) % size, (i * size) / n, 1.5, size / n)
      }
      const t = tiled(c, 1)
      if (kind === 'planks-turned') t.rotation = Math.PI / 2
      return t
    }
    case 'grass': {
      // speckled, so that walking over it can be felt
      const [c, g] = canvas(256, '#7fa866')
      speckle(g, 256, 2600, 7, ['rgba(60,110,50,.11)', 'rgba(170,200,120,.11)', 'rgba(60,110,50,.06)', 'rgba(170,200,120,.06)'], 1, 6)
      return tiled(c, TURF, 8)
    }
    case 'boards': {
      // a laid wooden floor: long boards 200 mm wide, their ends well apart, hardly two of them the same
      const size = 1024
      const [c, g] = canvas(size, '#c9ab7e')
      const rnd = rng(23)
      const rows = 12
      const h = size / rows
      for (let j = 0; j < rows; j++) {
        const y = j * h
        const first = rnd() * size
        const cut = size * (0.42 + rnd() * 0.16)
        for (const [x, w] of [[first, cut], [first + cut, size - cut]] as const) {
          const k = rnd()
          const tone = k < 0.33 ? '118,78,38' : k < 0.66 ? '255,236,200' : '160,112,62'
          const deep = 0.03 + rnd() * 0.13
          const grain = Array.from({ length: 16 }, () => [rnd() * h, rnd() * w * 0.6, w * (0.25 + rnd() * 0.6), rnd()] as const)
          wrapped(size, x % size, y, w, h, (px, py) => {
            g.fillStyle = `rgba(${tone},${deep})`
            g.fillRect(px, py, w, h)
            for (const [gy, gx, gw, dark] of grain) {
              g.fillStyle = dark > 0.45 ? 'rgba(96,62,28,.07)' : 'rgba(255,240,212,.09)'
              g.fillRect(px + gx, py + gy, Math.min(gw, w - gx), 1 + dark * 2)
            }
            g.fillStyle = 'rgba(66,42,18,.42)'
            g.fillRect(px, py, 2, h)
          })
        }
        g.fillStyle = 'rgba(66,42,18,.36)'
        g.fillRect(0, y, size, 1.8)
      }
      return tiled(c, 2.4, 8)
    }
    case 'tiles': {
      // near enough white, to take the colour of the room it is laid in
      const size = 512
      const [c, g] = canvas(size, '#f4f2ee')
      const rnd = rng(37)
      const n = 2
      const each = size / n
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '120,112,100'},${0.03 + rnd() * 0.06})`
          g.fillRect(i * each, j * each, each, each)
          for (let k = 0; k < 14; k++) {
            const r = 14 + rnd() * 46
            const x = i * each + r + rnd() * (each - 2 * r)
            const y = j * each + r + rnd() * (each - 2 * r)
            const cloud = g.createRadialGradient(x, y, 0, x, y, r)
            cloud.addColorStop(0, `rgba(${rnd() > 0.5 ? '255,255,255' : '130,122,110'},.07)`)
            cloud.addColorStop(1, 'rgba(255,255,255,0)')
            g.fillStyle = cloud
            g.fillRect(x - r, y - r, 2 * r, 2 * r)
          }
        }
      g.fillStyle = '#b3aea5'
      for (let i = 0; i < n; i++) {
        g.fillRect(i * each - 2, 0, 4, size)
        g.fillRect(0, i * each - 2, size, 4)
      }
      g.fillRect(size - 2, 0, 2, size)
      g.fillRect(0, size - 2, size, 2)
      return tiled(c, 1.2, 8)
    }
    case 'carpet': {
      const [c, g] = canvas(256, '#ebe8e3')
      speckle(g, 256, 5200, 43, ['rgba(70,62,52,.1)', 'rgba(255,255,255,.28)', 'rgba(110,100,88,.1)'], 1, 2.6)
      return tiled(c, 0.7, 8)
    }
    case 'concrete': {
      const size = 512
      const [c, g] = canvas(size, '#e6e4df')
      const rnd = rng(53)
      for (let i = 0; i < 70; i++) {
        const r = 30 + rnd() * 90
        const x = rnd() * size
        const y = rnd() * size
        const dark = rnd() > 0.5
        wrapped(size, x - r, y - r, 2 * r, 2 * r, (px, py) => {
          const cloud = g.createRadialGradient(px + r, py + r, 0, px + r, py + r, r)
          cloud.addColorStop(0, dark ? 'rgba(90,88,82,.07)' : 'rgba(255,255,255,.12)')
          cloud.addColorStop(1, dark ? 'rgba(90,88,82,0)' : 'rgba(255,255,255,0)')
          g.fillStyle = cloud
          g.fillRect(px, py, 2 * r, 2 * r)
        })
      }
      speckle(g, size, 1500, 59, ['rgba(80,78,72,.12)', 'rgba(255,255,255,.2)'], 1, 2.5)
      return tiled(c, 3, 8)
    }
    case 'roof': {
      // tiles laid in courses, each lapping over the next and throwing a shadow on it
      const size = 512
      const [c, g] = canvas(size, '#5d646f')
      const rnd = rng(67)
      const rows = 4
      const across = 4
      const h = size / rows
      const w = size / across
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < across; i++) {
          const x = (i + (j % 2) / 2) * w
          const tone = `rgba(${rnd() > 0.5 ? '255,255,255' : '10,14,22'},${0.02 + rnd() * 0.07})`
          wrapped(size, x, j * h, w, h, (px, py) => {
            g.fillStyle = tone
            g.fillRect(px, py, w, h)
            g.fillStyle = 'rgba(18,22,30,.34)'
            g.fillRect(px, py, 2.5, h)
          })
        }
        const fall = g.createLinearGradient(0, j * h, 0, (j + 1) * h)
        fall.addColorStop(0, 'rgba(12,16,24,.34)')
        fall.addColorStop(0.16, 'rgba(12,16,24,.04)')
        fall.addColorStop(0.86, 'rgba(255,255,255,.05)')
        fall.addColorStop(1, 'rgba(255,255,255,.12)')
        g.fillStyle = fall
        g.fillRect(0, j * h, size, h)
        g.fillStyle = 'rgba(10,14,20,.5)'
        g.fillRect(0, j * h, size, 4)
      }
      return tiled(c, 1.28, 8)
    }
    case 'wall-brick': {
      // 8 bricks by 24 courses at 225 by 75 mm: a stretch long enough for no one brick to be noticed coming round again
      const size = 1024
      const [c, g] = canvas(size, '#c2b19d')
      const rnd = rng(41)
      const [bw, bh] = [size / 8, size / 24]
      const joint = 5
      const tones = ['#ab5c43', '#b5674c', '#a4553d', '#bb7055', '#b06249', '#99503b', '#b86a50']
      for (let j = 0; j < 24; j++)
        for (let i = 0; i < 8; i++) {
          const tone = tones[Math.floor(rnd() * tones.length)]
          const wash = rnd()
          const spots = Array.from({ length: 9 }, () => [rnd(), rnd(), rnd()] as const)
          wrapped(size, i * bw + (j % 2 ? bw / 2 : 0), j * bh, bw, bh, (x, y) => {
            const [w, h] = [bw - joint, bh - joint]
            g.fillStyle = tone
            g.fillRect(x, y, w, h)
            g.fillStyle = wash > 0.5 ? `rgba(255,214,184,${(wash - 0.5) * 0.18})` : `rgba(58,20,12,${(0.5 - wash) * 0.24})`
            g.fillRect(x, y, w, h)
            for (const [sx, sy, k] of spots) {
              g.fillStyle = k > 0.5 ? 'rgba(255,220,196,.12)' : 'rgba(50,18,10,.13)'
              g.fillRect(x + sx * (w - 10), y + sy * (h - 5), 3 + k * 8, 2 + k * 3)
            }
            g.fillStyle = 'rgba(255,226,206,.16)'
            g.fillRect(x, y, w, 2)
            g.fillStyle = 'rgba(40,16,10,.24)'
            g.fillRect(x, y + h - 2, w, 2)
          })
        }
      return tiled(c, 1.8, 8)
    }
    case 'wall-stone': {
      // coursed stone, no two blocks of a length
      const size = 1024
      const [c, g] = canvas(size, '#a59c8b')
      const rnd = rng(71)
      const rows = [0.11, 0.14, 0.1, 0.13, 0.12, 0.15, 0.11, 0.14]
      let y = 0
      for (const r of rows) {
        const h = r * size
        const start = rnd() * size
        let x = 0
        while (x < size - 1) {
          let w = size * (0.13 + rnd() * 0.16)
          if (size - x - w < size * 0.12) w = size - x
          const tone = `rgba(${rnd() > 0.5 ? '246,238,220' : '104,94,78'},${0.06 + rnd() * 0.22})`
          const spots = Array.from({ length: 12 }, () => [rnd(), rnd(), rnd()] as const)
          wrapped(size, (start + x) % size, y, w, h, (px, py) => {
            g.fillStyle = '#b9b09f'
            g.fillRect(px + 4, py + 4, w - 8, h - 8)
            g.fillStyle = tone
            g.fillRect(px + 4, py + 4, w - 8, h - 8)
            for (const [sx, sy, k] of spots) {
              g.fillStyle = k > 0.5 ? 'rgba(255,250,236,.12)' : 'rgba(84,76,62,.12)'
              g.fillRect(px + 6 + sx * (w - 40), py + 6 + sy * (h - 24), 6 + k * 26, 3 + k * 10)
            }
            g.fillStyle = 'rgba(255,250,238,.2)'
            g.fillRect(px + 4, py + 4, w - 8, 3)
            g.fillStyle = 'rgba(70,62,50,.26)'
            g.fillRect(px + 4, py + h - 7, w - 8, 3)
          })
          x += w
        }
        y += h
      }
      return tiled(c, 1.6, 8)
    }
    case 'wall-timber': {
      const size = 512
      const [c, g] = canvas(size, '#94714e')
      const rnd = rng(83)
      const rows = 8
      const h = size / rows
      for (let j = 0; j < rows; j++) {
        const y = j * h
        g.fillStyle = `rgba(${rnd() > 0.5 ? '255,226,184' : '52,32,14'},${0.04 + rnd() * 0.12})`
        g.fillRect(0, y, size, h)
        for (let k = 0; k < 14; k++) {
          const gy = y + rnd() * h
          const gx = rnd() * size
          const gw = size * (0.2 + rnd() * 0.5)
          g.fillStyle = rnd() > 0.5 ? 'rgba(58,36,16,.1)' : 'rgba(255,232,196,.09)'
          wrapped(size, gx, gy, gw, 2, (px, py) => g.fillRect(px, py, gw, 1.6))
        }
        // each board laps over the one under it
        g.fillStyle = 'rgba(30,18,8,.55)'
        g.fillRect(0, y, size, 3)
        g.fillStyle = 'rgba(30,18,8,.16)'
        g.fillRect(0, y + 3, size, 5)
        g.fillStyle = 'rgba(255,236,206,.14)'
        g.fillRect(0, y + h - 3, size, 3)
      }
      return tiled(c, 1.2, 8)
    }
    case 'wall-metal': {
      // sheeting with an upright rib every 200 mm
      const size = 256
      const [c, g] = canvas(size, '#7b8795')
      const n = 5
      const w = size / n
      for (let i = 0; i < n; i++) {
        const x = i * w
        g.fillStyle = 'rgba(24,32,42,.34)'
        g.fillRect(x, 0, w * 0.1, size)
        g.fillStyle = 'rgba(255,255,255,.1)'
        g.fillRect(x + w * 0.1, 0, w * 0.24, size)
        g.fillStyle = 'rgba(255,255,255,.26)'
        g.fillRect(x + w * 0.34, 0, w * 0.06, size)
      }
      return tiled(c, 1, 8)
    }
    default: {
      // render: a fine, even grain and no more
      const [c, g] = canvas(256, '#ebe5d8')
      speckle(g, 256, 2600, 91, ['rgba(120,110,92,.07)', 'rgba(255,255,255,.16)'], 1, 2.4)
      return tiled(c, 1.1, 8)
    }
  }
}

/** What a floor is laid with, and the colour it is. */
export interface FloorFinish {
  pattern: 'boards' | 'tiles' | 'carpet' | 'concrete' | 'lawn' | 'patio' | 'decking' | 'paving' | 'gravel'
  tone: number
  /** The size of the pattern, where it is not the usual one: half gives small tiles. */
  size?: number
}

const PLAIN: FloorFinish = { pattern: 'concrete', tone: 0xd3d1cb }
const FLOORS: Record<RoomType, FloorFinish> = {
  living: { pattern: 'boards', tone: 0xffffff },
  dining: { pattern: 'boards', tone: 0xffffff },
  hall: { pattern: 'boards', tone: 0xffffff },
  cupboard: { pattern: 'boards', tone: 0xf2ede4 },
  loft: { pattern: 'boards', tone: 0xf4e9d6 },
  kitchen: { pattern: 'tiles', tone: 0xe0d9cd },
  utility: { pattern: 'tiles', tone: 0xd3d2cc, size: 0.5 },
  porch: { pattern: 'tiles', tone: 0xcfc3b2, size: 0.5 },
  conservatory: { pattern: 'tiles', tone: 0xe3dac9 },
  bathroom: { pattern: 'tiles', tone: 0xcddcde, size: 0.5 },
  ensuite: { pattern: 'tiles', tone: 0xcddcde, size: 0.5 },
  wc: { pattern: 'tiles', tone: 0xcddcde, size: 0.5 },
  bedroom: { pattern: 'carpet', tone: 0xcfc8bd },
  landing: { pattern: 'carpet', tone: 0xc8bfb0 },
  stairs: { pattern: 'carpet', tone: 0xc8bfb0 },
  corridor: { pattern: 'carpet', tone: 0xb9bbb9 },
  office: { pattern: 'carpet', tone: 0xa6b1bd },
  garage: { pattern: 'concrete', tone: 0xbfbeba },
  plant: { pattern: 'concrete', tone: 0xbfbeba },
  store: { pattern: 'concrete', tone: 0xc9c6bf },
  commercial: { pattern: 'concrete', tone: 0xd6d6d2 },
  outdoor: { pattern: 'lawn', tone: 0xffffff },
  other: PLAIN,
}

/** Words in the name of somewhere out of doors that say what is underfoot there. Anything else is grass. */
const UNDERFOOT: [RegExp, FloorFinish][] = [
  [/\b(deck|decking)\b/i, { pattern: 'decking', tone: 0xffffff }],
  [/\b(patio|terrace|balcony|slabs?)\b/i, { pattern: 'patio', tone: 0xffffff }],
  [/\b(gravel|shingle)\b/i, { pattern: 'gravel', tone: 0xffffff }],
  [/\b(drive|driveway|parking|car ?park|yard|courtyard|path|forecourt|paving|carport|loading|street|road|pavement)\b/i, { pattern: 'paving', tone: 0xd9d2cb }],
]

/** What there is underfoot in a room, by the kind of room it is — or, out of doors, by what it is called. */
export function floorOf(r: Pick<Room, 'type' | 'name'>): FloorFinish {
  if (r.type !== 'outdoor') return FLOORS[r.type] ?? PLAIN
  return UNDERFOOT.find(([say]) => say.test(r.name))?.[1] ?? FLOORS.outdoor
}
