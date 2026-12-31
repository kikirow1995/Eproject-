// What the leads and probes of a tester have to be, part by part, from HSE GS38: a barrier for the fingers, no more than 4 mm of bare tip and
// better 2 mm, a fuse or a limit on the current, one lead told from the other, and nothing bare where they plug in. The categories are those that
// makers mark on them under BS EN 61010.

import type { Written } from '../../lessons'

export default {
  title: 'Leads and probes',
  about: 'Look over what you test with, and know when to throw it away',
  level: 1,
  build: 'home',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'The leads are all that there is between your fingers and the supply. A tip that slips across two terminals makes a flash right in front of your face. Looking them over takes a minute, each time that you open the case.',
      warn: 'Check the leads with both of them off everything, and the tester switched off.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility' },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
    {
      title: 'Two testers, two jobs',
      words: 'A voltage tester has nothing on it to set wrong. A multimeter left on the wrong range can show nothing on a live wire, or put a short across it.',
      show: { t: 'table', rows: [['Tester', 'What it is for'], ['Two-pole voltage tester', 'Proving that it is dead'], ['Multifunction tester', 'The readings on the schedule'], ['Multimeter or volt stick', 'Never for proving dead']], mark: [2, 2] },
    },
    {
      title: 'The tip',
      words: 'In a full board two terminals can be a few millimetres apart. A long bare tip touches both of them at once.',
      check: 'No more than 4 mm of bare metal. 2 mm is better, or a sheath that springs back over it.',
      show: { t: 'parts', of: 'probe', lit: ['Tip'] },
    },
    {
      title: 'The barrier',
      words: 'A lip on the probe, or a shape that does the same, so that your fingers cannot slide down on to the metal. Keep them behind it, however awkward the corner that you are in.',
      check: 'It is all there on both probes, with no piece broken off.',
      show: { t: 'parts', of: 'probe', lit: ['Barrier'] },
    },
    {
      title: 'The fuse',
      words: 'If something goes wrong in the tester or its leads, the fuse goes and your hand does not. Some testers limit the current by themselves instead: the book with it says so.',
      warn: 'A probe with a blown fuse shows nothing on a live wire. That is why you prove the tester before and after.',
      show: { t: 'parts', of: 'probe', lit: ['Fuse'] },
    },
    {
      title: 'The lead, and where it plugs in',
      words: 'Run the whole of each lead through your fingers, and bend it as you go. The two are different colours, so that you know which is which. The pin that goes into the tester has a shroud round it, so nothing bare is left if it pulls out.',
      check: 'No cuts, no cracks and no tape.',
      show: { t: 'parts', of: 'probe', lit: ['Lead', 'Shroud'] },
    },
    {
      title: 'What is printed on them',
      words: 'CAT says how near to the supply a thing may be used. The tester, the leads and the probes are each marked. What you have is only as good as the lowest of them.',
      show: { t: 'table', rows: [['Where you are testing', 'It has to say'], ['The meter and the main fuse', 'CAT IV, 300 V or more'], ['A board, and the wiring from it', 'CAT III or IV, 300 V or more'], ['A thing on a plug', 'CAT II or more, 300 V or more']] },
    },
    {
      title: 'Would you use it?',
      words: 'There is a nick in the black lead, and white shows through it. The tester still works as it should.',
      show: { t: 'kit', things: ['leads', 'tester'] },
      ask: {
        q: 'What do you do with it?',
        answers: ['Put tape round it, and order a new one', 'Carry on, and keep your hand off that part', 'Take it out of use, and put new leads on'],
        right: 3,
        why: 'Many leads have a second colour inside so that you can see when the outside has worn through. Tape does not put that back, and a tester that works says nothing about whether its lead is safe to hold.',
      },
    },
    {
      title: 'Is it telling you the truth?',
      words: 'Once a month, or as your firm does it, put the tester on a resistor that you know. Write down what it says, with the date. That is how you see one going wrong between the times that it is sent away to be checked.',
      check: 'The same as last month, and the same as is marked on the resistor.',
      show: { t: 'meter', dial: 'low-ohms', reads: '0.50 Ω', good: true, leads: [{ to: 'A 0.50 Ω resistor', tone: 'red' }, { to: 'Its other end', tone: 'black' }] },
    },
    {
      title: 'Before you finish',
      words: '- Both leads and both probes are whole, from end to end\n- Spare leads are in the van, and spare fuses of the kind that the maker says\n- Anything damaged is out of the case, and marked so that nobody else picks it up\n- The voltage tester is proved each time, before and after',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'tester', 'leads'] },
    },
  ],
} satisfies Written
