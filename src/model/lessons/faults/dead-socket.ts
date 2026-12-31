// One socket that does not work, from what takes a minute to what takes an hour. Making it dead is as HSE HSG85 has it, and what is tested after
// is in the order of IET Guidance Note 3. The readings at the socket are the ones that the app works out for it on this build.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'
const HERE = { building: 'House', floor: 'Ground floor', room: 'Living room' }
const SOCKET = 'Living socket 2'
const legs = (off?: true) =>
  ['Leg 1', 'Leg 2'].flatMap((from) => [
    { from, to: 'L', tone: 'brown' as const },
    { from, to: 'N', tone: 'blue' as const, ...(off ? { off } : {}) },
    { from, to: 'E', tone: 'green' as const },
  ])

export default {
  title: 'One dead socket',
  about: 'Find out why one socket does not work, put it right, and prove it',
  level: 1,
  build: 'home',
  cover: 9,
  slides: [
    {
      title: 'What this is for',
      words: 'Somebody says that a socket does not work. Often it is not the socket at all. Start with what takes a minute, and you will seldom open something that you did not have to. Today it is the one by the sofa.',
      warn: 'Dead is not the same as safe. A part of it can still be at 230 V.',
      look: { view: 'room', ...HERE },
      on: [{ t: 'item', name: SOCKET, ...HERE }],
    },
    {
      title: 'What you need',
      words: 'A lamp that you have just seen working, to try it with. Then a voltage tester and its proving unit, your lock and tag, a screwdriver, and a multifunction tester for when it is mended.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'tag', 'driver', 'tester', 'leads'] },
    },
    {
      title: 'Is it the socket?',
      words: 'Unplug what is in it, and try the lamp there with the socket switched on.\nIt lights: the socket is fine. Look at the appliance, and at the fuse in its plug.\nIt stays dark: try the lamp somewhere else, so that you know it still works.',
      show: { t: 'parts', of: 'plug', lit: ['Fuse'] },
    },
    {
      title: 'How much of it is dead?',
      words: 'Go round with the lamp and try the others. What works and what does not tells you where to look, before you take anything off.',
      show: {
        t: 'table',
        rows: [
          ['What is dead', 'Where to look'],
          ['Only this one', 'At this socket, or at the spur that it is on'],
          ['Some of them', 'Between the last that works and the first that does not'],
          ['All of them', 'At the breaker, and why it tripped'],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'Look at the board',
      words: 'Is its breaker on? If it has tripped there is a reason, so do not keep putting it back on.\nHere it is on, and every other socket on the ground floor works. So the supply gets as far as the circuit.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'A ring feeds it from both sides',
      words: 'This circuit is a ring. A cable comes to each socket from both sides, so one broken cable does not put a socket out.',
      look: { view: 'diagram', circuit: RING },
      on: [{ t: 'item', name: SOCKET }],
      ask: {
        q: 'One socket on a ring is dead, and all the rest work. Where do you look first?',
        answers: ['Under the floor, for a cut cable', 'At the breaker', 'At the back of that socket'],
        right: 3,
        why: 'With one cable cut it is still fed from the other side, and the breaker feeds all of them. What only this one has is its own terminals and its own switch.',
      },
    },
    {
      title: 'Dead, and still dangerous',
      words: 'If the neutral has come away the lamp stays dark, and from line to neutral a tester shows nothing. But the line is still there. So you isolate a dead socket as you would any other.',
      warn: 'From line to earth it is still 230 V. With the lamp plugged in, so is the neutral terminal.',
      show: { t: 'path', of: 'neutral', broken: 'neutral' },
    },
    {
      title: 'Off, locked, and proved dead',
      words: 'Switch off the breaker, lock it, and tag it. Prove your tester. Ease the front of the socket forward by its edges, and test at its terminals, all three pairs. Then prove the tester again.',
      check: 'Nothing lights from line to neutral, line to earth, or neutral to earth.',
      look: { view: 'board', board: 'Consumer unit', off: [RING], locked: true },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Look before you pull',
      words: '- A wire that has come out of its terminal\n- A screw that is down on the plastic, and not on the copper\n- Plastic gone brown, where a loose screw got hot\nHere both neutrals have come out.',
      show: { t: 'terminals', of: 'socket', cores: legs(true) },
    },
    {
      title: 'Put it right',
      words: 'Cut back to clean copper, and strip just enough to fill the terminal. Both neutrals go in together, right to the end. Tighten the screw to what the maker says, and pull each wire. If any of the plastic is burnt, fit a new socket.',
      check: 'No copper is seen outside the terminals.',
      show: { t: 'terminals', of: 'socket', cores: legs() },
    },
    {
      title: 'Prove it',
      words: 'A wire has been off, so test the ring from end to end while it is still dead, and then its insulation. Now switch it on. The lamp lights, and you read Zs at the socket.',
      check: `Here it reads about {zs at: ${SOCKET}}. The most that this circuit may read is {max read: ${RING}}.`,
      show: { t: 'meter', dial: 'loop-no-trip', reads: `{zs at: ${SOCKET}}`, good: true },
    },
    {
      title: 'Before you finish',
      words: '- The front is on straight, and no wire is trapped behind it\n- The lamp lights here, and in the sockets on both sides\n- What you found, and what it reads now, is written down\n- They know to tell you of any socket that is warm, or crackles',
      look: { view: 'room', ...HERE },
      on: [{ t: 'item', name: SOCKET, ...HERE }],
    },
  ],
} satisfies Written
