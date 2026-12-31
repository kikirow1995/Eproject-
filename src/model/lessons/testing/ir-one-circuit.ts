// Insulation resistance of one circuit, taken out of its RCBO. The 500 V and the 1 MΩ are Table 64 of BS 7671; that anything under 2 MΩ is looked
// into is from IET Guidance Note 3, and is what the app itself says (src/elec/odd.ts). That a tester is tried with its tips together and apart, and is
// left on to let the cable down, is good practice and not a regulation.

import type { Written } from '../../lessons'

const RADIAL = 'Garage sockets'

export default {
  title: 'Insulation of one circuit',
  about: 'Test the insulation of a circuit, know a good reading from a false one, and write it down',
  level: 1,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'Insulation keeps the current in its wires. The tester pushes 500 V at it, and measures how little gets through. So here a high reading is the good one.',
      warn: 'Isolate the board and prove it dead. While you press, the wires are at 500 V: nobody touches them.',
      look: { view: 'plan', building: 'Garage', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RADIAL }],
    },
    {
      title: 'What you need',
      words: 'A tester with an insulation range, and clips on its leads so that your hands are free. Everything on the circuit is unplugged. Whatever is wired in to it is switched off or taken off: there is a lesson for that by itself.',
      show: { t: 'kit', things: ['tester', 'leads', 'volts', 'proving-unit', 'lock', 'tag', 'driver', 'form'] },
    },
    {
      title: 'Try the tester first',
      words: 'Set it to 500 V. Hold the tips together and press: it has to read nothing. Hold them apart and press: it goes over the top of its scale.\nDo both. With a broken lead, every cable in the house looks perfect.',
      check: 'Together it says 0.00 MΩ.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '0.00 MΩ', good: true, leads: [{ to: 'The other tip', tone: 'red' }, { to: 'Held to it', tone: 'black' }] },
    },
    {
      title: 'Take it out of its breaker',
      words: 'Take the line and the neutral of the circuit out of the RCBO, and bend them clear of everything. The electronics in there can pull the reading down, and the test may spoil them. The earth stays in its bar.',
      show: {
        t: 'terminals',
        of: 'rcbo',
        cores: [
          { from: RADIAL, to: 'L out', tone: 'brown', off: true },
          { from: RADIAL, to: 'N out', tone: 'blue', off: true },
        ],
      },
    },
    {
      title: 'Line to neutral',
      words: 'One lead on each. Press, and hold it until the figure stops moving. A long cable takes a few seconds, because it fills up like a tank before it settles.',
      check: 'In the hundreds, or over the top of the scale.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: 'Over 999 MΩ', good: true, leads: [{ to: 'Line', tone: 'red' }, { to: 'Neutral', tone: 'black' }] },
    },
    {
      title: 'Let it down before you touch it',
      words: 'Take your finger off the button, and leave the leads on. The cable is still full, and the tester empties it for you in a second or two. Not sure that it has? Your voltage tester will tell you.',
      warn: 'Pull the leads off too soon, and the cable can give the 500 V to you.',
      show: { t: 'meter', dial: 'volts', reads: '0 V', good: true, leads: [{ to: 'Line', tone: 'red' }, { to: 'Neutral', tone: 'black' }] },
    },
    {
      title: 'Then each of them to earth',
      words: 'Line to the earth bar, and neutral to the earth bar. All the metal of the building is on that bar, so this finds a way out anywhere along the cable.',
      show: { t: 'table', rows: [['Leads on', 'A sound new cable'], ['Line and neutral', 'Over 999 MΩ'], ['Line and earth', 'Over 999 MΩ'], ['Neutral and earth', 'Over 999 MΩ']] },
    },
    {
      title: 'What it means',
      words: '1 MΩ is the least that the regulations let through. New cable reads hundreds of times that. So a new circuit that only just passes has something wrong with it.',
      show: { t: 'table', rows: [['It reads', 'It means'], ['2 MΩ or more', 'It passes. A new one is in the hundreds'], ['From 1 to 2 MΩ', 'It passes. Find out why it is low'], ['Under 1 MΩ', 'It fails. It stays off']], mark: [4, 2] },
    },
    {
      title: 'When it is low',
      words: 'Line to neutral reads 0.04 MΩ. Line to earth and neutral to earth are both over 999.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '0.04 MΩ', good: false, leads: [{ to: 'Line', tone: 'red' }, { to: 'Neutral', tone: 'black' }] },
      ask: {
        q: 'What do you do first?',
        answers: ['Look for something that is still on the circuit', 'Write it down as a fail', 'Put in a new cable'],
        right: 1,
        why: 'Low between the two and good to earth is nearly always a thing that was left on: a charger, a lamp, a socket with USB in it. Damp, or a nail, mostly shows to earth as well.',
      },
    },
    {
      title: 'Write it down',
      words: 'There are two boxes. The first is live to live. The second is live to earth, and it takes the lower of the two that you read. Over the top of the scale? Write it as more than the most that your tester can read. The volts that you used go beside them.',
      look: { view: 'certificate', form: 'eic', find: RADIAL, read: [`{read ir: ${RADIAL}}`] },
    },
    {
      title: 'Before you finish',
      words: '- Line and neutral are back in the RCBO, tight, and pulled\n- No bare end was left where you worked\n- What you took off or unplugged can go back\n- Polarity is next, and after that the power',
      look: { view: 'board', board: 'Garage CU', off: ['main'], locked: true },
      on: [{ t: 'board', name: 'Garage CU' }],
    },
  ],
} satisfies Written
