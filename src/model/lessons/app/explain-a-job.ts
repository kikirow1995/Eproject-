// A job explained to somebody else, place by place. It is written from doing it on a phone: the tool is in src/features/Dock.tsx, a step is
// src/features/StepSheet.tsx, and going through them is src/features/Explained.tsx.

import type { Written } from '../../lessons'

const LIVING = { building: 'House', floor: 'Ground floor', room: 'Living room' }
const SOCKET = { t: 'item', name: 'Living socket 1' } as const

export default {
  title: 'Explain a job in steps',
  about: 'Show somebody else what is to be done, one place after another, with a picture of each and the way to it',
  level: 1,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'You know the job, and somebody else does it tomorrow. On the telephone half of it is lost. Here you show them each place, say what is to be done there, and they go through it one step at a time.',
      look: { view: 'room', ...LIVING, towards: 'top' },
    },
    {
      title: 'Think it through first',
      words: 'Say it to yourself in the order that it is done. One step is one place and one thing to do. Where you would say “and then”, it is another step. The first one is always what has to be dead, and where that is done.',
      show: {
        t: 'table',
        rows: [
          ['Step', 'What needs doing'],
          ['1. The board', 'Lock off circuit 1'],
          ['2. This socket', 'Check that it is dead'],
          ['3. Beside it', 'Add a double socket'],
        ],
      },
    },
    {
      title: 'Take up Explain',
      words: 'In the tools along the bottom, press More, and then Explain. It works on the plan, in 3D and on foot. At the foot it says which step you are at.',
      show: { t: 'press', keys: ['More', 'Explain'] },
    },
    {
      title: 'Tap what you mean',
      words: 'Go to the first place, and tap the thing. A picture is taken of it, with a ring round it. This view takes all that is on the screen. Photo is for what is not on the drawing.',
      look: { view: 'room', ...LIVING },
      on: [SOCKET],
    },
    {
      title: 'Point it out',
      words: 'Drag the ring to where it belongs, and pull on its edge to make it bigger. Arrow and Draw are beside it. Letter is for two ends of something: put an A at the one and a B at the other, and write “from A to B”.',
      look: { view: 'wall', ...LIVING, towards: 'top' },
      on: [SOCKET],
    },
    {
      title: 'Say what needs doing',
      words: 'Press Replace, Move, Add, Remove, Repair or Check, and the sentence is begun for you. Finish it with what, how much, and where to.',
      show: {
        t: 'table',
        rows: [
          ['Too little', 'Enough'],
          ['Move the socket', 'Move this socket 300 mm left'],
          ['New cable', 'Add 2.5 mm² cable, A to B'],
          ['Check the light', 'Check for a loose neutral'],
        ],
      },
    },
    {
      title: 'The next one',
      words: 'Next step keeps it, and you go to the next place. Press Finish when it is all there. Each step is kept as you go, so nothing is lost if the phone has to go in your pocket.',
      look: { view: 'plan', ...LIVING },
      on: [SOCKET, { t: 'item', name: 'Living socket 2' }],
    },
    {
      title: 'Go through it yourself',
      words: 'It is on the Notes page. Open it, and go through it as they will. Change puts a step right. Under More you can put one in after it, or move it earlier or later.',
      show: { t: 'press', keys: ['Notes'] },
      ask: {
        q: 'Somebody has never been in this house. Which step do they miss first?',
        answers: ['Where the board is, and what to lock off', 'What the new socket looks like', 'When they are to be finished'],
        right: 1,
        why: 'You know where the board is, so you forget to say it. Whoever comes after you starts there, before touching anything.',
      },
    },
    {
      title: 'Send it',
      words: 'Share sends it to another engineer, or as a message with the pictures. PDF makes a paper of it. Whoever has the job presses Take me there at each step, and stands in front of the place. When a step has been done, they tick Done.',
      look: { view: 'room', ...LIVING },
      on: [SOCKET],
    },
    {
      title: 'Before you finish',
      words: '- The first step says what is made dead, and where\n- Each step has one place and one thing to do\n- Sizes, heights and lengths are in it\n- Somebody who has not been there could do it from this alone',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [SOCKET],
    },
  ],
} satisfies Written
