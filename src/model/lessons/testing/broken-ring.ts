// Finding the break when one wire of a ring reads open from end to end: the pair of one leg is joined at the board, and the sockets are read in the
// order of the cable. It follows from how a ring is joined, and is how it is done in the field. What a ring is let off, and
// what one 2.5 mm² cable is not, is regulation 433.1.204 of BS 7671. The figures are what the app works out for this ring (src/elec/ring.ts).

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'Find the break in a ring',
  about: 'When one wire of a ring is open, find the piece of cable that it is in, with a few readings',
  level: 3,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'One wire of a ring reads open from end to end, and still every socket works. This finds the piece of cable that it is broken in, without lifting a floor. Know the three steps of a ring first.',
      warn: 'The cover of the board comes off for this. Isolate the whole board, and prove it dead.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'What you need',
      words: 'The same as for the three steps: a tester on low ohms with its leads nulled, a link, and an adaptor for the sockets. Everything is unplugged. Take a pen, and write down what each socket reads as you go.',
      show: { t: 'kit', things: ['tester', 'leads', 'link', 'ring-lead', 'driver', 'volts', 'proving-unit', 'pen'] },
    },
    {
      title: 'Which wire is it?',
      words: 'At the board, read each of the three from its end in leg 1 to its end in leg 2. Here the line and the earth read as they should, and the neutral is open. So the neutral is the one to follow.',
      show: { t: 'ring', step: 'ends', of: 'neutral', broken: 'neutral', circuit: RING },
    },
    {
      title: 'It can look right',
      words: `Somebody who left that out goes on to step 2, and every socket reads the same. It looks good. But it is twice what this ring should read, which is {ln: ${RING}}. That is what a break looks like when nobody has read the ends.`,
      show: { t: 'ring', step: 'crossed', broken: 'neutral', circuit: RING },
    },
    {
      title: 'Join one leg only',
      words: 'Join the line and the neutral of leg 1. Leave the two of leg 2 apart, touching nothing. If the ring were whole, line to neutral at the sockets would climb all the way round, like this.',
      show: { t: 'ring', step: 'leg', circuit: RING },
    },
    {
      title: 'See where it stops',
      words: 'With the break in it, it climbs as far as the break, and then it is open. The break is between the last socket that reads and the first that does not.\nYou need not try them all. Start half way round. If it reads, the break is further on. If it is open, it is nearer.',
      show: { t: 'ring', step: 'leg', broken: 'neutral', circuit: RING },
    },
    {
      title: 'Now it is one piece of cable',
      words: 'Say that the TV socket still reads, and Living socket 1 is open. The break is in the cable between those two, or at a screw at one end of it.',
      look: { view: 'diagram', circuit: RING },
      on: [{ t: 'item', name: 'TV socket' }, { t: 'item', name: 'Living socket 1' }],
    },
    {
      title: 'Try it from the other end',
      words: 'Take the link off leg 1, and join the line and neutral of leg 2. What read should now be open, and what was open should read.\nAny socket that is open both times has a break on each side of it.',
      show: { t: 'table', rows: [['Joined at', 'TV socket', 'Living socket 1'], ['Leg 1', 'It reads', 'Open'], ['Leg 2', 'Open', 'It reads']] },
    },
    {
      title: 'Look behind those two',
      words: 'Take both fronts off. It is mostly a wire that has come out of its terminal, or one that was cut nearly through when it was stripped. Give every wire a pull. If both ends are sound, it is the cable.',
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'From the hall', to: 'L', tone: 'brown' },
          { from: 'From the hall', to: 'N', tone: 'blue' },
          { from: 'From the hall', to: 'E', tone: 'green' },
          { from: 'To Living 1', to: 'L', tone: 'brown' },
          { from: 'To Living 1', to: 'N', tone: 'blue', off: true },
          { from: 'To Living 1', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'When the cable cannot be got at',
      words: 'It runs under a tiled floor. Somebody says: take that piece out of use at both ends, and call it two circuits, one from each leg.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
      ask: {
        q: 'Both legs stay in the same 32 A breaker. Is that all right?',
        answers: ['Yes: it has worked like that for years', 'Yes, as only the neutral was broken', 'No: one 2.5 mm² cable needs a 20 A breaker'],
        right: 3,
        why: 'In a ring, two cables share what the sockets take. Split it, and each has to carry its own by itself, so a 20 A breaker is the usual one. Whoever is in charge decides, and it goes on a certificate.',
      },
    },
    {
      title: 'When it is mended',
      words: 'You have had wires out at the board and behind two sockets. Do all three steps again from the start, and then insulation.',
      check: `Neutral {rn: ${RING}} from end to end, and {ln: ${RING}} at every socket in step 2.`,
      show: { t: 'ring', step: 'crossed', circuit: RING },
    },
    {
      title: 'Before you finish',
      words: '- The link is out, and every wire is back in its own place, tight, and pulled\n- r1, rn and r2 are written down, and all three read\n- If a nail or a screw did it, you have looked at what else it went through\n- The customer knows what you found',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
  ],
} satisfies Written
