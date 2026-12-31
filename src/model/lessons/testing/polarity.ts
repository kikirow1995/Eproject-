// Polarity: that every switch, breaker and fuse is in the line. What has to be proved is regulation 643.6 of BS 7671. That a socket with its line and
// earth changed over reads the same on an R1+R2 test follows from the two being joined at the board. The look at the supply before the main switch
// goes on is from IET Guidance Note 3.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'Polarity',
  about: 'Prove that every switch and breaker is in the line, at a socket, at a light and at the board',
  level: 1,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'A switch in the neutral still puts the light out. Everybody thinks that it is off, and the lamp holder is still at 230\u00a0V. Polarity is proving that whatever switches something off does it in the line.',
      warn: 'The cover of the board comes off for this. Isolate the whole board, and prove it dead.',
      show: { t: 'path', of: 'neutral', broken: 'neutral' },
    },
    {
      title: 'What has to be in the line',
      words: 'Anything with one pole. A switch with two poles breaks both, and still has a way round: line where it says L.\nThe screw of a lamp holder is what fingers touch. Most new ones are made safe for that. Do it right all the same.',
      show: { t: 'table', rows: [['This', 'How it has to be'], ['A breaker or a fuse', 'In the line'], ['A light switch', 'In the line'], ['A screw lamp holder', 'Line to the middle, neutral to the screw']] },
    },
    {
      title: 'You have most of it already',
      words: 'If you have done R1+R2 with line and earth joined at the board, you have been testing polarity as you went. A reading from line to earth at a socket says that the line and the neutral have not changed places.',
      show: { t: 'path', of: 'r1r2', circuit: 'Garage sockets' },
    },
    {
      title: 'At a socket',
      words: 'With line and earth still joined at the board, try all three pairs. Line to earth has to read, and the neutral has to be joined to nothing.',
      show: { t: 'table', rows: [['Between', 'It has to say'], ['Line and earth', 'A low reading'], ['Line and neutral', 'Open'], ['Neutral and earth', 'Open']] },
    },
    {
      title: 'When two have changed over',
      words: 'Line and neutral the wrong way round is found by those three. This one is not: the line and the earth have changed places, and they are joined at the board, so it reads just as it should. Look at the colours in every socket.',
      warn: 'Like this, the metal case of whatever is plugged in is live.',
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'From the board', to: 'E', tone: 'brown' },
          { from: 'From the board', to: 'N', tone: 'blue' },
          { from: 'From the board', to: 'L', tone: 'green' },
        ],
      },
    },
    {
      title: 'At a light',
      words: 'One lead on the switched line, and one on the earth. With the switch on it reads low. Switch it off, and it has to go open. If it does not, that switch is not in the line.',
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
      title: 'Why the blue one has a brown sleeve',
      words: 'The cable to a switch has a brown and a blue in it, and both of them are line. The blue one takes the line back to the lamp.',
      show: {
        t: 'terminals',
        of: 'switch',
        cores: [
          { from: 'From the light', to: 'COM', tone: 'brown' },
          { from: 'From the light', to: 'L1', tone: 'blue', sleeve: 'brown' },
          { from: 'From the light', to: 'E', tone: 'green' },
        ],
      },
      ask: {
        q: 'You find a blue wire in a switch, with no sleeve on it. What do you do?',
        answers: ['Leave it: blue is the neutral', 'Move it to the neutral bar', 'Prove what it is. If it is line, sleeve it brown'],
        right: 3,
        why: 'It may be a switched line that nobody marked, or a real neutral, which a clever switch needs. Test it, and never go by the colour alone.',
      },
    },
    {
      title: 'At the board',
      words: 'Follow both wires of each circuit. The line is in its own breaker. With an RCBO, the neutral goes into that same RCBO, and not into the bar or the one beside it, or it will trip as soon as there is a load.',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'What comes in from the street',
      words: 'Before the main switch goes on for the first time, prove the supply at the terminals that it comes in to. The network can have it the wrong way round too. If so, leave it off, and ring them.',
      warn: 'This test is live. Do it only if your firm lets you, with the right leads, and never on your own.',
      show: { t: 'table', rows: [['Between', 'It has to say'], ['Line and neutral', 'About 230 V'], ['Line and earth', 'About 230 V'], ['Neutral and earth', 'Nothing, or next to it']] },
    },
    {
      title: 'Before you finish',
      words: '- Every point has been tried, and not only the first and the last\n- Every blue wire that is a switched line has its brown sleeve\n- The link is out of the board\n- When it is live, a socket tester at each socket is a last look. It cannot see every fault, so it takes the place of none of this',
      show: { t: 'kit', things: ['form', 'driver', 'link', 'socket-tester'] },
    },
  ],
} satisfies Written
