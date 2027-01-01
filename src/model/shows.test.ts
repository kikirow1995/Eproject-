// The drawings of a lesson: each is asked for in words, and what it cannot draw is said and not drawn wrong. Then every one of them is drawn, with
// all that it can have in it, and gone over for anything that would come out as nonsense. The app's own buttons are held to the app.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PICTURE, tight } from '../learn/Fingers'
import Drawing from '../learn/Show'
import { POINT_KIND } from './catalog'
import { readLesson } from './lessons'
import { ARCS, BUTTONS, CODES, CUTAWAYS, DIALS, type Fitting, FITS, FITTINGS, neutralOf, PATHS, readsRight, RING_STEPS, SHOWS, sayShow, type Show, THINGS, TONES, TURNS, WORDS_READ } from './shows'

const names = <T extends object>(x: T) => Object.keys(x) as (keyof T & string)[]
/** One slide with this on it, and nothing else that is wrong. */
const read = (show: unknown) => {
  const { lesson, wrong } = readLesson({ title: 'A', about: 'B', sort: 'testing', level: 1, build: 'home', slides: Array.from({ length: 6 }, () => ({ title: 'A', words: 'B', show })) })
  return { show: lesson?.slides[0].show, wrong: wrong.map((x) => x.replace(/^Slide \d+: /, ''))[0] }
}

/** Every kind of drawing, with as much in it as there can be and with as little. */
const EVERY: Show[] = [
  ...names(DIALS).flatMap((dial): Show[] => [{ t: 'meter', dial }, { t: 'meter', dial, at: '500 V', reads: `Over 999 ${DIALS[dial].unit[0]}`, good: false, leads: TONES.slice(0, 3).map((tone) => ({ to: 'The other end of leg two', tone })) }]),
  ...names(FITTINGS).flatMap((of): Show[] => [{ t: 'terminals', of }, full(of)]),
  ...names(RING_STEPS).flatMap((step): Show[] => [{ t: 'ring', step }, { t: 'ring', step, of: 'cpc', broken: 'cpc' }, { t: 'ring', step, of: 'neutral', broken: 'neutral' }]),
  ...names(PATHS).flatMap((of): Show[] => [{ t: 'path', of }, { t: 'path', of, broken: 'pen' }, { t: 'path', of, broken: 'cpc' }, { t: 'path', of, broken: 'neutral' }]),
  { t: 'halve', of: 2 },
  { t: 'halve', of: 14, what: 'light', ends: ['Board', 'Far end'], left: [3, 14], cut: 13, reads: ['Over 999 MΩ', '0.01 MΩ'], bad: 2, found: 14 },
  { t: 'halve', of: 6, reads: ['0.4 MΩ'], bad: 1 },
  { t: 'scale', marks: [{ name: 'Read', at: '0.68 Ω' }] },
  { t: 'scale', marks: [{ name: 'Expected', at: '0.68 Ω' }, { name: 'The garage sockets', at: '0.7 Ω', good: true }, { name: 'Read', at: '1,320 Ω', good: false }], most: { name: '0.8 of what it may be', at: '1.75 Ω' }, least: { name: 'The least', at: '0 Ω' } },
  // a figure that nobody has looked up yet has no place on the line, and the line is drawn without it
  { t: 'scale', marks: [{ name: 'Read', at: '{read zs: Cooker}' }], most: { name: 'The most', at: '{max read: Cooker}' } },
  ...(['off', 'on'] as const).flatMap((earth): Show[] => [{ t: 'origin', earth }, { t: 'origin', earth, dial: 'pfc', reads: '1.28 kA', good: true }]),
  { t: 'turning' },
  ...names(TURNS).map((way): Show => ({ t: 'turning', way })),
  { t: 'phases', amps: [0, 0, 0] },
  { t: 'phases', amps: [12.5, 999, 0], fuse: 100 },
  ...(['AC', 'A', 'F', 'B'] as const).map((type): Show => ({ t: 'waves', type })),
  ...names(ARCS).map((of): Show => ({ t: 'arc', of })),
  ...Array.from({ length: Math.ceil(names(THINGS).length / 8) }, (_, i): Show => ({ t: 'kit', things: names(THINGS).slice(i * 8, i * 8 + 8) })),
  { t: 'kit', things: ['lock'] },
  ...names(CUTAWAYS).flatMap((of): Show[] => [{ t: 'parts', of }, { t: 'parts', of, lit: [CUTAWAYS[of].parts[0]] }, { t: 'parts', of, lit: [...CUTAWAYS[of].parts] }]),
  { t: 'table', rows: [['A', 'B'], ['1', '2']] },
  { t: 'table', rows: Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => `Something of some length ${i}${j}`)), mark: [2, 3] },
  ...names(CODES).map((code): Show => ({ t: 'code', code, words: 'There is no cover on the board in the garage, and what is live can be touched' })),
  ...BUTTONS.map((k): Show => ({ t: 'press', keys: [k] })),
  { t: 'press', keys: ['Model', 'Build', 'Observation', 'Quick fill'] },
  { t: 'draw', rooms: [{ name: 'Hall', x: 0, y: 0, w: 1.8, d: 4 }], finger: 'room' },
  { t: 'draw', rooms: [{ name: 'Living room', x: 0, y: 0, w: 4.5, d: 4 }, { name: 'Hall', x: 4.5, y: 0, w: 1.8, d: 4 }], fit: names(FITS).map((what, i) => ({ what, room: 'Living room', wall: (['top', 'right', 'bottom', 'left'] as const)[i % 4], at: 0.4 })), finger: 'fit' },
  { t: 'draw', rooms: [{ name: 'Kitchen', x: -3, y: 2, w: 0.5, d: 60 }], fit: [{ what: 'board', room: 'Kitchen', wall: 'left' }, { what: 'socket', room: 'Kitchen', wall: 'top' }, { what: 'light', room: 'Kitchen' }], finger: 'cable' },
]
function full(of: Fitting): Show {
  const there = FITTINGS[of].terminals
  return { t: 'terminals', of, cores: there.slice(0, 12).map((to, i) => ({ from: ['From the board', 'To the light', 'To the switch'][i % 3], to, tone: TONES[i % 6], ...(i % 2 ? { sleeve: 'brown' as const } : {}), ...(i === 2 ? { off: true as const } : {}) })), links: [[there[0], there[1]]], probes: [there[0], there[1]], reads: '0.38 Ω', good: true }
}

