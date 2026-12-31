// A microwave, which is a class I appliance with a door that has to keep in what cooks the food. The limits are those of src/elec/pat.ts. What the tester
// cannot see is found by looking at the door. Measuring what comes out round it has not been a part of the IET Code of Practice since its 4th edition.

import type { Written } from '../../lessons'

const HERE = { building: 'Harbour House', floor: 'First floor', room: 'Kitchen' }
const OVEN = { t: 'asset', name: 'Microwave', ...HERE } as const

export default {
  title: 'PAT: a microwave',
  about: 'Test a microwave from the outside, know what to look for on its door, and know when it is out of use',
  level: 1,
  build: 'work',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'A microwave is tested like a kettle: it is class I, and is made safe by its earth. But its door also keeps in what cooks the food. So there is more to look at than on anything else in the kitchen, and one thing that you never do.',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [OVEN],
    },
    {
      title: 'Never take its case off',
      words: 'There is a part inside that can hold thousands of volts after it has been unplugged. That has killed people who mend them. All of PAT is done from the outside, and nothing is put in through the vents.',
      warn: 'If it needs opening, it has failed. It goes to somebody who mends them, or it is scrapped.',
      show: { t: 'parts', of: 'microwave', lit: ['Vents'] },
    },
    {
      title: 'What you need',
      words: 'The tester, a torch, a cloth, labels, and a cup of water. Ask before you unplug it, and take out whatever is in it.',
      show: { t: 'kit', things: ['pat', 'torch', 'label', 'pen'] },
    },
    {
      title: 'Shut the door slowly',
      words: 'It has to come up square, and close with a click, with nothing to hold it open. Look at the hinges and at the latches. If one is bent, cracked or loose, it fails.',
      show: { t: 'parts', of: 'microwave', lit: ['Hinges', 'Latches'] },
    },
    {
      title: 'The seal and the window',
      words: 'Wipe the seal, and the face that it closes on: dirt keeps a door from shutting. Then look all the way round for splits, burns and gaps. The mesh in the window is whole, and the glass has no crack.',
      show: { t: 'parts', of: 'microwave', lit: ['Seal', 'Window'] },
    },
    {
      title: 'Inside, and round about',
      words: 'Burnt patches, or bare and rusty metal, are a fail. The plate is there, and sits right. The vents are clear, and nothing is piled on top. Then the lead and the plug, as on anything else.',
      show: { t: 'parts', of: 'microwave', lit: ['Plate', 'Vents'] },
    },
    {
      title: 'Its earth',
      words: 'Clip on to bare metal. A screw in the case will do, and the paint beside it will not. Press, and bend the lead while it reads. Is the figure steady?',
      check: 'At most 0.1 Ω, and the bit more that its own lead has.',
      show: { t: 'meter', dial: 'pat-earth', reads: '{read earth of: Microwave}', good: true, leads: [{ to: 'A screw in the case', tone: 'black' }] },
    },
    {
      title: 'Its insulation',
      words: 'At 500 V, line and neutral together, to earth. It gets no further than the switches inside. So measure what leaks as well, while it runs with the water in it: at most 5 mA.',
      check: 'At least 1 MΩ. Nearly all of them read far more.',
      show: { t: 'meter', dial: 'pat-insulation', reads: '{read ir of: Microwave}', good: true, leads: [{ to: 'A screw in the case', tone: 'black' }] },
    },
    {
      title: 'Does it stop?',
      words: 'Never run it empty: put the cup of water in. Give it a minute. The water is warm, and the plate goes round. Start it once more, and open the door. It has to stop at once.',
      warn: 'If it goes on with the door open, shut the door, pull out the plug, and label it Failed.',
      show: { t: 'parts', of: 'microwave', lit: ['Latches', 'Plate'] },
    },
    {
      title: 'The waves themselves',
      words: 'What comes out round the door used to be a part of PAT, and some customers still ask for it. It takes a meter made for that, and somebody who knows it. The most is 5 mW on a square centimetre, 5 cm from the door. A door that is damaged fails with no meter at all.',
      show: { t: 'parts', of: 'microwave', lit: ['Seal'] },
    },
    {
      title: 'What goes on the label?',
      words: 'You have to lift the door a little to get it shut. It heats, and both readings are good.',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [OVEN],
      ask: {
        q: 'What do you write?',
        answers: ['Failed, and take it out of use', 'Passed, with a note about the door', 'Passed: the readings are right'],
        right: 1,
        why: 'The tester measures the earth and the insulation. It knows nothing of the door. A hinge that drops today is a gap tomorrow, and nobody can feel that.',
      },
    },
    {
      title: 'Before you finish',
      words: '- The door shuts square, by itself, and stops it when it is opened\n- The seal is clean and whole\n- Its number, both readings and the leakage are written down\n- If it failed, it is out of the kitchen, and somebody knows why',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [OVEN],
    },
  ],
} satisfies Written
