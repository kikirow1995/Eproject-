// A finished job given to the customer, to look at and not to change. What goes in it, and what never does, is src/model/share.ts. The page is
// src/features/Share.tsx, and the list of people on it src/account/ShareWith.tsx.

import type { Written } from '../../lessons'

export default {
  title: 'Send it to a customer',
  about: 'Give a finished build to the customer to look round, and know what they will see and what stays with you',
  level: 2,
  build: 'home',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'The customer gets more than a sheet of paper. They walk round their own house on the phone, tap a socket and see what it read, and open their certificates. They can change nothing.',
      look: { view: '3d', building: 'House', whole: true },
    },
    {
      title: 'Finish it first',
      words: 'It goes as it stands. Look through the notes and the photos as a customer would, and issue the certificate. What you would not say to their face does not belong in a note that they can read.',
      show: { t: 'press', keys: ['Notes'] },
    },
    {
      title: 'Open it, and choose them',
      words: 'Press More, and then Send to a customer or engineer. Your customers are in the list: tap a name. If they are not in it, put in their email address, and look at it twice.',
      warn: 'One wrong letter, and a stranger has a plan of somebody’s home.',
      show: { t: 'press', keys: ['More'] },
    },
    {
      title: 'Who gets what',
      words: 'A customer gets a copy to look at. An engineer in another firm gets the build itself, to carry on with. Your prices go to neither.',
      show: {
        t: 'table',
        rows: [
          ['To', 'What they get'],
          ['A customer', 'A copy to look round'],
          ['An engineer', 'The build, to work on'],
          ['Either', 'None of your prices'],
        ],
      },
    },
    {
      title: 'Choose what they see',
      words: 'Open What they will see. There you turn on or off the test results, the photos, the remarks, the progress and the daily log. What you choose is kept for the next time.',
      check: 'It counts what goes, and what stays with you.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Living room' },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
    {
      title: 'What stays with you',
      words: 'Every note is private unless Show this note to the client is on. A photo can be marked to keep out as well. Say that the certificate for the garage is not issued yet.',
      show: { t: 'press', keys: ['Certs'] },
      ask: {
        q: 'What does the customer get of it?',
        answers: ['The draft, as far as it is filled in', 'Nothing, until you issue it', 'An empty form'],
        right: 2,
        why: 'As it starts, only what has been issued goes. A draft can still change, and they would not know which one to believe.',
      },
    },
    {
      title: 'See it as they will',
      words: 'See it as a customer will opens the very thing that they get. Walk round it, tap a socket, open a certificate. If you cannot find something, they will not find it either. Back brings you to the build again.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner', towards: 'top' },
    },
    {
      title: 'When the build changes',
      words: 'Their copy stays as it was on the day that you sent it. Change something, and Who has it says that the build has changed since. Press Bring up to date, and they have the new one.',
      show: {
        t: 'table',
        rows: [
          ['It says', 'It means'],
          ['Not joined yet', 'Ask them again'],
          ['Up to date', 'Nothing to do'],
          ['The build has changed since', 'Bring it up to date'],
        ],
      },
    },
    {
      title: 'With no account',
      words: 'Not everybody wants one. Give it to somebody as a file makes one file of it, with a few lines that say how to open it. A file never changes by itself: after any change, send a new one.',
      show: {
        t: 'table',
        rows: [
          ['What', 'With an account', 'As a file'],
          ['To open it', 'They sign in', 'They import it'],
          ['After a change', 'Bring up to date', 'Send a new one'],
          ['To take it back', 'Press Stop', 'You cannot'],
        ],
      },
    },
    {
      title: 'Before you finish',
      words: '- You have looked at it as they will\n- The address that it went to is right, letter by letter\n- Every certificate that they should have is issued\n- They know where in it their certificates are, and whom to ring',
      look: { view: '3d', building: 'House', whole: true },
    },
  ],
} satisfies Written
