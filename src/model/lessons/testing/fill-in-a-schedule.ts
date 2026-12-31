// Filling in the schedule of circuit details and test results, box by box, in the order in which it is read and tested. The boxes are those of the
// model form in BS 7671 Appendix 6, as the app prints it, and the figures are the ones that were written down on this build.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'
const BOARD = 'Consumer unit'

export default {
  title: 'Fill in the schedule',
  about: 'What goes in each box of the schedule of circuits and tests, in what order, and what to put where there is nothing to write',
  level: 1,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'The schedule is the memory of the job. In ten years somebody will read this circuit again, and hold it against what you wrote. That is how they see a joint going bad. It only works if you wrote what you read.',
      look: { view: 'certificate', form: 'eic', find: RING },
    },
    {
      title: 'Write as you test',
      words: 'One line for each circuit, from left to right. That is the order of the tests as well: the dead ones, then the live ones. Fill it in there, at the board, one box at a time. A page filled in from memory in the van is not worth having.',
      show: { t: 'kit', things: ['tester', 'form', 'pen', 'phone'] },
    },
    {
      title: 'The top: which board it is',
      words: 'Its name, where it is, and what feeds it. Zdb is the loop at this board, and Ipf its fault current, as you read them. The supply device is the fuse or the breaker in front of it. Then the light on the surge device, and the polarity. The garage board has a page of its own.',
      look: { view: 'certificate', form: 'eic', find: 'Supplied from' },
    },
    {
      title: 'What the circuit is',
      words: 'Name it so that a stranger would find it: “Sockets — ground floor”, and not “Sockets”. Points is how many things are on it. For the wiring there is a key at the foot: A is twin and earth. The reference method says how it runs: C is clipped to a wall, or in the plaster.',
      look: { view: 'certificate', form: 'eic', find: 'insulated/sheathed cables' },
    },
    {
      title: 'The cable and its breaker',
      words: 'The two sizes, line and earth, as you see them on the cable. How fast it has to switch off: 0.4 s for most, and 5 s for a fixed load over 32 A or a cable to another board. Then what is on the front of the breaker, and the most that its Zs may be, from the table.',
      look: { view: 'certificate', form: 'eic', find: RING, read: [`{max zs: ${RING}}`] },
    },
    {
      title: 'The dead tests',
      words: 'r1, rn and r2 are for a ring only. R1+R2 is the highest that you read on the circuit. If you read the earth alone, with a long lead, it goes under R2 instead: one of the two is enough. Then insulation: the volts you tested at, live to live, and live to earth. A tick for polarity.',
      look: { view: 'certificate', form: 'eic', find: RING, read: [`{read r1: ${RING}}`, `{read rn: ${RING}}`, `{read r2: ${RING}}`, `{read r1r2: ${RING}}`] },
    },
    {
      title: 'The live tests',
      words: 'Zs is the highest on the circuit. The RCD has its time in ms, and then a tick for its button. An AFDD has a box for its button too. What is odd about a circuit goes in the remarks, in a few words.',
      look: { view: 'certificate', form: 'eic', find: RING, read: [`{read zs: ${RING}}`, `{read rcd: ${RING}}`] },
    },
    {
      title: 'No test is left empty',
      words: 'A cooker is not a ring, so the three boxes before its R1+R2 say N/A. An empty one could mean that it was fine, that it was forgotten, or that nobody could get to it. In ten years there is nobody to ask.',
      look: { view: 'certificate', form: 'eic', find: 'Cooker', read: ['{read r1r2: Cooker}'] },
      ask: {
        q: 'The tester says that the insulation is over 999\u00a0MΩ. What do you write?',
        answers: ['Pass', 'Over 999, just as it says', '1000'],
        right: 2,
        why: 'Write what the tester said, with the sign for “over”. “Pass” tells nobody anything in ten years. 1000 is a reading that you did not have.',
      },
    },
    {
      title: 'Who, when and with what',
      words: 'At the foot go the number of each tester, your name, and the date of the tests. If a tester is found to read wrong next month, this is how anybody knows which readings to doubt.',
      look: { view: 'certificate', form: 'eic', find: 'TEST INSTRUMENTS USED' },
    },
    {
      title: 'Read it through before you go',
      words: 'While you can still walk back to it. A figure in the wrong box is easy to see now.',
      show: {
        t: 'table',
        rows: [
          ['Look at', 'It ought to be'],
          ['Zs', 'About Zdb and R1+R2 added up'],
          ['Zs again', 'Under 0.8 of the most'],
          ['r2 of a ring in 2.5 mm²', 'About 1.67 times r1'],
        ],
      },
    },
    {
      title: 'Before you finish',
      words: '- There is a line for each circuit, in the order of the board\n- Every test has a reading, a tick, N/A or LIM\n- Every reading is what the tester said\n- The testers, your name and the date are at the foot\n- The label at the board says the same as the page',
      look: { view: 'board', board: BOARD },
    },
  ],
} satisfies Written
