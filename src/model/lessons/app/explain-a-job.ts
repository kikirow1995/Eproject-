// A job shown to somebody else, scene by scene. It is written from doing it on a phone: the words of a scene and what is pointed out in it
// are in src/features/ScenePanel.tsx, the whole of a job is src/features/Explained.tsx, and the page of them is src/features/JobsTab.tsx.

import type { Written } from '../../lessons'

const LIVING = { building: 'House', floor: 'Ground floor', room: 'Living room' }
const SOCKET = { t: 'item', name: 'Living socket 1' } as const

export default {
  title: 'Show a job in scenes',
  about: 'Show somebody else what is to be done, one place after another, on the build itself',
  level: 1,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'You know the job, and somebody else does it tomorrow. On the telephone half of it is lost. Here you show them each place on the build and say what is to be done there, and they go through it a scene at a time.',
      look: { view: 'room', ...LIVING, towards: 'top' },
    },
    {
      title: 'Think it through first',
      words: 'Say it to yourself in the order that it is done. One scene is one place and one thing to do. Where you would say “and then”, it is another scene. The first one is always what has to be dead, and where that is done.',
      show: {
        t: 'table',
        rows: [
          ['Scene', 'What needs doing'],
          ['1. The board', 'Lock off circuit 1'],
          ['2. This socket', 'Check that it is dead'],
          ['3. Beside it', 'Add a double socket'],
        ],
      },
    },
    {
      title: 'Press New job',
      words: 'It is on the drawing, on the plan, in 3D and on foot. A box comes up for your words, and a bar with what you can point out. Drag the box to where it is out of your way.',
      show: { t: 'press', keys: ['Model', 'New job'] },
    },
    {
      title: 'Tap what you mean',
      words: 'Go to the first place, and tap the thing. It shows in red, with its name under your words. Tap it again and it is off. The picture of the scene takes itself. Photo is for what is not on the drawing.',
      look: { view: 'room', ...LIVING },
      on: [SOCKET],
    },
    {
      title: 'One cable, or a bare spot',
      words: 'Leg shows one cable by itself: tap where it starts, and then where it ends. Reading puts a test reading beside what it was taken at. Place puts a letter where there is nothing yet, so that you can write “from A to B”.',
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
      words: 'New scene keeps this one, and you go to the next place. Back takes you to the one before, to put it right. Press Finish when it is all there. It is kept as you go, so nothing is lost if the phone has to go in your pocket.',
      look: { view: 'plan', ...LIVING },
      on: [SOCKET, { t: 'item', name: 'Living socket 2' }],
    },
    {
      title: 'Go through it yourself',
      words: 'It is on the Jobs page of the build. Open it and press Go through it, to see it as they will. The pencil puts a scene right. You can put one in after it, or move it earlier or later.',
      show: { t: 'press', keys: ['Jobs'] },
      ask: {
        q: 'Somebody has never been in this house. Which scene do they miss first?',
        answers: ['Where the board is, and what to lock off', 'What the new socket looks like', 'When they are to be finished'],
        right: 1,
        why: 'You know where the board is, so you forget to say it. Whoever comes after you starts there, before touching anything.',
      },
    },
    {
      title: 'Send it',
      words: 'Share sends it to another engineer, or as a message with the pictures. PDF makes a job sheet of it. Whoever has the job presses Next, and is stood in front of the next place. When a scene has been done, they tick Done.',
      look: { view: 'room', ...LIVING },
      on: [SOCKET],
    },
    {
      title: 'Before you finish',
      words: '- The first scene says what is made dead, and where\n- Each scene has one place and one thing to do\n- Sizes, heights and lengths are in it\n- Somebody who has not been there could do it from this alone',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [SOCKET],
    },
  ],
} satisfies Written
