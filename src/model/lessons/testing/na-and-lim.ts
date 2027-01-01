// The three marks that go in a box with no reading in it: N/A, LIM and N/V. What each of them says is from the notes with the model forms in BS 7671
// Appendix 6, why a limit has to be agreed and given its reason is 653.2, and which box gets which is how it is usually done. Firms differ a little
// between LIM and N/V, and the lesson says so.

import type { Written } from '../../lessons'

const SERVER = 'Server cabinet'
const FANS = 'Air handling unit'

export default {
  title: 'N/A, LIM and N/V',
  about: 'What to write where there is no reading: when each of the three is right, and what has to be written beside it',
  level: 2,
  build: 'work',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'Not every box will have a reading. An empty one says nothing: was it fine, was it forgotten, was it out of reach? There are three marks for it, and they do not mean the same.\nR1+R2 and R2 are one test: fill in one of the two.',
      look: { view: 'certificate', form: 'eicr', find: 'Fire alarm', read: ['{read zs: Fire alarm}'] },
    },
    {
      title: 'The three of them',
      words: 'Ask yourself first: is it here? Then: why did I not test it?',
      show: {
        t: 'table',
        rows: [
          ['Mark', 'What it says'],
          ['N/A', 'There is none of it here'],
          ['LIM', 'It is here, and you agreed to leave it, or were stopped'],
          ['N/V', 'It is here, and nobody could see enough of it to say'],
        ],
      },
    },
    {
      title: 'N/A: there is none of it here',
      words: 'It is short for not applicable. This motor is no ring and has no RCD. So r1, rn and r2, just before its R1+R2, say N/A, and so do the time and the button of an RCD. That is a fact about the circuit, and nobody has to ask why.',
      look: { view: 'certificate', form: 'eicr', find: FANS, read: [`{read r1r2: ${FANS}}`] },
    },
    {
      title: 'LIM: a limit kept you from it',
      words: 'It is short for limitation. Say that these servers may not be turned off, and the customer agreed that with you before you began. The circuit is there. Some of its tests were not done.\nIt is for what stops you on the day as well, such as a locked door.',
      look: { view: 'plan', building: 'Harbour House', floor: 'First floor', room: 'Comms room' },
      on: [{ t: 'item', name: SERVER }],
    },
    {
      title: 'Do all that you still can',
      words: 'One limit does not take out the whole line. Say which tests need it off, and do the others. Ask before the loop test all the same: now and then a no-trip test trips one.',
      show: {
        t: 'table',
        rows: [
          ['The test', 'With the servers on'],
          ['R1+R2 and insulation', 'LIM'],
          ['RCD time and button', 'LIM, as both turn it off'],
          ['Zs, with no trip', 'The reading'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'Say why, and who agreed',
      words: 'LIM alone is half of it. What was left out, the reason, and the name of whoever agreed go under “Extent and limitations” on the report. A few words go in the remarks of that circuit too, for anybody who reads only that page.',
      look: { view: 'certificate', form: 'eicr', find: 'Agreed limitations including the reasons' },
    },
    {
      title: 'N/V: nobody could see it',
      words: 'It is short for not verified. The supplier’s fuse is behind a seal that you may not break, and there is no label on it. You know that there is a fuse. You cannot say which. How deep a cable lies in a wall is another.',
      show: { t: 'parts', of: 'intake', lit: ['Main fuse'] },
    },
    {
      title: 'Where firms differ',
      words: 'Some write LIM for what was out of sight as well. Ask how yours does it, and keep to one way right through the report. Either way, a few words beside it say what could not be seen.',
      show: { t: 'table', rows: [['Not enough', 'Enough'], ['N/V', 'N/V. Main fuse sealed, no label on it'], ['LIM', 'LIM. Servers may not be off, agreed with the client']] },
    },
    {
      title: 'New work is not the same',
      words: 'On your own new circuit there is nothing that you could not see, as you put it in. LIM on an EIC is for the rare case, agreed with whoever ordered the work. If it cannot be tested today, come back when it can.',
      look: { view: 'certificate', form: 'eic', find: 'SCHEDULE OF INSPECTIONS' },
    },
    {
      title: 'What none of them is for',
      words: 'They are not for a test that you left out. Each one tells the customer that something was not looked at, and a report full of them is worth little.',
      show: { t: 'kit', things: ['tester', 'form', 'pen'] },
      ask: {
        q: 'It is five o’clock, and two circuits have had no insulation test. What goes in the box?',
        answers: ['Nothing yet. Go back and test them', 'LIM', 'N/A'],
        right: 1,
        why: 'Nobody agreed to leave them out, and the test does apply. Being short of time is not a limit. If the customer wants fewer circuits tested, that is agreed first, and goes under “Extent and limitations”.',
      },
    },
    {
      title: 'Before you finish',
      words: '- No test has an empty box\n- N/A is only where there is none of it\n- Each LIM has its reason under “Extent and limitations”, and the name of whoever agreed\n- Each N/V says what could not be seen\n- Nothing that you left out is hidden behind any of them',
      look: { view: 'certificate', form: 'eicr', find: 'Agreed with' },
    },
  ],
} satisfies Written
