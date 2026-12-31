// What goes in which room, and where in it: a room, or a whole building, furnished in one go. The sofa faces the television, the bed has
// its head to a wall and room on either side, the sink is under the window, and there are chairs round the table. What is there already
// is counted and is left where it is, so that asked for twice it does nothing the second time. Nothing goes in a doorway, before a
// board, across the foot of the stairs or in anything else, and every door can still be got to: space.ts sees to that.
//
// It wants the shelf, and so do those who call it: await loadShelf() first. It is only ever fetched with a menu or with the AI.

import { v } from '../geom/geom'
import { beneath, between, Doing, facing, first, suite, units, type Way } from './fitout'
import { addLib, onRegister, type LibThing } from './library'
import { addAsset } from './ops'
import { isHome, kindOfWork } from './roomuse'
import { numbersFor } from './site'
import { isPatio, Space, type Ask, type Place, type Planned, type Stood } from './space'
import { onThing } from './stand'
import type { Asset, Building, ID, Level, Project, Room, RoomType } from './types'
import { AT_WORK } from './workrooms'

// ───────────────────────── At home ─────────────────────────

/** Somewhere to sit, looking at the television. Either of them may be there already, and the other goes by it. */
function lounge(d: Doing): { sofa?: Stood; unit?: Stood } {
  const { s } = d
  const small = s.area < 12.5
  const [unit, tv, seat] = [d.any('tv-unit-low'), d.any(s.area < 11 ? 'tv-43' : 'tv-55'), d.any(small ? 'sofa-2' : 'sofa-3')]
  if (!unit || !tv || !seat) return {}
  const wide = small ? { w: 1.2 } : undefined
  const [sofas, sets] = [d.had('sofa'), d.had('tv')]
  // the television, or what one is to be stood on
  const stands = sets.length ? sets : d.had('tvunit')
  const screens: (Way & { n: number; own?: Asset })[] = stands.length
    ? stands.map((a) => ({ x: a.x, y: a.y, angle: a.angle, n: 0, own: a }))
    : s.places(unit, { size: { ...wide, ht: 1.3 }, front: 0.6, step: 0.2, soft: true }).map((x) => ({
        x: x.x, y: x.y, angle: x.angle,
        n: 2 * Math.max(0, 1 - d.toPoint(x, 'tv', 'satellite', 'hdmi') / 1.5) + 0.5 * Math.max(0, 1 - d.toPoint(x, 'socket2', 'socket1', 'data') / 1.2) - (s.windows.some((w) => w.side === x.side) ? 0.5 : 0) - Math.min(0.5, Math.abs(x.left - x.right) * 0.15) - (d.corner(x) ? 0.2 : 0),
      }))
  const stood: (Way & { n: number; own?: Asset })[] = sofas.length
    ? sofas.map((a) => ({ x: a.x, y: a.y, angle: a.angle, n: 0, own: a }))
    : s.places(seat, { front: 0.4, step: 0.2, soft: true }).map((x) => ({ x: x.x, y: x.y, angle: x.angle, n: 0.7 - Math.min(0.4, Math.abs(x.left - x.right) * 0.1) }))
  const all: { c: (typeof screens)[number]; q: (typeof stood)[number]; n: number }[] = []
  for (const c of screens) {
    const look = facing(c.angle)
    const clear = d.ahead(c, look)
    // in a big room the sofa stands out on the floor, with the way past behind it
    const out: typeof stood = sofas.length ? [] : [2.9, 3.3].filter((far) => clear - far - seat.spec.d / 2 > 0.85).map((far) => ({ x: c.x + look.x * far, y: c.y + look.y * far, angle: c.angle + Math.PI, n: s.area > 24 ? 0.6 : -0.3 }))
    for (const q of [...stood, ...out]) {
      const to = v(q.x - c.x, q.y - c.y)
      const far = Math.hypot(to.x, to.y)
      if (!q.own && !c.own && (far < 1.9 || far > 5.5)) continue
      const off = between(look, to) + between(facing(q.angle), v(-to.x, -to.y))
      if (off > 1.9 && !(q.own && c.own)) continue
      all.push({ c, q, n: c.n + q.n - off * 1.6 - Math.abs(far - 2.9) * (far < 2.9 ? 1 : 0.45) })
    }
  }
  all.sort((x, y) => y.n - x.n)
  const asks: Ask = { front: 0.5, size: wide, soft: true }
  let tries = 0
  for (const { c, q } of all) {
    if (tries > 60) break
    if (!q.own && !s.clear(seat, q, { front: 0.4, soft: true })) continue
    // neither of them in the other, or before it
    const [dx, dy] = [Math.abs(onThing({ ...c, w: 0, d: 0 }, q).x), onThing({ ...c, w: 0, d: 0 }, q).y]
    if (dy < 1.1 && dx < 2.2) continue
    tries++
    if (!s.walkable([...(c.own ? [] : [{ t: unit, at: c, ask: asks }]), ...(q.own ? [] : [{ t: seat, at: q, ask: { front: 0.4 } }])])) continue
    const base = c.own ? { a: c.own, t: s.thing(c.own.lib ?? '') } : s.put(unit, c, asks)
    if (!sets.length) s.onTop(tv, base)
    return { unit: base, sofa: q.own ? { a: q.own } : s.put(seat, q, { front: 0.4 }) }
  }
  // no way for one to look at the other: somewhere to sit all the same
  if (sofas.length) return { sofa: { a: sofas[0] } }
  const sofa = s.against(seat, { front: 0.4, soft: true }) ?? s.against(d.t('sofa-2'), { front: 0.4, soft: true })
  if (!sofa) d.miss('a sofa')
  return { sofa }
}

