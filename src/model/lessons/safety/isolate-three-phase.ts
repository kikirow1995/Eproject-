// Making a three-phase board dead and proving it. The ten pairs are as makers of testers and HSE HSG85 have it: three between the lines, three to
// neutral, three to earth, and neutral to earth. What the tester has to be is HSE GS38. The board, its fuses and what feeds it are this build's own.

import type { Written } from '../../lessons'

const BOARD = 'DB-1'
const FEED = 'Sub-main DB-1'

export default {
  title: 'Isolate a three-phase board',
  about: 'Make a three-phase board dead where it is fed from, and prove all ten pairs',
  level: 3,
  build: 'work',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'This office has three-phase boards. There are 230\u00a0V from each line to neutral, and 400\u00a0V from one line to another. Any one of the three can still be live when the other two are dead.',
      warn: 'Do it beside somebody who has done it before, until they say that you can do it alone.',
      look: { view: 'board', board: BOARD },
      on: [{ t: 'board', name: BOARD }],
    },
    {
      title: 'What you need',
      words: 'A voltage tester made for 400\u00a0V, and the proving unit that goes with it. The tester is marked for where it may be used: CAT III at a board, CAT IV at the intake. A lock that fits this switch, a tag, and a hasp if there are more of you.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'key', 'tag'] },
    },
    {
      title: 'Ask before you switch',
      words: 'A whole floor goes off. Ask about the computers, the server cabinet, any lift, the alarm and the air conditioning, and agree a time with whoever runs the building. Get it in writing if your firm works that way.',
      look: { view: 'plan', building: 'Harbour House', floor: 'First floor' },
      on: [{ t: 'board', name: BOARD }],
    },
    {
      title: 'Find what feeds it',
      words: `Its own main switch leaves the tails into it live. To work inside, go back to where it is fed from: here that is the main panel in the plant room, and three {device: ${FEED}} fuses, one for each line.`,
      look: { view: 'board', board: 'Main panel' },
      on: [{ t: 'circuit', name: FEED }],
    },
    {
      title: 'Off, locked, and tagged',
      words: 'Switch off all three lines there, and lock it. If it is a set of fuses that has no lock of its own, take out all three and take them with you, and lock what they were in. Then put your tag on it.',
      check: 'Try to put it back on. The lock holds.',
      look: { view: 'board', board: 'Main panel', off: [FEED], locked: true },
      on: [{ t: 'circuit', name: FEED }],
    },
    {
      title: 'Prove the tester, then ten pairs',
      words: 'Prove it on the proving unit. Then, at the terminals that you are going to work on, test every pair there is. Do them in the same order each time, so that you never lose your place.',
      show: { t: 'table', rows: [['Between', 'How many'], ['Line and line', '3: L1 to L2, L1 to L3, L2 to L3'], ['Each line and neutral, each line and earth', '6'], ['Neutral and earth', '1']] },
    },
    {
      title: 'Line to line first',
      words: 'These three can show 400\u00a0V. Test at the terminals that the tails go in to, as well as on the way out of the switch.',
      check: 'Nothing lights on any of them.',
      show: { t: 'terminals', of: 'isolator-3', probes: ['L1 in', 'L2 in'], reads: '0 V', good: true },
    },
    {
      title: 'Then to neutral and to earth',
      words: 'Each of the three lines to neutral, then each to earth, then neutral to earth. Go back to the proving unit at the end, before you touch a thing.',
      check: 'Nothing on any of the ten, and the tester still lights on its proving unit.',
      show: { t: 'terminals', of: 'isolator-3', probes: ['L3 in', 'E'], reads: '0 V', good: true },
    },
    {
      title: 'Why all ten?',
      words: 'Two of the fuses are out, and the third was left in by mistake. You test from L1 to L2, and nothing lights.',
      show: { t: 'terminals', of: 'isolator-3', probes: ['L1 in', 'L2 in'], reads: '0 V' },
      ask: {
        q: 'Is the board dead?',
        answers: ['Yes: there is nothing between the lines', 'Yes, as long as the switch is locked', 'No: L3 may still be at 230 V'],
        right: 3,
        why: 'One pair tells you about those two wires and nothing else. Only when each line has been tested to the others, to neutral and to earth do you know about all of them.',
      },
    },
    {
      title: 'What else can be live in there',
      words: 'A board like this often has something in it that comes from somewhere else.',
      warn: 'Test every terminal that your hands can get to, whatever the drawing says.',
      show: { t: 'table', rows: [['Look for', 'Where it comes from'], ['Control wires of a contactor', 'A timer or a panel elsewhere'], ['Solar, a battery, a generator', 'Its own switch'], ['A backup for the computers', 'Its own batteries']] },
    },
    {
      title: 'Before you finish',
      words: '- The three lines are back in the order that they were in, or motors will turn the wrong way\n- Nothing is left inside, and the covers are on\n- Whoever runs the building knows that it is coming on\n- Your own lock and tag come off, and nobody else’s\n- When it is on, all three lines are there',
      look: { view: 'board', board: BOARD },
      on: [{ t: 'board', name: BOARD }],
    },
  ],
} satisfies Written
