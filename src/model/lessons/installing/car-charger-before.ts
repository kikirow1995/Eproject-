// What is settled before a car charger is bought. Checked against BS 7671 Section 722: a circuit of its own (722.311), an RCD of its own and which
// type (722.531.3.101), and the supplier's combined earth outdoors (722.411.4.1). When the network operator is told is out of the form that the
// operators share, for 60 A and under. The bars of a day are a made-up house, to show how the limit works.

import type { Written } from '../../lessons'

const CHARGER = { t: 'item', name: 'EV charge point 7.4 kW' } as const

export default {
  title: 'Before you fit a car charger',
  about: 'Is the supply big enough, which RCD, what about the earth, where it goes, and who has to be told',
  level: 2,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'A car charger takes more, and for longer, than anything else in a house: the same as a shower that is left on all night. Most of what goes wrong is decided before anything is on the wall.\nThis visit is for looking and adding up. Nothing is opened, and nothing is live in your hands.',
      look: { view: '3d', building: 'Garage' },
      on: [CHARGER],
    },
    {
      title: 'Start at the meter',
      words: '- The size of the main fuse, or the network operator’s word for it\n- One cable in, or two. The second may feed next door\n- How thick the tails are, and what the earth is\n- A sound board, with a way free',
      warn: 'Never pull the main fuse to have a look. It is sealed, and it is not yours.',
      show: { t: 'parts', of: 'intake', lit: ['Main fuse', 'Tails', 'Circuits'] },
    },
    {
      title: 'Add it up',
      words: 'The charger is counted in full, as it may run for hours on end. The rest of the house is counted as what is likely to be on together, and there is a way to work that out.\nMain fuse here: {fuse}. The charger: {load: EV charge point}. The rest of the house has to fit in what is left.',
      look: { view: 'board', board: 'Consumer unit' },
    },
    {
      title: 'When it does not fit',
      words: 'A clamp on the meter tails tells the charger what the whole house is taking. The charger turns itself down so that the main fuse never carries too much. The car is full a little later, and nobody notices.',
      show: { t: 'parts', of: 'load-limit' },
      ask: {
        q: 'The limit is 60 amps. The house is taking 50. What does the car get?',
        answers: ['32, the same as always', 'Nothing at all', '10'],
        right: 3,
        why: '60 less 50 is 10. With fewer than 6 left it stops, and starts again when it can.',
      },
    },
    {
      title: 'A circuit of its own',
      words: 'Nothing else is on it. It carries {load: EV charge point} for hours, so the cable is chosen for that: {size: EV charge point} here, which can carry {carries: EV charge point}. It loses {drop: EV charge point} of the volts by the far end.',
      look: { view: 'diagram', circuit: 'EV charge point' },
    },
    {
      title: 'Which RCD',
      words: 'A car can leak smooth d.c., and that stops an ordinary RCD from working. So look in the maker’s sheet before you buy one. It is 30\u00a0mA, and it turns off line and neutral both. This house has type B.',
      show: {
        t: 'table',
        rows: [
          ['What the sheet says', 'What feeds it'],
          ['It has 6\u00a0mA d.c. protection built in', 'Type A, or F or B'],
          ['It has none', 'Type B'],
          ['Whatever it says', 'Never type AC'],
        ],
      },
    },
    {
      title: 'When the neutral breaks',
      words: 'In most streets the neutral and the earth are one wire. If it breaks, everything that is earthed goes live. Indoors all of it is live together, and you may feel nothing. A car stands outdoors, on wet ground, and so does the person touching it.',
      show: { t: 'path', of: 'fault', broken: 'pen' },
    },
    {
      title: 'Three ways round it',
      words: 'An RCD will not help here, as nothing is missing between the line and the neutral. Find out which of these it is before you order.',
      show: {
        t: 'table',
        rows: [
          ['What it is', 'What it does'],
          ['Built into the charger', 'Watches the volts, and cuts off the car, earth and all'],
          ['A box of its own', 'The same, for a charger that has none'],
          ['An earth rod', 'The car is not joined to the house’s earth at all'],
        ],
      },
    },
    {
      title: 'Where it goes',
      words: '- The lead reaches the car without crossing a path\n- No car can back into it, or there is a post in front\n- Somebody in a wheelchair can reach it\n- The phone signal or the Wi-Fi gets that far\n- The cable can get there tidily',
      look: { view: '3d', building: 'Garage', from: 'right' },
      on: [CHARGER],
    },
    {
      title: 'Who has to be told',
      words: 'Every charger is put on the network operator’s list.',
      show: {
        t: 'table',
        rows: [
          ['The whole house, with the charger', 'What you do'],
          ['60 amps or less, and the supply is sound', 'Fit it, and tell them within 28 days'],
          ['More than 60, or shared with next door', 'Ask first, and wait for a yes'],
        ],
      },
      ask: {
        q: 'Two cables come out of the bottom of the main fuse. The customer wants it on Friday. What do you do?',
        answers: ['Ask the network operator first', 'Fit it on Friday, and tell them after', 'Fit one that charges at half the speed'],
        right: 1,
        why: 'The two houses share one cable from the street. The operator may have to split them first, and that can take months.',
      },
    },
    {
      title: 'Before you finish',
      words: '- The sum is written down, and it fits\n- You know the RCD, the cable, and what looks after the earth\n- The network operator has said yes, if it has to\n- The customer has agreed where it goes, and what it costs',
      look: { view: '3d', building: 'Garage' },
      on: [CHARGER],
    },
  ],
} satisfies Written
