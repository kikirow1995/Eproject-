// Solar panels on a house, from the roof to the board. Checked against BS 7671 Section 712 and 514.15.1 by way of the solar forms in the app, which
// name each regulation (src/certs/formsSolar.ts): the d.c. switch, the labels, the RCD, the test voltages, and like strings within about 5%. A breaker
// that power may go through both ways, and no RCD shared with other circuits, are 551.7.1 as it was written again in 2026. When the network operator
// is told is out of Engineering Recommendations G98 and G99. The panel in the sums is made up, and is much like the ones on sale.

import type { Written } from '../../lessons'

export default {
  title: 'Solar panels, roof to board',
  about: 'Why the wires from a roof cannot be turned off, how a string adds up, and what goes on the labels',
  level: 3,
  build: 'home',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'Panels are joined one after another into a string, like the batteries in a torch, and their volts add up. Ten of them give 400 volts or so of d.c.\nThey give it whenever it is light. There is no switch on the sun, so the wires from the roof are live from the moment that they are joined.',
      show: { t: 'parts', of: 'solar-string', lit: ['Panels', 'D.c. cables'] },
    },
    {
      title: 'Why d.c. is not the same',
      words: 'An arc on d.c. goes on burning as the ends come apart, and it is hot enough to set fire to a roof.',
      warn: 'Never pull a connector apart while current is flowing. Turn off first, in the right order.',
      show: {
        t: 'table',
        rows: [
          ['', 'The mains, a.c.', 'The roof, d.c.'],
          ['The current stops', '100 times a second', 'Never, by itself'],
          ['An arc in a small gap', 'Often goes out', 'Burns on'],
          ['A switch for it', 'One for the mains', 'Only one made for d.c.'],
        ],
      },
    },
    {
      title: 'What an isolator leaves live',
      words: 'With both of them off, the roof and the wires down from it are still at full voltage. They go dead at night and not before. So nobody cuts into that cable, whatever is turned off indoors.',
      show: { t: 'parts', of: 'solar-string', lit: ['D.c. isolator', 'A.c. isolator'] },
      ask: {
        q: 'You have to change the d.c. isolator at noon. What do you do about the wires on top of it?',
        answers: ['Turn off the main switch in the house', 'Unplug them up at the panels first, with no current in them', 'Work fast, with gloves on'],
        right: 2,
        why: 'Nothing indoors turns off the roof. Unplugged at both ends of the string, these wires have nothing behind them. Then prove them dead, with the tester on d.c.',
      },
    },
    {
      title: 'Turning it off',
      words: 'Turn it on again the other way round, or the way that the maker says.',
      show: {
        t: 'table',
        rows: [
          ['In this order', 'Why'],
          ['1. The a.c. isolator', 'The inverter stops, and the current with it'],
          ['2. The d.c. isolator', 'Now it opens with nothing flowing'],
          ['3. Wait, and prove it dead', 'The inverter stays charged for some minutes'],
        ],
      },
    },
    {
      title: 'What a string should read',
      words: 'Volts add up along a string. Amps do not. On a cold bright morning there are more volts than the sheet says, and the inverter has to stand that.',
      show: {
        t: 'table',
        rows: [
          ['On the sheet', 'One panel', 'Ten in a string'],
          ['Volts, joined to nothing', '41\u00a0V', '410\u00a0V'],
          ['Amps, short-circuited', '14\u00a0A', '14\u00a0A'],
        ],
      },
      ask: {
        q: 'It is a cool morning, and you read 369 volts on that string. What is wrong?',
        answers: ['Nothing, as it is near enough', 'It is a dull day', 'One panel is not in it'],
        right: 3,
        why: '9 × 41 is 369. A dull day takes the amps down, and hardly touches the volts. Hot panels do read about a tenth less, but these are cool.',
      },
    },
    {
      title: 'On the roof',
      words: '- Nobody goes up without a scaffold round the edge\n- Solar cable only: two layers, made for sun and frost\n- Connectors of one make, put on with its own crimp tool. Two makes that click together are not the same, and they burn\n- Plus and minus run side by side, clipped up off the tiles',
      show: { t: 'kit', things: ['hat', 'boots', 'gloves', 'crimper', 'clips', 'spanner'] },
    },
    {
      title: 'Test it before you join it',
      words: 'Do it for each string, at the d.c. isolator, before it goes to the inverter. A solar tester reads the volts, and then the amps.',
      warn: 'Never short a string with a lead to read the amps. It draws an arc.',
      show: {
        t: 'table',
        rows: [
          ['Test', 'What you want'],
          ['Which is plus', 'Alike on all. One wrong way round ruins the inverter'],
          ['Volts, joined to nothing', 'What you worked out. Like strings, within 5%'],
          ['Insulation, to earth', '1\u00a0MΩ or more. For 410 volts, test at 1000'],
        ],
      },
    },
    {
      title: 'Into the board',
      words: '- A circuit of its own, that shares no RCD with the rest\n- The RCD is the type that the inverter’s maker says, and type B if nothing is said\n- Power comes back along this circuit. A breaker marked for line in and load out is not made for that\n- The a.c. isolator locks in the off position',
      show: { t: 'parts', of: 'solar-string', lit: ['A.c. isolator', 'Board'] },
    },
    {
      title: 'What the labels say',
      words: 'Whoever opens the board next may be a stranger, in the dark, with the house on fire.',
      show: {
        t: 'table',
        rows: [
          ['Where', 'What it says'],
          ['Meter, main switch and board', 'Two supplies. Turn off both'],
          ['D.c. isolator and joint boxes', 'Live in daylight, even when it is turned off'],
          ['Beside the board', 'A drawing, and how to shut it down'],
        ],
      },
    },
    {
      title: 'Take the mains away',
      words: 'With the sun out and the inverter working, turn off the main switch. It has to stop by itself, at once. If it did not, it would feed the street, and somebody mending the cable out there would be holding it.\nPut the mains back. It waits a while before it starts again, and that is right.',
      show: { t: 'parts', of: 'solar-string', lit: ['Inverter'] },
    },
    {
      title: 'Who has to be told',
      words: 'The customer gets the certificate, the readings of every string, the drawing, and the maker’s papers.',
      show: {
        t: 'table',
        rows: [
          ['What it can give, in all', 'Network operator'],
          ['Up to 16 amps a phase', 'Tell them within 28 days (G98)'],
          ['More than that', 'Ask before you fit it (G99)'],
        ],
      },
    },
    {
      title: 'Before you finish',
      words: '- It stopped by itself when the mains went\n- Every string has its readings written down\n- The labels are up, where somebody will see them\n- Nothing is open on the d.c. side, and no connector hangs in a gutter\n- The customer can turn it off, in the right order',
      show: { t: 'parts', of: 'solar-string' },
    },
  ],
} satisfies Written
