// A socket on the outside of a house, taken through the wall from the ring inside it: the RCD (BS 7671, 411.3.3), what may be taken from a ring by a
// spur (Appendix 15), and how water is kept out of the hole and of the box. What the box is right for is on its own sheet, and so is its drain.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'A socket outside',
  about: 'Take a socket through an outside wall, keep the water out of it, and prove the RCD that it depends on',
  level: 2,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'It is for the mower and the lights at a party. Out there people stand on wet ground, and a lead that is cut can kill. So two things matter more than they do indoors: the RCD, and keeping the water out.',
      warn: 'Isolate the circuit that you take it from, and prove it dead at the socket inside.',
      show: { t: 'parts', of: 'outside-socket' },
    },
    {
      title: 'What you need',
      words: 'A socket made for outside, that keeps out rain with a plug in it: IP55 or better, and its sheet says so. A masonry bit long enough for the whole wall, a piece of tube to line the hole, and a sealant for outdoors.',
      show: { t: 'kit', things: ['detector', 'drill', 'glasses', 'mask', 'level', 'strippers', 'sleeve', 'tester'] },
    },
    {
      title: 'Where it comes from',
      words: 'The short way is a spur, straight through the wall from a socket that is on the ring. This one is on an outside wall. Prove that it is on the ring first: the lesson A spur off a ring shows how.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner', towards: 'left' },
      on: [{ t: 'item', name: 'Dining socket' }],
      ask: {
        q: 'You open the board. That ring is on a plain breaker, with no RCD anywhere. What now?',
        answers: ['Carry on: the socket is marked IP66', 'A 30 mA RCD goes in before the socket does', 'Tell them to use it only when it is dry'],
        right: 2,
        why: 'IP66 keeps out water. It does nothing for a mower that has cut its lead. Every socket that is used outside has to be behind a 30 mA RCD, dry or wet.',
      },
    },
    {
      title: 'The hole falls to the outside',
      words: 'Look for pipes and cables on both sides of the wall, and in it. Then drill so that the outside end is a little lower. Water that finds its way in runs out again, and not to the back of the socket indoors.',
      check: 'Line the hole with the tube, so that no brick cuts the cable.',
      show: { t: 'parts', of: 'outside-socket', lit: ['Hole', 'Socket inside'] },
    },
    {
      title: 'Fix the box, and seal it',
      words: 'Level, and on the flattest bit of the wall. Seal along the top and down both sides, and round the cable where it comes in. Leave the bottom open, and open the drain in the lowest part of the box, if its sheet has one.',
      check: 'What does get in has a way out.',
      show: { t: 'parts', of: 'outside-socket', lit: ['Seal', 'Socket outside'] },
    },
    {
      title: 'One cable, three wires',
      words: 'Brown in L, blue in N, and the earth, sleeved, in E. Inside there are three cables at the socket now, so look that its box is deep enough. A box of metal outside has an earth terminal too: use it.',
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'From the socket inside', to: 'L', tone: 'brown' },
          { from: 'From the socket inside', to: 'N', tone: 'blue' },
          { from: 'From the socket inside', to: 'E', tone: 'green' },
        ],
        good: true,
      },
    },
    {
      title: 'The lid',
      words: 'Look that the soft seal is in its groove all the way round, and has no wire under it. Then plug something in, lead the flex out at the bottom, and shut the lid on it.',
      check: 'It shuts by itself, with a plug in and without one.',
      show: { t: 'parts', of: 'outside-socket', lit: ['Lid', 'Socket outside'] },
    },
    {
      title: 'Dead, then live',
      words: 'The ring from end to end, then line to earth at the new socket, then insulation. Put the ring back. Then live, read Zs outside. It reads hardly more than the socket inside.',
      check: 'Never over {max read: Sockets — ground floor} on this ring. The one inside read {read zs at: Dining socket}.',
      show: { t: 'meter', dial: 'loop-no-trip', reads: '{read zs at: Dining socket}', good: true },
    },
    {
      title: 'The RCD, at the socket itself',
      words: 'This is the test that somebody’s life hangs on. Do it here, outside, and not at the next socket along. Then plug something in, and press the test button at the board: what is plugged in goes off.',
      check: 'Under 300 ms at 30 mA. The one on this ring went in {read rcd: Sockets — ground floor}.',
      show: { t: 'meter', dial: 'rcd', at: '30 mA, 1 ×', reads: '{read rcd: Sockets — ground floor}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- Sealed at the top and the sides, and open at the bottom\n- The lid shuts on a plug\n- They know which button to press, and to press it every six months\n- They know that it is not for charging a car, unless it was chosen for that\n- The readings are written down, and the spur is on the drawing',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
