// What the walls of a room are said to be finished in, by name and by picture.
import { beforeAll, describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { addConservatory, USUAL } from '../model/conservatory'
import { putFinish, type Finish, type FinishOn } from '../model/finishing'
import { loadShelf, shelfNow } from '../model/library'
import { addRoom, newProject } from '../model/ops'
import { faceNow, wornNow } from './worn'

beforeAll(loadShelf)
const of = (id: string) => shelfNow().get(id) as Finish

describe('the walls of a room with nothing chosen for them', () => {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  const kitchen = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(8, 6)), 'kitchen')!
  const glass = addConservatory(p, { buildingId: b.id, levelId: l.id, at: v(4, 6.2) }, { ...USUAL })
  if (typeof glass === 'string') throw new Error(glass)
  const walls = (id: string): FinishOn => ({ t: 'room', id, part: 'walls' })

  it('are plain white, and in a room of glass the wall of the house that it is built against, as that is outside', () => {
    expect(wornNow(p, walls(kitchen.id))).toBe('Plain white')
    expect(wornNow(p, walls(glass.id))).toBe('As built')
    expect(faceNow(p, walls(glass.id))).toBe(faceNow(p, { t: 'building', id: b.id }))
    expect(faceNow(p, walls(glass.id))).not.toBe(faceNow(p, walls(kitchen.id)))
    putFinish(p, { t: 'building', id: b.id }, of('stone-cotswold'))
    expect(faceNow(p, walls(glass.id))?.id).toBe('stone-cotswold')
  })
  it('can be had in white there as well, which is something chosen like any other', () => {
    putFinish(p, walls(glass.id), of('paint-brilliant-white'))
    expect([glass.walls, wornNow(p, walls(glass.id))]).toEqual(['paint-brilliant-white', 'Brilliant white'])
  })
})
