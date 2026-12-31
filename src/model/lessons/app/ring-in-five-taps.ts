// A ring put in on a phone, from the board to its last socket. It is written from doing it there, and what the app says at each tap is in
// src/features/ItemTray.tsx and src/model/placing.ts. How a socket goes into a ring that is closed is joinRing in src/model/auto.ts.

import type { Written } from '../../lessons'

const HOUSE = { building: 'House', floor: 'Ground floor' }
const ROOMS = [
  { name: 'Living room', x: 0, y: 0, w: 4.5, d: 4 },
  { name: 'Hall', x: 4.5, y: 0, w: 1.8, d: 4 },
]
const BOARD = { what: 'board', room: 'Hall', wall: 'right', at: 0.3 } as const
const SOCKETS = [
  { what: 'socket', room: 'Living room', wall: 'right', at: 0.62 },
  { what: 'socket', room: 'Living room', wall: 'bottom', at: 0.4 },
  { what: 'socket', room: 'Living room', wall: 'left', at: 0.4 },
  { what: 'socket', room: 'Living room', wall: 'top', at: 0.55 },
] as const
const RING = 'Sockets — ground floor'

export default {
  title: 'A ring in five taps',
  about: 'Put in a consumer unit and a ring of sockets on the plan, and let the app wire it and work it out',
  level: 1,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'You put the sockets in, and the app runs the cable, closes the ring, and works out what it should read. This is the ring on the ground floor of a finished house. You start one like it with five taps: one for the board, and four for sockets.',
      look: { view: 'plan', ...HOUSE },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Take up Electrics',
      words: 'Draw your rooms first. Then press Electrics. A tray comes up with what is used most, and All items has the rest. A line under it always says where the next one will be wired.',
      show: { t: 'press', keys: ['Model', 'Electrics'] },
    },
    {
      title: 'The first tap: the board',
      words: 'A circuit has to start somewhere, so the tray asks for this first. Press Consumer unit, and tap the wall that it is on.',
      check: 'It says Consumer unit placed. The button beside that, Set it up, is for its name and its ways. It can wait.',
      show: { t: 'draw', rooms: ROOMS, fit: [BOARD], finger: 'fit' },
    },
    {
      title: 'The second: a socket',
      words: 'Press Double socket. The line in the tray says that it starts a circuit. Tap the wall. The socket goes on the side that you tapped, 450 mm up, and its cable is run from the board.',
      show: { t: 'draw', rooms: ROOMS, fit: [BOARD, SOCKETS[0]], finger: 'fit' },
    },
    {
      title: 'Three more, one after another',
      words: 'It stays in your hand, so tap the next wall, and the next. The line now says Joins 1. Sockets. The cable goes out from the board, on from each to the next, and back to the board.',
      show: { t: 'draw', rooms: ROOMS, fit: [BOARD, ...SOCKETS, BOARD], finger: 'cable' },
    },
    {
      title: 'A wall under the tools',
      words: 'The tools may be over the wall that you want. Put two fingers on the plan and push it up. Two fingers move it and make it larger, whatever is in your hand. When you have finished, press Done.',
      look: { view: 'plan', ...HOUSE, room: 'Living room' },
      on: [
        { t: 'item', name: 'Living socket 1' },
        { t: 'item', name: 'Living socket 2' },
      ],
    },
    {
      title: 'Another one, a week later',
      words: 'Press Electrics again, and tap where it goes. The app opens the ring where it takes the least cable, puts the socket in, and closes it.',
      show: { t: 'draw', rooms: ROOMS, fit: [BOARD, ...SOCKETS, { what: 'socket', room: 'Hall', wall: 'top', at: 0.5 }, BOARD], finger: 'cable' },
      ask: {
        q: 'What do you have to do to the cables?',
        answers: ['Take out the last one, and draw two', 'Press Ring back to board', 'Nothing'],
        right: 3,
        why: 'A ring that the app wires is never left open. Ring back to board is for one that you wire yourself, from one to the next.',
      },
    },
    {
      title: 'What it worked out',
      words: 'Press Circuits. The ring is there, with Pass beside it, or what is wrong. This is the one on this house. Change a breaker, a cable or a length, and all of it is worked out again.',
      show: {
        t: 'table',
        rows: [
          ['This ring', 'What the app says'],
          ['Breaker', `{device: ${RING}}`],
          ['Cable', `{size: ${RING}}`],
          ['Zs at the far end', `{zs: ${RING}}`],
        ],
      },
    },
    {
      title: 'If you know better',
      words: 'The app runs the cable the usual way, and a house is not always usual. Tap a cable with Select to say how it really goes. In the tray, choose the circuit in place of Wire automatically, and you wire it yourself.',
      look: { view: 'room', ...HOUSE, room: 'Living room', towards: 'right' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Before you finish',
      words: '- Every socket is on the wall that it is on in the house, at its height\n- The board is where it is, and has its name\n- The circuit has the breaker and the cable that are really there\n- In Circuits it says Pass, or you know why not',
      look: { view: 'plan', ...HOUSE },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