function living(d: Doing) {
  const { s } = d
  const { sofa, unit } = lounge(d)
  if (sofa) {
    const { a } = sofa
    const view = unit ? Math.abs(onThing(a, unit.a).y) : 3
    if (d.more('coffee') && view > 2.2) for (const y of [0.98, 1.05, 0.92]) if (s.tryAt(d.t('coffee-table'), { ...s.on(a, 0, a.d / 2 + y - 0.3), angle: a.angle }, { front: 0 })) break
    if (d.more('rug'))
      rug: for (const id of s.area > 17 ? ['rug-large', 'rug-medium'] : ['rug-medium', 'rug-small'])
        for (const y of [0.35, 0.2, 0.05]) {
          const t = d.t(id)
          if (t && s.tryAt(t, { ...s.on(a, 0, a.d / 2 - 0.25 + y + t.spec.d / 2 - 0.1), angle: a.angle })) break rug
        }
    // another seat or two, turned to the table
    let left = d.more('armchair', s.area > 20 ? 2 : s.area > 11 ? 1 : 0)
    const spots = [[1.75, 1.05, 90], [1.75, 0.75, 90], [2, 1.35, 90], [1.65, 1.6, 115], [1.45, 2, 140]]
    for (const hand of [1, -1])
      for (const [x, y, turn] of spots) {
        if (!left) break
        if (s.tryAt(d.t('armchair'), { ...s.on(a, hand * (x + (a.w - 2.1) / 2), a.d / 2 + y - 0.35), angle: a.angle + (hand * turn * Math.PI) / 180 }, { front: 0.15 })) {
          left--
          break
        }
      }
    // a lamp to read by at the end that is further from the door
    if (d.more('lamp')) {
      const [r, l] = [1, -1].map((k) => d.toDoor(s.on(a, k * a.w, 0)))
      const hand = r >= l ? 1 : -1
      for (const k of [hand, -hand] as const) {
        const table = d.beside(d.t('side-table'), sofa, k as 1 | -1)
        if (table && s.onTop(d.t('table-lamp'), table)) break
      }
      d.beside(d.t('floor-lamp'), sofa, -hand as 1 | -1)
    }
  }
  if (d.called(/din(er|ing)/i) || d.had('dining').length || (s.area > 26 && !d.other('dining') && !d.rooms.some((r) => r.type === 'kitchen' && /din/i.test(r.name)))) dining(d, true)
  if (s.area > 13 && d.more('bookcase')) s.against(d.t('bookcase-tall'), {}, (x) => d.corner(x) * 0.6 + Math.min(2, d.toDoor(x)) * 0.3 - (unit ? Math.max(0, 1.6 - Math.hypot(x.x - unit.a.x, x.y - unit.a.y)) : 0))
  if (s.area > 21) s.against(d.t('sideboard'), {}, (x) => Math.min(1, x.left, x.right) * 0.6)
  d.plant()
  d.dress('curtains')
  d.picture('picture-large', sofa)
}

