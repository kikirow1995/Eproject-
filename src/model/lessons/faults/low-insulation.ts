// Insulation that reads low, and where on the circuit it is. The least that it may be is that of BS 7671, Table 64, and that anything under 2 MΩ is
// looked into is regulation 643.3.2 as the app has it (src/elec/odd.ts). What is taken out first, and line and neutral linked where something
// cannot be, is as IET Guidance Note 3 has it. The order of the lights is the order of the cables on this build.

import type { Written } from '../../lessons'

const LIGHTS = 'Garden lights'
const POST = 'Lawn lamp post 1'

export default {
  title: 'Insulation that reads low',
  about: 'Find where a low insulation reading comes from, and know when it is only something that was left in',
  level: 2,
  build: 'home',
  cover: 9,
  slides: [
    {
      title: 'What this is for',
      words: 'Insulation keeps the current in the wires. Damp, heat and nails spoil it, and the reading falls. Find it before it is a fire or a shock.\nThese are the garden lights, after a wet week.',
      warn: 'The test puts 500 V on the wires. Nobody touches a bare end anywhere on it.',
      look: { view: '3d', building: 'House', whole: true, from: 'left' },
      on: [{ t: 'circuit', name: LIGHTS }],
    },
    {
      title: 'What is low?',
      words: `The regulations ask for 1 MΩ. What it read before tells you more. This one read {read ir: ${LIGHTS}}. If it reads 5 MΩ today it still passes, and something is going wrong.`,
      show: {
        t: 'table',
        rows: [
          ['It reads', 'What you do'],
          ['Far over 2 MΩ, as it did before', 'Nothing. Write it down'],
          ['From 1 to 2 MΩ, or much less than it was', 'It passes. Find out why it has fallen'],
          ['Under 1 MΩ', 'It fails. It stays off until it is mended'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'What you need',
      words: 'A tester that reads insulation, with leads that are sound: a bad lead reads low too. Your voltage tester, proving unit and lock. A screwdriver, and a pen to mark what comes out of where.',
      show: { t: 'kit', things: ['tester', 'leads', 'volts', 'proving-unit', 'lock-off', 'lock', 'driver', 'pen'] },
    },
    {
      title: 'Make it dead, and take it out',
      words: 'Your hands will be in the board, so all of it goes off: main switch off, locked, and the board proved dead. Then take the line and neutral of the lights out of the RCBO, as what is in there spoils the reading. The earth stays in its bar.',
      warn: 'What comes in to the main switch is still live.',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [{ t: 'circuit', name: LIGHTS }],
    },
    {
      title: 'What is still joined to it?',
      words: 'Often it is something that was left in, and not a fault.\n- LED lamps, drivers, and dimmers\n- A switch or a spur with a neon\n- A surge device, or anything still plugged in\nTake them out. If you cannot, test line and neutral together to earth, and not to each other.',
      look: { view: 'diagram', circuit: LIGHTS },
    },
    {
      title: 'Press the switch',
      words: 'The switch for these lights is by the back door. It is on the line, between the board and the garden.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility' },
      on: [{ t: 'item', name: 'Garden lights switch' }],
      ask: {
        q: 'The switch is off, and line to earth reads well. What have you tested?',
        answers: ['All of the circuit', 'The line as far as the switch', 'Only the lights'],
        right: 2,
        why: 'An open switch keeps the test out of everything after it. Leave it on, and with a two-way pair test in both of their places.',
      },
    },
    {
      title: 'Read all of it',
      words: 'Set it to 500 V: line and neutral together, to earth. Hold it until the figure settles, as a long cable takes a moment to charge. Then leave the leads on until the tester has discharged it.\nThis is far too low.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '0.02 MΩ', good: false },
    },
    {
      title: 'Open it where cables meet',
      words: 'At the first lamp post there are three cables: from the board, to the second post, and to the path lights. Part them there, and one stop tells you about all three.',
      look: { view: 'diagram', circuit: LIGHTS },
      on: [{ t: 'item', name: POST }],
    },
    {
      title: 'Test each one by itself',
      words: 'Two of them are as good as new. So it is on the way to the path lights, or in one of them, and you never have to open the rest.',
      show: { t: 'table', rows: [['Which cable', 'It reads'], ['From the board', 'Over 999 MΩ'], ['To the second post', 'Over 999 MΩ'], ['To the path lights', '0.02 MΩ']], mark: [4, 2] },
    },
    {
      title: 'Then halve what is left',
      words: 'There are three path lights in a row. Open the middle one and test each way. It is beyond that one, so it is in the last light, or in the cable to it. Take the last light off, and test that cable by itself.',
      show: { t: 'halve', of: 3, what: 'light', ends: ['Post 1', 'Far end'], cut: 2, reads: ['Over 999 MΩ', '0.02 MΩ'], bad: 2, found: 3 },
    },
    {
      title: 'Find how it got in',
      words: 'There is water in the last light. Only dry it out, and it will be back with the next rain. Look at the seal of the lid, and at where the cable goes in: the gland tight, its shroud on, and spare holes plugged.',
      check: `All joined up again, it reads what it did before: {read ir: ${LIGHTS}}.`,
      show: { t: 'parts', of: 'gland', lit: ['Shroud', 'Outer sheath', 'Back nut'] },
    },
    {
      title: 'Before you finish',
      words: '- The whole circuit has been read again, from the board, with its switch on\n- All that you took out is back in its own place, tight, and pulled\n- Every lid has its seal, and is shut\n- The RCD trips in time when it is tested, and from its button\n- What it read before and after is written down',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: LIGHTS }],
    },
  ],
} satisfies Written
