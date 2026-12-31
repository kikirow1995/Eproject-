// The order of three phases, and which way it makes a motor turn: BS 7671 643.9. The method with a rotation tester is that of IET Guidance Note 3.
// That a swap is put right where it was made, and not at the motor, is good practice, and is why the boards are read in the order of the supply.

import type { Written } from '../../lessons'

const PANEL = 'Main panel'
const FAN = 'Air handling unit'
const PLACE = { building: 'Harbour House', floor: 'Ground floor', room: 'Plant room' } as const

export default {
  title: 'Phase sequence',
  about: 'Prove that three phases come in the right order at every board and motor, and find where two of them have been swapped',
  level: 3,
  build: 'work',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'Three phases come one after the other: L1, L2, L3. A motor follows them round. With two of them swapped it turns backwards. A fan or a pump then does far less than it should, or blows the wrong way, and some compressors are ruined in minutes.',
      look: { view: 'plan', ...PLACE },
      on: [{ t: 'asset', name: FAN }],
    },
    {
      title: 'What you need',
      words: 'A phase rotation tester, or a multifunction one that has it. The dead tests are done, and the volts between each pair of lines are right.\nThis is live work. Until you are signed off for it, have somebody beside you who is.',
      warn: 'It is 400 V from line to line. Screen off what you are not testing.',
      show: { t: 'kit', things: ['tester', 'leads', 'volts', 'proving-unit', 'gloves', 'glasses', 'barrier', 'form'] },
    },
    {
      title: 'Where to read it',
      words: 'At every board with three phases, and every isolator or outlet with three. Go in the order that the supply does. Then the first one that is wrong tells you where the swap is.',
      show: {
        t: 'table',
        rows: [
          ['In this building', 'Read it'],
          ['The main panel, where it comes in', 'First'],
          ['DB-G, DB-1 and DB-2', 'Next, one after another'],
          ['The isolator of the air handling unit', 'Last'],
        ],
      },
    },
    {
      title: 'Put the leads on',
      words: 'Go by the marks on the leads, L1, L2 and L3, whatever colours they are. One goes on each line where the cable comes in. Use clips that cannot slip, or probes with somebody to press the button.',
      warn: 'Once one lead is on, the ends of the other two can be live.',
      show: { t: 'turning' },
    },
    {
      title: 'Read it',
      words: 'First the three lights. If one is out, a phase is missing: stop, and find that. Then look which way it turns. Some have a disc, some an arrow, and some say L1 L2 L3.\nWhen you are done, the leads come off the terminals first, and then out of the tester.',
      check: 'All three lit, and clockwise.',
      show: { t: 'turning', way: 'right' },
    },
    {
      title: 'When it turns the other way',
      words: 'Two of the three are swapped. It does not matter which two. Look at your own leads first.',
      show: { t: 'turning', way: 'wrong' },
      ask: {
        q: 'The main panel reads clockwise, and DB-1 reads anticlockwise. Where are they swapped?',
        answers: ['In the cable from the panel to DB-1', 'In the supply', 'In every circuit on DB-1'],
        right: 1,
        why: 'What goes in to that cable is right, and what comes out of it is not. Look at both ends of it. If DB-G and DB-2 are right as well, it can be nowhere else.',
      },
    },
    {
      title: 'Put it right where it is wrong',
      words: 'Isolate that cable, lock it off, and prove it dead. Move the two cores that do not match their marks: here, black and grey. Then do its dead tests again, and read it again.',
      warn: 'Do not put a swap right at the motor. Everything else on that board would still be wrong.',
      show: {
        t: 'terminals',
        of: 'isolator-3',
        cores: [
          { from: 'From the panel', to: 'L1 in', tone: 'brown' },
          { from: 'From the panel', to: 'L3 in', tone: 'black' },
          { from: 'From the panel', to: 'L2 in', tone: 'grey' },
          { from: 'From the panel', to: 'N in', tone: 'blue' },
          { from: 'From the panel', to: 'E', tone: 'green' },
        ],
        good: false,
      },
    },
    {
      title: 'If the main panel is wrong',
      words: 'On a new supply, two tails change places at the main switch, with the supply off and the supplier told. In a building that has been working for years, stop and ask. Its motors were set up to turn the right way on the supply as it is.',
      look: { view: 'room', ...PLACE },
      on: [{ t: 'board', name: PANEL }],
    },
    {
      title: 'Then the motor',
      words: 'Find the arrow on its casing. With its guards on and nobody near, switch it on for a second and off again, and see which way it turns.',
      warn: 'Read the motor’s sheet first. Some compressors must not turn backwards even for a second.',
      look: { view: 'room', ...PLACE },
      on: [{ t: 'item', name: 'Air handling unit isolator' }],
    },
    {
      title: 'Old colours',
      words: 'A building from before 2006 may have both. Where the two meet, mark L1, L2, L3 and N on the cores. A notice at the board that it has both helps whoever comes next.',
      warn: 'An old blue is a line. An old black is the neutral. Prove it before you believe it.',
      show: { t: 'table', rows: [['Line', 'Now', 'Before 2006'], ['L1', 'Brown', 'Red'], ['L2', 'Black', 'Yellow'], ['L3', 'Grey', 'Blue']] },
    },
    {
      title: 'Write it down',
      words: 'Each board on the schedule has a box: phase sequence confirmed. Check it again whenever the supply has been off its terminals: when the supplier has worked on it, when the panel is changed, and each time that a generator is plugged in.',
      look: { view: 'certificate', form: 'eic', find: 'Phase sequence confirmed' },
    },
    {
      title: 'Before you finish',
      words: '- Every board and isolator with three phases reads clockwise\n- What was swapped was put right where it was wrong\n- The cable that you moved has had its dead tests again\n- Every motor turns the way of its arrow\n- The box is filled in for each board',
      show: { t: 'turning', way: 'right' },
    },
  ],
} satisfies Written
