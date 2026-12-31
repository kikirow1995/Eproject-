// An electric shower: worked out at all that it takes, since it takes it for as long as it runs, with an RCD whatever the board has (BS 7671,
// 701.411.3.3) and a switch that breaks both poles. Water goes through it before the power is put on, as makers ask.

import type { Written } from '../../lessons'

const SHOWER = 'Electric shower'

export default {
  title: 'An electric shower',
  about: 'Work out the cable for a shower, wire its switch and the shower itself, and put it on without burning it out',
  level: 2,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'It heats the water as it runs, and takes more than anything else in the house to do it. All that matters about its circuit comes from that: the cable, the switch, and how tight each screw is.',
      warn: 'Water and mains in one box. Isolate at the board, lock it, and prove it dead.',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bathroom' },
      on: [{ t: 'item', name: 'Electric shower 9.0 kW' }],
    },
    {
      title: 'What you need',
      words: 'Cable of 10 mm² for most of them, a switch for 45 A or more that breaks line and neutral, and a torque driver. The shower’s own sheet, for the cable, the breaker and the water.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'torque', 'strippers', 'cutters', 'tester'] },
    },
    {
      title: 'Work it out, all of it',
      words: 'This one is 9 kW. Divide 9,000 W by 230 V, and it is {load: Electric shower}. Makers give the kW at 240 V, so in truth it is a little less. For a cooker you may take some off. Not here: it takes all of it for as long as it runs.',
      show: { t: 'table', rows: [['On this circuit', 'Amps'], ['It takes', '{load: Electric shower}'], ['Its breaker', '40 A'], ['Its cable, {size: Electric shower}', '{carries: Electric shower}']] },
      ask: {
        q: 'The customer has bought one of 10.5 kW to go in its place. What do you look at first?',
        answers: ['Whether breaker, switch and cable are enough for 46 A', 'Whether the screw holes are in the same place', 'Whether it is the same make'],
        right: 1,
        why: '10,500 W divided by 230 V is 46 A. A breaker of 40 A is too small for that, and the switch and the cable may be too. Say so before the old one comes off the wall.',
      },
    },
    {
      title: 'Its switch',
      words: 'It breaks line and neutral, and nobody in the shower can reach it. Here it is up by the door. A pull cord for this much current is heavy, so it is screwed to a joist, or to wood between two of them, and not to the plasterboard.',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bathroom', towards: 'top' },
      on: [{ t: 'item', name: '45 A shower isolator' }],
    },
    {
      title: 'In at supply, out at load',
      words: 'The cable from the board goes to supply, and the one to the shower comes off load. Both earths go to E. In a box this full, shape each wire first, so that the front closes without being pulled in.',
      show: {
        t: 'terminals',
        of: 'isolator',
        cores: [
          { from: 'From the board', to: 'L supply', tone: 'brown' },
          { from: 'From the board', to: 'N supply', tone: 'blue' },
          { from: 'From the board', to: 'E', tone: 'green' },
          { from: 'To the shower', to: 'L load', tone: 'brown' },
          { from: 'To the shower', to: 'N load', tone: 'blue' },
          { from: 'To the shower', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'In the shower',
      words: 'The cable comes in where the case is made for it, with no gap for water to follow it in. Strip only as much as the terminals take: all the copper is under the screw, and none of the insulation is.',
      check: 'The cover goes on without touching a wire.',
      show: {
        t: 'terminals',
        of: 'shower',
        cores: [
          { from: 'From the switch', to: 'L', tone: 'brown' },
          { from: 'From the switch', to: 'N', tone: 'blue' },
          { from: 'From the switch', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Tight, and then again',
      words: 'Do each screw up to what the sheet says. Move the wire a little, and do it again: thick strands settle under a screw. Then pull each one. That is six at the switch, three in the shower, and three at the board.',
      warn: 'At this current a loose terminal glows. That is how showers and their switches burn.',
      show: { t: 'kit', things: ['torque', 'driver'] },
    },
    {
      title: 'Water first, then power',
      words: 'Let water run out of the pipe before the shower goes on it, to wash the bits out. Then, with the power still off, run water through the shower until it comes steadily, with no air in it.',
      warn: 'An element that has no water round it burns out in seconds.',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bathroom', towards: 'right' },
      on: [{ t: 'item', name: 'Electric shower 9.0 kW' }, { t: 'asset', name: 'Bath, 1700, taps on the left' }],
    },
    {
      title: 'Dead tests',
      words: 'With line and earth joined at the board, read R1+R2 at the shower, its switch on. Thick cable and a short run read next to nothing, so null your leads first, or you are only reading them. Then insulation, with line and neutral joined together, to earth.',
      check: 'This one read {read r1r2 at: Electric shower 9.0 kW}. Insulation is over 1 MΩ.',
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'L, at the shower', tone: 'red' }, { to: 'E, at the shower', tone: 'green' }], reads: '{read r1r2 at: Electric shower 9.0 kW}', good: true },
    },
    {
      title: 'Live tests',
      words: 'Zs, and then the RCD. A shower has to have one of 30 mA, however old the board is. If there is none, one goes in before the shower does.',
      check: 'Zs is never over {max read: Electric shower} here, and this read {read zs at: Electric shower 9.0 kW}. The RCD went in {read rcd: Electric shower}.',
      show: { t: 'meter', dial: 'loop-no-trip', reads: '{read zs at: Electric shower 9.0 kW}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- It has run hot for ten minutes, and the front of its switch has not\n- No water has got in behind it\n- The switch says what it is for\n- Every reading is on the schedule, with the size of the cable',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: SHOWER }],
    },
  ],
} satisfies Written
