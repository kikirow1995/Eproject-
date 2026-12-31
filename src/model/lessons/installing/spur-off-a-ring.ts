// An unfused spur off a ring: what it may feed and how many there may be, as Appendix 15 of BS 7671 has it, and how to tell that a socket is on
// the ring before anything is joined to it. The readings are those of the ring on this build, as IET Guidance Note 3 has them taken.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'A spur off a ring',
  about: 'Add one socket to a ring from the right place, and know when a spur is not enough',
  level: 2,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'The customer wants one more socket, and the ring goes past it. A spur is one cable, from a point on the ring to the new socket, and nowhere else. It is quick to add, and easy to add in the wrong place.',
      warn: 'Isolate the ring and prove it dead before you open anything.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'What a spur may do',
      words: 'It has no fuse of its own, so the only thing before it is the breaker, at 32 A. That is why it feeds one thing. What is plugged in to one double socket is as much as one cable should carry.',
      show: {
        t: 'table',
        rows: [
          ['A spur with no fuse', 'At most'],
          ['What it feeds', 'One single or one double socket, or one fixed thing'],
          ['Its cable', '2.5 mm², the same as the ring'],
          ['How many of them', 'One for each point on the ring itself'],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'Is that socket on the ring?',
      words: 'A spur starts on the ring, never on another spur. Two cables at a socket are a sign, not a proof. With both ends out at the board, join the line of each to the neutral of the other, and read at the socket.',
      check: 'On the ring it reads about {ln: Sockets — ground floor}, as they all do. A spur reads higher.',
      show: { t: 'ring', step: 'crossed', circuit: RING },
      ask: {
        q: 'A socket has two cables and tight terminals, and reads higher than the rest. What is it?',
        answers: ['On the ring, but far from the board', 'On the ring, half way round it', 'A spur, with another spur carried on from it'],
        right: 3,
        why: 'Every point on the ring reads the same, near or far. If its terminals are tight and it reads higher, it is off the ring. With two cables in it, one of them goes on to something else, which a spur may not do. Look behind it.',
      },
    },
    {
      title: 'Choose where it starts',
      words: 'Start from a socket on the ring that is near, with a way for the cable to go up or along in a safe zone. If the only way is a long one, putting the new socket on the ring itself is better.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner' },
      on: [{ t: 'item', name: 'Kitchen socket' }],
    },
    {
      title: 'Is the box deep enough?',
      words: 'There will be nine wires behind this one front. In a box 25 mm deep they have to be forced, and forced wires break or work loose. Change it for one that is 35 mm deep or more, or start from another socket.',
      check: 'The front goes home with a push of your palm.',
      show: { t: 'kit', things: ['tape', 'drill', 'chisel', 'level'] },
    },
    {
      title: 'Where it starts: three cables',
      words: 'Three browns in L, three blues in N, three earths in E. On most sockets each terminal is made to take three wires of 2.5 mm². The maker’s sheet says.',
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
          { from: 'The spur', to: 'L', tone: 'brown' },
          { from: 'The spur', to: 'N', tone: 'blue' },
          { from: 'The spur', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Where it ends: one cable',
      words: 'One brown in L, one blue in N, one earth in E, sleeved. This is the end of it. Nothing is carried on from here, now or by anybody later.',
      check: 'Each wire has had a pull, and none of them moved.',
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'The spur', to: 'L', tone: 'brown' },
          { from: 'The spur', to: 'N', tone: 'blue' },
          { from: 'The spur', to: 'E', tone: 'green' },
        ],
        good: true,
      },
    },
    {
      title: 'Test the ring, and then the spur',
      words: 'The ring first, each wire from end to end: it reads as it did. Then line to earth, crossed over, at the new socket: the cable of the spur is added to what the ring reads. Insulation comes last, over 1 MΩ.',
      check: 'Every point on this ring reads about {le: Sockets — ground floor}. Its spur, at the cooker hood, reads {r1r2: Sockets — ground floor}.',
      show: { t: 'ring', step: 'cpc', circuit: RING },
    },
    {
      title: 'Live, at the new socket',
      words: 'Read Zs here, at the end of the spur. It reads higher than the socket that it comes from. Test the RCD here as well: under 300 ms at 30 mA.',
      check: 'Never over {max read: Sockets — ground floor} on this ring. Its spur read {read zs at: Cooker hood} at the cooker hood, and {read zs at: Kitchen worktop 2} where it starts.',
      show: { t: 'meter', dial: 'loop-no-trip', reads: '{read zs at: Cooker hood}', good: true },
    },
    {
      title: 'When a spur is not enough',
      words: 'Two sockets, or a socket and a heater? Use a fused spur: with a fuse of 13 A in it, it may feed as much as adds up to 13 A. Something that draws more, for long, is better on a circuit of its own.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility' },
      on: [{ t: 'item', name: 'Boiler FCU (spur)' }],
    },
    {
      title: 'Before you finish',
      words: '- The spur feeds one thing, and starts on the ring\n- It is marked on the drawing as a spur, so that nobody adds to it\n- Both ends of the ring are back in the board, and tight\n- R1+R2 and Zs at the new socket are on the schedule',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
