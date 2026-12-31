// A bathroom fan that runs on after the light goes off: three wires, a switch that breaks all three, and a duct that falls to the outside. How much
// air and for how long are those of Approved Document F, the zones and the RCD those of BS 7671 Section 701.

import type { Written } from '../../lessons'

export default {
  title: 'A fan with a timer',
  about: 'Wire and fit a bathroom fan that comes on with the light and runs on after it',
  level: 2,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'The fan comes on with the light, and runs on for a while after it goes off, to clear the steam. So it needs two lines: one that is always live, and one that comes from the light switch.',
      warn: 'With the light off, this fan is still live. Isolate the lighting circuit at the board, and prove it dead.',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bathroom', towards: 'bottom' },
      on: [{ t: 'item', name: 'Bathroom fan' }],
    },
    {
      title: 'What you need',
      words: 'Three-core and earth cable, a three-pole switch made for fans, and the fan’s own sheet. A core drill for the wall, and duct that is as wide as the outlet of the fan for the whole of its length.',
      show: { t: 'kit', things: ['detector', 'drill', 'glasses', 'mask', 'level', 'strippers', 'sleeve', 'tester'] },
    },
    {
      title: 'Three wires, and what each is',
      words: 'This is the usual way to use three-core, and your firm may have its own. What matters is that each wire is the same at both ends, and that it says what it is.',
      show: {
        t: 'table',
        rows: [
          ['Wire', 'What it is', 'Marked'],
          ['Brown', 'L, always live', 'As it is'],
          ['Black', 'SL, live with the light', 'Brown sleeve'],
          ['Grey', 'N, the neutral', 'Blue sleeve'],
        ],
      },
    },
    {
      title: 'Where they come from',
      words: 'All three come from the circuit that the light is on. At a rose they are in Loop, SL and N. Wired at the switch? Take both lines from there, and the neutral from the connector behind it.',
      warn: 'Never borrow a neutral from another circuit. It trips the RCD, and can be live when you think it is dead.',
      show: {
        t: 'terminals',
        of: 'light',
        cores: [
          { from: 'From the board', to: 'Loop', tone: 'brown' },
          { from: 'From the board', to: 'N', tone: 'blue' },
          { from: 'From the board', to: 'E', tone: 'green' },
          { from: 'The switch', to: 'Loop', tone: 'brown' },
          { from: 'The switch', to: 'SL', tone: 'blue', sleeve: 'brown' },
          { from: 'The switch', to: 'E', tone: 'green' },
          { from: 'To the fan', to: 'Loop', tone: 'brown' },
          { from: 'To the fan', to: 'SL', tone: 'black', sleeve: 'brown' },
          { from: 'To the fan', to: 'N', tone: 'grey', sleeve: 'blue' },
          { from: 'To the fan', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'A switch that breaks all three',
      words: 'Whoever cleans or changes the fan turns this off, and the light stays on. A switch with two poles leaves one of the lines live. It goes outside the zones: here it is over the door.',
      check: 'Off, there is nothing at the fan on L, on SL or on N.',
      show: {
        t: 'terminals',
        of: 'fan-isolator',
        cores: [
          { from: 'From the light', to: 'L in', tone: 'brown' },
          { from: 'From the light', to: 'SL in', tone: 'black', sleeve: 'brown' },
          { from: 'From the light', to: 'N in', tone: 'grey', sleeve: 'blue' },
          { from: 'From the light', to: 'E', tone: 'green' },
          { from: 'To the fan', to: 'L out', tone: 'brown' },
          { from: 'To the fan', to: 'SL out', tone: 'black', sleeve: 'brown' },
          { from: 'To the fan', to: 'N out', tone: 'grey', sleeve: 'blue' },
          { from: 'To the fan', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'At the fan',
      words: 'If there is a link between L and SL, take it out: it is for a fan with only two wires to it. Most fans have no earth terminal. Sleeve the earth and put it in a connector, so that it is there for the next one.',
      show: {
        t: 'terminals',
        of: 'fan',
        cores: [
          { from: 'From the switch', to: 'L', tone: 'brown' },
          { from: 'From the switch', to: 'SL', tone: 'black', sleeve: 'brown' },
          { from: 'From the switch', to: 'N', tone: 'grey', sleeve: 'blue' },
        ],
      },
      ask: {
        q: 'The fan works, and now the bathroom light will not go off. What is wrong?',
        answers: ['The timer is set for too long', 'The link from L to SL is still in the fan', 'The neutral is from another circuit'],
        right: 2,
        why: 'The link joins the line that is always live to the one from the switch. It goes back along that wire and lights the lamp, whatever the switch does.',
      },
    },
    {
      title: 'The hole, and the way that air goes',
      words: 'Look for pipes and cables first. Drill so that the duct falls a little to the outside, or rain and wet from the steam run back into the fan. The flaps are on the outside, and open outwards.',
      check: 'Air has to come in for it to go out: leave 10 mm under the door.',
      show: { t: 'parts', of: 'duct', lit: ['Duct', 'Fall to the outside', 'Gap under the door'] },
    },
    {
      title: 'How much, how long, what fuse',
      words: 'The timer is a small screw or a switch inside the fan. Where the sheet asks for a fuse, both lines have to come through that one fuse, so it goes before the light switch as well.',
      show: {
        t: 'table',
        rows: [
          ['What', 'How much'],
          ['Air, in a bathroom', '15 litres a second or more'],
          ['No window that opens', 'It runs on for 15 minutes'],
          ['A fuse', '3 A, where the sheet asks for one'],
        ],
      },
    },
    {
      title: 'Test it',
      words: 'Prove each of the three wires from end to end. Then insulation, with the fan switched off at its own switch: its timer does not like 500 V. Then live, Zs and the RCD. Every circuit in a bathroom has to have one.',
      check: 'Zs is never over {max read: Lights — first floor} here. At the switch of this fan it read {read zs at: Fan isolator}.',
      show: { t: 'meter', dial: 'loop-no-trip', reads: '{read zs at: Fan isolator}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- Light on, and the fan starts\n- Light off, and it runs on, then stops by itself\n- Fan switch off, and the fan is dead with the light still on\n- A sheet of paper held to it stays there: it is pulling air\n- The customer knows how long it runs, and why',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bathroom' },
      on: [{ t: 'item', name: 'Fan isolator' }],
    },
  ],
} satisfies Written
