// The visit to a fire alarm that is made about every six months (five to seven is near enough, by Clause 43.2.1 of BS 5839-1:2025), checked against
// that and against the service report in the app, which has the same list (src/certs/formsFire.ts). The sum for false alarms, and when to look
// harder, are what the fire industry teaches its technicians. That every one is looked into, and the clock in the panel put right, is new in 2025.
// A missing detector shown within 100 seconds is out of BS 5839-1 too, and a panel may take longer over its own mains and batteries. What the
// batteries should read is for a panel of 24 volts, as nearly all of them are.

import type { Written } from '../../lessons'

const PANEL = { t: 'item', name: 'Fire alarm panel' } as const

export default {
  title: 'The fire alarm service',
  about: 'What is looked at every six months, what is set off, how the batteries are tried, and what is counted and written down',
  level: 3,
  build: 'work',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'The weekly test shows that one call point rings the bells. This visit goes over the whole system. It is made about every six months, so that within a year every part has been tried.\nIt is done by somebody trained on that alarm. Inside the panel there are 230 volts.',
      look: { view: 'room', building: 'Harbour House', floor: 'Ground floor', room: 'Entrance lobby', towards: 'left' },
      on: [PANEL],
    },
    {
      title: 'What you need',
      words: 'And the drawings, the code for the panel, and the chart that says what the alarm sets off.',
      show: { t: 'kit', things: ['smoke-can', 'heat-gun', 'key', 'ladder', 'multimeter', 'torch', 'book', 'phone'] },
    },
    {
      title: 'Tell them before you touch it',
      words: '- Have the receiving centre put it on test\n- Tell everybody in the building when it will ring, and what they do if it is real\n- Find out what it shuts: doors, lifts, fans, gas. A lift that goes down by itself may have people in it',
      show: { t: 'kit', things: ['phone', 'form', 'barrier'] },
    },
    {
      title: 'Read the log book first',
      words: 'It says where to spend the day.',
      show: {
        t: 'table',
        rows: [
          ['What is in it', 'What to look for'],
          ['The weekly tests', 'Weeks missed, or always the same call point'],
          ['Faults', 'One that comes back, or was never mended'],
          ['False alarms', 'How many, and where'],
        ],
      },
      ask: {
        q: '50 detectors, and 3 false alarms in the year. How many is that for every 100 detectors?',
        answers: ['3', '6', '150'],
        right: 2,
        why: '3 × 100 ÷ 50 is 6. Each of them is looked into at the time. More than 4 a year for every 100, or two from the same one, means that something has to change.',
      },
    },
    {
      title: 'Has the building changed?',
      words: 'Walk all of it. A new wall, a full shelf or a coat of paint can blind a detector that was right when it was put up. Look for call points behind furniture too, and for new ways out that have none.',
      show: { t: 'parts', of: 'detector-gaps' },
    },
    {
      title: 'Set them off',
      words: 'At least one on every circuit each visit, and every one in the building within the year. Write down which, so that the next visit does the others.',
      check: 'The panel names the right place every time.',
      show: {
        t: 'table',
        rows: [
          ['What it is', 'What you use'],
          ['Smoke detector', 'Test smoke, until its own light comes on'],
          ['Heat detector', 'A heat tester. Never a flame'],
          ['Call point', 'The test key'],
        ],
      },
    },
    {
      title: 'What the alarm sets off',
      words: 'Hear every sounder and see every beacon. Then go down the chart: the doors let go, the lift comes down, the fans stop, the receiving centre gets the call. Once a year, all of the chart is gone through.',
      look: { view: '3d', building: 'Harbour House', whole: true },
      on: [
        { t: 'item', name: 'Sounder / beacon', room: 'Entrance lobby' },
        { t: 'item', name: 'Sounder / beacon', room: 'Open-plan office' },
        { t: 'item', name: 'Sounder / beacon', room: 'Sales' },
      ],
    },
    {
      title: 'Try the batteries',
      words: 'Turn off the mains to the panel at the breaker, and leave it off while the alarm rings. Read the volts at the batteries while it does.',
      show: { t: 'meter', dial: 'volts', leads: [{ to: 'Battery +', tone: 'red' }, { to: 'Battery −', tone: 'black' }], reads: '25.1 V', good: true },
      ask: {
        q: 'The alarm rings, but the batteries drop from 26 volts to 19 and go on falling. What does it mean?',
        answers: ['They are worn out, and have to be changed today', 'That is what batteries do on load', 'The sounders are too loud'],
        right: 1,
        why: 'They have to run the alarm for a day or more and then ring it for half an hour. These would not last ten minutes.',
      },
    },
    {
      title: 'Make faults on purpose',
      words: 'The panel is there to say when something is wrong with it, so give it something to say. A missing detector shows within 100 seconds. The mains or a battery can take many minutes, so wait for it.',
      show: {
        t: 'table',
        rows: [
          ['What you do', 'What it says'],
          ['Mains off', 'Mains fault, and it still works'],
          ['One battery lead off', 'Battery fault'],
          ['One detector out of its base', 'A fault, in the right zone'],
        ],
      },
    },
    {
      title: 'Put it back',
      words: '- Mains on, batteries joined up\n- Every detector is back, and uncovered\n- Nothing is switched off or on test in the panel\n- The clock in the panel is right\n- The receiving centre got every signal, and takes it off test',
      check: 'The green light and nothing else.',
      show: { t: 'parts', of: 'fire-panel', lit: ['Mains light'] },
    },
    {
      title: 'Write it up',
      words: 'The report says which devices were tried, what was found, how many false alarms there were, what has to be done, and when the next visit is due. Anything that could stop somebody hearing a fire is told to whoever runs the building before you leave.',
      look: { view: 'certificate', form: 'fire-service', find: 'Next service due' },
    },
    {
      title: 'Before you finish',
      words: '- The panel is clear, and off test\n- The batteries held up, and have their date on them\n- You know which devices are left for next time\n- The log book is written up, with the next visit about six months away',
      look: { view: 'room', building: 'Harbour House', floor: 'Ground floor', room: 'Entrance lobby', towards: 'left' },
      on: [PANEL],
    },
  ],
} satisfies Written
