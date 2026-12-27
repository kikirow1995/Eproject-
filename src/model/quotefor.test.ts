import { beforeEach, describe, expect, it } from 'vitest'
import { takeOffWish } from './actions'
import { placeAuto } from './auto'
import { takeOff } from './materials'
import { addBoard, addRoom, newProject, removePoint } from './ops'
import { papersOf, setQuoteStep } from './papers'
import { placeWish, wishesOn } from './placing'
import { proposedRows } from './proposed'
import { defaultTrade, included, priceUp, quoteRows } from './quote'
import { addProposal, changeWish, paperOf, setProposed, toPutOn, unquoted, waitingPaper } from './quotefor'
import { clientCopy } from './share'
import { useStore } from './store'
import type { Project, Quote } from './types'
import { OTHER, isMine, settleWishes, stillWished, wantOf, wishesOf } from './wishes'

const S = () => useStore.getState()
const P = () => S().project!
const box = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
]
const at = (p: Project, x: number, y: number, h = 0.45) => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y, h, angle: 0 })
/** A kitchen and a hall, with a board, two sockets on a ring and a light. */
function house(): Project {
  const p = newProject('House')
  const b = p.buildings[0]
  addRoom(p, b.id, b.levels[0].id, box(0, 0, 5, 4), 'kitchen')
  addRoom(p, b.id, b.levels[0].id, box(5, 0, 3, 4), 'hall')
  addBoard(p, at(p, 7.9, 2, 1.8))
  for (const [k, x, y] of [['socket2', 1, 0.05], ['socket2', 4, 0.05], ['light', 2.5, 2]] as const) placeAuto(p, k, at(p, x, y))
  return p
}
const open = (p: Project) => useStore.setState({ project: p, own: null, past: [], future: [], coalesceKey: undefined, dirty: false, ui: { ...S().ui, buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, selection: null, tool: 'select', wishFor: undefined, autoWire: true } })
const T = { ...defaultTrade(), prices: { 'item:socket2': { cost: 5, mins: 30 } } }
const quote = (ids = wishesOf(P()).map((w) => w.id)): Quote => {
  S().mutate((d) => void addProposal(d, ids, T))
  return papersOf(P()).at(-1)!
}
const last = () => papersOf(P()).at(-1)!
const said = (q = last()) => included(P(), q, priceUp(P(), q, T.prices)).split('\n')
const items = (q = last()) => Object.fromEntries(quoteRows(P(), q).filter((r) => r.group === 'item').map((r) => [r.key, r.qty]))

