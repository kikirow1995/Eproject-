// AFDDs: the two arcs that they are there for, where BS 7671 421.1.7 asks for them and where it only advises them, how one is wired, and how it is
// tried (643.10). There is none on this build, which is what its schedule says. Which light means what is the maker's to say, and not ours.

import type { Written } from '../../lessons'

const RINGS = ['Sockets — ground floor', 'Sockets — first floor'] as const

export default {
  title: 'AFDDs: what and where',
  about: 'What an AFDD sees that a breaker and an RCD do not, where one has to be fitted, how it is wired, and how it is tried',
  level: 2,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'A loose screw, or a broken core in a flex, can spark for months. That is an arc, and it can set fire to dust and wood. The current is only what the heater takes, so a breaker sees nothing odd. None goes to earth, so nor does an RCD. An AFDD knows an arc by its shape.',
      show: { t: 'arc', of: 'loose' },
    },
    {
      title: 'The other sort of arc',
      words: 'This one is from line to neutral, through insulation that is damaged: a nail, a staple hit too hard, a flex under the leg of a bed. It takes more current. It may still not be enough for the breaker, or not for long enough.',
      show: { t: 'arc', of: 'damaged' },
    },
    {
      title: 'Where it has to be',
      words: 'This is for new circuits, on one phase, with sockets on them, up to 32 A: 421.1.7. An HMO is a home shared by people who are not one family. You may fit one anywhere else as well. Old circuits that you only come to inspect do not need them.',
      show: {
        t: 'table',
        rows: [
          ['The building', 'An AFDD on its sockets'],
          ['High-rise flats, HMOs, student blocks and care homes', 'Has to be there'],
          ['Any other', 'Is advised, and the customer decides'],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'This house',
      words: 'One family lives here, so it is advised and no more, and this board has none. Tell the customer what they do and what they cost, and write down what was decided.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [
        { t: 'circuit', name: RINGS[0] },
        { t: 'circuit', name: RINGS[1] },
      ],
      ask: {
        q: 'It is to be let by the room, to five people who share the kitchen, and it is getting a new board. What needs an AFDD?',
        answers: ['Nothing: it is still a house', 'Every circuit in it', 'The circuits with sockets on, up to 32 A'],
        right: 3,
        why: 'A house let in rooms is on the list. The rule is for the sockets, as that is where the flexes and the plugs are. The garage has sockets too.',
      },
    },
    {
      title: 'Where it goes',
      words: 'In the board, at the start of the circuit. Most are one with the breaker and the RCD, and are wired just as an RCBO is: line and neutral of that circuit both go in it. Use the one that the maker of the board makes for it.',
      show: {
        t: 'terminals',
        of: 'rcbo',
        cores: [
          { from: 'Busbar', to: 'L in', tone: 'brown' },
          { from: 'To the sockets', to: 'L out', tone: 'brown' },
          { from: 'To the sockets', to: 'N out', tone: 'blue' },
          { from: 'To the neutral bar', to: 'N lead', tone: 'blue' },
          { from: 'To the earth bar', to: 'FE lead', tone: 'green' },
        ],
      },
    },
    {
      title: 'What is on its front',
      words: 'Look for the number first. Then keep the sheet that comes in the box: only that tells you what its light means.',
      show: {
        t: 'table',
        rows: [
          ['On the front', 'It tells you'],
          ['BS EN 62606', 'It is an AFDD'],
          ['A test button, or none', 'With none, it tests itself'],
          ['A light', 'That all is well, or what it went off for'],
        ],
      },
    },
    {
      title: 'Test it',
      words: 'There is no reading to take. If it has a button, press it: it goes off, and it comes back on when you switch it. If it has none, it tests itself when it is switched on. Look at the light, and hold it against the sheet.\nThe RCD in it is timed as any other.',
      look: { view: 'board', board: 'Consumer unit' },
    },
    {
      title: 'Wires out for insulation',
      words: 'There are electronics in it. Test the insulation of the cable with its line and neutral out of the AFDD, or you test the AFDD, and may ruin it. R1+R2, Zs and the rest are as ever.',
      show: {
        t: 'terminals',
        of: 'rcbo',
        cores: [
          { from: 'Busbar', to: 'L in', tone: 'brown' },
          { from: 'To the sockets', to: 'L out', tone: 'brown', off: true },
          { from: 'To the sockets', to: 'N out', tone: 'blue', off: true },
        ],
      },
    },
    {
      title: 'When one goes off',
      words: 'Look at its light, and write down what it says. Unplug everything, and switch on. If it holds, plug things in one at a time: an old drill, a worn flex. If not, isolate, and look at every terminal.',
      warn: 'When an AFDD trips, never put a plain breaker in its place. It may have found the fire before it starts.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RINGS[0] }],
    },
    {
      title: 'Write it down',
      words: 'Each circuit has a box for the button of its AFDD, the last one before the remarks. It gets a tick, or N/A where there is no AFDD, as here. Never leave it empty.',
      look: { view: 'certificate', form: 'eic', find: 'Remarks' },
    },
    {
      title: 'Before you finish',
      words: '- You asked who lives there, and how\n- Every circuit that needs an AFDD has one\n- Each was pressed, or its light looked at, as its maker says\n- The customer has the sheet, and knows what the light means\n- The boxes on the schedule are filled in',
      show: { t: 'arc', of: 'loose' },
    },
  ],
} satisfies Written
