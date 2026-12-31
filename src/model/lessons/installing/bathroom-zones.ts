// The zones of a room with a bath or a shower in it, and what may go in each: BS 7671 Section 701, as the app itself holds a build to it
// (src/elec/looks/baths.ts). Where a shower has no tray the zones are measured in another way, which is left to a lesson of its own.

import type { Written } from '../../lessons'

export default {
  title: 'Bathroom zones',
  about: 'Tell which zone a place in a bathroom is in, and what may go there',
  level: 2,
  build: 'home',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'In a bathroom people are wet and have no shoes on, so a shock is far more likely to kill. The room is measured out in zones from the bath, and each has its own rules.',
      warn: 'Isolate every circuit in the room before you open anything. There is often more than one.',
      look: { view: 'plan', building: 'House', floor: 'First floor', room: 'Bathroom' },
      on: [{ t: 'asset', name: 'Bath, 1700, taps on the left' }],
    },
    {
      title: 'What you need',
      words: 'A tape measure, and nothing clever. Measure from the bath, along the floor and up the wall, before you choose where anything goes.',
      show: { t: 'kit', things: ['tape', 'level', 'volts', 'proving-unit', 'lock', 'form'] },
    },
    {
      title: 'The zones, measured',
      words: 'Zone 0 is inside the bath. Zone 1 is over it, up to 2.25 m from the floor, or to the shower head if that is higher. Zone 2 goes 0.6 m further out, all round, to the same height. Everything else is outside the zones, and so is the space under the bath if its panel needs a tool.',
      show: { t: 'parts', of: 'bathroom', lit: ['Zone 0', 'Zone 1', 'Zone 2'] },
    },
    {
      title: 'What may go where',
      words: 'IPX4 means that water splashed at it from any side does no harm. The numbers are on the box and in the maker’s sheet, and they count only when it is fitted the way that sheet says.',
      show: {
        t: 'table',
        rows: [
          ['Zone', 'It may be there if'],
          ['0', 'It is made for it: IPX7, and 12 V at most'],
          ['1', 'IPX4, fixed, and made for it: a shower, a light, a fan'],
          ['2', 'IPX4, the same, and a shaver socket as well'],
        ],
        mark: [3, 2],
      },
    },
    {
      title: 'Sockets and switches',
      words: 'An ordinary socket has to be 2.5 m or more from zone 1. In most bathrooms that means not in the room at all. A light switch goes outside the door as a rule, or is a pull cord: only the cord may hang in the zones.',
      show: { t: 'parts', of: 'bathroom', lit: ['Outside the zones'] },
      ask: {
        q: 'The customer wants a socket for a washing machine, 2 m from the bath. May you?',
        answers: ['No: it is within 2.5 m of zone 1', 'Yes, if it has an RCD', 'Yes, if it is IPX4'],
        right: 1,
        why: 'It is the distance that counts, and an RCD or a splash cover does not change it. Put the machine somewhere else, or outside the room.',
      },
    },
    {
      title: 'This bathroom',
      words: 'The shower is over the bath, so it is in zone 1: it is made for that, and wired in for good. The switches for it and for the fan are high on the wall by the door, well outside zone 2.',
      look: { view: 'plan', building: 'House', floor: 'First floor', room: 'Bathroom' },
      on: [{ t: 'item', name: 'Electric shower 9.0 kW' }, { t: 'item', name: '45 A shower isolator' }],
    },
    {
      title: 'An RCD on all of it',
      words: 'Every circuit in the room is behind a 30 mA RCD, whatever it feeds: the lights, the shower, the fan and a heated towel rail. On this board every circuit has its own.',
      check: 'It goes in under 300 ms at 30 mA. The shower read {read rcd: Electric shower}.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: 'Electric shower' }, { t: 'circuit', name: 'Lights — first floor' }],
    },
    {
      title: 'The pipes and the bonding',
      words: 'Older bathrooms have a bonding wire from pipe to pipe, and to the light and the shower. With a 30 mA RCD on every circuit in the room, and the water and gas bonded where they come in, it may be left out. Until you have proved both, leave what is there alone.',
      show: {
        t: 'table',
        rows: [
          ['It may be left out if', 'You prove it by'],
          ['Every circuit has a 30 mA RCD', 'Testing each one'],
          ['Each of them goes off in time', 'Zs, under the most for it'],
          ['The pipes are bonded', 'A low reading, pipe to earth bar'],
        ],
      },
    },
    {
      title: 'Before you finish',
      words: '- You measured it, and did not guess\n- What is in zones 1 and 2 is IPX4 or better, and is fitted as its sheet says\n- No socket is under 2.5 m from zone 1, but for one for a shaver\n- Every circuit in the room has a 30 mA RCD, and it was tested',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bathroom' },
      on: [{ t: 'item', name: 'Electric shower 9.0 kW' }],
    },
  ],
} satisfies Written