describe('work an electrician shows on the drawing to price it', () => {
  beforeEach(() => open(house()))

  it('is not on the drawing, and is theirs to move, change and take off', () => {
    const was = [P().points, P().cables]
    placeWish('socket2', at(P(), 2, 0.05))
    expect([P().points, P().cables]).toEqual(was)
    const [w] = wishesOf(P())
    expect(isMine(P(), w)).toBe(true)
    takeOffWish(w.id)
    expect(P().wishes).toBeUndefined()
    S().undo()
    expect(wishesOf(P())).toHaveLength(1)
  })

  it('is priced with the cable it takes, and with nothing that is there already', () => {
    placeWish('socket2', at(P(), 2, 0.05))
    placeWish('socket2', at(P(), 3, 0.05))
    placeWish('light', at(P(), 6.5, 2))
    const q = quote()
    expect(items(q)).toEqual({ 'item:socket2': 2, 'item:light': 1 })
    const cable = quoteRows(P(), q).filter((r) => r.group === 'cable')
    expect(cable.length).toBeGreaterThan(0)
    const all = takeOff(P()).filter((r) => r.group === 'cable').reduce((a, r) => a + r.qty, 0)
    expect(cable.reduce((a, r) => a + r.qty, 0)).toBeLessThan(all)
    // the materials of the two sockets, and time for all of it
    const sum = priceUp(P(), q, T.prices)
    expect(sum.cost).toBe(10)
    expect(sum.hours).toBeGreaterThanOrEqual(1.5)
  })

  it('takes a circuit of its own where that is what it is wired on', () => {
    placeWish('ev', at(P(), 1, 0.05))
    quote()
    expect(quoteRows(P(), last()).filter((r) => r.group === 'device')).toHaveLength(1)
    expect(said()).toContain('Circuits: a new circuit from the board')
  })

  it('comes to the same once it is on the drawing', () => {
    placeWish('socket2', at(P(), 2, 0.05))
    placeWish('ev', at(P(), 1, 0.05))
    quote()
    const was = quoteRows(P(), last())
    wishesOn(toPutOn(P(), last()).map((w) => w.id))
    expect(wishesOf(P())).toEqual([])
    const now = quoteRows(P(), last())
    expect(now.map((r) => r.key)).toEqual(was.map((r) => r.key))
    expect(now.filter((r) => r.group !== 'cable')).toEqual(was.filter((r) => r.group !== 'cable'))
    for (const [i, r] of now.entries()) expect(Math.abs(r.qty - was[i].qty)).toBeLessThanOrEqual(1)
  })

  it('is over with once it has been put on and taken off again', () => {
    placeWish('socket2', at(P(), 2, 0.05))
    const { id } = wishesOf(P())[0]
    wishesOn([id])
    S().mutate((d) => removePoint(d, d.wishes![0].got!))
    expect(wishesOf(P())).toEqual([])
  })

  it('says what goes where', () => {
    placeWish('socket2', at(P(), 2, 0.05))
    placeWish('socket2', at(P(), 3, 0.05))
    placeWish('light', at(P(), 6.5, 2))
    quote()
    expect(said().slice(0, 2)).toEqual(['Kitchen: 2 double sockets', 'Hall: 1 ceiling light'])
    // one more charged for than is shown is said with its sort
    S().mutate((d) => void (papersOf(d).at(-1)!.qty = { 'item:socket2': 3 }))
    expect(said()).toContain('Sockets and power: 3 double sockets')
    S().mutate((d) => void (papersOf(d).at(-1)!.skip = ['item:socket2']))
    expect(said().join()).not.toMatch(/socket/)
  })

  it('has a line for anything in their own words, which goes with it', () => {
    placeWish(OTHER, at(P(), 2, 2))
    const { id } = wishesOf(P())[0]
    expect(unquoted(P())).toEqual([])
    S().mutate((d) => changeWish(d, id, (w) => void (w.words = 'Move the cooker switch')))
    expect(unquoted(P())).toHaveLength(1)
    quote()
    expect(last().lines).toMatchObject([{ id, text: 'Move the cooker switch, Kitchen', qty: 1, price: 0 }])
    S().mutate((d) => changeWish(d, id, (w) => void (w.words = 'Move the cooker switch\nto the left')))
    expect(last().lines[0].text).toBe('Move the cooker switch, Kitchen: to the left')
    // what was typed on the quote itself stands
    S().mutate((d) => void (papersOf(d)[0].lines[0].text = 'Cooker switch'))
    S().mutate((d) => changeWish(d, id, (w) => void (w.words = 'Something else')))
    expect(last().lines[0].text).toBe('Cooker switch')
    S().mutate((d) => setProposed(d, papersOf(d)[0], id, false))
    expect(last().lines).toEqual([])
  })

  it('goes off the quote when it is taken off the drawing, until the quote has gone', () => {
    placeWish('socket2', at(P(), 2, 0.05))
    placeWish('light', at(P(), 6.5, 2))
    quote()
    const [a, b] = wishesOf(P())
    takeOffWish(a.id)
    expect(last().proposes).toEqual([b.id])
    expect(last().title).toBe('Ceiling light')
    S().mutate((d) => setQuoteStep(d, papersOf(d)[0], 'sent', priceUp(d, papersOf(d)[0], T.prices), T))
    const total = priceUp(P(), last(), T.prices).total
    const words = said()
    takeOffWish(b.id)
    expect(last().proposes).toEqual([b.id])
    expect(priceUp(P(), last(), T.prices).total).toBe(total)
    expect(said()).toEqual(words)
  })

  it('knows what is on no quote yet, and which quote can take more', () => {
    placeWish('socket2', at(P(), 2, 0.05))
    expect(waitingPaper(P())).toBeUndefined()
    const q = quote()
    placeWish('light', at(P(), 6.5, 2))
    expect(unquoted(P()).map((w) => w.kind)).toEqual(['light'])
    expect(waitingPaper(P())?.id).toBe(q.id)
    expect(paperOf(P(), wishesOf(P())[0].id)?.id).toBe(q.id)
    S().mutate((d) => setQuoteStep(d, papersOf(d)[0], 'sent', priceUp(d, papersOf(d)[0], T.prices), T))
    expect(waitingPaper(P())).toBeUndefined()
  })

  it('leaves out a length typed for the whole of a circuit', () => {
    S().mutate((d) => void d.circuits.forEach((c) => (c.lengthOverride = 40)))
    placeWish('light', at(P(), 6.5, 2))
    quote()
    expect(quoteRows(P(), last()).some((r) => r.group === 'cable')).toBe(true)
  })

  it('takes next to no time to count, even for a lot of them', () => {
    for (let i = 0; i < 40; i++) placeWish(i % 2 ? 'socket2' : 'light', at(P(), 0.3 + (i % 20) * 0.22, i % 2 ? 0.05 : 1 + i / 20))
    const t = performance.now()
    proposedRows(P(), wishesOf(P()).map((w) => w.id))
    expect(performance.now() - t).toBeLessThan(1500)
  })
})