/** A table with chairs round it, where there is most room for one: `withOther` in a room that is for something else as well. Gives back how many can sit down at it. */
function dining(d: Doing, withOther = false): number {
  const { s } = d
  const own = d.there('dining')
  if (own) {
    if (!d.satAt(own.a) && !/\bset\b|chairs|seats/i.test(own.a.name)) d.chairs(d.any('dining-chair'), own, own.a.w > 1.75 ? 6 : 4, { round: /round/i.test(own.a.name) })
    return 9
  }
  const small = withOther ? s.area < 20 : s.area < 9
  // the biggest first that there is room for, with room to get in and out of the chairs, and then with a side of it to the wall
  const tables: { id: ID; n: number; round?: boolean; ends?: boolean; wall?: boolean; tight?: boolean }[] = [
    ...(!withOther && s.area > 19 ? [{ id: 'dining-table-long', n: 8, ends: true }] : []),
    ...(!small ? [{ id: 'dining-table', n: 6, ends: true }] : []),
    { id: 'dining-table', n: 4 },
    { id: 'dining-table-round', n: 4, round: true, ends: true },
    { id: 'dining-table', n: 4, wall: true },
    { id: 'dining-table-square', n: 4, ends: true, tight: true },
    { id: 'dining-table-square', n: 4, wall: true },
    { id: 'dining-table-square', n: 2, tight: true },
  ]
  const back = s.asItWas()
  for (const { id, n, round, ends, wall, tight } of tables) {
    back()
    const [t, chair] = [d.t(id), d.t('dining-chair')]
    if (!t || !chair) continue
    const at = wall ? undefined : s.roomiest(t.spec.w + (ends ? 1 : 0.1), t.spec.d + 1, { most: withOther ? 0.4 : 0.5, least: tight ? 0 : 0.1 })
    const table = at ? s.put(t, at, { front: 0 }) : wall ? s.against(t, { front: 0.5, soft: true }, (x) => Math.min(0.6, x.left) + Math.min(0.6, x.right) + d.toDoor(x) * 0.05) : undefined
    if (!table) continue
    if (at && !withOther && d.more('rug') && !round) s.tryAt(d.t(n > 6 ? 'rug-large' : 'rug-medium'), at)
    const sat = d.chairs(chair, table, n, { round })
    if (sat < Math.min(n, wall ? 3 : 2)) continue
    s.onTop(d.t('fruit-bowl'), table)
    if (withOther) return sat
    if (s.area > 9 && d.more('console')) {
      const board = s.against(d.t('sideboard'), {}, (x) => Math.min(1.2, x.left, x.right) * 0.5 + (d.under(x, 1.5) ? 0 : 0.3))
      if (board) s.onTop(d.t('table-lamp'), board, 0.35)
      d.plant()
      d.picture('picture-large', board)
    }
    d.dress('curtains')
    return sat
  }
  back()
  d.miss('a table and chairs')
  return 0
}

// ── Kitchens ──

function kitchen(d: Doing) {
  const { s } = d
  const laundry = d.other('utility')
  const diner = d.called(/din(er|ing)|breakfast|family/i) || (s.area > 15 && !d.other('dining'))
  const lay = (long: number) =>
    units(
      d,
      [
        { what: 'sink', id: 'sink-unit', small: 'sink-unit-butler' },
        { what: 'cooker', id: 'cooker-gas' },
        { what: 'fridge', id: 'fridge-freezer', tall: true },
        ...(laundry ? [] : [beneath('washer', 'washing-machine')]),
        ...(s.area > 7 ? [beneath('dishwasher', 'dishwasher')] : []),
      ],
      long,
    )
  if (!diner && !d.had('dining').length) lay(Math.max(4.7, Math.min(7.5, s.area * 0.5)))
  else {
    // as much of a kitchen as leaves room to sit down in it
    const back = s.asItWas()
    const full = Math.max(4.4, Math.min(6.2, s.area * 0.36))
    const go = (long: number) => {
      back()
      lay(long)
      return dining(d, true)
    }
    const tried: { long: number; n: number }[] = []
    for (const long of [full, 4.4, 3.6]) if (!tried.some((x) => x.n > 2)) tried.push({ long, n: go(long) })
    const best = tried.reduce((m, x) => (x.n > m.n ? x : m))
    if (best !== tried[tried.length - 1]) go(best.long)
  }
  if (d.more('bin')) s.against(d.t('swing-bin'), { front: 0 }, (x) => d.corner(x))
  d.dress('blinds')
}

