// A light with its line from one circuit and its neutral from another, as is found on stairs. That circuits are kept apart is BS 7671 regulation
// 314.4, and C2 is how it is mostly written up on a report. On this build the two switches and the light are all on the lights upstairs, which is
// how it should be. 0.26 A is 60 W at 230 V.

import type { Written } from '../../lessons'

const UP = 'Lights — first floor'
const DOWN = 'Lights — ground floor'
const LAMP = 'Landing light'
const STAIRS = 'Stairs switch'

export default {
  title: 'A borrowed neutral',
  about: 'Know what a borrowed neutral is, why it trips an RCBO and can give you a shock, and how to put it right',
  level: 2,
  build: 'home',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'New RCBOs have gone in. Now the lights trip as soon as somebody switches on the light on the landing. Nothing is broken. That light has its line from one circuit, and its neutral from the other. It has borrowed it.',
      look: { view: 'room', room: 'Hall', floor: 'Ground floor' },
      on: [{ t: 'item', name: STAIRS }],
    },
    {
      title: 'How it comes about',
      words: 'A light on stairs has a switch down here, and one up there. The lights downstairs were nearer to this one, so somebody took the line from those. The neutral was at the landing already, on the lights upstairs. It saved a cable.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [
        { t: 'circuit', name: DOWN },
        { t: 'circuit', name: UP },
      ],
    },
    {
      title: 'Why it trips',
      words: 'An RCBO counts what goes out and what comes back. A 60 W lamp takes 0.26 A. It goes out by one RCBO and comes back by the other, so each of them sees 260 mA that does not add up. 30 mA is enough to trip it.',
      show: {
        t: 'table',
        rows: [
          ['The RCBO of', 'Goes out', 'Comes back'],
          ['Lights downstairs', '0.26 A', 'Nothing'],
          ['Lights upstairs', 'Nothing', '0.26 A'],
        ],
        mark: [2, 3],
      },
    },
    {
      title: 'Why it can hurt you',
      words: 'It may have been there for years on old breakers, with nothing to show for it.',
      warn: 'One circuit off is not enough. Both have to be off.',
      show: { t: 'path', of: 'neutral', broken: 'neutral' },
      ask: {
        q: 'The lights upstairs are locked off. You part the neutrals at the landing light, and get a shock. Why?',
        answers: ['The lights downstairs feed that lamp', 'The wrong breaker was locked', 'The lamp had stored it'],
        right: 1,
        why: 'That circuit is on, and its current was on its way back by those neutrals. Part them, and the end that comes from the lamp is at 230 V.',
      },
    },
    {
      title: 'What you need',
      words: 'A voltage tester and its proving unit, and your lock and tag. A tester that reads low ohms, a short link with clips, a screwdriver, and the steps.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'tag', 'tester', 'link', 'ladder'] },
    },
    {
      title: 'Which light is it?',
      words: 'Leave every cover on, and put both RCBOs on. Try the lights one at a time, with all the others switched off. The one that trips it each time is the one you want.\nOn old breakers nothing trips. There, switch off the lights upstairs at the board. If the landing light still comes on, that is it.',
      look: { view: 'room', room: 'Landing', floor: 'First floor' },
      on: [{ t: 'item', name: LAMP }],
    },
    {
      title: 'Make both of them dead',
      words: 'Your hands will be in the board, so main switch off, locked, and the board proved dead. Prove it dead at the light and at both switches as well.\nTake the line and the neutral of the two circuits out of their RCBOs, and mark them.',
      warn: 'What comes in to the main switch is still live.',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [
        { t: 'circuit', name: DOWN },
        { t: 'circuit', name: UP },
      ],
    },
    {
      title: 'Prove which wires it uses',
      words: 'All the other lights off. Take the lamp out, and link the line and the neutral of the light. Now read at the board, from each line to the neutral of the lights upstairs, and have a switch on the stairs pressed.\nThe line that goes through is the one that feeds it.',
      show: {
        t: 'table',
        rows: [
          ['From', 'To the neutral upstairs'],
          ['The line of the lights upstairs', 'Open'],
          ['The line of the lights downstairs', 'About 1 Ω, by the switch'],
        ],
        mark: [3, 2],
      },
    },
    {
      title: 'Put it right',
      words: 'A light has its line and its neutral from one circuit. So a new cable brings a line from the lights upstairs to the common of the switch in the hall, and the one from downstairs comes out.\nNo way to get one in? Make the two into one circuit, on one RCBO, if the cable and the load allow.',
      show: {
        t: 'terminals',
        of: 'two-way',
        cores: [
          { from: 'Lights upstairs', to: 'COM', tone: 'brown' },
          { from: 'Lights upstairs', to: 'E', tone: 'green' },
          { from: 'To the landing switch', to: 'L1', tone: 'black', sleeve: 'brown' },
          { from: 'To the landing switch', to: 'L2', tone: 'grey', sleeve: 'brown' },
          { from: 'To the landing switch', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'If you are there to inspect',
      words: 'Then it goes on the report, mostly as a C2: whoever works on one of the two can be hurt by the other. Tell them as well, and leave a note at the board that both have to be off.',
      show: { t: 'code', code: 'C2', words: 'Borrowed neutral: the landing light has its line from the lights downstairs and its neutral from those upstairs' },
    },
    {
      title: 'Prove that they are apart',
      words: 'The link is out, and the lamp is in. Every wire is back in its own RCBO. Put both on, and try the landing light from both ends. Then switch off the lights upstairs at the board, and try it again.',
      check: 'With both on it works, and nothing trips. With the lights upstairs off, it is dead.',
      look: { view: 'diagram', circuit: UP },
      on: [
        { t: 'item', name: LAMP },
        { t: 'item', name: STAIRS },
        { t: 'item', name: 'Landing switch' },
      ],
    },
    {
      title: 'Before you finish',
      words: '- The switches, the light and the board have been tested again, as something was changed\n- Each line, and the neutral that goes with it, is in the same RCBO\n- Both RCDs trip in time, and from their buttons\n- The chart at the board says which lights are on which\n- What it was is written down',
      look: { view: 'room', room: 'Landing', floor: 'First floor' },
      on: [{ t: 'item', name: LAMP }],
    },
  ],
} satisfies Written
