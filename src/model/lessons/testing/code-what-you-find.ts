// How what is found on an inspection is coded: C1, C2, C3 or FI, with one of each on this house. What each code means, and what it does to the outcome, is
// from the notes with the model report in BS 7671 Appendix 6 as amended in 2026 (FI is advisory now). Which code goes with what follows the usual reading
// of it in the trade, and the lesson says that the judgement is the inspector's.

import type { Written } from '../../lessons'

const BENCH = 'Workbench socket'

export default {
  title: 'C1, C2, C3 or FI',
  about: 'Give what you find on an inspection its right code, with one of each on this house, and say what it does to the report',
  level: 3,
  build: 'house',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'Everything that you find wrong on an inspection gets a code. It tells the customer how soon to act. Too low, and somebody is left in danger. Too high, and they pay for what they did not need.',
      look: { view: 'certificate', form: 'eicr', find: 'UNSATISFACTORY' },
    },
    {
      title: 'What the codes say',
      words: 'There is a fourth one, FI, for what you could not settle. It comes further on.',
      show: {
        t: 'table',
        rows: [
          ['Code', 'It says', 'How soon'],
          ['C1', 'There is danger', 'Before you leave'],
          ['C2', 'It could become dangerous', 'Urgently'],
          ['C3', 'It would be better changed', 'When they can'],
        ],
      },
    },
    {
      title: 'Ask in this order',
      words: 'Stop at the first yes. The code is about the danger, and not about how old the thing is or what it costs to put right.',
      show: {
        t: 'table',
        rows: [
          ['Ask', 'If so'],
          ['Can it hurt somebody just as it is?', 'C1'],
          ['Would one more fault make it dangerous?', 'C2'],
          ['Neither, but today it would be done better?', 'C3'],
        ],
      },
    },
    {
      title: 'C1: it can hurt somebody now',
      words: 'Say that the blank of way 4 had dropped out of this board. A finger goes in and touches the busbar. Nothing else has to go wrong first. A child could do it.',
      look: { view: 'board', board: 'Garage CU' },
      show: { t: 'code', code: 'C1', words: 'No blank in way 4 of the garage board, so live parts can be touched' },
    },
    {
      title: 'You do not walk away from a C1',
      words: 'Make it safe if they let you: switch it off and lock it, or put a blank in. Tell whoever is there, and tell whoever ordered the report in writing, the same day. If they will not have it off, write that down too. Then put down what you found and what you did.',
      look: { view: 'board', board: 'Garage CU', off: ['main'], locked: true },
    },
    {
      title: 'C2: one more thing, and it could',
      words: `This socket reads {read zs at: ${BENCH}} where {zs at: ${BENCH}} was expected. That is still under the most. But the extra comes from a loose joint, and with a heater plugged in that would get hot.`,
      look: { view: 'room', room: 'Garage', building: 'Garage' },
      on: [{ t: 'item', name: BENCH }],
      show: { t: 'code', code: 'C2', words: 'Workbench socket reads well over what it should. A loose joint, which would get hot under a heavy load' },
    },
    {
      title: 'C3: it would be better',
      words: 'Say these lights had no RCD. That was right when they went in, and it hurts nobody by itself. Today, in a home, they would have one. Red and black cable is only old, and needs no code.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: 'Lights — ground floor' }, { t: 'circuit', name: 'Lights — first floor' }],
      show: { t: 'code', code: 'C3', words: 'No RCD on the lighting circuits of a home: 411.3.4' },
    },
    {
      title: 'FI: you could not settle it',
      words: 'There is a brown mark on the wall over the oven, and its outlet is behind there. It was agreed that nothing built in comes out. Ask again if it may. If not, that is FI: there may be danger, and what was agreed kept you from finding out.',
      look: { view: 'wall', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner', towards: 'top' },
      on: [{ t: 'item', name: 'Cooker outlet' }],
    },
    {
      title: 'What FI is not for',
      words: 'It is not for being short of time, and not for something that would be nice to know. If you know that it fails, give it the code that it deserves.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', leads: [{ to: 'Line and neutral', tone: 'red' }, { to: 'Earth', tone: 'green' }], reads: '0.4 MΩ', good: false },
      ask: {
        q: 'A circuit reads 0.4 MΩ to earth with everything unplugged. You do not know where the fault is. What is it?',
        answers: ['FI, as you cannot say where it is', 'C2', 'C3, as it still works'],
        right: 2,
        why: 'It has to be 1 MΩ or more, so it fails, and you know that already. Bad insulation can end in a shock or a fire, which is most often a C2. Finding the place is the repair.',
      },
    },
    {
      title: 'What it comes to',
      words: 'The worst one decides. In a rented home in England, the landlord has 28 days from the inspection to put a C1 or a C2 right, or less if you say so.\nSince the amendment of 2026 an FI alone does not make it unsatisfactory. On an older report it did, and the 28 days were for it too.',
      show: {
        t: 'table',
        rows: [
          ['On the report', 'The outcome'],
          ['Any C1 or C2', 'Unsatisfactory'],
          ['C3 or FI, and nothing worse', 'Satisfactory'],
        ],
      },
    },
    {
      title: 'Say where, what and why',
      words: 'Somebody else has to find it and put it right. “Socket loose” is no help. Say which one, what is wrong, and what could come of it. A photograph helps. The code is a judgement, and it is yours: be ready to say why.',
      look: { view: 'certificate', form: 'eicr', find: 'Part 1 — Observations' },
    },
    {
      title: 'Before you finish',
      words: '- Every C1 was made safe, and the customer told in writing\n- Each one says where, what and why\n- An FI says what stopped you\n- Nothing that is only old has a code\n- One C1 or C2, and the outcome is unsatisfactory',
      look: { view: 'certificate', form: 'eicr', find: 'Overall assessment of the installation' },
    },
  ],
} satisfies Written
