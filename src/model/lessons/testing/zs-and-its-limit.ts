// The loop of a whole circuit, Zs: what it should read, the most that it may be, why that is held to 0.8 of the table when it is read cold, and
// what to do with one that passes and is still wrong. The limits are those of BS 7671 Table 41.3 with Cmin, as the app works them out
// (src/elec/bs7671.ts), and the 0.8 is the rule of its Appendix 3 and of IET Guidance Note 3. The loose joint is the one on this build.

import type { Written } from '../../lessons'

const SOCKETS = 'Garage sockets'
const FAR = 'Workbench socket'

export default {
  title: 'Zs, and the most it may be',
  about: 'Know what a circuit should read before you test it, what the most is, and what to do with a reading that passes but is not right',
  level: 2,
  build: 'house',
  cover: 7,
  slides: [
    {
      title: 'What this is for',
      words: 'Zs is the whole loop: from the supplier’s transformer, along the line to the socket, and back by the earth. The lower it is, the more current flows when line touches metal, and the faster the breaker goes.',
      show: { t: 'path', of: 'fault' },
    },
    {
      title: 'Dead tests come first',
      words: 'R1+R2 has proved the earth, and insulation and polarity are right. Only then is it switched on.\nThis is live work. Until you are signed off for it, have somebody beside you who is.',
      warn: 'Never use a live test to find out if there is an earth. With none, it makes the metal live.',
      show: { t: 'kit', things: ['tester', 'leads', 'ring-lead', 'form'] },
    },
    {
      title: 'Know the answer first',
      words: 'Take the loop at the board that feeds the circuit, and add the R1+R2 of the circuit. These sockets are in the garage, which has a board of its own.',
      show: {
        t: 'table',
        rows: [
          ['For the garage sockets', 'Ω'],
          ['The loop at the garage board, Zdb', '{zdb: Garage CU}'],
          ['R1+R2 that the cable should give', `{r1r2: ${SOCKETS}}`],
          ['Zs: the two added up', `{zs: ${SOCKETS}}`],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'The most it may be',
      words: `BS 7671 has a table. It goes by the letter and the size: a C is allowed half of what a B is, and a D a quarter. This one is an {device: ${SOCKETS}}, and its most is {max zs: ${SOCKETS}}.\nOn a rod no breaker gets enough current. There it is the RCD that switches off.`,
      look: { view: 'board', board: 'Garage CU' },
      on: [{ t: 'circuit', name: SOCKETS }],
    },
    {
      title: 'Then take a fifth off',
      words: 'The table is for a cable that is hot with its load. You read it cold, and cold copper reads lower. So hold what you read to 0.8 of the table.',
      check: `{max zs: ${SOCKETS}} in the table is {max read: ${SOCKETS}} on your tester.`,
      show: { t: 'scale', marks: [{ name: 'The table, hot', at: `{max zs: ${SOCKETS}}` }], most: { name: 'What you may read', at: `{max read: ${SOCKETS}}` } },
    },
    {
      title: 'Read every socket',
      words: 'Plug the adaptor in. Use the range with no trip, as there is an RCD. Look at the tester’s lights, press test, and wait for it.',
      check: `Socket 1 reads {read zs at: Garage socket 1}, and socket 2 reads {read zs at: Garage socket 2}.`,
      warn: 'The circuit is live now.',
      look: { view: 'plan', building: 'Garage', floor: 'Ground floor', room: 'Garage' },
      on: [
        { t: 'item', name: 'Garage socket 1' },
        { t: 'item', name: 'Garage socket 2' },
        { t: 'item', name: FAR },
      ],
    },
    {
      title: 'It passes. Is it right?',
      words: `The one over the workbench reads {read zs at: ${FAR}}. That is under the most. But it is nearly twice what the cable should give.`,
      show: {
        t: 'scale',
        marks: [
          { name: 'It should read', at: `{zs: ${SOCKETS}}` },
          { name: 'It reads', at: `{read zs at: ${FAR}}`, good: false },
        ],
        most: { name: 'What you may read', at: `{max read: ${SOCKETS}}` },
      },
      ask: {
        q: 'What do you do with it?',
        answers: ['Write it down: it passes', 'Find out where the rest of it is', 'Put in a smaller breaker'],
        right: 2,
        why: 'Over half an ohm more than the cable is a loose screw or a bad joint. If it is in the line, a 3 kW heater makes about 100 W of heat there, inside the box.',
      },
    },
    {
      title: 'Where is the rest of it?',
      words: `Isolate, lock off and prove dead. R1+R2 at the workbench is {read r1r2 at: ${FAR}}, and the cable should give {r1r2 at: ${FAR}}. So it is in this circuit, and not in the supply. Socket 2, the one before it, reads right. That leaves one cable, and the screws at each end of it.`,
      look: { view: 'diagram', circuit: SOCKETS },
      on: [
        { t: 'item', name: 'Garage socket 2' },
        { t: 'item', name: FAR },
      ],
    },
    {
      title: 'Put it right, and read again',
      words: 'Take both sockets off. Make every end again: cut back what is burnt, all the copper in the terminal, tight, and pulled. A front that has been hot is changed. R1+R2 again while it is dead, then Zs.',
      check: `Now about {zs: ${SOCKETS}}.`,
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'From socket 2', to: 'L', tone: 'brown' },
          { from: 'From socket 2', to: 'N', tone: 'blue' },
          { from: 'From socket 2', to: 'E', tone: 'green' },
        ],
        probes: ['L', 'E'],
        reads: `{r1r2 at: ${FAR}}`,
        good: true,
      },
    },
    {
      title: 'What a reading tells you',
      words: 'A pass is not the end of it. Hold it up to what you worked out as well.',
      show: {
        t: 'table',
        rows: [
          ['It reads', 'It means'],
          ['A little lower', 'Pipes or steel are helping. That is common'],
          ['Higher, but under the most', 'A bad joint, or more cable than you think'],
          ['Over the most', 'It may not switch off in time. Keep it off until it does'],
        ],
      },
    },
    {
      title: 'Write it down',
      words: 'The highest that you read on the circuit goes in the box for Zs. There is a box as well for the most that the table allows. Write what the tester said. If you worked it out instead, say so in the remarks.',
      look: { view: 'certificate', form: 'eicr', find: SOCKETS, read: [`{max zs: ${SOCKETS}}`, `{read zs: ${SOCKETS}}`] },
    },
    {
      title: 'Before you finish',
      words: '- Every socket was read, and not only the first\n- The highest is under 0.8 of the table\n- It is near to what you worked out, or you know why it is not\n- Fronts are back on, and what was unplugged is back in\n- The highest is on the schedule',
      look: { view: 'room', building: 'Garage', floor: 'Ground floor', room: 'Garage' },
      on: [{ t: 'item', name: FAR }],
    },
  ],
} satisfies Written
