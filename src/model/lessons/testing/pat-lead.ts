// An extension lead, which is tested as something of class I with two ends. What its earth may read is a tenth of an ohm and its own earth wire, from the
// table of flexible leads in src/elec/pat.ts. How long each size may be is the advice of the IET Code of Practice for In-service Inspection and Testing,
// and so is 250 V for a lead with surge protection in it.

import type { Written } from '../../lessons'

const HERE = { building: 'Harbour House', floor: 'First floor', room: 'Open-plan office' }

export default {
  title: 'PAT: an extension lead',
  about: 'Look over a lead with sockets on it, know how long it may be, and test its earth, its insulation and which way round it is',
  level: 1,
  build: 'work',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'Under desks like these are leads with sockets on them. They are pulled, trodden on and run over by chairs. If the earth in one breaks, everything on it has lost its earth. And it all still works, so nobody knows.',
      look: { view: 'room', ...HERE },
    },
    {
      title: 'What you need',
      words: 'The tester, and the adaptor for leads that came with it: both ends of the lead have to reach the tester. A screwdriver, a tape measure, 13 A fuses, labels and a pen.\nAsk before you unplug it. There may be a computer on it.',
      show: { t: 'kit', things: ['pat', 'driver', 'tape', 'label', 'pen', 'form'] },
    },
    {
      title: 'Look along all of it',
      words: '- The lead: unroll it to the end. Cuts, burns, flat places\n- Both cord grips: they hold the sheath, and no wires show\n- The sockets: no cracks, no scorch marks, and the shutters close',
      warn: 'Tape on a lead is a fail. So is a join that somebody has made in it.',
      show: { t: 'parts', of: 'extension', lit: ['Lead', 'Cord grips', 'Sockets'] },
    },
    {
      title: 'What size, and how long?',
      words: 'The size is printed along it. 3G1.25 is three wires of 1.25 mm², and one of them is the earth. A thin lead that is too long will not blow its fuse when it should.\nLonger than these, it has to be used with an RCD of 30 mA.',
      show: {
        t: 'table',
        rows: [
          ['Size', 'Longest', 'Most its earth may read'],
          ['1.25 mm²', '12 m', '0.29 Ω'],
          ['1.5 mm²', '15 m', '0.30 Ω'],
          ['2.5 mm²', '25 m', '0.30 Ω'],
        ],
      },
    },
    {
      title: 'Open the plug',
      words: 'Brown to L, blue to N, green and yellow to E, and the screws tight. A fuse of 13 A, marked BS\u00a01362. Never foil, and never a piece of wire.\nIf the sockets at the other end have a cover with screws, look in there as well.',
      show: { t: 'parts', of: 'plug', lit: ['Line', 'Neutral', 'Earth', 'Fuse', 'Cord grip'] },
    },
    {
      title: 'Test its earth',
      words: 'From the earth pin of the plug to the earth of the sockets, and each socket has its own. While it reads, bend the lead: at the plug, at the sockets, and along it. If the figure jumps, a wire is breaking.',
      check: '2 m of 1.25 mm² has 0.03 Ω of its own, so the most is 0.13 Ω.',
      show: { t: 'meter', dial: 'pat-earth', reads: '0.05 Ω', good: true, leads: [{ to: 'The earth of each socket', tone: 'black' }] },
    },
    {
      title: 'Then its insulation',
      words: 'With nothing plugged in to it, and all of its switches on. The tester puts 500 V on line and neutral together, and reads to earth.\nOne with surge protection in it reads low at 500\u00a0V with nothing wrong. Test that at 250\u00a0V.',
      check: 'At least 1 MΩ. A good one reads as high as the tester goes.',
      show: { t: 'meter', dial: 'pat-insulation', at: '500 V', reads: 'Over 199 MΩ', good: true, leads: [{ to: 'The earth of each socket', tone: 'black' }] },
    },
    {
      title: 'Is it crossed?',
      words: 'Line has to come out at line, and neutral at neutral. The tester checks it with both ends plugged in. Crossed like this, everything on it still works, but its switches and its fuses are in the neutral.',
      warn: 'What is plugged in would still be live inside with its switch off.',
      show: {
        t: 'terminals',
        of: 'plug',
        cores: [
          { from: 'The lead', to: 'L', tone: 'blue' },
          { from: 'The lead', to: 'N', tone: 'brown' },
          { from: 'The lead', to: 'E', tone: 'green' },
        ],
        good: false,
      },
    },
    {
      title: 'Pass or fail?',
      words: 'A lead of 1.5 mm² is 10 m long. It looks good at both ends. Its earth reads 0.21 Ω, and it does not move when you bend it. 1 m of its earth wire has 0.013 Ω.',
      show: { t: 'meter', dial: 'pat-earth', reads: '0.21 Ω', leads: [{ to: 'The earth of the socket', tone: 'black' }] },
      ask: {
        q: 'What is it?',
        answers: ['A fail: 0.1 Ω is the most', 'A pass: 0.23 Ω is the most for this one', 'A fail: it is too long for its size'],
        right: 2,
        why: '10 m of that earth wire has 0.13 Ω of its own. Add 0.1 Ω. And 1.5 mm² may be up to 15 m long.',
      },
    },
    {
      title: 'What to tell them',
      words: '- All of its sockets together take 13 A. A kettle is that much on its own\n- Never plug one lead in to another\n- Pull a reel right out before you use it, or it gets hot in the middle\n- Keep it out from under carpets',
      look: { view: 'room', ...HERE },
    },
    {
      title: 'Before you finish',
      words: '- You looked at all of it, and at both ends\n- Its size and its length are on the record, with what its earth read\n- It has a label that can be seen, with its number and the date\n- One that failed is out of use, and nobody can take it back',
      show: { t: 'parts', of: 'pat-label', lit: ['Passed', 'Number', 'Date', 'Tested by'] },
    },
  ],
} satisfies Written
