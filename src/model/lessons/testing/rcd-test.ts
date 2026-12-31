// Testing an RCD as BS 7671 has it since its second amendment: one test with a.c. at its rated current, whatever type it is, and then its own
// button (643.7.1, 643.8, 643.10). The times are the ones that the app holds a reading to (src/elec). Half, five times and the rest are for finding
// a fault, and are not asked for.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'Test an RCD',
  about: 'The one test that is asked for now, the time it may take, its own button, and what to do with one that is slow',
  level: 2,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'An RCD weighs what goes out on line against what comes back on neutral. If some is missing it is going to earth, perhaps through somebody, and the RCD switches off. The test is to see that it does, and how fast.',
      show: { t: 'path', of: 'rcd' },
    },
    {
      title: 'What comes first',
      words: 'The dead tests, and then Zs. The tester sends its current down the earth, so there has to be a good one.\nThis is live work. Until you are signed off for it, have somebody beside you who is.',
      show: { t: 'kit', things: ['tester', 'ring-lead', 'leads', 'form'] },
    },
    {
      title: 'Tell them, and unplug',
      words: 'All of the circuit goes off when you press. Have computers shut down first. Then unplug everything on it: what leaks through the day adds to your test, and the RCD looks quicker than it is.',
      warn: 'Ask first if anybody there needs the power for their health.',
      look: { view: '3d', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Read the front of it',
      words: 'You want two things for the tester and the schedule: the current that it trips at, and its type, which is the little sign. An S beside them is one that waits on purpose, so that the RCD after it goes first.',
      check: `This one is {rcd: ${RING}}, and there is no S.`,
      show: { t: 'parts', of: 'breaker', lit: ['Trip current', 'RCD type'] },
    },
    {
      title: 'Set the tester',
      words: 'To RCD, 30 mA, one times, and the type to AC. Set it to AC even though this RCD is a type A. That is how BS 7671 has had it since 2022: one plain test, the same for every type.',
      show: { t: 'meter', dial: 'rcd', at: '30 mA, 1 ×, AC' },
    },
    {
      title: 'Plug in, and press',
      words: 'Any socket on the circuit will do. Look at the tester’s lights, and press. It trips, the lights go out, and the time stays on the screen.\nWith no socket on the circuit it is done with probes at the RCD itself, and that is for somebody who is signed off.',
      check: `Here it took {read rcd: ${RING}}.`,
      show: { t: 'meter', dial: 'rcd', at: '30 mA, 1 ×, AC', reads: `{read rcd: ${RING}}`, good: true },
    },
    {
      title: 'How long it may take',
      words: 'An ordinary one has 300 ms at the most, and nearly all of them go in under 50. One with an S has to wait: 130 ms at the least, and 500 at the most.',
      show: { t: 'scale', marks: [{ name: 'This one', at: `{read rcd: ${RING}}`, good: true }], most: { name: 'The most', at: '300 ms' } },
    },
    {
      title: 'One test is enough',
      words: 'Older schedules have boxes for half, and for five times. Nobody asks for those now. They are still good for finding a fault. At half its current, with the wires of its circuit out, an RCD has to hold. One that goes needs changing.',
      show: {
        t: 'table',
        rows: [
          ['The test', 'When'],
          ['1 ×, set to AC', 'On every RCD, and written down'],
          ['½ ×, 5 ×, a ramp', 'To find a fault'],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'If it is slow, or does not go',
      words: 'Look at what you set. Look for something still plugged in, and at the earth. Then try once more at another socket.',
      warn: 'An RCD that fails is changed. The circuit stays off until it is.',
      show: { t: 'meter', dial: 'rcd', at: '30 mA, 1 ×, AC', reads: 'No trip', good: false },
      ask: {
        q: 'It took 412 ms the first time, and 28 ms ever since. What was that?',
        answers: ['The tester, warming up', 'It had stuck, from years of standing still', 'Something plugged in'],
        right: 2,
        why: 'The time that counts is the first. Write that one down, and say that it stuck. It is changed: in a real shock there is no second go.',
      },
    },
    {
      title: 'Its own button, last',
      words: 'Press the T. It has to go off, and stay off until you switch it on. That tries the works and not the earth. It comes after the timed test, as a press can free one that sticks, and hide it.\nShow whoever lives there how, and tell them twice a year.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Write it down',
      words: 'The time goes in its box in ms, and the button has a box for a tick. The type and the current that you read off the front go under RCD, on the same line.',
      look: { view: 'certificate', form: 'eic', find: RING, read: [`{read rcd: ${RING}}`] },
    },
    {
      title: 'Before you finish',
      words: '- Every RCD and RCBO was timed, and its button pressed\n- Each is back on, and what it feeds is working\n- What you unplugged is back in, the freezer first\n- Whoever lives there knows to press the button twice a year',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility' },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
  ],
} satisfies Written
