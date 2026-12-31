import { beforeAll, describe, expect, it } from 'vitest'
import { v } from '../geom/geom'
import { buildDemo } from '../model/demo'
import { usedFor, type FinishOn } from '../model/finishing'
import { addGround, isLine } from '../model/ground'
import { loadShelf, shelfNow } from '../model/library'
import { surfaceFrom } from '../model/surfaces'
import type { GroundKind, RoomType } from '../model/types'
import { suits } from './suits'

describe('what stands first in the menu of finishes', () => {
  beforeAll(() => loadShelf())
  const p = buildDemo()
  const b = p.buildings[0]
  const room = b.levels[0].rooms[0]
  const first = (type: RoomType, part: 'floor' | 'walls' | 'ceiling') => {
    room.type = type
    return suits(p, { t: 'room', id: room.id, part }).first[0]
  }

  it('is what that sort of room is mostly done in', () => {
    expect([first('living', 'floor'), first('bathroom', 'floor'), first('bedroom', 'floor'), first('garage', 'floor'), first('outdoor', 'floor')]).toEqual(['Wood floors', 'Tiles', 'Carpet', 'Marble and concrete', 'Paving'])
    expect([first('living', 'walls'), first('ensuite', 'walls'), first('office', 'ceiling'), first('bedroom', 'ceiling')]).toEqual(['Paint', 'Tiles', 'Ceilings', 'Paint'])
  })

  it('has every group that it speaks of on the shelf, for the use that it is for', () => {
    const groups = (use: string) => new Set([...shelfNow().values()].flatMap((t) => (surfaceFrom(t)?.use.includes(use as never) ? [t.group] : [])))
    const wrong: string[] = []
    const look = (on: FinishOn, say: string) => {
      const has = groups(usedFor(p, on))
      for (const g of suits(p, on).first) if (!has.has(g)) wrong.push(`${say}: ${g}`)
    }
    for (const type of ['living', 'kitchen', 'bathroom', 'bedroom', 'garage', 'office', 'outdoor'] as RoomType[]) {
      room.type = type
      for (const part of ['floor', 'walls', 'ceiling'] as const) look({ t: 'room', id: room.id, part }, `${type} ${part}`)
    }
    look({ t: 'building', id: b.id }, 'outside')
    look({ t: 'roof', id: b.id, part: 0 }, 'roof')
    for (const kind of ['fence', 'lawn'] as GroundKind[]) look({ t: 'ground', id: addGround(p, kind, [v(0, 0), v(2, 0), v(2, 2)]).id }, kind)
    expect(wrong).toEqual([])
  })

  it('and for the ground, what that piece of it is', () => {
    const best = (kind: GroundKind) => {
      const { best } = suits(p, { t: 'ground', id: addGround(p, kind, [v(0, 0), v(2, 0), v(2, 2)]).id })
      const use = isLine({ kind }) ? 'outside' : 'ground'
      return [...shelfNow().values()].filter((t) => surfaceFrom(t)?.use.includes(use) && best?.is(t)).map((t) => t.id)
    }
    expect(best('lawn')).toContain('ground-lawn-striped')
    expect(best('lawn')).not.toContain('paving-slab')
    expect(best('decking').every((id) => /deck|composite/.test(id))).toBe(true)
    expect(best('fence')).toContain('timber-fence')
    for (const kind of ['lawn', 'patio', 'steps', 'decking', 'paving', 'gravel', 'bed', 'fence', 'gwall'] as GroundKind[]) expect(best(kind).length, kind).toBeGreaterThan(1)
  })
})
