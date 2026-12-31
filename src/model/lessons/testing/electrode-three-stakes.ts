// The resistance of an earth electrode, with a tester made for it and two stakes. The method is the one of IET Guidance Note 3 and of BS 7430, and
// that no reading is more than 5 % from the average is what the app itself asks for (src/elec/tools.ts). The most that 30 mA allows is worked out from
// the 50 V of regulation 411.5.3, and that over 200 Ω may not be steady is the note to Table 41.5.

import { maxZsRcd } from '../../../elec/bs7671'
import type { Written } from '../../lessons'

export default {
  title: 'Test an earth rod',
  about: 'Measure an earth electrode with two stakes and a tester, and know when to believe it',
  level: 3,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'Most houses get their earth from the network. One that does not has a rod in the ground, and it is all there is to make the RCD trip. This is how you find out how good it is.',
      warn: 'The house has no earth while the rod is off. Isolate all of it first, and prove it dead.',
      show: { t: 'parts', of: 'stakes', lit: ['Electrode'] },
    },
    {
      title: 'What you need',
      words: 'An earth electrode tester, or a multifunction tester that has it. Two stakes, a hammer, and two long leads. You need open ground, 20 to 30 m of it. Gloves, and somebody to ask what is buried there.',
      warn: 'Do not drive a stake in until you know where the cables and pipes are.',
      show: { t: 'kit', things: ['tester', 'stakes', 'leads', 'volts', 'proving-unit', 'lock', 'spanner', 'gloves'] },
    },
    {
      title: 'Take the rod off',
      words: 'The main switch is off and locked, and the board is proved dead. Undo the earth wire at the rod, or at the main earth bar, so that the rod is by itself. Left on, you measure every pipe that is bonded to it as well.',
      show: {
        t: 'terminals',
        of: 'earth-bar',
        cores: [
          { from: 'The board', to: 'Board', tone: 'green' },
          { from: 'Water pipe', to: 'Water', tone: 'green' },
          { from: 'Gas pipe', to: 'Gas', tone: 'green' },
          { from: 'The rod', to: 'Rod', tone: 'green', off: true },
        ],
      },
    },
    {
      title: 'Put the two stakes in',
      words: 'The outer one goes a long way off: 20 m or more is usual, and further for a deep rod. The inner one goes half way, in a line with the other two. Hammer them in until they are firm.',
      show: { t: 'parts', of: 'stakes', lit: ['Electrode', 'Inner stake', 'Outer stake'] },
    },
    {
      title: 'Join it up, and read',
      words: 'The tester sends a small current through the ground, from the outer stake to the rod, and measures from the inner one. Its book says which lead goes where. Press, and write it down.',
      show: { t: 'meter', dial: 'earth', reads: '84 Ω', leads: [{ to: 'The rod', tone: 'green' }, { to: 'The inner stake', tone: 'black' }, { to: 'The outer stake', tone: 'red' }] },
    },
    {
      title: 'Move the inner stake, twice',
      words: 'Move it about 3 m nearer to the rod, and read again. Then about 3 m further off than the first place, and read again. Nothing else moves.',
      check: 'Three readings that are nearly the same.',
      show: { t: 'parts', of: 'stakes', lit: ['Inner stake', 'Moved stake'] },
    },
    {
      title: 'Can you believe it?',
      words: 'Add the three, and divide by three. If none of them is more than 5 % away from that, it is the answer. If one is, the stakes are too near to each other: move the outer one further off, and start again.',
      show: { t: 'table', rows: [['Inner stake', 'It reads'], ['Half way', '84 Ω'], ['Nearer the rod', '82 Ω'], ['Further off', '86 Ω']] },
    },
    {
      title: 'Try one yourself',
      words: 'Half way it reads 90 Ω. Nearer the rod it reads 60 Ω, and further off it reads 120 Ω.',
      show: { t: 'table', rows: [['Inner stake', 'It reads'], ['Half way', '90 Ω'], ['Nearer the rod', '60 Ω'], ['Further off', '120 Ω']] },
      ask: {
        q: 'What do you write down?',
        answers: ['90 Ω: it is the average', 'Nothing yet: move the outer stake further off', '60 Ω: it is the lowest'],
        right: 2,
        why: 'They are a third away from the average, so the rod and the outer stake are too near to each other. The figure means nothing until the three agree.',
      },
    },
    {
      title: 'Is it low enough?',
      words: `With a 30 mA RCD the rod may be as high as ${maxZsRcd(30)} Ω, and the RCD still trips in time. But ground dries out in summer and freezes in winter. Over 200 Ω it may not stay where it is, so it wants a longer rod, or another one.`,
      show: { t: 'table', rows: [['It reads', 'What you do'], ['Under 200 Ω', 'Write it down'], [`From 200 to ${maxZsRcd(30)} Ω`, 'It passes, but it may drift. Get it lower'], [`Over ${maxZsRcd(30)} Ω`, 'It fails with a 30 mA RCD']] },
    },
    {
      title: 'When there is no room for stakes',
      words: 'In a street there is often nowhere to put them. Then a loop tester is used on the supply, with the rod by itself and the house still off. It reads a little higher than the rod is, which is the safe side.',
      warn: 'The loop test is live. Do not do it until somebody has shown you how.',
      show: { t: 'meter', dial: 'loop', reads: '92 Ω', leads: [{ to: 'Line', tone: 'red' }, { to: 'The rod only', tone: 'green' }] },
    },
    {
      title: 'Before you finish',
      words: '- The rod is back on, tight, before any power goes on\n- Its clamp has its label, and its cover is on\n- The three readings and the average are written down\n- The stakes are out, and the holes are filled in\n- The RCD is tested as soon as it is live',
      show: { t: 'terminals', of: 'earth-bar', cores: [{ from: 'The board', to: 'Board', tone: 'green' }, { from: 'Water pipe', to: 'Water', tone: 'green' }, { from: 'Gas pipe', to: 'Gas', tone: 'green' }, { from: 'The rod', to: 'Rod', tone: 'green' }], good: true },
    },
  ],
} satisfies Written
