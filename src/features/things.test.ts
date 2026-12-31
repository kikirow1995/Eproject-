import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { getPutting, justPut } from '../model/atHand'
import { inHand } from '../model/doorway'
import { loadShelf } from '../model/library'
import { addOpening, addRoom, newProject } from '../model/ops'
import { leafOf, partsFor, takePart } from '../model/putup'
import { nextOpening } from '../model/setin'
import { useStore } from '../model/store'
import { another, takeUp } from './Dock'
import { closeThings, menuUp, moreLike, openThings, placeFor, useMenu } from './things'

const S = () => useStore.getState()
const base = S().ui
let m: Awaited<ReturnType<typeof getPutting>>
beforeAll(async () => {
  m = await getPutting()
})
beforeEach(() => {
  const p = newProject('Menu')
  const b = p.buildings[0]
  const at = { buildingId: b.id, levelId: b.levels[0].id }
  addRoom(p, b.id, at.levelId, rectPoly(v(0, 0), v(6, 4)), 'kitchen', 'Kitchen')
  useStore.setState({ project: p, past: [], future: [], own: null, said: undefined, ui: { ...base, ...at } })
  closeThings()
})
const chair = () => {
  m.choose('office-chair', ['#334455'])
  return m.putThing({ ...S().ui, x: 3, y: 2 })!
}

describe('the menu of furniture', () => {
  it('comes up with nothing in hand, for the room that is picked if there is one', () => {
    const room = S().project!.buildings[0].levels[0].rooms[0].id
    S().select({ t: 'room', id: room })
    openThings()
    expect(menuUp(S().ui)).toBe(true)
    expect(S().ui).toMatchObject({ panel: 'things', tool: 'select', selection: null, placeLib: undefined })
    expect(useMenu.getState()).toMatchObject({ room, folded: false, typed: '' })
    closeThings()
    expect(menuUp(S().ui)).toBe(false)
    openThings()
    expect(useMenu.getState().room).toBeUndefined()
  })

  it('is back where it had been pushed to once what was looked for is cleared, and not at its first group', () => {
    openThings()
    useMenu.setState({ top: 2400 })
    // what is found is seen from the top, and is pushed along a bit
    expect(placeFor('ket')).toBe(0)
    useMenu.setState({ top: 0 })
    expect(placeFor('kettle')).toBe(0)
    useMenu.setState({ top: 180 })
    expect(placeFor('')).toBe(2400)
    // the next time it is where it is by then, and for another room it begins again
    useMenu.setState({ top: 900 })
    placeFor('chair')
    expect(placeFor('')).toBe(900)
    placeFor('chair')
    openThings()
    expect(placeFor('')).toBe(0)
  })

  it('leaves off working the switches and looking at the wiring diagram', () => {
    S().setUi({ operate: true, diagram: true })
    openThings()
    expect(S().ui).toMatchObject({ operate: false, diagram: false })
  })

  it('stays up while things are put in, and goes with what is in hand', () => {
    openThings()
    const id = chair()
    expect(menuUp(S().ui)).toBe(true)
    expect(justPut()?.id).toBe(id)
    closeThings()
    expect(S().ui).toMatchObject({ tool: 'select', placeLib: undefined, panel: 'none' })
    expect(justPut()).toBeUndefined()
  })

  it('gives way to any other tool, which has nothing out of it in hand', () => {
    openThings()
    chair()
    takeUp('point')
    expect(menuUp(S().ui)).toBe(false)
    expect(S().ui).toMatchObject({ tool: 'point', placeLib: undefined, placeTints: undefined, panel: 'none' })
    // and equipment out of the list is put in by its own tool
    takeUp('asset')
    expect(menuUp(S().ui)).toBe(false)
  })
})

describe('more like one that is there', () => {
  it('takes up the same in the same colours, turned the same way, with the drawing in sight', async () => {
    const id = chair()
    m.turnThing(id)
    closeThings()
    moreLike(id)
    await vi.waitFor(() => expect(S().ui.placeLib).toBe('office-chair'))
    expect(S().ui).toMatchObject({ tool: 'asset', placeTints: ['#334455'], panel: 'things' })
    expect(S().ui.placeTurn).toBeCloseTo(Math.PI / 2)
    expect(useMenu.getState().folded).toBe(true)
    expect(S().project!.assets).toHaveLength(1)
  })

  it('is what the key for another does with a piece of furniture', async () => {
    const id = chair()
    closeThings()
    S().select({ t: 'asset', id })
    expect(another(S().ui.selection)).toBe(true)
    await vi.waitFor(() => expect(S().ui.placeLib).toBe('office-chair'))
  })

  it('is a door or a window just like it, the ready-made one that it is and the colour that it has since been painted', async () => {
    await loadShelf()
    const { buildingId, levelId } = S().ui
    const [red] = partsFor(S().project!, []).filter((x) => x.spec.of === 'door' && x.spec.colour)
    expect(takePart(red.id)).toBe(true)
    const { kind, style, made } = leafOf(red)!
    const level = () => S().project!.buildings[0].levels[0]
    S().mutate((d) => {
      const first = addOpening(d, buildingId, levelId, nextOpening(d, d.buildings[0].levels[0], { x: 1.5, y: 0, angle: 0 }, kind, style, made))!
      first.colour = '#2c4a6e'
      // the last one that was put in is not like it
      addOpening(d, buildingId, levelId, nextOpening(d, d.buildings[0].levels[0], { x: 4.5, y: 4, angle: 0 }, kind, style, { colour: '#ffffff' }))
    })
    S().select({ t: 'opening', id: level().openings[0].id })
    expect(another(S().ui.selection)).toBe(true)
    expect(S().ui).toMatchObject({ tool: 'door', selection: null, placePart: undefined, panel: 'none' })
    const next = inHand(S().ui)!
    const o = nextOpening(S().project!, level(), { x: 4.5, y: 0, angle: 0 }, next.kind, next.style, next.made, next.alone)
    expect(o).toMatchObject({ style, lib: red.id, colour: '#2c4a6e', width: level().openings[0].width, height: level().openings[0].height })
    // any other tool, or the same one taken up afresh, and that is done with
    takeUp('door')
    expect(inHand(S().ui)).toEqual({ kind: 'door', style })
    another({ t: 'opening', id: level().openings[0].id })
    S().setUi({ tool: 'window' })
    expect(inHand(S().ui)?.made).toBeUndefined()
  })

  it('says so when it is not in the library any more', async () => {
    const id = chair()
    S().mutate((d) => void (d.assets[0].lib = 'gone-1'))
    closeThings()
    moreLike(id)
    await vi.waitFor(() => expect(S().said?.text).toMatch(/not in the library any more/))
    expect(S().ui.tool).toBe('select')
  })
})
