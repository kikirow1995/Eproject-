// What goes on the label and on the record, and how long it can be until the next test. That there is no fixed time is the 5th edition of the IET Code
// of Practice for In-service Inspection and Testing, and so says the certificate of this app. The times for an office are those of HSE INDG236. That
// the next date stays off the label was the advice of the 4th edition of the Code.

import type { Written } from '../../lessons'

const HERE = { building: 'Harbour House', floor: 'First floor', room: 'Kitchen' }
const KETTLE = { t: 'asset', name: 'Kettle', ...HERE } as const

export default {
  title: 'PAT: the label',
  about: 'Write a label that is worth something, keep the record that goes with it, and say how long it can be until the next test',
  level: 1,
  build: 'work',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'The label tells whoever picks up this kettle that somebody tested it, and when. The record tells the next tester what it read. A label with no record behind it proves nothing.',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [KETTLE],
    },
    {
      title: 'What goes on it',
      words: '- The number of the thing, the same as on the record\n- The date that you tested it\n- Who you are: a name, or your initials\n- That it passed',
      check: 'You can still read it in a year. Use a pen that does not rub off.',
      show: { t: 'parts', of: 'pat-label', lit: ['Passed', 'Number', 'Date', 'Tested by'] },
    },
    {
      title: 'What about the next date?',
      words: 'Many labels have a place for it, and many firms fill it in. The IET Code has advised against that: how long it can be is for whoever runs the place, and it may change.\nGo by what your firm does. The next date is on the record in any case.',
      show: { t: 'parts', of: 'pat-label', lit: ['Date'] },
    },
    {
      title: 'Where it goes',
      words: 'Where anybody can see it without turning the thing over. Not on top of the plate, a vent or a screw, and not where it gets hot. On a kettle or a toaster, the plug is a good place.',
      show: { t: 'parts', of: 'power-tool', lit: ['Label', 'Plug'] },
    },
    {
      title: 'One number for good',
      words: 'This kettle is {number of: Kettle}, and it stays that for as long as it lasts. With the number, next year’s figures go under this year’s. When it is replaced, the new one gets a number of its own.',
      look: { view: 'room', ...HERE, towards: 'left' },
      on: [KETTLE],
    },
    {
      title: 'What the figures tell you',
      words: 'Say that the earth of a kettle has read this. All three pass. But today’s has doubled, and nothing has changed that you know of. Look at its lead and its plug again before you put a label on.',
      show: {
        t: 'table',
        rows: [
          ['When', 'Its earth'],
          ['Two years ago', '0.05 Ω'],
          ['A year ago', '0.05 Ω'],
          ['Today', '0.11 Ω'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'When is it tested again?',
      words: 'There is no fixed time, in law or in the Code. Every year for everything is only a habit. Whoever runs the place decides, by the risk, and they will ask you what you think.',
      show: {
        t: 'table',
        rows: [
          ['Sooner', 'Later'],
          ['Carried about, or held', 'Never moved'],
          ['Wet, hot or dusty', 'A clean, dry office'],
          ['Damaged last time', 'Never any damage'],
        ],
      },
    },
    {
      title: 'Somewhere to start',
      words: 'This is what the HSE suggests for an office. On a site or in a busy kitchen it is sooner. If nothing is ever found, it can be longer. If something fails every time, make it shorter.',
      show: {
        t: 'table',
        rows: [
          ['In an office', 'Looked over', 'Tested'],
          ['A kettle', '6 to 12 months', '1 to 2 years'],
          ['A computer or a screen', '2 to 4 years', 'Up to 5 years'],
          ['Class II, in the hand', '6 to 12 months', 'No need'],
        ],
      },
    },
    {
      title: 'What does it promise?',
      words: 'A drill has a label from three months ago. It passed. Since then, somebody has cut into its lead.',
      show: { t: 'parts', of: 'power-tool', lit: ['Lead', 'Label'] },
      ask: {
        q: 'Can it be used until the next test?',
        answers: ['No: the label says how it was on that day', 'Yes: it has passed', 'Yes, with tape round the lead'],
        right: 1,
        why: 'Whoever uses it looks at it first, every time. That finds more than any test does.',
      },
    },
    {
      title: 'Before you finish',
      words: '- The number on the label is the one on the record\n- The old label is off\n- What it read is written down, and not only that it passed\n- Whoever runs the place knows how long you advise until the next time, and why',
      look: { view: 'room', ...HERE, towards: 'bottom' },
      on: [KETTLE],
    },
  ],
} satisfies Written
