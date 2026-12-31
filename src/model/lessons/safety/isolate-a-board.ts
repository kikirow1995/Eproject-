// Making a whole board dead and proving it, with what stays live when its main switch is off. The order is that of HSE HSG85 and of Electrical
// Safety First's Best Practice Guide 2: every source of supply off, locked and tagged, then proved dead, with the tester proved before and after.
// Who may take out the main fuse is as IET Wiring Matters has it (July 2025).

import type { Written } from '../../lessons'

const BOARD = 'Consumer unit'
const ALL = ['Sockets — ground floor', 'Sockets — first floor', 'Lights — ground floor', 'Lights — first floor', 'Cooker', 'Electric shower', 'Smoke & heat alarms', 'Garage sub-main', 'Garden lights']

export default {
  title: 'Isolate a whole board',
  about: 'Make a board dead, know which part of it never is, and prove the rest before you go in',
  level: 2,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'A new way in the board, a test of the whole house, or a loose neutral: some jobs need all of it off. The main switch makes dead what comes after it. What comes in to it stays live.',
      warn: 'A board with its main switch off is not a dead board.',
      look: { view: 'board', board: BOARD },
      on: [{ t: 'board', name: BOARD }],
    },
    {
      title: 'Tell people first',
      words: '- Is there anybody who needs it for their health: a lift, a machine to breathe with, medicine in the fridge?\n- Computers, the freezer, the alarm\n- When it goes off, and when it comes back\nIt is not only this house. The garage has a board of its own, and it goes off with this one.',
      look: { view: '3d', whole: true, from: 'right' },
      on: [{ t: 'circuit', name: 'Garage sub-main' }],
    },
    {
      title: 'What else can feed it?',
      words: 'Look for another supply, and ask. Each has to be off and locked as well. This house has none of them, but you only know that once you have looked.',
      warn: 'The cables down from solar panels are live all day, whatever is switched off.',
      show: { t: 'table', rows: [['If there is', 'Switch off and lock'], ['Solar', 'Its AC isolator, by the board'], ['A battery', 'Its isolator, and its backup supply'], ['A generator', 'Its changeover switch']] },
    },
    {
      title: 'Circuits off, then the main switch',
      words: 'Switch the circuits off one at a time, as they are here. The main switch goes last, so that it has next to nothing to break. Lock it, put your tag on it, and keep the key.',
      check: 'Try to put the main switch back on. The lock holds it.',
      look: { view: 'board', board: BOARD, off: ALL },
      on: [{ t: 'board', name: BOARD }],
    },
    {
      title: 'What is still live',
      words: 'All that is before the main switch: the main fuse, the meter, the tails, and the two terminals that the tails go into. Those two are inside the board, with you.',
      warn: 'The tails and their terminals stay live. If there is a cover over them, leave it on. If not, screen them off before you do anything else.',
      show: { t: 'parts', of: 'intake', lit: ['Main fuse', 'Meter', 'Isolator', 'Tails'] },
    },
    {
      title: 'Take the cover off',
      words: 'Prove your tester on the proving unit. Then undo the screws, hold the cover square with both hands, and draw it straight off, so that no edge of it drops in.',
      warn: 'All of it is live until you have proved that it is not.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility' },
      on: [{ t: 'board', name: BOARD }],
    },
    {
      title: 'Prove the way out of the switch',
      words: 'Go to the side of the main switch that feeds the board. Line to neutral, line to earth, neutral to earth.',
      check: 'Nothing lights on any of the three.',
      show: {
        t: 'terminals',
        of: 'isolator',
        cores: [
          { from: 'From the meter', to: 'L supply', tone: 'brown' },
          { from: 'From the meter', to: 'N supply', tone: 'blue' },
          { from: 'To the busbar', to: 'L load', tone: 'brown' },
          { from: 'To the neutral bar', to: 'N load', tone: 'blue' },
        ],
        probes: ['L load', 'N load'],
        reads: '0 V',
        good: true,
      },
    },
    {
      title: 'Then every circuit',
      words: 'Go along the ways, line to the neutral bar and line to the earth bar. A circuit can be fed from its far end: from another board, by a battery, or by a generator that somebody has plugged in.\nThen prove the tester again.',
      check: 'Nothing on any of them, and the tester still lights on its proving unit.',
      show: { t: 'terminals', of: 'board', probes: ['Way 1', 'N bar'], reads: '0 V', good: true },
    },
    {
      title: 'Where can it still hurt you?',
      words: 'The main switch is off and locked, and you have proved the board dead. You reach in with a screwdriver to tighten a neutral.',
      show: { t: 'parts', of: 'intake' },
      ask: {
        q: 'Which part can still kill you?',
        answers: ['None: you have proved it dead', 'The tails, and the terminals that they go into', 'The busbar behind the breakers'],
        right: 2,
        why: 'You proved what comes after the switch. The tails come before it, and nothing that is yours to switch off can make them dead unless there is an isolator by the meter.',
      },
    },
    {
      title: 'When the tails have to be dead',
      words: 'To change the board or its main switch, they do. If there is an isolator after the meter, lock that off and prove it. If not, it is the main fuse, and that is the network’s: ask them, or your supplier, to come.',
      warn: 'Do not cut the seal on the main fuse, unless the network has given you leave to.',
      show: { t: 'parts', of: 'intake', lit: ['Isolator', 'Main fuse'] },
    },
    {
      title: 'Before you finish',
      words: '- Nothing is left inside, and every screw that you touched is tight\n- The cover is on, with a blank in every empty way\n- Everybody knows that it is coming back on\n- Your own lock and tag come off, then the main switch goes on, then the circuits one at a time\n- The freezer, boiler and alarm are working again',
      look: { view: 'board', board: BOARD },
      on: [{ t: 'board', name: BOARD }],
    },
  ],
} satisfies Written
