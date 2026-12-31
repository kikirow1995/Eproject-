// Continuity of a ring final circuit, in the three steps of IET Guidance Note 3, and what the readings say. The figures are the ones that the
// app works out for the ring on this build (src/elec/ring.ts), so they are what a tester would show there, and not somebody's example.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'A ring in three steps',
  about: 'Prove that a ring goes all the way round, is joined the right way round, and has no spurs where there should be none',
  level: 2,
  build: 'home',
  cover: 7,
  slides: [
    {
      title: 'What this is for',
      words: 'A ring leaves the board, goes round every socket, and comes back. If a wire is broken every socket still works, and one cable is left to carry what two should. Only a test finds that.',
      warn: 'The cover of the board comes off for this. Isolate the whole board first, and prove it dead.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'What you need',
      words: 'A tester that reads low resistance, and leads for it. Something to join two wires with, and an adaptor to test at a socket without taking it off the wall. The schedule, to write it on as you go.\nUnplug everything on the ring first.',
      show: { t: 'kit', things: ['tester', 'leads', 'volts', 'proving-unit', 'driver', 'link', 'ring-lead', 'form'] },
    },
    {
      title: 'Take your leads out of it',
      words: 'Set the tester to low ohms and hold the two tips together. That reading is only your own leads. Press null, or zero, and hold them together again.',
      check: 'It says 0.00 Ω. Now what you read is the ring, and nothing else.',
      show: { t: 'meter', dial: 'low-ohms', reads: '0.00 Ω', good: true, leads: [{ to: 'The other tip', tone: 'red' }, { to: 'Held to it', tone: 'black' }] },
    },
    {
      title: 'Find both ends of it',
      words: 'At the board there are two cables for this ring. Take all six wires out of their terminals: two lines, two neutrals, two earths. Mark one cable leg 1 and the other leg 2.',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Step 1. End to end',
      words: 'Read from one end of the line to its other end. Then the neutral, and then the earth. Write all three down.',
      check: `On this ring: line {r1: ${RING}}, neutral {rn: ${RING}}, earth {r2: ${RING}}.`,
      show: { t: 'ring', step: 'ends', circuit: RING },
    },
    {
      title: 'What those three tell you',
      words: 'The earth in 2.5 mm² cable is thinner, at 1.5 mm², so it reads about 1.67 times as much.',
      show: { t: 'table', rows: [['Line and neutral', 'It means'], ['Within 0.05 Ω', 'Both go all the way round'], ['Not near each other', 'A loose terminal in one'], ['One is open', 'A break in that one']] },
      ask: {
        q: 'The neutral reads open, but every socket has been working. How?',
        answers: ['The tester is wrong', 'Each is fed from the end that still reaches it', 'The earth is doing the work of the neutral'],
        right: 2,
        why: 'Every socket still has a neutral from one way round. That one cable now carries all of it, and can overheat with nothing to show for it.',
      },
    },
    {
      title: 'Step 2. Cross the line and neutral',
      words: 'Join the line of leg 1 to the neutral of leg 2, and the line of leg 2 to the neutral of leg 1. Now go to every socket, and read from line to neutral.',
      check: `About {ln: ${RING}} at each of them, and the same all the way round.`,
      show: { t: 'ring', step: 'crossed', circuit: RING },
    },
    {
      title: 'If it climbs as you go round',
      words: 'It starts near nothing by the board, climbs to the middle of the ring, and falls again. Nothing is broken: you have joined the line and neutral of the same leg. Change one pair over and start again.\nOnly one socket reads high? That is a spur, or a loose terminal.',
      show: { t: 'ring', step: 'straight', circuit: RING },
    },
    {
      title: 'Step 3. Cross the line and earth',
      words: 'The same again, with the earths in place of the neutrals. Read from line to earth at every socket. It is a little less by the board and most half way round, as the earth is thinner.',
      check: `Up to about {le: ${RING}}. The highest that you find is the R1+R2 of the circuit.`,
      show: { t: 'ring', step: 'cpc', circuit: RING },
    },
    {
      title: 'A spur reads higher',
      words: `A spur is a cable of its own, off the ring, and its length is added to what the ring reads. This one has two, and R1+R2 is most at the end of one of them: {r1r2: ${RING}}. Test at the end of every spur, or you will miss it.`,
      look: { view: 'diagram', circuit: RING },
      on: [{ t: 'item', name: 'Boiler FCU (spur)' }, { t: 'item', name: 'Cooker hood spur' }],
    },
    {
      title: 'Write it down',
      words: `r1, rn and r2 from step 1, and R1+R2 from step 3. On the day this ring read {read r1: ${RING}}, {read rn: ${RING}} and {read r2: ${RING}}, with an R1+R2 of {read r1r2: ${RING}}: near to what was worked out for it, and never quite the same.`,
      look: { view: 'certificate', form: 'eic', find: RING, read: [`{read r1: ${RING}}`, `{read rn: ${RING}}`, `{read r2: ${RING}}`, `{read r1r2: ${RING}}`] },
    },
    {
      title: 'Before you finish',
      words: '- Both lines are back in the breaker, both neutrals in its neutral, and both earths in the bar\n- Every screw is tight, and every wire has had a pull\n- All that was unplugged or taken off is back\n- Insulation resistance is next, before any of it is switched on',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
