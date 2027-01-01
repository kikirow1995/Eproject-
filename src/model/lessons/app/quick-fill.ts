// A Minor Works certificate made with Quick fill on a phone. It is written from doing it there: the steps are src/certs/quickSteps.ts, and what is put in
// already comes from src/certs/autofill.ts. When a Minor Works is the right one is in BS 7671 part 6 and in "Which certificate".

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'
const LIVING = { building: 'House', floor: 'Ground floor', room: 'Living room' }

export default {
  title: 'Quick fill',
  about: 'Make a Minor Works certificate on the phone, one thing at a time, and know what you are putting your name to',
  level: 1,
  build: 'home',
  cover: 8,
  slides: [
    {
      title: 'What this is for',
      words: 'Say that you have added this socket to the ring downstairs. That wants a Minor Works certificate, and it has over fifty boxes. The app knows what goes in most of them. Quick fill puts those in, and asks you for the rest.',
      look: { view: 'room', ...LIVING },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
    {
      title: 'Test it first',
      words: 'The readings on the certificate are the ones that are on the circuit. So test the whole circuit again after the work, and put what you read under Test.',
      warn: 'If you leave this out, the certificate has the readings from before the socket was there.',
      show: { t: 'press', keys: ['Test'] },
    },
    {
      title: 'Start it',
      words: 'Press Certs, then New, then Minor Works, and choose the circuit that you worked on. At the foot, choose One thing at a time: that is Quick fill. On a certificate that you have begun already, its button is at the top.',
      show: { t: 'press', keys: ['Certs', 'Quick fill'] },
    },
    {
      title: 'What is in it already',
      words: 'At the foot of the first page is Filled in already. Open it, and you see all that has been put in, and where it came from. Your name and your company come from Settings. Read it: the app only knows what somebody told it.',
      show: {
        t: 'table',
        rows: [
          ['What', 'Where it comes from'],
          ['Client and address', 'The build'],
          ['Breaker and cable', 'The circuit, as drawn'],
          ['Readings', 'The Test page'],
        ],
        mark: [4, 1],
      },
    },
    {
      title: 'One step after another',
      words: 'The bar at the top is the steps. Tap it to see them all, or to go to one. The button at the foot says what comes next. If the phone rings, leave it: it is all kept, and it opens again where you were.',
      show: {
        t: 'table',
        rows: [
          ['Step', 'What it asks'],
          ['What you did', 'One socket-outlet added'],
          ['Earthing and bonding', 'Yes or No'],
          ['Circuit details', 'Only what is not known'],
        ],
      },
    },
    {
      title: 'Answers to press',
      words: 'What is said most often is there to be pressed: One socket-outlet added, Today, No defects seen. Press one, and change the words where they do not fit.',
      warn: 'No defects seen means that you looked. Press only what you know.',
      look: { view: 'plan', ...LIVING },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
    {
      title: 'What you have to go and see',
      words: 'It asks whether the earthing conductor is there and big enough, and whether the bonding is. No phone can tell you that. Go to the board and to the pipes, look, and then press Yes or No.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility' },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
    {
      title: 'See the readings',
      words: 'At the circuit, press Every box of this part. The readings are in it. Hold them against the tester, or against what you wrote down at the board.',
      show: {
        t: 'table',
        rows: [
          ['On this ring', 'In the box'],
          ['R1+R2', `{read r1r2: ${RING}}`],
          ['Insulation', `{read ir: ${RING}}`],
          ['Zs', `{read zs: ${RING}}`],
        ],
      },
    },
    {
      title: 'Does it look right?',
      words: `Before you sign, it shows what is empty and what looks odd. Tap a line, and you are at its box.\nHere it says that Zs is above what the breaker allows. You look at the tester, and it still shows {read zs: ${RING}}.`,
      show: { t: 'meter', dial: 'loop', reads: `{read zs: ${RING}}`, good: true, leads: [{ to: 'Line', tone: 'red' }, { to: 'Neutral', tone: 'black' }, { to: 'Earth', tone: 'green' }] },
      ask: {
        q: 'What do you do?',
        answers: ['Press It is fine: the tester was right', 'Put the figure in the box right', 'Write that the RCD covers it'],
        right: 2,
        why: 'The point went into the wrong place as you typed it. It is fine would leave the wrong figure there for good. Press that only for what really is as it says.',
      },
    },
    {
      title: 'Sign it, and issue it',
      words: 'Read what you put your name to: you tested the work, and it has not made the rest less safe. Sign with a finger, and the date goes in. Then issue it. Here is the one for this whole house, signed.',
      check: 'What is issued never changes. If it is wrong, press Amend, and a new one takes its place.',
      look: { view: 'certificate', form: 'eic', find: 'being the person(s) responsible' },
    },
    {
      title: 'Before you finish',
      words: '- The readings on it are from after the work\n- You have seen the earthing and the bonding yourself\n- Nothing was left empty that you could have answered\n- The customer has a copy, and it is with the build',
      look: { view: 'room', ...LIVING },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
  ],
} satisfies Written
