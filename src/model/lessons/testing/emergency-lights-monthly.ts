// The short test of emergency lights that is done every month, checked against BS EN 50172:2024 and BS 5266-1:2025: the mains is taken away from
// them for no longer than it takes to see each of them lit, and then each has to be seen to charge again. What is done until one that failed is
// mended is what the report in the app says too (src/certs/formsEmergency.ts). The long test of every year is a lesson of its own.

import type { Written } from '../../lessons'

const LIGHTS = 'Lights, reception and lobby'
const lobby = (n: number) => ({ t: 'item', name: 'Emergency luminaire', room: 'Entrance lobby', n }) as const
const SIGN = { t: 'item', name: 'Illuminated exit sign', room: 'Entrance lobby' } as const

export default {
  title: 'Emergency lights, monthly',
  about: 'Take the mains away from the emergency lights for a moment, see each one come on, and see it charge again',
  level: 1,
  build: 'work',
  cover: 7,
  slides: [
    {
      title: 'What this is for',
      words: 'When the mains fails, exit signs and emergency lights run on their own batteries, so that people can find the way out. Once a month each of them is made to come on for a moment, to show that it still would.\nYou open nothing, so nothing has to be isolated.',
      look: { view: 'room', room: 'Entrance lobby', towards: 'top' },
      on: [SIGN],
    },
    {
      title: 'What you need',
      words: '- The key for the test switch\n- The list of every fitting, with its number, and the log book\n- A torch, for rooms with no windows\nChoose a quiet time in daylight, and tell people. Some of their lights may go out for a few minutes.',
      show: { t: 'kit', things: ['key', 'form', 'book', 'torch'] },
    },
    {
      title: 'Two kinds of fitting',
      words: 'A maintained one is lit all the time, as most exit signs are. A non-maintained one comes on only when the mains goes. The charging light tells you what both of them are doing.',
      show: {
        t: 'table',
        rows: [
          ['', 'Mains on', 'Mains off'],
          ['Maintained', 'Lit', 'Lit'],
          ['Non-maintained', 'Out', 'Lit'],
          ['Charging light', 'Lit', 'Out'],
        ],
      },
    },
    {
      title: 'Look before you switch',
      words: 'Walk round with the mains still on. Look for one that is broken, dirty or painted over, and for one with stock piled in front of it. Some test themselves, and show red when something is wrong.',
      check: 'A small light shows on every fitting, green as a rule. It means that the battery is charging.',
      show: { t: 'parts', of: 'emergency-light', lit: ['Charging light', 'Battery'] },
    },
    {
      title: 'Take the mains away',
      words: 'Most buildings have a key switch for this, by the board or beside the light switches. It cuts the mains to the emergency lights, and leaves the ordinary ones on.',
      check: 'The charging light goes out, and the lamp comes on at once.',
      show: { t: 'parts', of: 'emergency-light', lit: ['Test switch', 'Lamp'] },
    },
    {
      title: 'With no key switch',
      words: 'Then it is the breaker for the lights in that part. An emergency light is on the same circuit as the lights around it, so that it comes on when they fail.',
      warn: 'The ordinary lights go off too. See that nobody is on the stairs or up a ladder first.',
      look: { view: 'board', board: 'DB-G', off: [LIGHTS] },
      on: [{ t: 'circuit', name: LIGHTS, n: 1 }],
    },
    {
      title: 'See every one of them lit',
      words: 'Go to each fitting on the list, and tick it off by its number. The arrow on a sign has to point the way out.\nBe quick: you only want to see that it comes on.',
      look: { view: 'plan', building: 'Harbour House', floor: 'Ground floor' },
      on: [{ t: 'item', name: 'Emergency luminaire', room: 'Reception', n: 1 }, lobby(1), lobby(2), SIGN, { t: 'item', name: 'Emergency luminaire', room: 'Café', n: 1 }, { t: 'item', name: 'Emergency luminaire', room: 'Stairs' }],
    },
    {
      title: 'Put the mains back',
      words: 'Do it as soon as you have seen them all. Then go round again, and see that every charging light is back.',
      show: { t: 'parts', of: 'emergency-light', lit: ['Charging light'] },
      ask: {
        q: 'You find the test switch still off a week later. What has happened?',
        answers: ['Nothing. They only work when the mains fails', 'The batteries are flat, and the way out would be dark', 'They have been charging from the other lights'],
        right: 2,
        why: 'To the fittings, the switch being off is the same as the mains failing. They light until the battery is empty.',
      },
    },
    {
      title: 'When one does not light',
      words: 'Whoever runs the building has to know the same day. Until it is mended, something has to stand in for it: torches, somebody to walk round, or nobody let into that part.',
      show: {
        t: 'table',
        rows: [
          ['What you see', 'What it usually is'],
          ['No charging light', 'No mains to it, or a battery that has come off'],
          ['It charges, but stays dark', 'The battery or the lamp has failed'],
          ['It comes on, then fades', 'The battery is worn out'],
        ],
      },
    },
    {
      title: 'Write it down',
      words: 'Put it in the log book there and then. Say which one failed by its number and where it is, and not only that one did.',
      show: {
        t: 'table',
        rows: [
          ['What to write', 'For example'],
          ['The day, and which test', '1 June, the short test'],
          ['What was found', 'All lit, but for number 6'],
          ['What was done, and your name', 'New battery ordered. Sam Carter'],
        ],
      },
    },
    {
      title: 'Before you finish',
      words: '- The test switch is on, and the key is out of it\n- Every breaker that you switched off is back on\n- Every charging light is lit\n- The log book is written up\n- Somebody knows about each one that failed',
      look: { view: 'room', room: 'Entrance lobby', towards: 'top' },
      on: [SIGN],
    },
  ],
} satisfies Written