function utility(d: Doing) {
  units(
    d,
    [
      beneath('washer', 'washing-machine'),
      { what: 'sink', id: 'sink-unit', small: 'sink-unit-butler' },
      ...(d.s.area > 4 ? [beneath('dryer', 'tumble-dryer')] : []),
    ],
    Math.max(2.3, Math.min(3.4, d.s.area * 0.45)),
    false,
  )
  if (d.s.area > 5) d.s.against(d.t('clothes-airer'), { front: 0 }, (x) => d.corner(x))
  d.dress('blinds')
}

// ── Bedrooms ──

function bedroom(d: Doing) {
  const { s } = d
  const beds = d.rooms.filter((r) => r.type === 'bedroom')
  const size = (r: Room) => Math.abs(r.poly.reduce((sum, a, i) => sum + a.x * r.poly[(i + 1) % r.poly.length].y - r.poly[(i + 1) % r.poly.length].x * a.y, 0)) / 2
  const first = !beds.some((r) => r !== s.r && size(r) > s.area + 0.01) || d.called(/master|main|principal/i)
  const baby = d.called(/nursery|\bbab(y|ies)\b/i)
  const child = d.called(/\b(child|kid|girl|boy|son|daughter|box|single|play)/i) || (!first && s.area < 9)
  const ids = baby ? ['cot'] : d.called(/twin/i) ? ['bed-single'] : child ? ['bed-single'] : first && s.area > 12.5 ? ['bed-king', 'bed-double', 'bed-small-double', 'bed-single'] : ['bed-double', 'bed-small-double', 'bed-single']
  const robes = s.area > 13 ? ['wardrobe-3', 'wardrobe-2', 'wardrobe-1'] : s.area > 7.5 ? ['wardrobe-2', 'wardrobe-1'] : ['wardrobe-1']
  const wide = (id: ID) => /double|king/.test(id)
  const plugs = s.has(['socket2', 'socket1', 'socket-usb'])
  const bedAt = (id: ID, w: number) => (x: Place) => {
    const { f } = s.sides[x.side]
    const [by, other] = [Math.min(x.left, x.right), Math.max(x.left, x.right)]
    if (wide(id) && other < 0.4) return undefined
    // room to get in on both sides, or a single one into its corner
    const hands = wide(id) ? (by > 0.5 ? 1.6 : by > 0.35 ? 0.9 : 0) - Math.min(0.5, (other - by) * 0.15) : by < 0.03 ? 0.7 : 0
    const at = (k: number) => v(f.a.x + f.d.x * (x.s + k * (w / 2 + 0.25)), f.a.y + f.d.y * (x.s + k * (w / 2 + 0.25)))
    const wired = [1, -1].filter((k) => plugs.some((q) => Math.hypot(q.x - at(k).x, q.y - at(k).y) < 0.45)).length
    return hands + wired * 0.35 - (d.under(x, w) ? 0.8 : 0) - (s.doors.some((o) => o.side === x.side) ? 0.4 : 0) + Math.min(1, d.toDoor(x) * 0.2)
  }
  const robeAt = (x: Place) => d.corner(x) * 0.6 - Math.max(0, 1 - d.toWindow(x)) * 0.5 + (s.doors.some((o) => o.side === x.side) ? 0.2 : 0)
  let bed: Stood | undefined = d.had('bed')[0] && { a: d.had('bed')[0] }
  const robe = d.more('wardrobe') && !baby
  if (!bed) {
    const both = ids.flatMap((id) => (robe ? robes : []).map((r) => [id, r]))
    // the bed that suits the room comes before the size of the wardrobe
    for (const [id, r] of both) {
      const [t, u] = [d.t(id), d.t(r)]
      const got = t && u && s.together([{ t, ask: { front: 0.5 }, score: bedAt(id, t.spec.w) }, { t: u, score: robeAt }], ([p, q]) => (Math.hypot(p.x - q.x, p.y - q.y) > 2 ? 0.2 : 0))
      if (!got) continue
      bed = got[0]
      break
    }
    for (const id of bed ? [] : ids) {
      const t = d.t(id)
      if (t) bed ??= s.against(t, { front: 0.4, soft: true }, bedAt(id, t.spec.w))
    }
    if (!bed) d.miss('a bed')
  } else if (robe) for (const r of robes) if (s.against(d.t(r), {}, robeAt)) break
  if (robe && !s.planned.some((x) => x.thing.spec.code === 'WRD')) d.miss('a wardrobe')
  if (bed) {
    const both = bed.a.w > 1.2
    let n = d.more('bedside', both ? 2 : 1)
    for (const k of [1, -1] as const) {
      if (n <= 0) break
      const table = d.beside(d.t(both ? 'bedside-table' : 'bedside-table-shelf'), bed, k)
      if (!table) continue
      n--
      if (d.more('lamp')) s.onTop(d.t('bedside-lamp'), table)
    }
    if (both && d.more('rug') && s.area > 10) for (const y of [0.55, 0.4, 0.75]) if (s.tryAt(d.t('rug-medium'), { ...s.on(bed.a, 0, y), angle: bed.a.angle })) break
  }
  if (d.more('chest')) {
    const chest = s.area > 6.5 ? s.against(d.t(s.area > 11 ? 'chest-5' : 'chest-3'), {}, (x) => d.corner(x) * 0.4 + (bed && between(facing(x.angle), v(bed.a.x - x.x, bed.a.y - x.y)) < 0.8 ? 0.6 : 0)) : undefined
    if (chest && s.has(['tv']).length && d.more('tv')) s.onTop(d.t('tv-32'), chest)
    else if (chest && s.area > 9) s.onTop(d.t('photo-frames'), chest)
  }
  if (child && !baby && s.area > 6.5 && d.more('desk')) {
    const desk = s.against(d.t('desk-1200'), { front: 0.6 }, (x) => 1 - Math.min(1, d.toWindow(x) * 0.4))
    d.chairs(d.t('dining-chair-spindle'), desk, desk ? 1 : 0)
    s.onTop(d.t('desk-lamp'), desk, -0.38, -0.2)
  } else if (!child && s.area > 13.5 && d.more('dressing')) s.against(d.t('dressing-table'), { front: 0.4 }, (x) => 1 - Math.min(1, d.toWindow(x) * 0.3))
  if (baby) s.against(d.t('changing-table'), {}, (x) => d.corner(x))
  if (d.more('mirror') && s.area > 8) d.onWall(d.t('mirror-long'), (x) => 1 - Math.min(1, d.toDoor(x) * 0.2))
  if (!d.home) hotel(d)
  d.dress('curtains')
  if (s.area > 7) d.picture(bed && bed.a.w > 1.2 ? 'picture-large' : 'picture-medium', bed)
}
/** Somebody's for the night: with what is on every desk of an hotel. */
function hotel(d: Doing) {
  const { s } = d
  const desk = d.more('desk') ? s.against(d.t('desk-1200'), { front: 0.6 }, (x) => 1 - Math.min(1, d.toWindow(x) * 0.3)) : undefined
  d.chairs(d.t('dining-chair-covered'), desk, desk ? 1 : 0)
  s.onTop(d.t('kettle'), desk, -0.35, -0.2)
  s.onTop(d.t('hair-dryer'), desk, 0.35, -0.2)
  if (d.more('tv')) d.over(d.t('tv-wall-43'), desk, 0.2)
}

