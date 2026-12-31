// A kettle, from the look over it to the label: something of class I, whose metal is earthed by its lead. The limits are the ones that the app holds a
// test to (src/elec/pat.ts), which are those of the 5th edition of the IET Code of Practice for In-service Inspection and Testing. That most of what
// is wrong is found by looking is HSE INDG236.

import type { Written } from '../../lessons'

const HERE = { building: 'Harbour House', floor: 'First floor', room: 'Kitchen' }

export default {
  title: 'PAT: a kettle',
  about: 'Look over and test a class I appliance, know what it should read, and know when to take it out of use',
  level: 1,
  build: 'work',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'A kettle at work is lifted, splashed and knocked all day. Its metal is made safe by the earth in its lead. If that has gone, nobody can tell, until the metal goes live. So you look it over, and then you test it.',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [{ t: 'asset', name: 'Kettle', ...HERE }],
    },
    {
      title: 'What you need',
      words: 'A tester made for appliances, a screwdriver, fuses of 3, 5 and 13 A, labels, a pen, and the list of what is there.\nAsk before you unplug anything. Something may have to be saved first, or be shut down.',
      show: { t: 'kit', things: ['pat', 'driver', 'label', 'pen', 'form', 'phone'] },
    },
    {
      title: 'Which class is it?',
      words: 'This decides which tests you do. It has bare metal that you can touch, and no double square on its plate, so it is class I: it depends on its earth. With the double square it is class II, and has no earth to test.',
      show: { t: 'parts', of: 'classes', lit: ['Class I'] },
    },
    {
      title: 'Look at all of it first',
      words: 'Most of what is wrong is found by looking.\n- The case: cracks, burns, anything loose or missing\n- The lead: cuts, tape, crushed places, and its outer sheath right into both ends\n- Where it stands: too near the sink, or on a lead that trips people',
      warn: 'If it does not look right, it fails. Do not plug it in to see.',
      look: { view: 'room', ...HERE, towards: 'left' },
      on: [{ t: 'asset', name: 'Kettle', ...HERE }],
    },
    {
      title: 'Open the plug',
      words: 'Brown to L, blue to N, green and yellow to E, each screw tight. The grip holds the outer sheath, and not the wires. A plug that is moulded on cannot be opened: look at its pins and its fuse.',
      check: 'The fuse for this one is {fuse of: Kettle}, with BS\u00a01362 on it.',
      show: { t: 'parts', of: 'plug', lit: ['Fuse', 'Cord grip', 'Earth'] },
    },
    {
      title: 'Test its earth',
      words: 'Plug it in to the tester. Clip the lead to bare metal of the case: paint and dirt do not count. Press, and while it reads, bend the lead along its length and at both ends. If the figure jumps, there is a break in it.',
      check: 'At most 0.1 Ω, and the bit more that its own lead has.',
      show: { t: 'meter', dial: 'pat-earth', reads: '{read earth of: Kettle}', good: true, leads: [{ to: 'Bare metal of the kettle', tone: 'black' }] },
    },
    {
      title: 'A long lead reads more',
      words: 'Its own earth wire has some resistance, so add that to the 0.1 Ω. This kettle, on 1 m of 1.25 mm², may read about 0.12 Ω. Something on 5 m of 0.75 mm² may read 0.23 Ω and still pass.',
      show: {
        t: 'table',
        rows: [
          ['Size of the lead', 'Earth of 1 m', 'Most on 2 m'],
          ['0.75 mm²', '0.026 Ω', '0.15 Ω'],
          ['1.25 mm²', '0.016 Ω', '0.13 Ω'],
          ['1.5 mm²', '0.013 Ω', '0.13 Ω'],
        ],
      },
    },
    {
      title: 'Then its insulation',
      words: 'Switch the kettle on, or the test stops at its switch. The tester puts 500 V on line and neutral together, and reads what gets through to the case.',
      check: 'At least 1 MΩ. What heats or cooks at 3\u00a0kW or more may go down to 0.3\u00a0MΩ.',
      warn: 'Do not touch the kettle while it tests.',
      show: { t: 'meter', dial: 'pat-insulation', at: '500 V', reads: '{read ir of: Kettle}', good: true },
    },
    {
      title: 'Does it work?',
      words: 'Only now does it go into a socket. Put some water in, switch it on, and stay with it. It heats, it switches itself off when it boils, and nothing buzzes or smells.',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [{ t: 'asset', name: 'Kettle', ...HERE }],
      ask: {
        q: 'The earth reads 0.06 Ω, and the insulation is over 100 MΩ. There is tape round the lead. What is it?',
        answers: ['A pass: both figures are good', 'A pass, with a note about the tape', 'A fail'],
        right: 3,
        why: 'Tape hides a cut, and no figure shows it. It fails on what you saw. Fit a new lead, and test it again.',
      },
    },
    {
      title: 'If it fails',
      words: 'It does not go back on the worktop. Put a red label on it, take the lead or the plug off if you are allowed to, and tell whoever is in charge today, not next week. Write down why. If you mend it, all of the tests are done again.',
      show: { t: 'parts', of: 'pat-label', lit: ['Failed'] },
    },
    {
      title: 'Before you finish',
      words: '- It has a label with its number, the date, and who tested it\n- What it read is on the record, and not only that it passed\n- Anything that failed is out of reach, and somebody knows\n- What you unplugged is back in, and works',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [
        { t: 'asset', name: 'Kettle', ...HERE },
        { t: 'asset', name: 'Toaster', ...HERE },
      ],
    },
  ],
} satisfies Written
