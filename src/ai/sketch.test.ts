import { describe, expect, it } from 'vitest'
import { eitherSide, extent, hitAt, nameAt, newSketch, nextId, type Sketch, sketchWords, snap, turned, wallNear } from './sketch'

/** A kitchen and a hall side by side, drawn a way in from the corner of the paper, with a door between them. */
const floor = (): Sketch => ({
  ...newSketch(),
  things: [
    { t: 'room', id: 1, name: 'Kitchen', x: 2, y: 1, w: 4, h: 3 },
    { t: 'room', id: 2, name: 'Hall', x: 6, y: 1, w: 2, h: 3 },
    { t: 'door', id: 3, x: 6, y: 2.5, w: 0.8, up: true },
    { t: 'window', id: 4, x: 4, y: 1, w: 1.2, up: false },
    { t: 'stairs', id: 5, x: 6.5, y: 1.5, w: 1, h: 2, to: 'top' },
  ],
})

describe('a floor drawn by hand', () => {
  it('goes to the lines of the paper', () => {
    expect([snap(1.26, 0.5), snap(1.24, 0.5), snap(-0.2, 0.5), snap(0.3, 0.1)]).toEqual([1.5, 1, -0, 0.3])
    expect(nextId(floor())).toBe(6)
    expect(nextId(newSketch())).toBe(1)
  })
  it('puts a door in the wall nearest to the finger, and in none where none is near', () => {
    expect(wallNear(floor(), 5.8, 2, 0.5)).toEqual({ x: 6, y: 2, up: true })
    expect(wallNear(floor(), 3, 4.3, 0.5)).toEqual({ x: 3, y: 4, up: false })
    expect(wallNear(floor(), 4, 2.5, 0.5)).toBeUndefined()
    expect(wallNear(newSketch(), 0, 0, 5)).toBeUndefined()
  })
  it('knows what is on each side of it', () => {
    expect(eitherSide(floor(), { x: 6, y: 2.5, up: true })).toEqual(['Kitchen', 'Hall'])
    expect(eitherSide(floor(), { x: 4, y: 1, up: false })).toEqual(['outside', 'Kitchen'])
  })
  it('says where everything is from its own corner, in metres', () => {
    expect(extent(floor())).toEqual({ x: 2, y: 1, w: 6, h: 3 })
    expect(sketchWords(floor())).toBe(
      [
        'Ground floor, in metres from its top left corner. The sizes are only a rough idea. The walls are drawn as lines with no thickness.',
        'Rooms, as [across, down, width, depth]:',
        '- Kitchen [0, 0, 4, 3]',
        '- Hall [4, 0, 2, 3]',
        'Doors:',
        '- between Kitchen and Hall at [4, 1.5]',
        'Windows:',
        '- Kitchen, the top wall, middle at [2, 0], 1.2 wide',
        'Stairs [4.5, 0.5, 1, 2], going up towards the top',
      ].join('\n'),
    )
    expect(sketchWords({ ...floor(), true: true })).toContain('They say that the sizes are right')
    expect(sketchWords({ ...newSketch(''), things: [{ t: 'words', id: 1, x: 1, y: 1, words: ' Fuse board here ' }, { t: 'pen', id: 2, pts: [0, 0, 1, 1] }] })).toBe(
      'One floor, in metres from its top left corner. The sizes are only a rough idea. The walls are drawn as lines with no thickness.\nWritten at [1, 1]: Fuse board here\nThere are lines drawn by hand as well: see the picture.',
    )
  })
  it('keeps the name of a room off what is drawn in it', () => {
    const s = floor()
    const [kitchen, hall] = [s.things[0], s.things[1]] as { x: number; y: number; w: number; h: number }[]
    expect(nameAt(s, kitchen)).toEqual({ x: 4, y: 2.5 })
    const at = nameAt(s, hall)
    expect(at.x > 6.5 && at.x < 7.5 && at.y > 1.5 && at.y < 3.5).toBe(false)
    expect(at.x > 6 && at.x < 8 && at.y > 1 && at.y < 4).toBe(true)
  })
  it('picks up what is under the finger: words, then a door, then a line, then the smallest box', () => {
    const s = floor()
    s.things.push({ t: 'pen', id: 6, pts: [2.5, 3.5, 5.5, 3.5] }, { t: 'words', id: 7, x: 3, y: 2, words: 'Board' }, { t: 'room', id: 8, name: 'Larder', x: 2, y: 1, w: 1, h: 1 })
    const at = (x: number, y: number) => hitAt(s, x, y, 0.2)?.id
    expect([at(3.1, 2.1), at(6.1, 2.4), at(4, 3.6), at(4.5, 2), at(7, 2), at(2.5, 1.5), at(20, 20)]).toEqual([7, 3, 6, 1, 5, 8, undefined])
  })
  it('turns stairs a quarter at a time, all the way round', () => {
    expect([turned('top'), turned(turned('top')), turned(turned(turned('top'))), turned(turned(turned(turned('top'))))]).toEqual(['right', 'bottom', 'left', 'top'])
  })
})