describe('what is in the hands', () => {
  it('is read as it was written, every one of them, and said in words for whoever cannot see it', () => {
    for (const s of EVERY) {
      expect([s, read(s)]).toEqual([s, { show: s, wrong: undefined }])
      const said = sayShow(s)
      expect([s, said.length > 4, said]).toEqual([s, true, expect.not.stringMatching(/undefined|NaN|\[object/)])
    }
  })

  it('is drawn, with nothing in it that is not a number where a number has to be', () => {
    const sums = { r1: 0.76, rn: 0.76, r2: 1.24, ze: 0.35, far1: 0.4, far2: 0.6, zs: 1.35, supply: 'TN-C-S' }
    for (const show of EVERY)
      for (const more of [{}, { still: true, sums }]) {
        const svg = renderToStaticMarkup(createElement(Drawing, { show, ...more }))
        expect([show, svg.length > 200, svg.match(/NaN|undefined|Infinity|\[object/)?.[0]]).toEqual([show, true, undefined])
        // on a phone nothing smaller than this can be read
        for (const [, n] of svg.matchAll(/font-size[:=]"?\s*([\d.]+)/g)) if (Number(n) > 1) expect([sayShow(show), Number(n)]).toEqual([sayShow(show), Math.max(6, Number(n))])
      }
  })

  it('is said to be wrong where there is no such thing, with what there is', () => {
    const wrong: [unknown, RegExp][] = [
      [{ t: 'film' }, /t: one of meter, terminals/],
      [{ t: 'meter', dial: 'Ohms' }, /dial: one of volts/],
      [{ t: 'meter', dial: 'rcd', reads: '0.4 Ω' }, /reads in ms or mA/],
      [{ t: 'meter', dial: 'volts', range: 4 }, /nothing is known of range/],
      [{ t: 'terminals', of: 'socket', cores: [{ from: 'Leg 1', to: 'COM', tone: 'brown' }] }, /has no terminal COM\. It has L, N, E/],
      [{ t: 'terminals', of: 'socket', cores: [{ from: 'Leg 1', to: 'L', tone: 'pink' }] }, /tone: one of brown/],
      [{ t: 'terminals', of: 'socket', cores: Array.from({ length: 13 }, () => ({ from: 'A', to: 'L', tone: 'brown' })) }, /12 at the most/],
      [{ t: 'halve', of: 20 }, /2 to 14/],
      [{ t: 'halve', of: 6, left: [4, 9] }, /from 1 to 6/],
      [{ t: 'halve', of: 6, left: [1, 3], cut: 3 }, /after which one, from 1 to 2/],
      [{ t: 'halve', of: 6, reads: ['0.4 MΩ', '1 MΩ'] }, /one with no cut/],
      [{ t: 'halve', of: 6, cut: 3, reads: ['low'] }, /not what a tester says/],
      [{ t: 'scale', marks: [] }, /from 1 to 3/],
      [{ t: 'scale', marks: [{ name: 'Read', at: 'low' }] }, /at is a figure/],
      [{ t: 'scale', marks: [{ name: 'Read', at: '1 Ω', colour: 'red' }] }, /nothing is known of colour/],
      [{ t: 'origin', earth: 'loose' }, /earth: one of off, on/],
      [{ t: 'origin', earth: 'on', dial: 'pfc', reads: '0.2 Ω' }, /it reads in kA/],
      [{ t: 'turning', way: 'left' }, /way: one of right, wrong/],
      [{ t: 'phases', amps: [10, 40] }, /from 0 to 999/],
      [{ t: 'phases', amps: [10, 40, 10], fuse: 0 }, /from 1 to 999/],
      [{ t: 'waves', type: 'S' }, /type: one of AC, A, F, B/],
      [{ t: 'arc', of: 'loud' }, /of: one of loose, damaged/],
      [{ t: 'kit', things: ['hammer drill'] }, /there is no hammer drill\. There is tester/],
      [{ t: 'kit', things: [] }, /from 1 to 8/],
      [{ t: 'parts', of: 'joist', lit: ['Nails'] }, /has no Nails\. It has Holes/],
      [{ t: 'table', rows: [['a', 'b'], ['c']] }, /the same number of cells/],
      [{ t: 'table', rows: [['a', 'b'], ['c', 'd']], mark: [3, 1] }, /of a cell that there is/],
      [{ t: 'code', code: 'C4', words: 'x' }, /code: one of C1/],
      [{ t: 'press', keys: ['Print'] }, /there is no button Print\. There is Home/],
      [{ t: 'draw', rooms: [{ name: 'Hall', x: 0, y: 0, w: 0, d: 3 }] }, /half a metre at the least/],
      [{ t: 'draw', rooms: [{ name: 'Hall', x: 0, y: 0, w: 2, d: 3 }], fit: [{ what: 'door', room: 'Hall' }] }, /say which wall the door is in/],
      [{ t: 'draw', rooms: [{ name: 'Hall', x: 0, y: 0, w: 2, d: 3 }], fit: [{ what: 'light', room: 'Loft' }] }, /there is no room Loft in rooms/],
      [{ t: 'draw', rooms: [{ name: 'Hall', x: 0, y: 0, w: 2, d: 3 }], finger: 'cable' }, /there is nothing in fit for it/],
    ]
    for (const [show, why] of wrong) expect([show, read(show).wrong]).toEqual([show, expect.stringMatching(why)])
  })

  it('has a tester say only what one set to that would', () => {
    expect(readsRight('low-ohms', '0.76 Ω')).toBe(true)
    expect(readsRight('insulation', 'Over 999 MΩ')).toBe(true)
    expect(readsRight('insulation', '999 Ω')).toBe(false)
    expect(readsRight('rcd', '18 ms')).toBe(true)
    expect(readsRight('volts', 'about right')).toBe(false)
    for (const x of WORDS_READ) expect(readsRight('volts', x)).toBe(true)
  })

  it('brings back down the neutral what three lines do not carry alike', () => {
    for (const [amps, back] of [[[20, 20, 20], 0], [[10, 40, 10], 30], [[0, 0, 25], 25], [[0, 0, 0], 0]] as [[number, number, number], number][]) expect([amps, neutralOf(amps)]).toEqual([amps, back])
  })

  it('has in its rules everything that can be asked for', () => {
    for (const [k, of] of [['meter', names(DIALS)], ['terminals', names(FITTINGS)], ['ring', names(RING_STEPS)], ['path', names(PATHS)], ['kit', names(THINGS)], ['parts', names(CUTAWAYS)], ['code', names(CODES)], ['press', BUTTONS], ['draw', names(FITS)]] as const) for (const x of of) expect([k, SHOWS[k].rule]).toEqual([k, expect.stringContaining(x)])
  })
})

describe('the app’s own buttons', () => {
  it('are on the app, by the words that are on them', () => {
    const src = ['src/App.tsx', 'src/features/Dock.tsx', 'src/features/ModelTab.tsx', 'src/features/ScenePanel.tsx', 'src/certs/CertEditor.tsx'].map((f) => readFileSync(f, 'utf8')).join('\n')
    const on = new Set([...src.matchAll(/\blabel: '([^']+)'/g), ...src.matchAll(/^\s*(?:<[^>]+>[^<]*<\/span>)?([A-Z][A-Za-z ]+)\s*$/gm), ...src.matchAll(/<span>([A-Z][A-Za-z ]+)<\/span>/g), ...src.matchAll(/: '([A-Z][a-z]+ [a-z]+)'\}/g)].map((m) => m[1].trim()))
    expect(BUTTONS.filter((b) => !on.has(b))).toEqual([])
  })
  it('have the picture that is on them, but for the three that are only a word', () => {
    expect(BUTTONS.filter((b) => !PICTURE[b])).toEqual(['Plan', '3D', 'Walk'])
    // and each word goes on one line
    expect(tight(BUTTONS)).toEqual([])
  })
  it('put in a room only what is in the catalogue', () => {
    for (const [what, kind] of Object.entries(FITS)) if (kind) expect([what, !!POINT_KIND[kind]]).toEqual([what, true])
  })
})
