// Proving the main bonds, one at a time. What each should read is worked out from its length by the app's own table of resistances (R20, 10 mm² copper
// at 20 °C). Where the clamp goes is regulation 544.1.2, and that 0.05 Ω is for a joint and not for the length of a wire is how Guidance Note 3 is
// read. The check for current before a bond comes off is from IET Wiring Matters and SELECT, on neutral current that has gone another way.

import { R20 } from '../../../elec/bs7671'
import type { Written } from '../../lessons'

/** What so many metres of 10 mm² reads. */
const ohms = (metres: number) => `${((R20[10] * metres) / 1000).toFixed(2)} Ω`

export default {
  title: 'Prove the bonds',
  about: 'Measure the main bonds to the water and the gas, and know what they should read',
  level: 2,
  build: 'home',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'A pipe that comes in from the street can bring a voltage with it. The bonds tie the water and the gas to the main earth, so that all the metal you can touch at once is at the same voltage.',
      warn: 'The whole house is off for this one, and not only a circuit.',
      show: { t: 'parts', of: 'bond' },
    },
    {
      title: 'Why all of it is off',
      words: 'You are going to take an earth apart. While it is off, a fault anywhere in the house can put 230\u00a0V on one side of the gap, with you holding both.',
      check: 'The main switch is off and locked, and the board is proved dead.',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
    {
      title: 'What you need',
      words: 'The tester, set to low ohms. A long lead on a reel, to get from the main earth to where the pipe comes in. A clamp meter, to see that there is no current in a bond before it comes off.',
      show: { t: 'kit', things: ['tester', 'leads', 'clamp', 'driver', 'spanner', 'label', 'torch', 'form'] },
    },
    {
      title: 'Take the long lead out of it',
      words: 'Hold the tip of the long lead to the tip of the short one, and press null, or zero. A long thin lead reads more than the bond that you are after. Leave it in, and it is the lead that you measure.',
      check: 'It says 0.00 Ω with the two tips together.',
      show: { t: 'meter', dial: 'low-ohms', reads: '0.00 Ω', good: true, leads: [{ to: 'The long lead', tone: 'red' }, { to: 'The short lead', tone: 'black' }] },
    },
    {
      title: 'Is there anything in it?',
      words: 'Put the clamp meter round the bond before you undo it. With the house off there should be next to nothing. Neutral current from the street can go home through the pipes, and then this bond carries it. If it is amps, ring the network.',
      warn: 'If there is current in it, leave the bond on, and find out why first.',
      show: { t: 'meter', dial: 'clamp', reads: '0.00 A', good: true, leads: [{ to: 'The bond', tone: 'green' }] },
    },
    {
      title: 'One end off, one bond at a time',
      words: 'Undo the gas at the main earth, and leave the rest as they are. With both ends on you read every other way round as well: the boiler joins the gas pipe to the water and to its own earth, and hides a broken bond.',
      show: {
        t: 'terminals',
        of: 'earth-bar',
        cores: [
          { from: 'The supply', to: 'Supply', tone: 'green' },
          { from: 'The board', to: 'Board', tone: 'green' },
          { from: 'Water pipe', to: 'Water', tone: 'green' },
          { from: 'Gas pipe', to: 'Gas', tone: 'green', off: true },
        ],
      },
    },
    {
      title: 'From the wire to the pipe',
      words: 'One lead on the end that you took off. The other on the pipe itself, beside the clamp and not on it. Then the grip of the clamp is in the reading too.',
      check: `About ${ohms(10)}, for 10 m of it.`,
      show: { t: 'meter', dial: 'low-ohms', reads: ohms(10), good: true, leads: [{ to: 'The end that is off', tone: 'red' }, { to: 'The pipe, by the clamp', tone: 'black' }] },
    },
    {
      title: 'What it should read',
      words: 'It is one length of wire and one clamp, so it reads what that length gives. Pace out how far it goes. Well over that means a bad joint, or a wire that is thinner than it should be.',
      show: { t: 'table', rows: [['How far it goes', '10 mm² reads'], ['5 m', ohms(5)], ['10 m', ohms(10)], ['20 m', ohms(20)]] },
    },
    {
      title: 'Is it a fail?',
      words: `A bond goes 40 m, to the far side of a big house. It is 10 mm², and it reads ${ohms(40)}. Somebody says that the most it can be is 0.05 Ω.`,
      show: { t: 'meter', dial: 'low-ohms', reads: ohms(40) },
      ask: {
        q: 'What do you say?',
        answers: ['It is right for its length', 'It fails: 0.05 Ω is the most', 'Take the lead out of it, and try again'],
        right: 1,
        why: 'About 0.05 Ω is the most for a joint, such as a pipe and its clamp. A length of wire reads what its length gives it, and 40 m of this gives just that.',
      },
    },
    {
      title: 'Is it in the right place?',
      words: 'On the customer’s side of the meter or the stop tap, on hard metal pipe, before the first branch. Within 600 mm of the meter, if there is room. Clean metal under the clamp, and the label left on.\nWhere the pipe comes in as plastic it may need no bond: ask.',
      show: { t: 'parts', of: 'bond', lit: ['Clamp', 'First branch', 'Label'] },
    },
    {
      title: 'Before you finish',
      words: '- Every bond is back under its screw, and tight, before any power goes on\n- You have looked at each of them again, one by one\n- Both labels are on\n- The size of the bonds is on the certificate, with a tick for each one that you proved',
      show: { t: 'terminals', of: 'earth-bar', cores: [{ from: 'The supply', to: 'Supply', tone: 'green' }, { from: 'The board', to: 'Board', tone: 'green' }, { from: 'Water pipe', to: 'Water', tone: 'green' }, { from: 'Gas pipe', to: 'Gas', tone: 'green' }], good: true },
    },
  ],
} satisfies Written