// ── Bathrooms ──

function bathroom(d: Doing) {
  const { s } = d
  const full = s.r.type === 'bathroom'
  const sets = full
    ? [...(s.area > 6 ? [['bath', 'shower-square', 'wc', 'basin-pedestal']] : []), ...(s.has(['shower']).length ? [['bath-shower', 'wc', 'basin-pedestal']] : []), ['bath', 'wc', 'basin-pedestal'], ['bath', 'wc', 'basin-cloakroom'], ['shower-square', 'wc', 'basin-pedestal'], ['shower-square', 'wc', 'basin-cloakroom']]
    : [['shower-square', 'wc', 'basin-pedestal'], ['shower-square', 'wc', 'basin-cloakroom']]
  const put = suite(d, [...sets.map((ids) => ({ ids })), ...sets.slice(-2).map((ids) => ({ ids, glass: false as const })), { ids: ['wc', 'basin-pedestal'] }, { ids: ['wc', 'basin-cloakroom'] }, { ids: ['wc'] }])
  if (!put) d.miss(full ? 'a bath, a toilet and a basin' : 'a shower, a toilet and a basin')
  else if (!put.some((x) => x.t && /BTH|SHR/.test(x.t.spec.code)) && !d.had('bath').length && !d.had('shower').length) d.miss(full ? 'a bath or a shower' : 'a shower')
  smallThings(d, put ?? [])
  if (d.more('mat') && s.area > 3.4) {
    const bath = put?.find((x) => x.t?.spec.code === 'BTH' || x.t?.spec.code === 'SHR') ?? d.there('bath') ?? d.there('shower')
    if (bath) s.tryAt(d.t('mat-bath'), { ...s.on(bath.a, 0, bath.a.d / 2 + 0.3), angle: bath.a.angle })
  }
  if (!s.has(['towel-rail']).length && s.area > 3) d.onWall(d.t('towel-bar'), (x) => 1 - Math.min(1, d.toDoor(x) * 0.2))
  d.dress('blinds')
}
/** A mirror over the basin, and a roll within reach of whoever wants one. */
function smallThings(d: Doing, put: Stood[]) {
  const { s } = d
  const [wc, basin] = (['WC', 'BSN'] as const).map((code) => put.find((x) => x.t?.spec.code === code) ?? d.there(code === 'WC' ? 'wc' : 'basin'))
  if (d.more('mirror') && basin) {
    const at = s.behind(basin.a)
    if (at && !s.hang(d.t('bathroom-mirror'), at.side, at.s, { h: 1.15 })) s.hang(d.t('mirror-round'), at.side, at.s, { h: 1.25, size: { w: 0.45, ht: 0.45 } })
  }
  if (wc && d.more('roll')) d.onWall(d.t('toilet-roll'), (x) => ((q) => (q.y > 0.05 && q.y < 0.9 && Math.abs(q.x) < 0.9 ? 2 - Math.abs(q.x) - Math.abs(q.y - 0.4) : undefined))(onThing(wc.a, x)))
}

