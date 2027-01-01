// A note left on the thing that it is about, from inside the building. It is written from doing it on a phone: the tool is in src/features/Dock.tsx, the
// note itself is src/features/NoteBits.tsx, and the list of them src/features/NotesTab.tsx.

import type { Written } from '../../lessons'

const UTILITY = { building: 'House', floor: 'Ground floor', room: 'Utility' }
const LIVING = { building: 'House', floor: 'Ground floor', room: 'Living room' }

export default {
  title: 'A note where it belongs',
  about: 'Leave a note on the very thing that it is about, so that whoever comes next can find it, and be taken to it',
  level: 1,
  build: 'home',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'The customer would like a socket with USB in it by the window, the next time that somebody comes. “USB, living room” does not say which one. A note that is stuck to the socket itself does, to whoever opens the build after you.',
      look: { view: 'room', ...LIVING },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
    {
      title: 'Go to it, and take up Note',
      words: 'Walk to the thing, as in Walk round it. Then, in the tools along the bottom, press More and Note. It works on the plan as well, in the same way.',
      show: { t: 'press', keys: ['More', 'Note'] },
    },
    {
      title: 'Tap what it is about',
      words: 'It can be a socket, a cable, a wall, a window, the floor or the ceiling: any place at all. A blue mark comes up where you tapped, and the note hangs on that.',
      look: { view: 'wall', ...LIVING, towards: 'top' },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
    {
      title: 'Write it for a stranger',
      words: 'Press Details, and write. Say what is to be done, with what, and what you know that they do not. Whoever goes there next then has the right one in the van.',
      show: {
        t: 'table',
        rows: [
          ['Say', 'Such as'],
          ['What to do', 'Change this one'],
          ['With what', 'A white double with USB'],
          ['What to know', 'The box is 25 mm deep'],
        ],
      },
    },
    {
      title: 'What sort of note',
      words: 'Press the one that it is, and the list can be cut down to it. Note is for what is only good to know. What somebody has to do is one of these.',
      show: {
        t: 'table',
        rows: [
          ['Sort', 'When'],
          ['To do', 'One of us has to do it'],
          ['Waiting on', 'Somebody else is first'],
          ['Snag', 'Done, and not right yet'],
        ],
      },
    },
    {
      title: 'Add a photo',
      words: 'Add photo takes one there and then. Take two: one from close up, and one from the door, that shows where it is. Look at them before you go. Nobody can read a photo of a dark cupboard.',
      show: { t: 'kit', things: ['phone', 'torch'] },
    },
    {
      title: 'Who may read it',
      words: 'A note is for you and for the others on the job. The customer sees it only if Show this note to the client is on. Read it once more before you turn that on.',
      warn: 'Never write a key safe number, or when nobody is at home, in a note.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
    {
      title: 'If it is a danger',
      words: 'You see that the front of the consumer unit has a hole in it, and live parts behind that. You are there to hang a lamp.',
      look: { view: 'room', ...UTILITY },
      on: [{ t: 'board', name: 'Consumer unit' }],
      ask: {
        q: 'Is a note enough?',
        answers: ['Yes, whoever comes next will see it', 'Yes, if there is a photo on it', 'No: make it safe, and tell the customer now'],
        right: 3,
        why: 'A note waits until somebody reads it. A danger does not. Make it safe, tell whoever is there and your own firm, and put it down as an observation, with its code.',
      },
    },
    {
      title: 'Find it again',
      words: 'Notes has them all: to deal with, and done. From there one press shows a note on the plan, and the footprints take you to it in 3D, in front of the thing. When it is done, tick it off.',
      show: { t: 'press', keys: ['Notes'] },
    },
    {
      title: 'Before you finish',
      words: '- It is on the thing itself, and not only in the room\n- It says what is to be done, and with what\n- It has a photo that somebody can make out\n- What is dangerous has been made safe and said aloud, and not only written down',
      look: { view: 'room', ...LIVING },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
  ],
} satisfies Written
