// Changing a socket on a ring, from the last look at the old one to the readings that prove the new one. The tests and their order are those of
// IET Guidance Note 3, and every figure is worked out by the app from the ring on this build.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'Change a socket on a ring',
  about: 'Take an old socket off a ring, put a new one on, and prove that the ring is still whole',
  level: 1,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'Behind a socket on a ring there are two cables: one from the socket before it, and one on to the next. Get one wire wrong and it may still work, while the ring is broken or the socket has no earth.',
      warn: 'Isolate the circuit and prove it dead before the front comes off.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'What you need',
      words: 'A new socket made to BS 1363, and earth sleeve, because the earth in this cable has no colour of its own. A tester for afterwards, that does insulation and loop as well as continuity.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'driver', 'strippers', 'sleeve', 'tester'] },
    },
    {
      title: 'Look before you move a wire',
      words: 'Ease the front out by its edges and take a photograph of the back of it. On a ring there are two cables: two browns in L, two blues in N, and two earths in E.',
      warn: 'Prove it dead again at these terminals before you touch a wire.',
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
      },
      ask: {
        q: 'There is only one cable in it. What does that tell you?',
        answers: ['The ring is broken at this socket', 'It is fed from one side: a spur, or the end of a radial', 'It is an older kind of ring'],
        right: 2,
        why: 'One cable means one way in and no way on. It may be a spur off this ring, or the last socket of a radial circuit. Note it down: it changes what you test.',
      },
    },
    {
      title: 'Get the ends ready',
      words: 'Cut the grey sheath back so that it ends just inside the box, and no further. Slide earth sleeve over the bare earth. Strip the line and neutral to the length that the maker gives: on most sockets it is about 10 mm.',
      check: 'The copper is not cut or marked. A nick is where it breaks later.',
      show: { t: 'parts', of: 'cable', lit: ['Sheath', 'Sleeve'] },
    },
    {
      title: 'Each wire to its own letter',
      words: 'Both browns go in L, both blues in N, and both earths in E. Push each one right home, so that the screw comes down on copper and not on its insulation.',
      check: 'Seen from the front, L is on the right. No bare copper shows behind the terminals.',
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
        good: true,
      },
    },
    {
      title: 'A metal box needs an earth too',
      words: 'A box of metal is something that can become live. Run a short piece of earth wire, with its sleeve on, from the terminal in the box to E on the socket.\nSome firms rely on the fixing screws instead, where one of the two lugs in the box is fixed. Your firm’s own way comes first.',
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'Leg 1', to: 'E', tone: 'green' },
          { from: 'Leg 2', to: 'E', tone: 'green' },
          { from: 'The metal box', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Tight, and then pull it',
      words: 'Do up every screw as tight as the maker says, with a torque driver if you have one. Then take hold of each wire in turn and pull it hard. None of them moves.',
      warn: 'A loose terminal gets hot. That is how a socket burns.',
      show: { t: 'kit', things: ['torque', 'driver'] },
    },
    {
      title: 'Put it back on the wall',
      words: 'Fold the wires in loops behind the socket, so that none of them is caught by a screw or by the edge. It should go home with a push of your palm. If it has to be forced, the box is not deep enough.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Study' },
      on: [{ t: 'item', name: 'Study socket 1' }],
    },
    {
      title: 'Is the ring still whole?',
      words: 'Take both ends of the ring out at the board, and read each wire end to end: here {r1: Sockets — ground floor}, {rn: Sockets — ground floor} and {r2: Sockets — ground floor}.\nThen cross them, as in the lesson A ring in three steps, and read at this socket: that proves line and neutral are not changed over.',
      check: 'Is one open? Look behind this socket first.',
      show: { t: 'ring', step: 'ends', circuit: RING },
    },
    {
      title: 'Then its insulation',
      words: 'Unplug everything, switch off the spurs, and leave the ends out. Join the line and the neutral, and test from the two of them to earth at 500 V. Then put the ends back in the board.',
      check: 'Never under 1 MΩ. A house in good order reads far over it. This one read {read ir: Sockets — ground floor}.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '{read ir: Sockets — ground floor}', good: true },
    },
    {
      title: 'Live, and at the socket itself',
      words: 'Lid back on, switch it on, and test at the new socket. Read Zs, the loop from line to earth, on the setting that does not trip the RCD. Then test the RCD itself.',
      check: 'Zs is never over {max read: Sockets — ground floor} on this ring. This socket read {read zs at: Study socket 1}. At 30 mA the RCD goes in under 300 ms.',
      show: { t: 'meter', dial: 'loop-no-trip', reads: '{read zs at: Study socket 1}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- The front sits flat, with no gap round it\n- Both ends of the ring are back in the board, and each has had a pull\n- Everything that you unplugged is plugged in again\n- The readings are written down, with the date\n- A plug-in socket tester that lights up as it should is a good sign, and not a test',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Study' },
      on: [{ t: 'item', name: 'Study socket 1' }],
    },
  ],
} satisfies Written
