// R1+R2 of a lighting circuit, with its switches: line and earth joined at the board, and read at every light and every switch, with the switch on and
// then off. It proves the earths and the polarity of the switches together, as IET Guidance Note 3 has it. The figures are the app's own for this build.

import type { Written } from '../../lessons'

const LIGHTS = 'Lights — ground floor'

export default {
  title: 'R1+R2 of lights',
  about: 'Prove the earth at every light and switch, and that each switch breaks the line',
  level: 2,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'The same test as for sockets, and one thing more. The line goes to a switch and comes back, so you read with the switch on, and then off. That proves the earth and the switch.',
      warn: 'The cover of the board comes off for this. Isolate the whole board, and prove it dead.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: LIGHTS }],
    },
    {
      title: 'What you need',
      words: 'The tester, and a link for the board. Steps that stand square, because half of this is over your head. Take the lamps out as you go. You will want them out for the insulation test, and that is next.',
      show: { t: 'kit', things: ['tester', 'leads', 'link', 'ladder', 'glasses', 'driver', 'volts', 'proving-unit'] },
    },
    {
      title: 'Join line to earth at the board',
      words: 'The main switch is off and locked, and you have proved the board dead. Null the link and your leads. Then clip the link from the way out of the breaker, where the brown goes in, to the earth bar.',
      show: {
        t: 'terminals',
        of: 'board',
        cores: [
          { from: 'The lights', to: 'Way 3', tone: 'brown' },
          { from: 'The lights', to: 'N bar', tone: 'blue' },
          { from: 'The lights', to: 'E bar', tone: 'green' },
        ],
        links: [['Way 3', 'E bar']],
      },
    },
    {
      title: 'At the light, with the switch on',
      words: 'Undo the cover of the light. One lead goes on the switched line, the one that feeds the lamp. The other goes on the earth.',
      check: 'A low reading, a little more than at the light before it.',
      show: {
        t: 'terminals',
        of: 'light',
        cores: [
          { from: 'From the board', to: 'Loop', tone: 'brown' },
          { from: 'From the board', to: 'N', tone: 'blue' },
          { from: 'From the board', to: 'E', tone: 'green' },
          { from: 'To the switch', to: 'Loop', tone: 'brown' },
          { from: 'To the switch', to: 'SL', tone: 'blue', sleeve: 'brown' },
          { from: 'To the switch', to: 'E', tone: 'green' },
        ],
        probes: ['SL', 'E'],
        reads: 'Low',
        good: true,
      },
    },
    {
      title: 'Now switch it off',
      words: 'Leave both leads where they are, and have somebody work the switch, or clip them on and do it yourself.',
      show: {
        t: 'terminals',
        of: 'light',
        cores: [
          { from: 'From the board', to: 'Loop', tone: 'brown' },
          { from: 'From the board', to: 'N', tone: 'blue' },
          { from: 'From the board', to: 'E', tone: 'green' },
          { from: 'To the switch', to: 'Loop', tone: 'brown' },
          { from: 'To the switch', to: 'SL', tone: 'blue', sleeve: 'brown' },
          { from: 'To the switch', to: 'E', tone: 'green' },
        ],
        probes: ['SL', 'E'],
        reads: 'Open',
        good: true,
      },
      ask: {
        q: 'It still reads low with the switch off. What does that tell you?',
        answers: ['The switch does not break the line', 'The lamp is still in', 'The earth is broken'],
        right: 1,
        why: 'The line gets to the lamp without going through that switch. If it is in the neutral, the lamp holder is live with the light off.',
      },
    },
    {
      title: 'And at each switch',
      words: `Every switch has an earth in its box, whatever its plate is made of. Read line to earth there as well. The furthest from this board is in the cloakroom, and it reads the most: about {r1r2: ${LIGHTS}}.`,
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Cloakroom' },
      on: [{ t: 'item', name: 'Cloakroom switch' }],
    },
    {
      title: 'One light, two switches',
      words: 'The stairs have a switch at the bottom and one at the top. Leave your leads on at the light, and begin with a low reading. Then do these three. That is every way that the two can be left.',
      show: { t: 'table', rows: [['What you do', 'It reads'], ['Move the bottom one', 'Open'], ['Move the top one', 'Low again'], ['Move the bottom one back', 'Open again']] },
    },
    {
      title: 'When it is not right',
      words: 'The same as for sockets: the first one that is wrong is where to look, and the one before it.',
      show: { t: 'table', rows: [['It reads', 'Look at'], ['Open, with the switch on', 'The switch, and the line at the light'], ['Low, with the switch off', 'Which wire the switch is in'], ['Open at a switch only', 'The earth in that switch box']] },
    },
    {
      title: 'Write down the highest',
      words: `The highest that you found, at a light or at a switch, is the R1+R2 of the circuit. On the day this one read {read r1r2: ${LIGHTS}}. It has also proved the polarity of every switch, and that has a box of its own.`,
      look: { view: 'certificate', form: 'eic', find: LIGHTS, read: [`{read r1r2: ${LIGHTS}}`] },
    },
    {
      title: 'Before you finish',
      words: '- The link is out of the board: left in, it is a dead short when the power goes on\n- Every cover is back, with no wire caught under it\n- Any light that you could not get to is written down, with the reason\n- The lamps stay out until the insulation test is done',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
  ],
} satisfies Written
