// One light and one switch: loop-in at the rose, and loop at the switch, which is what most new wiring is, since few new fittings have a
// terminal to loop in. A single switch only ever breaks the line (BS 7671, 132.14.1), lights in a home are behind a 30 mA RCD (411.3.4), and the
// tests are those of IET Guidance Note 3.

import type { Written } from '../../lessons'

const LIGHTS = 'Lights — ground floor'

export default {
  title: 'A light and its switch',
  about: 'Wire one light and its switch, by either of the two ways that you will meet, and prove that the switch breaks the line',
  level: 1,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'A switch goes in the line, and never in the neutral. Then the light is dead when it is off. Put it in the neutral and the light still goes out, but every part of it is still live.',
      warn: 'Isolate the lighting circuit and prove it dead first.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor', room: 'Study' },
      on: [{ t: 'item', name: 'Study light' }, { t: 'item', name: 'Study switch' }],
    },
    {
      title: 'What you need',
      words: 'Brown sleeve as well as green and yellow: the blue wire down to a switch is a line, and it has to say so.\nMost LED fittings have no terminal for the line to go on to the next light. Look inside yours before you choose how to wire it.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'driver', 'strippers', 'sleeve', 'tester'] },
    },
    {
      title: 'How this house is wired',
      words: 'The line goes along the lights one after another, and down to each switch and back. Other houses take it to the switch first, and then up to the light. Find out which one you are looking at before you change anything.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Study', towards: 'left' },
      on: [{ t: 'item', name: 'Study switch' }, { t: 'circuit', name: LIGHTS }],
    },
    {
      title: 'Loop-in, at the rose',
      words: 'The line comes in to Loop, goes down to the switch in the brown, and comes back up in the blue. That blue goes to SL with brown sleeve on it. All the neutrals are in N.',
      show: {
        t: 'terminals',
        of: 'light',
        cores: [
          { from: 'In', to: 'Loop', tone: 'brown' },
          { from: 'In', to: 'N', tone: 'blue' },
          { from: 'In', to: 'E', tone: 'green' },
          { from: 'On to the next', to: 'Loop', tone: 'brown' },
          { from: 'On to the next', to: 'N', tone: 'blue' },
          { from: 'On to the next', to: 'E', tone: 'green' },
          { from: 'Down to the switch', to: 'Loop', tone: 'brown' },
          { from: 'Down to the switch', to: 'SL', tone: 'blue', sleeve: 'brown' },
          { from: 'Down to the switch', to: 'E', tone: 'green' },
          { from: 'The pendant', to: 'SL', tone: 'brown' },
          { from: 'The pendant', to: 'N', tone: 'blue' },
        ],
      },
      ask: {
        q: 'The light is switched off at the wall. What is still live in this rose?',
        answers: ['Nothing', 'The brown wires in Loop', 'The switched line, SL'],
        right: 2,
        why: 'The line comes to the rose before it goes to the switch. So the lamp is dead and the rose is not. That is why you isolate at the board, and never at the switch.',
      },
    },
    {
      title: 'And at the switch',
      words: 'Brown in COM, and the blue with brown sleeve in L1. The earth goes to the terminal in the box. A metal front has one of its own as well, and needs a wire to it.',
      check: 'Swapped over, it still works. Brown in COM is only so that the next person can see which is which.',
      show: {
        t: 'terminals',
        of: 'switch',
        cores: [
          { from: 'From the light', to: 'COM', tone: 'brown' },
          { from: 'From the light', to: 'L1', tone: 'blue', sleeve: 'brown' },
          { from: 'From the light', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Loop at the switch',
      words: 'Two cables here, one from the board and one up to the light. The brown in goes to COM, and the brown to the light goes to L1. The two blues never touch the switch: join them in a connector behind it.',
      check: 'Both earths go to the terminal in the box.',
      show: {
        t: 'terminals',
        of: 'switch',
        cores: [
          { from: 'From the board', to: 'COM', tone: 'brown' },
          { from: 'From the board', to: 'E', tone: 'green' },
          { from: 'Up to the light', to: 'L1', tone: 'brown' },
          { from: 'Up to the light', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Then one cable at the light',
      words: 'Switched line, neutral and earth. There is nothing else up there, so when the switch is off nothing at the light is live.',
      check: 'A second cable here goes on to another light on the same switch, or the light is wired the other way.',
      show: {
        t: 'terminals',
        of: 'light',
        cores: [
          { from: 'From the switch', to: 'SL', tone: 'brown' },
          { from: 'From the switch', to: 'N', tone: 'blue' },
          { from: 'From the switch', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Prove that it breaks the line',
      words: 'Join line and earth at the board, and read from the switched line to earth at the light. That is R1+R2. Then work the switch.',
      check: 'Switch on, and it reads: {read r1r2 at: Study light} at this one. Switch off, and it goes open. If not, the switch is not in the line.',
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'SL', tone: 'red' }, { to: 'E', tone: 'green' }], reads: '{read r1r2 at: Study light}', good: true },
    },
    {
      title: 'Before the insulation test',
      words: 'Lamps, drivers and dimmers let some current through, and the test can spoil them. Take them out, or join line and neutral together and test from both to earth.\nPut the switches on, so that the switched line is tested as well.',
      check: 'Over 1 MΩ at least. This one read {read ir: Lights — ground floor}.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '{read ir: Lights — ground floor}', good: true },
    },
    {
      title: 'Live',
      words: 'Test Zs at the light that is furthest from the board, or at the one that you changed. In a home the lights have to have an RCD of 30 mA as well, so test that too.',
      check: 'Zs is never over {max read: Lights — ground floor} here. This light read {read zs at: Study light}.',
      show: { t: 'meter', dial: 'loop-no-trip', reads: '{read zs at: Study light}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- Brown sleeve on every blue that is a switched line, at both ends\n- The switch works its own light, and no other\n- Joins behind the switch are in a connector, and fold in without being forced\n- Every reading is on the schedule',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Study' },
      on: [{ t: 'item', name: 'Study switch' }],
    },
  ],
} satisfies Written
