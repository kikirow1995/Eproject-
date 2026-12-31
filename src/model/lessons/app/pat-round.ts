// A round of appliance testing with a phone in one hand. It is written from doing it there: the page and the sheet are src/features/PatRound.tsx, the
// boxes on it src/features/PatBoxes.tsx, and the limits it holds them to src/elec/pat.ts. How each thing is tested is in the PAT lessons.

import type { Written } from '../../lessons'

const HERE = { building: 'Harbour House', floor: 'First floor', room: 'Kitchen' }
const KETTLE = { t: 'asset', name: 'Kettle', ...HERE } as const
const OVEN = { t: 'asset', name: 'Microwave', ...HERE } as const

export default {
  title: 'A round of PAT in the app',
  about: 'Go from one appliance to the next with the phone, put down what each reads, and make the certificate of it',
  level: 1,
  build: 'work',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'The app knows every appliance in this building, and the room it is in. It takes you from one to the next, keeps what each one read, and makes the certificate at the end. You carry the tester and the phone, and no paper.',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [KETTLE, OVEN],
    },
    {
      title: 'Start it',
      words: 'On a phone, Assets is under More. Near the top of that page is PAT testing, with how many there are. Open it and press Start. If somebody has begun already, it says Carry on.',
      show: { t: 'press', keys: ['More', 'Assets'] },
    },
    {
      title: 'It goes room by room',
      words: 'The sheet has the number, the name and the room at the top, so you are never lost. The arrows leave one for later. The pin shows it on the plan, and the footprints walk you to it.',
      look: { view: 'plan', ...HERE },
      on: [KETTLE],
    },
    {
      title: 'Is it the one in your hand?',
      words: 'Look for its number. This kettle is {number of: Kettle}. If it has no label yet, that is the number to write on it.\nIf something is not on the list at all, press Add one, and it gets the next number.',
      show: { t: 'parts', of: 'pat-label', lit: ['Number'] },
    },
    {
      title: 'Class and fuse',
      words: 'Both are filled in with what is usual for such a thing. That is a guess, and the plate is not. Read the plate, look at the fuse in the plug, and press what is really there.',
      show: { t: 'parts', of: 'plate', lit: ['Class mark', 'Power'] },
    },
    {
      title: 'What you saw',
      words: 'Case, Plug, Lead and Works. One press is right, and a second press is wrong. When you have looked at all of them and they are good, All in order does the four at once.',
      warn: 'Look first, and press afterwards. It is your name on it.',
      show: { t: 'parts', of: 'plug', lit: ['Cord grip', 'Fuse', 'Earth'] },
    },
    {
      title: 'What it read',
      words: 'Type the figures from the tester. The limit is under each box, and a line under them says The figures pass, or what is wrong. If an earth is a little high, it asks how long the lead is.',
      show: {
        t: 'table',
        rows: [
          ['Box', 'This kettle', 'The limit'],
          ['Earth', '{read earth of: Kettle}', '0.1 Ω and its lead'],
          ['Insulation', '{read ir of: Kettle}', 'At least 1 MΩ'],
        ],
      },
    },
    {
      title: 'Pass, or Fail',
      words: 'Pass keeps it and goes on to the next one. Fail asks what is wrong, and what became of it: taken out of use, sent for repair, replaced. If you pressed the wrong one, Undo is at the top of the next.',
      show: { t: 'parts', of: 'pat-label', lit: ['Passed', 'Failed'] },
    },
    {
      title: 'One that you cannot test',
      words: 'The printer is in use, for a meeting that starts in ten minutes. They ask you to come back.',
      look: { view: 'room', building: 'Harbour House', floor: 'First floor', room: 'Print room' },
      on: [{ t: 'asset', name: 'Printer, laser' }],
      ask: {
        q: 'What do you press?',
        answers: ['Pass: it passed last time', 'Not tested, and then In use', 'Fail: it could not be tested'],
        right: 2,
        why: 'It goes on the certificate as not tested, with the reason. Nobody can say later that you passed something that you never touched.',
      },
    },
    {
      title: 'The certificate',
      words: 'When you are round, the button at the top says Certificate. Press it. There is a line for each appliance with what it read, and at the front it says what failed and what was done about it. It is kept in Certs. Look it over, sign it, and send it.',
      show: { t: 'press', keys: ['Certs'] },
    },
    {
      title: 'Before you finish',
      words: '- To do is at nothing, or you know why not\n- Not tested has a reason on each of them, and you have told somebody\n- What failed is out of use, and not only on the phone\n- The next date is right for how each thing is used',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [KETTLE, OVEN],
    },
  ],
} satisfies Written
