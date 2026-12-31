// The loop test that does not trip an RCD: why it is needed, how it is done, what makes it read high, and when Zs may be added up instead (BS 7671
// 643.7.3). The size of the test current, and what an RCD's own coil adds to the reading, are as the makers of test instruments say they are.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'
const HERE = 'Hall socket'
const NEAR = 'Utility socket'

export default {
  title: 'Loop test with no trip',
  about: 'Read Zs behind an RCD and leave it on, know when the reading can be believed, and know what to do when it cannot',
  level: 2,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'An ordinary loop test puts some amps down the earth for a moment. An RCD goes at 30 mA, which is 0.03 A, so it trips every time. The no-trip range uses about 15 mA, and takes longer to find the answer.',
      show: { t: 'path', of: 'rcd' },
    },
    {
      title: 'What comes first',
      words: 'R1+R2 at each socket, and the loop at the board. With those two you know what it should read.\nThis is live work. Until you are signed off for it, have somebody beside you who is.',
      warn: 'Dead tests come before this one. They prove that there is an earth for the test to use.',
      show: { t: 'kit', things: ['tester', 'ring-lead', 'leads', 'form'] },
    },
    {
      title: 'Unplug what leaks',
      words: 'Computers, chargers and washing machines all leak a little to earth. With the test on top of that, the RCD can go.',
      check: 'Nothing is plugged in on the circuit.',
      warn: 'Tell whoever is there. If the RCD trips, all of the circuit goes off.',
      look: { view: '3d', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Set it, and plug in',
      words: 'Turn it to loop, no trip. It needs all three: line, neutral and earth. With the adaptor in a socket you have them, and nothing live to touch. Look at the tester’s lights before you press.',
      show: { t: 'meter', dial: 'loop-no-trip', leads: [{ to: 'Line', tone: 'brown' }, { to: 'Neutral', tone: 'blue' }, { to: 'Earth', tone: 'green' }] },
    },
    {
      title: 'Press, and leave it alone',
      words: 'Hold the lead still and wait. It takes many small readings, and a kettle going on next door is enough to upset them. Do it three times. If they do not agree, wait a while and start again.',
      check: `In the hall it reads {read zs at: ${HERE}}, and all three are near to that.`,
      show: { t: 'meter', dial: 'loop-no-trip', reads: `{read zs at: ${HERE}}`, good: true, leads: [{ to: 'Line', tone: 'brown' }, { to: 'Neutral', tone: 'blue' }, { to: 'Earth', tone: 'green' }] },
    },
    {
      title: 'Does it make sense?',
      words: 'Add up what you had before, and hold the reading against it. Do that at every socket, there and then. It takes a moment, and tomorrow it takes a journey.',
      check: `It read {read zs at: ${HERE}}. That is near enough.`,
      show: {
        t: 'table',
        rows: [
          ['At the hall socket', 'Ω'],
          ['The loop at the board', '{zdb: Consumer unit}'],
          ['R1+R2 there', `{r1r2 at: ${HERE}}`],
          ['So Zs should be about', `{zs at: ${HERE}}`],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'When it reads too high',
      words: 'The current of this test is so small that the coil inside the RCD or RCBO shows up in it. As a rule that adds 0.3 to 0.5 Ω, and with some a whole ohm. It is the same amount all along the circuit. A real fault does not notice it.',
      show: {
        t: 'table',
        rows: [
          ['Too high', 'Then look at'],
          ['By the same at every socket', 'The coil of the RCD'],
          ['At one, and those after it', 'A joint or a screw there'],
          ['It jumps about', 'Something running, on this supply'],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'If it trips all the same',
      words: 'Something still leaks. Look for what is wired in: the boiler, a cooker hood. An RCD of 10 mA will always go, as the test alone is more than that.',
      warn: 'Never link out an RCD to get a reading. It is what stands between somebody and a shock.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'item', name: 'Boiler FCU (spur)' }],
    },
    {
      title: 'When you may add it up',
      words: 'BS 7671 lets you: the loop at the board, plus the R1+R2 that you measured there. Some firms always do it so, as it is one live test less. It is also the way out when a reading cannot be trusted. Say in the remarks that it was worked out.',
      show: { t: 'path', of: 'loop', circuit: RING },
      ask: {
        q: `The socket by the board says 0.7 Ω with no trip. It should be about {zs at: ${NEAR}}, and R1+R2 was right. What is it?`,
        answers: ['A bad earth at the socket', 'The coil of the RCBO', 'The supply has got worse'],
        right: 2,
        why: 'R1+R2 has proved the cable and the earth, and Ze was read today. That leaves the RCBO. Write down the sum, and say so in the remarks.',
      },
    },
    {
      title: 'Write it down',
      words: 'The highest reading on the circuit goes in the box for Zs. If that one was added up, say so in the remarks at the end of its line, so that whoever tests it next knows which it was.',
      look: { view: 'certificate', form: 'eic', find: RING, read: [`{read zs: ${RING}}`] },
    },
    {
      title: 'Before you finish',
      words: '- Every socket on the circuit was read\n- Each was held against the loop at the board and R1+R2\n- What was added up says so in the remarks\n- The RCD is on, and has not been touched\n- What you unplugged is back in, the freezer first',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