function cloakroom(d: Doing) {
  if (!d.home && (d.s.area > 5.5 || d.called(/access|disabled/i))) return AT_WORK.toilets(d)
  const put = suite(d, [{ ids: ['wc', 'basin-cloakroom'] }, { ids: ['wc'] }])
  if (!put) d.miss('a toilet')
  else if (!d.had('basin').length && !put.some((x) => x.t?.spec.code === 'BSN')) d.miss('a basin')
  smallThings(d, put ?? [])
  d.dress('blinds')
}

// ── Halls, and what is outside of the rooms ──

function hall(d: Doing) {
  const { s } = d
  const out = s.doors.find((x) => !x.to && !isPatio(x.o) && !x.up)
  if (out && d.more('mat')) {
    const { f, face } = s.sides[out.side]
    const t = d.t('mat-door')
    if (t) s.tryAt(t, { ...v(out.at.x + f.n.x * (face + t.spec.d / 2 + 0.05), out.at.y + f.n.y * (face + t.spec.d / 2 + 0.05)), angle: Math.atan2(f.d.y, f.d.x) })
  }
  if (d.more('console')) {
    const table = s.against(d.t('console-table'), { front: 0.5 }, (x) => -d.toDoor(x) * 0.1) ?? s.against(d.t('shoe-cupboard'), { front: 0.4 }, (x) => -d.toDoor(x) * 0.1)
    if (table?.t?.id === 'console-table' && d.more('lamp')) s.onTop(d.t('table-lamp-slim'), table, -0.3)
    if (d.more('mirror')) d.over(d.t('mirror-round'), table, 0.35)
  }
  if (d.more('hooks')) d.onWall(d.t('coat-hooks'), (x) => (out ? -Math.hypot(x.x - out.at.x, x.y - out.at.y) : -d.toDoor(x)) * 0.4)
}
function landingRoom(d: Doing) {
  if (d.s.area > 7 && d.more('bookcase')) d.s.against(d.t('bookcase-low'), { front: 0.4 }, (x) => d.corner(x) * 0.5)
  d.picture('picture-medium')
}

function garage(d: Doing) {
  const { s } = d
  if (!d.home || d.called(/workshop|bay|loading/i)) return AT_WORK.workshop(d)
  const way = [...s.doors].sort((x, y) => y.o.width - x.o.width)[0]
  if (way && way.o.width > 1.9 && d.more('car')) first(['car-hatchback', 'car-small-electric'], (id) => s.drive(d.t(id), way))
  if (d.more('bench')) s.against(d.t('workbench-wood'), {}, (x) => d.toDoor(x) * 0.2)
  if (d.more('racking')) for (let i = 0; i < 2; i++) s.against(d.t('shelving-boltless-full'), {}, (x) => d.corner(x) + d.toDoor(x) * 0.1)
  s.against(d.t('tool-chest'), {}, (x) => d.corner(x) * 0.5)
  s.against(d.t('bicycle'), { front: 0 }, (x) => d.corner(x))
}

