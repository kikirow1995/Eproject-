// Volt drop: how much may be lost, how it is worked out from the cable, and how it is worked out from a dead test. The limits are those of BS 7671
// Appendix 4 for a supply off the public network, what each size loses is its table for thermoplastic twin and earth at 70 °C (src/elec), and the
// 1.2 for copper that is hot is the same one that the app uses.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'
const GARAGE = 'Garage sockets'

export default {
  title: 'Volt drop',
  about: 'Work out what a cable loses on the way, from its size or from a dead test, and know when it is too much',
  level: 2,
  build: 'home',
  cover: 7,
  slides: [
    {
      title: 'What this is for',
      words: 'Copper takes some of the volts on the way. The longer the cable, the thinner it is and the more it carries, the less is left at the end. Then lights are dim, a heater is slow, a motor runs hot, and electronics cut out.',
      show: { t: 'path', of: 'neutral' },
    },
    {
      title: 'How much may be lost',
      words: 'It is counted from where the supply comes in to the far end, with every cable on the way added up. These are for a supply off the street, in Appendix 4 of BS 7671.',
      show: {
        t: 'table',
        rows: [
          ['What it feeds', 'The most', 'Of 230 V'],
          ['Lights', '3%', '6.9 V'],
          ['All the rest', '5%', '11.5 V'],
        ],
      },
    },
    {
      title: 'What you need to know',
      words: 'Three things: the current that it will really carry, the size of the cable, and its length. Get the length by following it: up the wall, along, and down again. Straight across the plan is always too short.',
      check: 'The shower: {load: Electric shower}, in {size: Electric shower}, line and earth.',
      look: { view: '3d', whole: true },
      on: [{ t: 'circuit', name: 'Electric shower' }],
    },
    {
      title: 'What each size loses',
      words: 'It is in the tables at the back of BS 7671, in thousandths of a volt for each amp and each metre. The thicker the cable, the less it loses. These are for twin and earth at its hottest.',
      show: {
        t: 'table',
        rows: [
          ['Twin and earth', 'mV per amp per metre'],
          ['1.5 mm²', '29'],
          ['2.5 mm²', '18'],
          ['6 mm²', '7.3'],
        ],
      },
    },
    {
      title: 'Put them together',
      words: 'Multiply all three. That is in thousandths of a volt, so divide by 1000. Say it is 6 mm² for a cooker, 32 A, and 20 m of it.',
      check: '4.7 V is 2% of 230 V. That is well inside 5%.',
      show: {
        t: 'table',
        rows: [
          ['The sum', 'Comes to'],
          ['7.3 × 32 × 20', '4672 mV'],
          ['Divided by 1000', '4.7 V'],
          ['Divided by 230, times 100', '2%'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'Add what came before it',
      words: 'The garage is fed by a cable of its own from the house. What that one loses counts too. People forget it, and then the last socket in the garage is short of volts.',
      check: `The cable to the garage loses {drop: Garage sub-main}. With the sockets on top it is {drop: ${GARAGE}}.`,
      look: { view: '3d', whole: true },
      on: [{ t: 'circuit', name: 'Garage sub-main' }],
    },
    {
      title: 'Three circuits in this house',
      words: `The ring has by far the longest way to go, and it loses the most. It still passes. If somebody wanted to add to it at the far end, this is the one to work out first.`,
      show: {
        t: 'scale',
        marks: [
          { name: 'Cooker', at: '{drop: Cooker}' },
          { name: 'Garage sockets', at: `{drop: ${GARAGE}}` },
          { name: 'Ground floor ring', at: `{drop: ${RING}}` },
        ],
        most: { name: 'The most', at: '5%' },
      },
    },
    {
      title: 'Or from a dead test',
      words: 'On a ring you have it already: line to neutral at the sockets, with the ends crossed. Multiply it by the load, and by 1.2, as copper at work is hotter than when you read it. On a radial, join line and neutral at the board and read at the far end.',
      show: {
        t: 'table',
        rows: [
          ['The ground floor ring', ''],
          ['Line to neutral at a socket', `{ln: ${RING}}`],
          ['The load', `{load: ${RING}}`],
          ['Both, times 1.2, out of 230 V', `{drop: ${RING}}`],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'If it is too much',
      words: 'A thicker cable, a shorter way, or two circuits in place of one. All three are easy on paper, and none of them is once the walls are plastered.',
      show: { t: 'scale', marks: [{ name: 'A long run, in 2.5 mm²', at: '8%', good: false }, { name: 'The same, in 6 mm²', at: '3.2%', good: true }], most: { name: 'The most', at: '5%' } },
      ask: {
        q: 'The sockets at the end of a garden lose 8% on a 2.5 mm² cable. What puts it right?',
        answers: ['A bigger breaker', 'An RCD', 'A thicker cable'],
        right: 3,
        why: 'The breaker and the RCD do not change the volts. 2.5 mm² loses 18 where 6 mm² loses 7.3, so 8% comes down to a little over 3%.',
      },
    },
    {
      title: 'Is it ever measured?',
      words: 'BS 7671 does not ask for it on every job. It is worked out when the cable is chosen. But if lights are dim, read the volts at the board and at the far end, with the load on.',
      warn: 'Reading the volts is live work. Until you are signed off for it, have somebody beside you who is.',
      show: { t: 'table', rows: [['With the load on', 'It reads'], ['At the board', '238 V'], ['At the far end', '232 V'], ['So the way there takes', '6 V']], mark: [4, 2] },
    },
    {
      title: 'Before you finish',
      words: '- You followed the cable, up and down as well as along\n- You counted every cable from where the supply comes in\n- Lights lose 3% at the most, and the rest 5%\n- The sum is kept with the papers of the job, for whoever adds to it next',
      look: { view: 'diagram', circuit: RING },
    },
  ],
} satisfies Written
