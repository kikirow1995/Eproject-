// The circuits of a board filled in from a photo of it. What it asks for, and what it says, is src/account/FromPhoto.tsx, and what can be read off a
// photo at all is src/certs/boardPhoto.ts: what the circuit is, and nothing that has to be measured.

import type { Written } from '../../lessons'

const BOARD = 'Consumer unit'

export default {
  title: 'A board from a photo',
  about: 'Have the circuits of a board read off a photo, and know what you still have to find out for yourself',
  level: 1,
  build: 'home',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'A schedule wants every way of the board: what it feeds, its breaker, and its RCD. All of that is written on the front. Take a photo, and it is read off for you to check. It is part of the AI, so your firm has to have that.',
      look: { view: 'board', board: BOARD },
    },
    {
      title: 'The cover stays on',
      words: 'What is read is on the front of each breaker, and on the chart. Open the little door, if there is one. That is all that you open.',
      warn: 'A photo is no reason to take the cover off. There are live parts behind it, and you have a phone in your hand.',
      show: { t: 'parts', of: 'breaker', lit: ['Rating', 'Trip current', 'RCD type'] },
    },
    {
      title: 'Where to find it',
      words: 'It is on the certificate itself. Go to its circuits, and press Fill in from a photo. Where there is more than one board, say which one it is.',
      show: { t: 'press', keys: ['Certs'] },
    },
    {
      title: 'Take it straight on',
      words: '- The whole board, from straight in front, in good light\n- The chart inside the door\n- A close-up of whatever is too small to read',
      warn: 'The photos are sent away to be read. Leave people, and anything private, out of them.',
      show: { t: 'kit', things: ['phone', 'torch'] },
    },
    {
      title: 'Let it read',
      words: 'Press Read it. A careful reading can take a few minutes, and you do not have to wait for it. Carry on with something else. It is on Home when it is ready, and nothing goes on the certificate before you have been through it.',
      show: { t: 'press', keys: ['Home'] },
    },
    {
      title: 'Go through it',
      words: 'Each way is shown beside its place on the photo. What it was not sure of is marked, and comes first. Look at the photo itself, and not only at what was made of it. Where it is wrong, type over it.',
      look: { view: 'board', board: BOARD },
      on: [{ t: 'circuit', name: 'Cooker' }],
    },
    {
      title: 'What no photo can say',
      words: 'It reads what is printed and written. What is behind the cover, and in the walls, you have to find out. You can have the usual cable put in, but usual is a guess. Check each one.',
      show: {
        t: 'table',
        rows: [
          ['From the photo', 'Only from you'],
          ['The breaker and its type', 'The size of the cable'],
          ['The RCD and its type', 'How the cable is run'],
          ['What the chart says', 'Whether that is true'],
        ],
      },
    },
    {
      title: 'Is the chart right?',
      words: 'The chart says “Cooker” beside this way, and it was read just as it is written.',
      look: { view: 'board', board: BOARD },
      on: [{ t: 'circuit', name: 'Cooker' }],
      ask: {
        q: 'What do you still do?',
        answers: ['Nothing: it was read right', 'Take a better photo', 'Switch that way off, and see what goes dead'],
        right: 3,
        why: 'It was read right, but was it written right? Somebody may have changed it since. Tell whoever is there before you switch anything off.',
      },
    },
    {
      title: 'Put it on the certificate',
      words: 'The button at the foot says how many ways go on. What you had typed in already stays as it is, unless you choose Go by the photo. If it is not what you wanted, one Undo takes all of it off again.',
      look: { view: 'certificate', form: 'eic', find: 'Cooker' },
    },
    {
      title: 'Before you finish',
      words: '- Every line has been held against the board itself\n- Each way feeds what the chart says that it feeds\n- Cable sizes are the ones that you saw, and not the usual ones\n- The boxes for readings are empty until you have read them',
      look: { view: 'board', board: BOARD },
    },
  ],
} satisfies Written