function conservatory(d: Doing) {
  const { s } = d
  if (!d.other('dining') && !d.rooms.some((r) => r.type === 'kitchen' && r.poly.length && /din/i.test(r.name)) && s.area > 8) dining(d, true)
  else {
    const sofa = d.there('sofa') ?? s.against(d.t('sofa-2'), { front: 0.4 }, (x) => Math.min(1, x.left, x.right) * 0.4)
    if (sofa) {
      if (d.more('coffee')) s.tryAt(d.t('coffee-table-round'), { ...s.on(sofa.a, 0, 1.15), angle: sofa.a.angle }, { front: 0 })
      if (d.more('armchair')) for (const k of [1, -1]) if (s.tryAt(d.t('armchair'), { ...s.on(sofa.a, k * 1.55, 1.05), angle: sofa.a.angle + (k * Math.PI) / 2 }, { front: 0.1 })) break
    }
  }
  d.plant('plant-yucca')
  s.against(d.t('plant-cheese'), { front: 0 }, (x) => (d.corner(x) ? d.toDoor(x) * 0.2 : undefined))
}

/** Somewhere to work at home: a desk by the light, and shelves. */
function study(d: Doing) {
  const { s } = d
  const desk = d.there('desk') ?? s.against(d.t(s.area < 7 ? 'desk-1200' : 'desk-1400'), { front: 0.85, soft: true }, (x) => 1.2 - Math.min(1.2, d.toWindow(x) * 0.4) + Math.max(0, 0.8 - d.toPoint(x, 'data', 'socket2') * 0.6) + d.corner(x) * 0.2)
  if (!desk) d.miss('a desk')
  else {
    if (!d.satAt(desk.a)) d.chairs(d.any('office-chair'), desk, 1, { tuck: 0.1 })
    if (d.more('computer')) s.onTop(d.t('computer-set'), desk, 0.05, -0.05)
    if (d.more('lamp')) s.onTop(d.t('desk-lamp'), desk, -0.42, -0.2)
  }
  if (d.more('bookcase')) s.against(d.t('bookcase-tall'), {}, (x) => d.corner(x) * 0.6)
  if (d.more('cabinet') && s.area > 6) {
    const cabinet = s.against(d.t('filing-cabinet-2'), {}, (x) => d.corner(x) * 0.6)
    s.onTop(d.t('printer-small'), cabinet)
  }
  if (s.area > 9 && d.more('armchair')) s.against(d.t('armchair'), { front: 0.3 }, (x) => d.corner(x) * 0.5)
  if (d.more('bin')) s.against(d.t('waste-bin'), { front: 0 }, (x) => d.corner(x) + 0.5 - Math.min(0.5, d.toDoor(x) * 0.1))
  if (d.home) d.dress('curtains')
  if (s.area > 8) d.picture('picture-medium')
}

function outdoor(d: Doing) {
  const { s } = d
  if (d.more('garden')) {
    const id = s.area > 22 ? 'garden-table-long' : s.area > 11 ? 'garden-table-chairs' : 'cafe-set-2'
    const t = d.t(id)
    const at = t && s.roomiest(t.spec.w, t.spec.d, { most: 0.8 })
    if (t && at) s.put(t, at, { front: 0 })
    else d.miss('a table and chairs')
  }
  for (const id of ['pot-large', 'pot-medium']) s.against(d.t(id), { front: 0 }, (x) => d.corner(x))
}

const AT_HOME: Partial<Record<RoomType, (d: Doing) => void>> = {
  living, dining: (d) => void dining(d), kitchen, utility, bedroom, bathroom, ensuite: bathroom, wc: cloakroom, hall, porch: hall, landing: landingRoom, garage, conservatory, office: study, outdoor,
}

// ───────────────────────── A room, or all of them ─────────────────────────

const recipe = (r: Room, home: boolean): ((d: Doing) => void) | undefined => {
  const work = kindOfWork(r, home)
  return work ? AT_WORK[work] : AT_HOME[r.type]
}
export interface Furnishing {
  planned: Planned[]
  /** What there was no room for, by the room. */
  left: { room: string; what: string[] }[]
  /** The rooms that something is to go in. */
  rooms: number
}

