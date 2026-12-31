import { describe, expect, it } from 'vitest'
import { POINT_KINDS, kindName } from './catalog'
import { findKinds, meansBoard, pickedToo } from './itemsearch'

const first = (q: string) => findKinds(q)[0]?.id
const ids = (q: string) => findKinds(q).map((k) => k.id)

describe('finding an item by what people call it', () => {
  it.each([
    ['spotlight', 'downlight'],
    ['spots', 'downlight'],
    ['wifi', 'wap'],
    ['wi-fi', 'wap'],
    ['phone', 'phone'],
    ['telly', 'tv'],
    ['aerial', 'tv'],
    ['fused spur', 'fcu'],
    ['spur', 'fcu'],
    ['shower switch', 'pull-cord-45'],
    ['45a pull cord', 'pull-cord-45'],
    ['double socket', 'socket2'],
    ['sockets', 'socket2'],
    ['strip light', 'strip-light'],
    ['bell', 'doorbell'],
    ['break glass', 'call-point'],
    ['extractor', 'extractor'],
    ['light switches', 'switch1'],
    ['car charger', 'ev'],
    ['burglar alarm', 'alarm-panel'],
    ['cat6', 'data'],
    ['room stat', 'thermostat'],
    ['3 pole', 'fan-isolator'],
    ['earth spike', 'earth-rod'],
    ['storage heater', 'heater'],
    ['boiling tap', 'water-heater'],
    ['hot tub', 'isolator'],
    ['cooker hood', 'cooker-hood'],
  ])('“%s” finds it first', (q, id) => expect(first(q)).toBe(id))

  it('finds all the ways there are of doing something', () => {
    expect(ids('washing machine')).toEqual(expect.arrayContaining(['socket-appliance', 'grid-switch', 'flex-outlet']))
    expect(ids('cooker point').slice(0, 2).sort()).toEqual(['cooker-outlet', 'cooker-switch'])
    expect(ids('two way')).toContain('switch-2way')
    expect(ids('heating controls')).toEqual(expect.arrayContaining(['thermostat', 'timer', 'wiring-centre']))
    expect(ids('stairs')).toEqual(expect.arrayContaining(['switch-2way', 'switch-int']))
  })

  it('finds each by its own name before anything else', () => {
    for (const k of POINT_KINDS) for (const n of [k.label, kindName(k.id)]) expect(kindName(first(n)), n).toBe(kindName(k.id))
  })

  it('wants every word, and finds nothing for what there is none of', () => {
    expect(ids('outdoor socket')).not.toContain('socket2')
    expect(ids('dishwasher shaver')).toEqual([])
    expect(ids('qwerty')).toEqual([])
    expect(ids('  ')).toEqual([])
    // two letters in the middle of a word are not what was meant
    expect(ids('tv')).not.toContain('switch1')
  })

  it('finds both sorts of fused connection unit by the letters, and either by which it is', () => {
    expect(ids('fcu')).toEqual(['fcu', 'fcu-unsw'])
    expect(ids('unswitched fcu')).toEqual(['fcu-unsw'])
    expect(first('switched fcu')).toBe('fcu')
  })

  it('finds what is one word where it is typed as two, however short they are', () => {
    for (const q of ['key pad', 'Key pads', 'keypad']) expect(ids(q), q).toEqual(['keypad'])
    expect(first('under work top')).toBe('socket-appliance')
  })

  it('knows when it is the board that is looked for', () => {
    for (const q of ['cu', 'consumer unit', 'fuse box', 'Fuseboard', 'db', 'distribution board', 'board']) expect(meansBoard(q), q).toBe(true)
    for (const q of ['socket', 'cupboard light', 'shower', 'cur', 'light switch', '']) expect(meansBoard(q), q).toBe(false)
  })
})

describe('what was picked lately', () => {
  it('is kept newest first, without what is in the tray anyway', () => {
    let had: string[] | undefined
    for (const k of ['isolator', 'socket2', 'hob', 'isolator', 'lamp-post']) had = pickedToo(had, k)
    expect(had).toEqual(['isolator', 'hob'])
    // picked again and again, there is nothing new to keep
    expect(pickedToo(had, 'isolator')).toBe(had)
    for (const k of POINT_KINDS) had = pickedToo(had, k.id)
    expect(had).toHaveLength(8)
  })
})
