// A fused spur to a boiler: 3 A, two poles, and everything that belongs to the heating on the one switch. That is what boiler makers ask for in
// their installation sheets, and what is on this build. The circuit and its figures are those of the ring that it is taken from.

import type { Written } from '../../lessons'

export default {
  title: 'A fused spur for a boiler',
  about: 'Fit a fused spur, choose the fuse for what is on it, and wire a boiler so that one switch makes all of it dead',
  level: 2,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'A boiler is taken off a ring through a fused spur. The fuse protects the thin flex to it, and the switch makes the boiler and its controls dead without the sockets going off.',
      warn: 'Isolate the ring and prove it dead first. Switching the spur off does not make the ring dead behind it.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility', towards: 'bottom' },
      on: [{ t: 'item', name: 'Boiler FCU (spur)' }, { t: 'asset', name: 'Gas combi boiler' }],
    },
    {
      title: 'What you need',
      words: 'A fused spur with a switch in both line and neutral, and with a way for the flex to come out of the front of it. A 3 A fuse. The boiler’s own sheet, which says what flex it wants.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'driver', 'strippers', 'sleeve', 'tester'] },
    },
    {
      title: 'Which fuse',
      words: 'It has a 13 A one in it when you take it out of the packet. That is for things that heat. A boiler takes less than one amp, and its maker asks for 3 A.',
      show: {
        t: 'table',
        rows: [
          ['What is on it', 'Fuse'],
          ['A boiler and its controls', '3 A'],
          ['A cooker hood, a fan, a towel rail', '3 A'],
          ['A heater, or a dishwasher', '13 A'],
        ],
        mark: [2, 2],
      },
      ask: {
        q: 'The boiler works with the 13 A fuse left in. Why change it?',
        answers: ['It protects the thin flex, and the maker asks for it', 'The boiler would not start with it', 'A 13 A fuse is only for sockets'],
        right: 1,
        why: 'It works, and that is the trouble: nothing shows that anything is wrong. If something fails in the boiler, the flex and the wiring in it are protected by the smaller fuse, and not by the bigger one.',
      },
    },
    {
      title: 'Where to put it',
      words: 'Next to the boiler and in sight of it, so that whoever is working on it can see that nobody has switched it back on. This one is just under it, where you reach it standing up. Not in a cupboard that has to be emptied to get at it.',
      look: { view: 'wall', building: 'House', floor: 'Ground floor', room: 'Utility', towards: 'right' },
      on: [{ t: 'item', name: 'Boiler FCU (spur)' }],
    },
    {
      title: 'Supply on one side, load on the other',
      words: 'The cable from the ring goes to the two marked supply, and the flex to the boiler to the two marked load. Both earths go to E. The marks are on the back, and makers do not all put them in the same place.',
      check: 'The boiler is dead on both line and neutral with the switch off.',
      show: {
        t: 'terminals',
        of: 'spur',
        cores: [
          { from: 'From the ring', to: 'L supply', tone: 'brown' },
          { from: 'From the ring', to: 'N supply', tone: 'blue' },
          { from: 'From the ring', to: 'E', tone: 'green' },
          { from: 'Flex to the boiler', to: 'L load', tone: 'brown' },
          { from: 'Flex to the boiler', to: 'N load', tone: 'blue' },
          { from: 'Flex to the boiler', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Hold the flex, not its wires',
      words: 'The clamp goes round the outer sheath, both here and at the boiler. Pull the flex: the wires inside do not move. Leave the earth a little longer than the other two, so it is the last to come out.',
      warn: 'The case of some boilers keeps the fumes in. Only somebody Gas Safe registered takes one of those off.',
      show: { t: 'kit', things: ['driver', 'strippers', 'cutters'] },
    },
    {
      title: 'All of the heating on one switch',
      words: 'The room thermostat, the programmer and any valves are fed from the boiler, or from this same spur, and never from the ring or from another circuit.',
      warn: 'One fed from somewhere else is still live with the boiler off, and hurts whoever comes to mend it.',
      show: {
        t: 'terminals',
        of: 'spur',
        cores: [
          { from: 'From the ring', to: 'L supply', tone: 'brown' },
          { from: 'From the ring', to: 'N supply', tone: 'blue' },
          { from: 'From the ring', to: 'E', tone: 'green' },
          { from: 'Boiler and controls', to: 'L load', tone: 'brown' },
          { from: 'Boiler and controls', to: 'N load', tone: 'blue' },
          { from: 'Boiler and controls', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Test with the switch on',
      words: 'Join line and earth at the board, and read R1+R2 on the load side of the spur, with the fuse in. This one read {read r1r2 at: Boiler FCU (spur)}. Switch it off, and it goes open.',
      check: 'Still reads when it is off? Supply and load are swapped. Open when it is on? Look at the fuse, then for line and neutral swapped.',
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'L load', tone: 'red' }, { to: 'E', tone: 'green' }], reads: '{read r1r2 at: Boiler FCU (spur)}', good: true },
    },
    {
      title: 'Insulation, with the boiler out',
      words: 'The boards inside a boiler do not like 500 V, and they can make the reading low. Leave the flex out of it, or join line and neutral together and test from both to earth.',
      check: 'Over 1 MΩ. The whole ring read {read ir: Sockets — ground floor}.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '{read ir: Sockets — ground floor}', good: true },
    },
    {
      title: 'Zs, without opening it live',
      words: 'What you would put the probes on is behind the front. You need not open it live: add Ze to the R1+R2 that you read at the spur. Then test the RCD at a socket on the same ring.',
      check: 'The most for this ring is {max read: Sockets — ground floor}, and this is well under it.',
      show: {
        t: 'table',
        rows: [
          ['What is added', 'Here'],
          ['Ze, outside the house', '{ze}'],
          ['R1+R2, at the spur', '{r1r2 at: Boiler FCU (spur)}'],
          ['Zs, at the spur', '{zs at: Boiler FCU (spur)}'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'Before you finish',
      words: '- The fuse in it is 3 A, and you have looked\n- The front of it says Boiler\n- Switched off, the boiler and every one of its controls are dead: test, do not guess\n- Whoever fits the boiler knows that its supply is there',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility' },
      on: [{ t: 'item', name: 'Boiler FCU (spur)' }],
    },
  ],
} satisfies Written