/** Half of how wide the way is that is left through a room: more where people come and go than where there is hardly room to turn round. */
const WAY: Partial<Record<RoomType, number>> = { hall: 0.38, landing: 0.38, bathroom: 0.2, ensuite: 0.2, wc: 0.18, porch: 0.3 }

/** A room, with where it is. */
export interface At {
  b: Building
  l: Level
  r: Room
}
/** A room, ready to have things put in it. `copy`: the job, with a list of things of its own that they are added to as they are found a place. */
export function doingIn(copy: Project, { b, l, r }: At, areas: readonly Room[] = []): Doing {
  const home = isHome(copy, b)
  return new Doing(new Space(copy, b, l, r, WAY[r.type] ?? (home ? 0.25 : 0.32), areas), home, b.levels.flatMap((x) => x.rooms))
}
/** The same as `furnishing`, a room at a time, for a page that has something else to do between one and the next: it gives how many of them are done. */
export function* furnishingBy(p: Project, at: readonly At[]): Generator<number, Furnishing> {
  const copy: Project = { ...p, assets: [...p.assets] }
  const out: Furnishing = { planned: [], left: [], rooms: 0 }
  // an area that is marked out in a bigger room is done before the rest of that, and is no part of what is left
  const order = [...at].sort((x, y) => Number(y.r.source === 'zone') - Number(x.r.source === 'zone'))
  for (const [i, { b, l, r }] of order.entries()) {
    if (i) yield i
    const home = isHome(p, b)
    const go = recipe(r, home)
    if (!go || r.poly.length < 3) continue
    const d = doingIn(copy, { b, l, r }, r.source === 'zone' ? [] : l.rooms.filter((x) => x.source === 'zone' && recipe(x, home)))
    const { s } = d
    go(d)
    out.planned.push(...s.planned)
    if (s.planned.length) out.rooms++
    if (s.left.length) out.left.push({ room: r.name, what: s.left })
  }
  return out
}
/**
 * What would go into these rooms, and where: nothing is changed by it. Give it the job itself and not a draft of it, which is many times
 * slower to look through. Then hand what comes back to `putIn`, in one change.
 */
export function furnishing(p: Project, at: readonly At[]): Furnishing {
  const go = furnishingBy(p, at)
  for (;;) {
    const x = go.next()
    if (x.done) return x.value
  }
}

/** Put in what was planned, each with a number and with all that it needs to look the same wherever the job goes. `others`: where the finishes of somebody's own things are to be had. */
export function putIn(d: Project, planned: readonly Planned[], others: Iterable<LibThing> = []): ID[] {
  const number = numbersFor(d)
  return planned.map(({ thing, asset }) => {
    const { id: _id, tag: _tag, ...rest } = asset
    const { buildingId, levelId, x, y, h, angle, name, category, ...own } = rest
    const a = addAsset(d, { buildingId, levelId, x, y, h, angle }, name, category, own)
    a.tag = number(buildingId, own.lib ? thing.spec.code : 'APP')
    addLib(d, thing, others)
    return a.id
  })
}

/** Every room of a building that is furnished with what is usual, or of one storey of it. */
export const roomsOf = (b: Building, only?: ID): At[] => b.levels.filter((l) => !only || l.id === only).flatMap((l) => l.rooms.filter((r) => r.type !== 'outdoor' || r.source === 'walls' || b.grounds).map((r) => ({ b, l, r })))

/** "14 pieces of furniture and 6 appliances". */
export function furnishedWords(planned: readonly Planned[]): string {
  const [plain, real] = [planned.filter((x) => !onRegister(x.asset)).length, planned.filter((x) => onRegister(x.asset)).length]
  const some = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : [])
  return [...some(plain, 'piece of furniture', 'pieces of furniture'), ...some(real, 'appliance', 'appliances')].join(' and ')
}

/** "There was no room for a bed or a wardrobe in Box room." `one`: only that room was asked for, and its name need not be said. */
export function leftWords(left: Furnishing['left'], one = false): string {
  if (!left.length) return ''
  const or = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}` : list[0])
  const said = left.slice(0, 2).map((x) => `${or(x.what)}${one || !x.room ? '' : ` in ${x.room}`}`)
  const more = left.length - said.length
  return `There was no room for ${said.join(', nor for ')}${more ? `, and it was the same in ${more} more room${more === 1 ? '' : 's'}` : ''}.`
}
