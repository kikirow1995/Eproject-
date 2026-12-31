// Power to a garage in armoured cable, with a board of its own at the far end. What it takes, what it may lose on the way and how deep it lies are
// what the app holds a build to (src/elec/calc.ts, src/elec/routes.ts); which earth the garage has is BS 7671 544.1.1 and 411.4 or 411.5, and is
// for whoever designs it to say. The earth of this one is a core of the cable, as it is in the build, and its steel is earthed besides. Making off
// the ends has a lesson of its own.

import { VD_LIMIT } from '../../../elec/bs7671'
import type { Written } from '../../lessons'

const FEED = 'Garage sub-main'

export default {
  title: 'Power to a garage',
  about: 'Take an armoured cable through a garden to a board in a garage: its size, its earth, its trench and its tests',
  level: 3,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'With more than one or two things in it, a garage is better with a board of its own. One armoured cable feeds it, and whoever is in there can turn everything off without crossing the garden.',
      warn: 'Nobody digs until the pipes and cables that are in the ground already have been found.',
      look: { view: 'plan', building: 'Garage', floor: 'Ground floor' },
      on: [{ t: 'board', name: 'Garage CU' }],
    },
    {
      title: 'How big',
      words: 'Add up what is on it now, and what may come: a heater, a welder, a car charger. Choose the breaker for that, and the cable for the breaker. Then the length: a long cable loses volts.',
      check: `This one loses {drop: Garage sub-main}. From the supply to the last light it may be ${VD_LIMIT.lighting}% in all, and to anything else ${VD_LIMIT.other}%.`,
      show: {
        t: 'table',
        rows: [
          ['To this garage', 'Here'],
          ['It takes', '{load: Garage sub-main}'],
          ['Its breaker', '{device: Garage sub-main}'],
          ['Its cable, 3 × {size: Garage sub-main}', 'Carries {carries: Garage sub-main}'],
        ],
      },
    },
    {
      title: 'Why it has no RCD here',
      words: 'Its cable has earthed steel round it, so it needs none. Each circuit in the garage has one, on the board out there. With one for all of it in the house, a bad kettle puts the garage in the dark, and you walk back across the garden to find out.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: FEED }],
    },
    {
      title: 'Which earth it has',
      words: 'Whoever designs it decides, and it is on the drawing. This house is on {supply}. If metal comes out of the ground at the garage, 10 mm² of copper has to run from the house all the way to it: the steel of the cable is not enough.',
      show: {
        t: 'table',
        rows: [
          ['The garage has', 'Its earth comes from'],
          ['No metal out of the ground', 'The house, along the cable'],
          ['A water pipe or a steel frame', 'The house, by 10 mm² copper'],
          ['An earth rod of its own', 'The rod, and not the house'],
        ],
      },
      ask: {
        q: 'It has a rod of its own. Where is the steel of the cable joined to earth?',
        answers: ['At both ends', 'At the house, and kept apart in the garage', 'At the garage, and kept apart in the house'],
        right: 2,
        why: 'The house end is what makes its breaker go if a spade gets through. Join it in the garage as well, and the earth of the house is in there again, which is what the rod was for keeping out.',
      },
    },
    {
      title: 'The trench',
      words: 'As a rule it is 500 mm deep in a garden or under a path, and 600 mm or more under a drive. Sand under the cable and over it, with no stones. Then the tape, about 150 mm over the cable, so that whoever digs meets the tape first.',
      show: { t: 'parts', of: 'trench', lit: ['Tape', 'Cable', 'Sand', 'Depth'] },
    },
    {
      title: 'Before it is covered',
      words: 'Lay it with a gentle bend at each corner, and leave a loop at both ends. Test its insulation while it lies there, and again when it is filled in. Photograph it with a tape measure in the trench, and draw the way it goes.',
      check: 'Over 1 MΩ, and on new cable far over it.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', leads: [{ to: 'Each wire', tone: 'red' }, { to: 'The steel', tone: 'green' }], reads: '{read ir: Garage sub-main}', good: true },
    },
    {
      title: 'A gland at each end',
      words: 'The gland holds the cable and joins its steel to earth: the lesson A gland on armoured cable shows how. Where the cable goes through a wall, the hole falls to the outside, and is sealed.',
      warn: 'In the house, lock the board off and prove it dead first. What feeds its main switch is still live.',
      show: { t: 'parts', of: 'gland', lit: ['Armour', 'Cone', 'Earth tag'] },
    },
    {
      title: 'Which wire is which',
      words: 'This cable has no blue, and no green and yellow. Brown is line. Black gets blue sleeve and is the neutral, and grey gets green and yellow and is the earth. Some firms change those two over. Do the same at both ends.',
      check: 'The main switch in the garage breaks both line and neutral, and turns off everything in there.',
      show: {
        t: 'terminals',
        of: 'board',
        cores: [
          { from: 'From the house', to: 'L in', tone: 'brown' },
          { from: 'From the house', to: 'N in', tone: 'black', sleeve: 'blue' },
          { from: 'From the house', to: 'E bar', tone: 'grey', sleeve: 'green' },
        ],
      },
    },
    {
      title: 'Dead tests',
      words: 'Join line and earth at the house end, and read R1+R2 in the garage. Then once more with the grey off its bar, so that the steel is proved too. And look that line and neutral have not changed places on the way.',
      check: 'This one read {read r1r2: Garage sub-main}, and through the steel a little more.',
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'L, in the garage', tone: 'red' }, { to: 'E, in the garage', tone: 'green' }], reads: '{read r1r2: Garage sub-main}', good: true },
    },
    {
      title: 'Live, at the garage board',
      words: 'Read the loop where the cable comes in, with the main switch of the garage off. Every Zs out there starts from this figure, and not from the Ze of the house. Read the fault current there too. Then each circuit, one at a time.',
      check: 'Never over {max read: Garage sub-main} on this breaker. It read {zdb: Garage CU}.',
      show: { t: 'meter', dial: 'loop', leads: [{ to: 'L, coming in', tone: 'red' }, { to: 'N, coming in', tone: 'black' }, { to: 'Earth bar', tone: 'green' }], reads: '{zdb: Garage CU}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- The breaker in the house says Garage, and the board out there says where it is fed from\n- The tape is in, and the photographs are with the drawing\n- Both glands are tight and earthed as the drawing says\n- Each board has its own page of readings\n- They know which switch turns the garage off',
      look: { view: 'certificate', form: 'eic', find: FEED, read: ['{read r1r2: Garage sub-main}', '{read zs: Garage sub-main}'] },
    },
  ],
} satisfies Written
