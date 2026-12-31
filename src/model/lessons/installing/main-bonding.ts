// Main bonding: what it is for, which pipes and how thick (BS 7671, 411.3.1.2, 544.1.1 and 544.1.2, and Table 54.8, which the app holds a supply to
// in src/elec/intake.ts), and what can hurt whoever takes an old one off: on a PME supply it may be carrying the current of the houses next door.

import { R20 } from '../../../elec/bs7671'
import { table548 } from '../../../elec/intake'
import type { Written } from '../../lessons'

/** What 10 m of 10 mm² copper reads. */
const TEN = `${((R20[10] * 10) / 1000).toFixed(2)} Ω`

export default {
  title: 'Main bonding',
  about: 'Bond the water and the gas where they come in, prove it, and know why an old bond is not just undone',
  level: 2,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'If a fault puts a voltage on the metal of a cooker, the taps go up to it as well, and somebody who touches both at once feels next to nothing. That is what bonding does. Earthing is another thing: it makes the breaker go.',
      warn: 'Never undo an old bond until you have had a clamp meter round it.',
      show: { t: 'parts', of: 'bond', lit: ['Clamp', 'Bond'] },
    },
    {
      title: 'What you need',
      words: 'Green and yellow cable, clamps made to BS 951 with their labels, and something to clean the pipe with. As a rule red clamps are for dry places only, and blue ones for damp as well. The packet says.',
      show: { t: 'kit', things: ['clamp', 'knife', 'strippers', 'cutters', 'spanner', 'driver', 'label', 'tester'] },
    },
    {
      title: 'Which pipes',
      words: 'Bond what brings the outside in: metal that comes out of the ground. The ground can be at one voltage and the house at another. A pipe that comes in as plastic has nothing to bring.',
      show: {
        t: 'table',
        rows: [
          ['What comes in', 'Bond it?'],
          ['Water, gas or oil, in metal', 'Yes'],
          ['The steel frame of a building', 'Yes'],
          ['Plastic, with copper after it', 'Not as a rule'],
        ],
        mark: [2, 2],
      },
      ask: {
        q: 'The water comes in through blue plastic, and is copper inside. The gas comes in as metal. Which needs a bond?',
        answers: ['Both of them', 'The gas', 'Neither, with an RCD on every circuit'],
        right: 2,
        why: 'The gas pipe comes out of the ground as metal, so it can bring a voltage in with it. Plastic cannot. An RCD does not take the place of a bond. If you cannot tell what a pipe is made of outside, ask.',
      },
    },
    {
      title: 'How thick',
      words: 'This house is on {supply}. There it goes by the neutral of the supply, and in nearly every home that comes to 10 mm². With any other kind of earth it is half the size of the earthing conductor, and never under 6 mm².',
      show: {
        t: 'table',
        rows: [
          ['The neutral of the supply', 'Each bond, at least'],
          ['Up to 35 mm²', `${table548(35)} mm²`],
          ['Over 35, up to 50 mm²', `${table548(50)} mm²`],
          ['Over 50, up to 95 mm²', `${table548(95)} mm²`],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'Where on the pipe',
      words: 'After the meter, on the customer’s side of it: within 600 mm, and before the first branch. No meter in the house? Then as near as you can get to where the pipe comes in.',
      check: 'If there is a plastic piece in the pipe there, the clamp goes after it.',
      show: { t: 'parts', of: 'bond', lit: ['Meter', 'Clamp', 'First branch'] },
    },
    {
      title: 'Clean, clamp, label',
      words: 'Clean the pipe right round until it shines: paint and dirt do not carry current. Pull the strap tight, do the screw up, and lock its nut. The label stays on the clamp, where it can be read.',
      check: 'Try to turn the clamp by hand. It does not move on the pipe.',
      show: { t: 'parts', of: 'bond', lit: ['Clamp', 'Label'] },
    },
    {
      title: 'At the earth bar',
      words: 'Each bond goes to the main earth bar, under a screw of its own. One long one may serve both pipes, as long as it goes through the first clamp without being cut.',
      check: 'Take the first clamp off, and the second pipe is still bonded.',
      show: {
        t: 'terminals',
        of: 'earth-bar',
        cores: [
          { from: 'The supply', to: 'Supply', tone: 'green' },
          { from: 'The board', to: 'Board', tone: 'green' },
          { from: 'Water pipe', to: 'Water', tone: 'green' },
          { from: 'Gas pipe', to: 'Gas', tone: 'green' },
        ],
      },
    },
    {
      title: 'Before you undo an old one',
      words: 'On {supply} the current of the houses next door can come along a bond, even with your main switch off. Put a clamp meter round it first. This one is carrying: leave it on, and tell whoever you work for, and the network.',
      warn: 'Taken off, its end can be live. Main switch locked off, one bond at a time.',
      show: { t: 'meter', dial: 'clamp', reads: '2.4 A', good: false, leads: [{ to: 'The bond', tone: 'green' }] },
    },
    {
      title: 'Prove it',
      words: 'With the bond off the bar, null your leads and read from its end to the pipe, beside the clamp. Then read to the clamp itself. Put the bond back on the bar before the power goes on.',
      check: `About ${TEN} for every 10 m of 10 mm². The pipe reads higher than the clamp? It was not clean.`,
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'The end of the bond', tone: 'green' }, { to: 'The pipe, by the clamp', tone: 'black' }], reads: TEN, good: true },
    },
    {
      title: 'Before you finish',
      words: '- Every metal pipe out of the ground has its bond, of the right size\n- Each clamp is tight on clean pipe, with its label on\n- Every bond is back on the bar, and so is the earth of the supply\n- The sizes are on the certificate, for the water and for the gas',
      look: { view: 'certificate', form: 'eic', find: 'bonding' },
    },
  ],
} satisfies Written
