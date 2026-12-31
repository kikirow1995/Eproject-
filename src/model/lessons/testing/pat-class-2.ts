// A lamp, and anything else with the double square on it: class II, which has no earth. The limits are the ones that the app holds a test to
// (src/elec/pat.ts), which are those of the 5th edition of the IET Code of Practice for In-service Inspection and Testing. That a plug with a plastic
// earth pin is only for something that needs no earth is BS 1363.

import type { Written } from '../../lessons'

const HERE = { building: 'House', floor: 'Ground floor', room: 'Study' }
const LAMP = 'Desk lamp, arm that moves'

export default {
  title: 'PAT: the double square',
  about: 'Know a class II appliance from its mark, look it over, and test one that has no earth',
  level: 1,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'Many lamps, most chargers and most hand tools have no earth at all. Two layers of insulation keep you from what is live. So there is no earth to test, and the insulation has to be better than on a kettle.\nThis house is let with its furniture, so its lamps are on the list.',
      look: { view: 'room', ...HERE, towards: 'top' },
      on: [{ t: 'asset', name: LAMP, ...HERE }],
    },
    {
      title: 'Look for the mark',
      words: 'One square inside another, on its plate. That is what makes it class II, and nothing else does. A plastic case does not prove it.\nNo mark, and metal that you can touch? Then test it as class I, and it has to have an earth.',
      show: { t: 'parts', of: 'plate', lit: ['Class mark'] },
    },
    {
      title: 'What you need',
      words: 'A tester for appliances, a screwdriver, fuses, labels, a pen, and a piece of kitchen foil. The tester has a setting for class II, which leaves out the earth test.',
      show: { t: 'kit', things: ['pat', 'driver', 'label', 'pen', 'form'] },
    },
    {
      title: 'Look at it first',
      words: '- The case: it is the insulation here, so a crack or a missing cover is a fail\n- The lead: no cuts, no tape, and its sheath held at both ends\n- The lampholder: no burns, and nothing loose\n- The lamp in it: no more watts than the label allows',
      warn: 'If it does not look right, it fails.',
      look: { view: 'room', ...HERE },
      on: [{ t: 'asset', name: LAMP, ...HERE }],
    },
    {
      title: 'Two wires in the plug',
      words: 'Brown to L and blue to N, and nothing in E. That is right, and it is not a fault. If the earth pin is of plastic, the plug is only for things like this one.',
      check: `The fuse for this lamp is {fuse of: ${LAMP}}.`,
      show: {
        t: 'terminals',
        of: 'plug',
        cores: [
          { from: 'Lead of the lamp', to: 'L', tone: 'brown' },
          { from: 'Lead of the lamp', to: 'N', tone: 'blue' },
        ],
      },
    },
    {
      title: 'Test its insulation',
      words: 'Plug it in to the tester, and switch it on. Hold the tester’s lead on each piece of metal that you can touch: the arm, the base, a screw. If there is no metal at all, wrap foil round the part that a hand goes on.',
      check: 'At least 2 MΩ. On class I it is 1 MΩ.',
      show: { t: 'meter', dial: 'pat-insulation', at: '500 V', reads: `{read ir of: ${LAMP}}`, good: true, leads: [{ to: 'The metal arm', tone: 'black' }] },
    },
    {
      title: 'If there are electronics in it',
      words: 'A charger or a dimmer may not like 500 V. Then test at 250 V, or let it run and read what leaks instead. The maker’s sheet says if there is a test that it cannot stand.',
      check: 'The Code allows 5 mA. On something like this it is next to nothing: over 0.5 mA, find out why.',
      show: { t: 'meter', dial: 'pat-leakage', reads: '0.02 mA', good: true },
    },
    {
      title: 'Two layers, or one?',
      words: 'A drill has the double square. It works, and its insulation reads over 100 MΩ. There is a crack in its case, and you can see the motor through it.',
      show: { t: 'parts', of: 'power-tool', lit: ['Case', 'Label'] },
      ask: {
        q: 'Does it pass?',
        answers: ['No, because the case is part of what protects you', 'Yes, because the figure is good', 'Yes, once there is tape on the crack'],
        right: 1,
        why: 'The case is the second layer. With a crack in it there is only one left, and dust and damp get at that.',
      },
    },
    {
      title: 'Does it work?',
      words: 'Plug it into a socket, and switch it on and off. It does not flicker when you move the lead, and nothing gets hot that should not. The shade sits clear of the lamp.',
      look: { view: 'room', ...HERE, towards: 'top' },
      on: [{ t: 'asset', name: LAMP, ...HERE }],
    },
    {
      title: 'Before you finish',
      words: '- It is on the record as class II, so that nobody looks for an earth next time\n- What the insulation read is written down\n- It has its label: number, date, and who tested it\n- Anything that failed is out of use, and somebody knows',
      show: { t: 'parts', of: 'pat-label', lit: ['Number', 'Date', 'Tested by'] },
    },
  ],
} satisfies Written
