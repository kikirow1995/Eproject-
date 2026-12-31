// An RCD that will not stay on: which circuit, then the appliances, and then the wiring by halves. When one has to trip and when it may is as
// BS EN 61008 and 61009 have it: not at half of what it is rated at, and always at all of it. The least that insulation may read is that of
// BS 7671, Table 64, and the 500 V test with the electronics out of it is as IET Guidance Note 3 has it.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'An RCD that trips',
  about: 'Find what makes an RCD trip, an appliance or a cable, without taking the whole house apart',
  level: 2,
  build: 'home',
  cover: 9,
  slides: [
    {
      title: 'What this is for',
      words: 'An RCD that trips has seen something, so find out what. There are two questions. Which circuit is it? And is it something plugged in, or the wiring?\nToday it is the ground-floor sockets.',
      warn: 'Never fit one that trips at more, or leave it out, to get things going again.',
      look: { view: 'board', board: 'Consumer unit', off: [RING] },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'What it has seen',
      words: 'More went out on the line than came back on the neutral. The rest went to earth: through a damp element, a nail in a cable, or a person. A 30 mA one has to trip at 30 mA. It may trip at anything over half of that.',
      show: { t: 'path', of: 'rcd', circuit: RING },
    },
    {
      title: 'What you need',
      words: 'A multifunction tester that reads insulation, your voltage tester and lock, and a screwdriver.\nAnd three questions. When did it start? What was on at the time? Had it been raining? The answer is often in one of those.',
      show: { t: 'kit', things: ['tester', 'leads', 'volts', 'proving-unit', 'lock-off', 'lock', 'tag', 'driver'] },
    },
    {
      title: 'Which circuit?',
      words: 'Each circuit here has an RCBO, so the one that is off is the one with the fault.\nWhere one RCD looks after several, switch off all their breakers, put the RCD on, and add them one at a time. If it trips with all of them off, look for a neutral that touches earth.',
      look: { view: 'board', board: 'Consumer unit', off: [RING] },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Unplug all of it',
      words: 'Pull out every plug on the circuit. The switch on a socket often leaves the neutral joined, so switched off is not enough. Then switch off both of the spurs: the boiler, and the cooker hood.',
      look: { view: 'diagram', circuit: RING },
      on: [{ t: 'item', name: 'Boiler FCU (spur)' }, { t: 'item', name: 'Cooker hood spur' }],
    },
    {
      title: 'Put it on again',
      words: 'If it stays on, plug things back in one at a time, and switch each one on. The one that trips it is the one to have mended.\nEach holds by itself, but not all together? Then their leaks have added up.',
      show: { t: 'table', rows: [['With all of it unplugged', 'Then it is'], ['It stays on', 'Something that was plugged in'], ['It trips at once', 'In the wiring, or at a socket']] },
    },
    {
      title: 'Take the circuit out',
      words: 'It is the wiring. Main switch off, locked, and the board proved dead. Then take the ring out of its RCBO, both lines and both neutrals. The earths stay in their bar.\nThe electronics in the RCBO would spoil the reading, and the test could spoil them.',
      warn: 'What comes in to the main switch is still live.',
      show: {
        t: 'terminals',
        of: 'rcbo',
        cores: [
          { from: 'Both legs', to: 'L out', tone: 'brown', off: true },
          { from: 'Both legs', to: 'N out', tone: 'blue', off: true },
          { from: 'Busbar', to: 'L in', tone: 'brown' },
          { from: 'N bar', to: 'N lead', tone: 'blue' },
          { from: 'E bar', to: 'FE lead', tone: 'green' },
        ],
      },
    },
    {
      title: 'Read all of it',
      words: 'Set it to 500 V. Line and neutral held together, to earth. Then each of them to earth by itself, to know which it is.\nThis is 0.01 MΩ, or 10,000 Ω. At 230 V that lets 23 mA through to earth.',
      check: `The least that will do is 1 MΩ. This ring read {read ir: ${RING}} when it was new.`,
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '0.01 MΩ', good: false },
    },
    {
      title: 'Open it in the middle',
      words: 'There are 13 sockets on this ring. With its two ends apart at the board, take off the socket in the middle, part its cables, and test each way from there. One side is clear, and you need not go back to it.',
      show: { t: 'halve', of: 13, cut: 7, reads: ['Over 999 MΩ', '0.01 MΩ'], bad: 2 },
      ask: {
        q: 'Sockets 1 to 7 are clear. Where do you open it next?',
        answers: ['At the very next one, number 8', 'In the middle of what is left', 'Back at the board'],
        right: 2,
        why: 'Each time, half of what is left is cleared. Four goes will find it among 13 sockets, where one after another could take you 13.',
      },
    },
    {
      title: 'And in half again',
      words: 'Six are left, so open it after the third of those. Now it is on this side of the cut. Test, halve, and test again, until there is one socket or one length of cable.',
      show: { t: 'halve', of: 13, left: [8, 13], cut: 10, reads: ['0.01 MΩ', 'Over 999 MΩ'], bad: 1 },
    },
    {
      title: 'What it is likely to be',
      words: '- A wire caught behind a socket by one of its screws\n- A nail or a screw through a cable\n- Damp, outside or under a sink\n- A socket that has been hot\nMend that, join up all that you opened, and read the whole ring again.',
      show: { t: 'halve', of: 13, left: [8, 10], cut: 8, reads: ['Over 999 MΩ', '0.01 MΩ'], bad: 2, found: 9 },
    },
    {
      title: 'Before you finish',
      words: '- The ring is whole again, end to end, and its insulation is what it was\n- Every wire is back in the RCBO, tight, and pulled\n- The RCD trips in time when it is tested, and from its own button\n- All that was unplugged is back in, and it holds\n- What it was, and where, is written down',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
