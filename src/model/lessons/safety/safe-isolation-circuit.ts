// Making one circuit dead and proving it. The order is that of HSE HSG85, and what the tester has to be is that of HSE GS38: proved before and
// after, two-pole, tips of no more than 4 mm. The same is in Electrical Safety First's Best Practice Guide 2.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'Isolate one circuit',
  about: 'Make one circuit dead, keep it dead, and prove it before you touch it',
  level: 1,
  build: 'home',
  cover: 8,
  slides: [
    {
      title: 'What this is for',
      words: 'Every job on a circuit starts here. You switch it off, make sure that nobody can put it back on, and prove that it is dead. Today it is the ground-floor sockets of this house.',
      warn: 'Never go by the switch, or by somebody telling you that it is off.',
      look: { view: '3d', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'What you need',
      words: 'A two-pole voltage tester, and a proving unit to check it on. A lock-off that fits the breaker, a lock with one key, and a tag with your name on it.\nNot a multimeter, and not a volt stick: neither is made to prove that something is dead.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'key', 'tag'] },
    },
    {
      title: 'Look the tester over',
      words: '- No cuts in the leads, and no cracks\n- A barrier on each probe that stops your fingers\n- No more than 4 mm of bare metal at the tip, and less is better\n- A fuse in the lead, or a tester with its own protection',
      warn: 'If any of it is damaged, do not use it.',
      show: { t: 'parts', of: 'probe', lit: ['Tip', 'Barrier', 'Fuse'] },
    },
    {
      title: 'Prove the tester',
      words: 'Put both probes on the proving unit. Now you know that the tester works, before you ask it anything that matters.\nNo proving unit with you? Something that you know is live will do.',
      check: 'Every light on it comes on.',
      show: { t: 'meter', dial: 'proving', reads: 'All lit', good: true },
    },
    {
      title: 'Find the right breaker',
      words: 'The list on the board says way 1. Do not believe it yet. Plug a lamp in where you are going to work, and see it go out with that breaker.\nThat is only a first sign. It does not prove that the socket is dead.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Off, locked, and tagged',
      words: 'Switch it off. Put on the lock-off, the lock, and the tag. The key stays in your pocket until you have finished.\nNo lock that fits? Lock off the main switch instead. If your firm has its own way of doing this, that comes first.',
      look: { view: 'board', board: 'Consumer unit', off: [RING], locked: true },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Take the front off',
      words: 'Undo the two screws and ease the socket forward by its edges. Keep your fingers away from the back of it.',
      warn: 'It is live until you have proved that it is not.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner' },
      on: [{ t: 'item', name: 'Kitchen worktop 1', room: 'Kitchen / diner' }],
    },
    {
      title: 'Test where your hands will be',
      words: 'Use the tester that you have just proved, on the very terminals you are going to work on. One probe on line and one on neutral.',
      check: 'Nothing lights, and it reads 0 V.',
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'Leg 1', to: 'L', tone: 'brown' },
          { from: 'Leg 1', to: 'N', tone: 'blue' },
          { from: 'Leg 1', to: 'E', tone: 'green' },
          { from: 'Leg 2', to: 'L', tone: 'brown' },
          { from: 'Leg 2', to: 'N', tone: 'blue' },
          { from: 'Leg 2', to: 'E', tone: 'green' },
        ],
        probes: ['L', 'N'],
        reads: '0 V',
        good: true,
      },
    },
    {
      title: 'All three pairs, every time',
      words: 'Then line to earth, and neutral to earth.',
      show: { t: 'table', rows: [['Probes on', 'It says'], ['Line and neutral', 'Nothing'], ['Line and earth', 'Nothing'], ['Neutral and earth', 'Nothing']] },
      ask: {
        q: 'Line to neutral shows nothing. Why try line to earth as well?',
        answers: ['To see that the earth is a good one', 'The neutral may be broken, and line still live', 'To have three readings to write down'],
        right: 2,
        why: 'With a break in the neutral, line to neutral shows nothing while the line is still at 230 V. Line to earth finds it.',
      },
    },
    {
      title: 'If anything lights up',
      words: 'Stop, and put the front back on. The label is wrong, or something else feeds it as well: another circuit in the same box, or a borrowed neutral. Find it, lock that off too, and start again from the top.',
      warn: 'Never carry on and just be careful.',
      show: { t: 'meter', dial: 'volts', reads: '230 V', good: false },
    },
    {
      title: 'Prove the tester again',
      words: 'Straight back to the proving unit, before you touch a thing. If it does not light now, it may not have been working at the socket either, and nothing that it told you counts.',
      check: 'Every light comes on, as it did the first time. Now it is dead, and you can start.',
      show: { t: 'meter', dial: 'proving', reads: 'All lit', good: true },
    },
    {
      title: 'Before you finish',
      words: '- Fronts back on, and every screw tight\n- Whoever else is working there knows that it is going back on\n- You take off your own lock and tag, and nobody else’s\n- Switch it on, and see that it works as it should',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
