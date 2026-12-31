// From a number on a label to the thing itself. It is written from doing it on a phone: the box is src/features/Find.tsx, and how a number is read,
// however it was typed, is whichAre and numberTyped in src/model.

import type { Written } from '../../lessons'

const KITCHEN = { building: 'Harbour House', floor: 'First floor', room: 'Kitchen' }
const KETTLE = { t: 'asset', name: 'Kettle', ...KITCHEN } as const

export default {
  title: 'Find it by its number',
  about: 'Go from the number on a label to the very thing, on the plan or in front of you, in a building that you do not know',
  level: 1,
  build: 'work',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'Harbour House has three floors, and hundreds of things in it. Every appliance and every piece of furniture has a number of its own. Type the number, and you are taken to the thing.',
      look: { view: '3d', building: 'Harbour House', whole: true },
    },
    {
      title: 'What the number says',
      words: 'This kettle is {number of: Kettle}. The first letters are the building, HH for Harbour House. The next are what sort of thing it is: APP is an appliance, and OCH an office chair. The number at the end is which one of those.',
      show: { t: 'parts', of: 'pat-label', lit: ['Number'] },
    },
    {
      title: 'Type it in Find',
      words: 'Press Find, and type the letters and the number. Capitals, dashes and noughts do not matter: app55 is enough. No two things have the same number, so there is one line.',
      show: { t: 'press', keys: ['Find'] },
    },
    {
      title: 'If you have only part of it',
      words: 'A label gets worn. Type what you can read, and look through what comes up. Each line says what it is, and which room it is in.',
      show: {
        t: 'table',
        rows: [
          ['You type', 'You get'],
          ['app55', 'The kettle'],
          ['055', 'The kettle, a chair and a desk'],
          ['kettle', 'Every kettle in the building'],
        ],
      },
    },
    {
      title: 'On the plan',
      words: 'Tap the line. The plan opens on the right floor, with the thing in the middle. Under it is what the app knows of it: its number, its last test, when it is due, its photos and its notes.',
      look: { view: 'plan', ...KITCHEN },
      on: [KETTLE],
    },
    {
      title: 'In front of it',
      words: 'Press the footprints beside the line, and you stand in the room, looking at the thing. You see which worktop it is on, and what is next to it, before you have been up there.',
      look: { view: 'room', ...KITCHEN, towards: 'bottom' },
      on: [KETTLE],
    },
    {
      title: 'The other way round',
      words: 'The label has come off this microwave. Walk to the room on the phone, and tap the microwave there. Its number is the first thing that comes up.',
      look: { view: 'room', ...KITCHEN, towards: 'bottom' },
      on: [{ t: 'asset', name: 'Microwave', ...KITCHEN }],
      ask: {
        q: 'Which number goes on the new label?',
        answers: ['The next one that is free', 'The one that it has on the phone', 'None: it passed last time'],
        right: 2,
        why: 'All its tests are kept under its own number. With a new one it would be on the list twice, and one of the two would look as if nobody had ever tested it.',
      },
    },
    {
      title: 'Not only numbers',
      words: 'Type a room, a circuit, or two words of what you are after: kitchen socket. The buttons under the box cut the list down to rooms, to circuits or to notes. A circuit is shown with its cable, all the way to the board.',
      look: { view: 'plan', building: 'Harbour House', floor: 'First floor' },
      on: [{ t: 'circuit', name: 'Sockets, back rooms', n: 1 }],
    },
    {
      title: 'Before you finish',
      words: '- The number on the thing is the number on the phone\n- Whatever has lost its label has a new one, with its old number\n- What you found out about it is on it: a test, a note or a photo',
      look: { view: 'room', ...KITCHEN, towards: 'bottom' },
      on: [KETTLE],
    },
  ],
} satisfies Written
