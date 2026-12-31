// The order that an installation is tested in, and what goes wrong when it is not. The order is that of section 643 of BS 7671 and IET Guidance
// Note 3. That a loop worked out from Ze and R1+R2 saves a live test is from IET Wiring Matters, May 2025. The figures are the app's own for this build.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'
const COOKER = 'Cooker'

export default {
  title: 'The order of the tests',
  about: 'Know which test comes next and why, and what a good reading hides when they are out of order',
  level: 2,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'On a new job the tests go in one order. The dead ones come first, and each makes the next one safe, or makes it true. Out of order, a good reading can sit on top of a bad fault.',
      warn: 'For the dead tests, all of it is isolated and proved dead.',
      look: { view: '3d', building: 'House', whole: true },
    },
    {
      title: 'The dead ones, in order',
      words: '- Earths and bonds: each goes all the way\n- Rings: the three steps\n- Insulation\n- Polarity: switches and breakers are in the line\n- The electrode, if the house has one of its own\nThe boxes on the schedule run nearly the same way.',
      look: { view: 'certificate', form: 'eic', find: RING, read: [`{read r1: ${RING}}`, `{read r2: ${RING}}`, `{read r1r2: ${RING}}`, `{read ir: ${RING}}`] },
    },
    {
      title: 'Why the earths are first',
      words: 'If a line touches this metal case, the earth is what brings the breaker down. Here the earth is broken, and nothing trips. That is why every earth is proved before there is any power for it to deal with.',
      warn: 'With a broken earth, the metal case waits at 230\u00a0V for whoever touches it.',
      show: { t: 'path', of: 'fault', broken: 'cpc' },
    },
    {
      title: 'Why the wires come before insulation',
      words: 'Say that a wire is broken where this cable is opened. From the board you test the near half, and it reads well. The fault is in the far half, where the test never went. Prove that the wire goes all the way, and then test it.',
      show: { t: 'halve', of: 6, cut: 3, ends: ['Board', 'Far end'], reads: ['Over 999 MΩ', '0.01 MΩ'], bad: 2 },
    },
    {
      title: 'Why insulation comes before power',
      words: 'Where a line touches a neutral or the earth, the tester finds it with a current too small to hurt the cable. Find it with the main switch, and it is a bang, and may be a new cable.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '0.00 MΩ', good: false },
    },
    {
      title: 'Why polarity comes before power',
      words: 'Say that this is a light, and the break in its neutral is the switch. It goes out, so everybody thinks that it is off. The lamp holder is still at 230\u00a0V, and somebody is about to change the lamp.',
      show: { t: 'path', of: 'neutral', broken: 'neutral' },
    },
    {
      title: 'Then the live ones',
      words: 'Only when every dead test is right does the power go on. These have an order too, and each is done with live parts in front of you.',
      show: { t: 'table', rows: [['In this order', 'What it tells you'], ['Ze, and the fault current', 'The supply is what it should be'], ['Zs at the far end of each', 'The breaker will go in time'], ['RCDs, then every switch', 'They trip, and it all works']] },
    },
    {
      title: 'Save yourself a live test',
      words: `Zs can be worked out. Ze is read once at the board, and R1+R2 you have already. Here {ze} and {r1r2: ${COOKER}} make {zs: ${COOKER}} at the cooker. Where your firm works that way, that is one less time with a live terminal under your hands.`,
      show: { t: 'path', of: 'loop', circuit: COOKER },
    },
    {
      title: 'When one of them fails',
      words: 'Stop there, and put it right. Then do that test again, and any test before it that the fault could have spoiled.',
      show: { t: 'ring', step: 'ends', of: 'neutral', broken: 'neutral', circuit: RING },
      ask: {
        q: 'Insulation is low on a ring. You find a nail through the cable, and put in a new length. What do you test?',
        answers: ['The insulation: it was the one that failed', 'The ring and its earth again, then the insulation', 'Nothing: the nail is out'],
        right: 2,
        why: 'You have parted the ring and joined it again. Prove that it goes all the way round before you trust what an insulation test says about it.',
      },
    },
    {
      title: 'In a house that is lived in',
      words: 'For a report the order can be different. The loop at the board is often read before anything is taken apart, to know that there is an earth at all. How much is tested is agreed with the customer first. If your firm has its own order, that comes before this one.',
      show: { t: 'table', rows: [['A new job', 'A report on an old one'], ['Every dead test, then the live ones', 'The loop at the board first'], ['All of it is tested', 'As much as was agreed'], ['Nobody lives there yet', 'Ask what can go off, and when']] },
    },
    {
      title: 'Before you finish',
      words: '- Every box on the schedule has a reading, or the reason why it has none\n- Nothing is still joined that you joined for a test\n- All that you unplugged or took out of a terminal is back\n- The number of the tester is on the form',
      look: { view: 'certificate', form: 'eic', find: COOKER, read: [`{read r1r2: ${COOKER}}`, `{read ir: ${COOKER}}`, `{read zs: ${COOKER}}`] },
    },
  ],
} satisfies Written