describe('what a customer sees of it', () => {
  const by = { name: 'Us', phone: '', email: '', website: '', logo: '' }
  beforeEach(() => {
    open(house())
    placeWish('socket2', at(P(), 2, 0.05))
    placeWish('light', at(P(), 6.5, 2))
    quote([wishesOf(P())[0].id])
  })
  const send = (to: 'sent' | 'declined' | 'accepted' = 'sent') => S().mutate((d) => setQuoteStep(d, papersOf(d)[0], to, priceUp(d, papersOf(d)[0], T.prices), T))

  it('is what is on a quote that they have been sent, and nothing else', () => {
    expect(clientCopy(P(), by).wishes).toBeUndefined()
    send()
    const c = clientCopy(P(), by)
    expect(c.wishes).toMatchObject([{ kind: 'socket2', offer: { paper: last().id, no: last().number } }])
    expect(isMine(c, c.wishes![0])).toBe(false)
    expect(JSON.stringify(c)).not.toContain('proposes')
    send('declined')
    expect(clientCopy(P(), by).wishes).toBeUndefined()
  })

  it('stays with what they asked for themselves when a newer copy comes', () => {
    send()
    const now = clientCopy(P(), by)
    const mine = { id: 'mine', kind: 'light', ...at(P(), 1, 1) }
    const old = { id: 'old', kind: 'light', ...at(P(), 1, 2), offer: { paper: 'gone', no: 'Q1' } }
    expect(stillWished([mine, old], now)?.map((w) => w.id)).toEqual(['mine', now.wishes![0].id])
    // one they asked for, and are now being quoted for, is both
    const theirs = { ...now.wishes![0], ask: 'r1', offer: undefined }
    const both = stillWished([theirs], now)!
    expect(both).toMatchObject([{ ask: 'r1', offer: { no: last().number } }])
    const copy = { ...now, wishes: both } as Project
    settleWishes(copy, [{ id: 'r1', wants: [wantOf(copy, both[0])], gone: false }])
    expect(copy.wishes).toMatchObject([{ ask: 'r1', offer: { no: last().number } }])
  })
})
