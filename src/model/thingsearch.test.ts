import { describe, expect, it } from 'vitest'
import { loadShelf, shelfNow } from './library'
import { findThings } from './thingsearch'

describe('finding one', () => {
  // there will be more on the shelf than there is now, and so nothing here goes by all that is found
  const names = (q: string) => findThings(shelfNow().values(), q).map((t) => t.name)
  it('goes by its name, what else it is called, and what it is filed under', async () => {
    await loadShelf()
    expect(names('sofa')[0]).toBe('Sofa, two seats')
    expect(names('settee')).toContain('Sofa, two seats')
    expect(names('office chair')[0]).toBe('Office chair')
    expect(names('telly')[0]).toMatch(/^TV/)
    expect(names('Tables and desks')).toEqual(expect.arrayContaining(['Dining table', 'Desk']))
    expect(names('herringbone')[0]).toMatch(/herringbone/i)
    expect(names('brick')[0]).toMatch(/brick/i)
  })
  it('knows the word that people have for it, where the library has another, before something else that has the word', () => {
    const first = [['couch', /^Sofa/], ['loo', /^Toilet, /], ['loos', /^Toilet, /], ['painting', /^Picture/], ['bath tub', /^Bath, /], ['router', /^Broadband router$/], ['washer', /^Washing machine$/], ['dryer', /^Tumble dryer/], ['pedal bin', /^Bin with a swing lid$/], ['clothes horse', /^Clothes airer$/], ['ironing board', /^Iron on its board$/], ['bookshelf', /^Bookcase/]] as const
    for (const [q, is] of first) expect(names(q)[0], q).toMatch(is)
    // and what it is part of the name of is still found by it
    expect(names('treatment couch')[0]).toBe('Treatment couch')
    expect(names('router')).toContain('Plunge router')
    expect(names('hair dryer')[0]).toBe('Hair dryer')
  })
  it('has the thing that was asked for before what it is made of, and a short word only where another begins with it', () => {
    for (const q of ['leather sofa', 'leather couch', 'fabric sofa']) expect(names(q)[0], q).toMatch(/sofa/i)
    expect(names('leather')[0]).toMatch(/^Leather/)
    // not a magazine rack, nor a propagator
    expect(names('aga')[0]).toMatch(/^Range cooker/)
    expect(names('aga').join()).not.toMatch(/Magazine|Propagator/)
    expect(names('server rack')[0]).toBe('Network switch, 24 ports')
    for (const q of ['xbox', 'playstation', 'nintendo']) expect(names(q)[0], q).toMatch(/^Games console/)
  })
  it('has the plain one before one for a game, though that has the word in it twice', () => {
    expect(names('table')[0]).toBe('Dining table')
    expect(names('swing')[0]).toBe('Swing')
  })
  it('makes nothing of whether it is written as one word or as two', () => {
    for (const [q, is] of [['foot stool', 'Footstool'], ['dart board', 'Dartboard'], ['glasswasher', 'Glass washer'], ['sandpit', 'Sand pit'], ['tool box', 'Tool box'], ['toolbox', 'Tool box']]) expect(names(q)[0], q).toBe(is)
    // the half of it may be a word of three letters
    for (const [q, is] of [['lap top', /^Laptop/], ['drive way', /driveway/i], ['jig saw', /^Jigsaw/], ['mini bus', /^Minibus/], ['sun bed', /^Sunbed/]] as const) expect(names(q)[0], q).toMatch(is)
  })
  it('has all of them for no words, in the order that they come', () => {
    expect(names('')).toEqual([...shelfNow().values()].map((t) => t.name))
    expect(names('  ')).toHaveLength(shelfNow().size)
  })
  it('forgives a letter that is wrong, missing, too many or in the wrong place', () => {
    for (const q of ['offce chair', 'offfice chair', 'ofifce chair', 'oftice chair', 'ofice chair']) expect(names(q)[0], q).toBe('Office chair')
    expect(names('armchiar')[0]).toMatch(/armchair/i)
    expect(names('monitr')[0]).toMatch(/monitor/i)
    expect(names('herringbon')[0]).toMatch(/herringbone/i)
  })
  it('has nothing where there is nothing like it, and no slip is forgiven in a word too short to be sure of', () => {
    expect(names('zeppelin')).toEqual([])
    expect(names('xq')).toEqual([])
    expect(names('<script>')).toEqual([])
    expect(findThings([], 'sofa')).toEqual([])
  })

  const LIST = [
    ['Garden corner sofa with a table', 'settee rattan patio', 'Garden'],
    ['Table lamp', 'light shade', 'Lamps'],
    ['Café table and two chairs', 'bistro', 'Garden'],
    ['Corner sofa, left', 'settee couch', 'Seating'],
    ['Sofa with a chaise end, left', 'settee couch', 'Seating'],
    ['Sofa, two seats', 'settee couch', 'Seating'],
    ['Dining table', 'kitchen', 'Tables and desks'],
    ['Office chair', 'desk swivel castors arms', 'Seating'],
  ].map(([name, words, group]) => ({ name, words, group }))
  const found = (q: string) => findThings(LIST, q).map((t) => t.name)
  it('has what is one before what has one or is for one, and the plain one first', () => {
    expect(found('sofa')).toEqual(['Sofa, two seats', 'Sofa with a chaise end, left', 'Corner sofa, left', 'Garden corner sofa with a table'])
    expect(found('sof')).toEqual(found('sofa'))
    expect(found('table')).toEqual(['Dining table', 'Café table and two chairs', 'Table lamp', 'Garden corner sofa with a table'])
    expect(found('tables')[0]).toBe('Dining table')
    // and whatever is called just that before all of them
    expect(found('corner sofa, left')[0]).toBe('Corner sofa, left')
    expect(found('chair')[0]).toBe('Office chair')
  })
  it('forgives a slip in the start of a word, while the rest of it is still to be typed', () => {
    for (const q of ['kithc', 'kicth', 'kitvh', 'kiitch']) expect(found(q), q).toEqual(['Dining table'])
  })
  it('goes by the words that say something, and not by those between them', () => {
    expect(found('chair with arms')).toEqual(['Office chair'])
    expect(found('an ofice chair for my desk')).toEqual(['Office chair'])
    expect(found('a table for the kitchen')).toEqual(['Dining table'])
    // but with nothing else to go by, it goes by those
    expect(found('with')).toEqual(['Garden corner sofa with a table', 'Sofa with a chaise end, left'])
  })
  it('finds what has an accent for those who do not type one, and for those who do', () => {
    for (const q of ['cafe', 'café', 'CAFÉ TABLE', 'cafe\u0301 table', 'cafe tabel']) expect(found(q)[0], q).toBe('Café table and two chairs')
  })
  it('takes no more of what is put in the box than anybody would type', () => {
    expect(found('sofa '.repeat(30_000))).toEqual(found('sofa'))
    expect(found('x'.repeat(100_000))).toEqual([])
  })
})
