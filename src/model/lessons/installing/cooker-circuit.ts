// A cooker circuit: what it is worked out at in a home (10 A, 30% of the rest, and 5 A for a socket on its switch: On-Site Guide, Table A1, which
// the app goes by in src/elec/load.ts), where the switch goes, and what has to read right. The 2 m to the switch is advice, and not a regulation.

import type { Written } from '../../lessons'

const COOKER = 'Cooker'

export default {
  title: 'A cooker circuit',
  about: 'Work out what a cooker takes, run its own cable to a switch and an outlet, and test it',
  level: 2,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'A cooker takes more than a plug can carry, so it has a breaker and a cable of its own. The cable goes to a switch on the wall, and on from there to an outlet behind the cooker.',
      warn: 'Isolate at the board. With the switch on the wall off, one side of it is still live.',
      look: { view: 'diagram', circuit: COOKER },
      on: [{ t: 'item', name: 'Cooker control unit' }, { t: 'item', name: 'Cooker outlet' }],
    },
    {
      title: 'What you need',
      words: 'A cooker switch that breaks line and neutral, an outlet with a clamp in it, and boxes that are deep enough: 47 mm is usual for the switch. Cable this thick does not fold into a shallow one.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'torque', 'strippers', 'cutters', 'tester'] },
    },
    {
      title: 'What it really takes',
      words: 'Nobody has every ring and both ovens on full for long, and each of them turns itself on and off as it cooks. So in a home it is worked out like this, at the 240 V that makers mark their cookers for. This one comes to {load: Cooker}.',
      show: {
        t: 'table',
        rows: [
          ['A cooker of 11 kW', 'Comes to'],
          ['All of it on at once', '46 A'],
          ['10 A, and 30% of the other 36 A', '21 A'],
          ['And 5 A for a socket on its switch', '26 A'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'Breaker and cable, in that order',
      words: 'What it takes, then the breaker, then what the cable can carry where it runs. Each is at least as much as the one before. This cable is {size: Cooker}.',
      show: { t: 'scale', marks: [{ name: 'It takes', at: '{load: Cooker}' }, { name: 'Its breaker', at: '32 A' }, { name: 'Its cable', at: '{carries: Cooker}' }] },
      ask: {
        q: 'The only way for the same cable is through 100 mm of insulation. What do you do?',
        answers: ['Nothing: this size is always right for a cooker', 'Fit a bigger breaker', 'Look up what it carries that way, and go up a size if it is not enough'],
        right: 3,
        why: 'Insulation keeps the heat in, so the same cable may carry less than the breaker lets through. A bigger breaker lets even more through, and makes it worse.',
      },
    },
    {
      title: 'Where the switch goes',
      words: 'To the side, and never over the cooker: nobody should have to reach across a burning pan to turn it off. Not more than 2 m away is the usual advice. One switch may do for a hob and an oven, if it is near enough to both.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner' },
      on: [{ t: 'item', name: 'Cooker control unit' }],
    },
    {
      title: 'At the switch',
      words: 'From the board to supply, and on to the cooker from load. Bend each wire to where it goes before you put it in. The screws of the front hold it on: they are not there to pull thick wires into the box.',
      check: 'Off, it breaks both line and neutral.',
      show: {
        t: 'terminals',
        of: 'cooker',
        cores: [
          { from: 'From the board', to: 'L supply', tone: 'brown' },
          { from: 'From the board', to: 'N supply', tone: 'blue' },
          { from: 'From the board', to: 'E', tone: 'green' },
          { from: 'To the outlet', to: 'L load', tone: 'brown' },
          { from: 'To the outlet', to: 'N load', tone: 'blue' },
          { from: 'To the outlet', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Behind the cooker',
      words: 'The outlet is low down, where the cooker hides it. The cable to the cooker goes under its clamp, which takes the pull when somebody drags the cooker out to clean. Leave enough cable for them to do it.',
      check: 'Pull the cable. The clamp holds it, and nothing moves at the terminals.',
      look: { view: 'wall', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner', towards: 'top' },
      on: [{ t: 'item', name: 'Cooker outlet' }],
    },
    {
      title: 'Dead tests',
      words: 'Join line and earth at the board, and read R1+R2 at the outlet, with the switch on.\nThen insulation: the cable by itself first, and then with the cooker on it. One that has stood in the cold can read low until it has been warm for a while.',
      check: 'R1+R2 here was {read r1r2 at: Cooker outlet}. Insulation is over 1 MΩ.',
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'L, at the outlet', tone: 'red' }, { to: 'E, at the outlet', tone: 'green' }], reads: '{read r1r2 at: Cooker outlet}', good: true },
    },
    {
      title: 'Live tests',
      words: 'Zs at the outlet, on the setting that does not trip the RCD. Or do not open it live at all, and add Ze to the R1+R2 that you read. Then the RCD itself.',
      check: 'Zs is never over {max read: Cooker} here, and this read {read zs at: Cooker outlet}. The RCD went in {read rcd: Cooker}.',
      show: { t: 'meter', dial: 'loop-no-trip', reads: '{read zs at: Cooker outlet}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- Every ring and the oven have been on, all at once, for a few minutes\n- The switch turns all of it off, and the customer has done it once\n- The cooker goes back without trapping its cable\n- What it takes, and every reading, is on the schedule',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: COOKER }],
    },
  ],
} satisfies Written
