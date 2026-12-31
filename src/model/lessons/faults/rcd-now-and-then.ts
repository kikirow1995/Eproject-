// An RCD that goes off now and then, with nothing broken: what leaks all day adds up. That it is kept to 30 % of what the RCD is rated at is BS 7671
// regulation 531.3.2. The most that each appliance may leak is as IET Wiring Matters 85 (May 2021) gives it, from BS EN 60335-1. The readings that
// are typed in add up: 4.6, 3.9, 1.4 and 2.1 mA are 12 mA.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'

export default {
  title: 'Nuisance tripping',
  about: 'Find out why an RCD trips once a week with nothing broken, and put an end to it without making it less safe',
  level: 3,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'The sockets downstairs go off once or twice a week. Somebody puts the RCBO on again, and it holds. There may be nothing broken at all. But something in there leaks, and you have to know what before you say that it is safe.',
      look: { view: 'room', room: 'Kitchen / diner', floor: 'Ground floor', towards: 'top' },
      on: [{ t: 'asset', name: 'Dishwasher' }],
    },
    {
      title: 'Nearly everything leaks a little',
      words: 'Electronics and heaters let a little go to earth all day, and they are allowed to. One by itself is nothing. On one RCD they add up.',
      show: {
        t: 'table',
        rows: [
          ['With nothing wrong', 'It may leak up to'],
          ['A washing machine', '5 mA'],
          ['A dishwasher', '5 mA'],
          ['A computer at a desk', '2 mA'],
        ],
      },
    },
    {
      title: 'How much is too much?',
      words: 'A 30 mA RCD may go at anything over 15 mA. So what leaks all day is kept to 9 mA, which is 30% of it. Over that, one motor starting can set it off.',
      show: { t: 'scale', marks: [{ name: 'Leaks here all day', at: '12 mA', good: false }, { name: 'Has to go by', at: '30 mA' }], most: { name: 'The most to plan for', at: '9 mA' } },
    },
    {
      title: 'Ask when it goes',
      words: 'Leave them a sheet by the board: the day, the time, what had just come on, and the weather. Three lines of that can save you a day of testing.',
      show: {
        t: 'table',
        rows: [
          ['It goes', 'So look at'],
          ['When it rains, or the day after', 'What is outside: lights, sockets, joints'],
          ['At the same point in a wash', 'That machine: its heater, or its motor'],
          ['At any time, with a lot plugged in', 'Leaks that add up'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'What you need',
      words: 'A multifunction tester that has a ramp test. A clamp made for earth leakage: it reads thousandths of an amp, and an ordinary one does not. A voltage tester, proving unit, lock and screwdriver.',
      show: { t: 'kit', things: ['tester', 'ring-lead', 'clamp', 'volts', 'proving-unit', 'lock-off', 'lock', 'driver'] },
    },
    {
      title: 'Is there a fault after all?',
      words: 'Make it dead, unplug everything, take the ring out of its RCBO, and read the insulation. Do neutral to earth by itself as well. Where those two touch it can hold for days, and go when something big comes on somewhere else.',
      check: `This ring read {read ir: ${RING}} when it was new, and it should be near that now.`,
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: `{read ir: ${RING}}`, good: true, leads: [{ to: 'Neutral', tone: 'black' }, { to: 'Earth', tone: 'green' }] },
    },
    {
      title: 'Is it the RCD itself?',
      words: 'Back on, and still with everything unplugged, do a ramp test. The tester lets more and more go to earth, and says how much there was when it tripped.',
      check: 'Between 15 and 30 mA, and about 20 is usual. At less than 15 it goes too soon, so change it.',
      show: { t: 'meter', dial: 'rcd', at: 'Ramp, 30 mA', reads: '21 mA', good: true },
    },
    {
      title: 'Measure what leaks',
      words: 'Plug everything in, and switch it on. At the board, close the clamp round both lines and both neutrals of the ring, all four at once. What goes out comes back, so all that is left to read is what goes to earth.',
      warn: 'Live work, with the cover off. Only if you are signed off for it.',
      show: { t: 'meter', dial: 'clamp', reads: '12 mA', good: false, leads: [{ to: 'Both lines', tone: 'brown' }, { to: 'Both neutrals', tone: 'blue' }] },
    },
    {
      title: 'Which of them is it?',
      words: 'Unplug them one at a time, and see how far it drops. No one of these is over what it may leak. It is all of them, on the one RCBO.',
      show: {
        t: 'table',
        rows: [
          ['Unplugged', 'It drops by'],
          ['Washing machine', '4.6 mA'],
          ['Dishwasher', '3.9 mA'],
          ['Fridge-freezer, and all the rest', '3.5 mA'],
        ],
      },
      ask: {
        q: 'It leaks 12 mA, and nothing on it is broken. What do you do?',
        answers: ['Fit one that trips at 100 mA', 'Put the big ones on a circuit of their own', 'Fit a plain breaker, with no RCD'],
        right: 2,
        why: 'Then each RCBO has less on it. For sockets it has to be 30 mA or less, because that is what saves a person.',
      },
    },
    {
      title: 'Share it out',
      words: 'The washing machine and the dishwasher get a new circuit, with an RCBO of its own. This board has ways to spare.\nWhere one RCD has half of a house on it, an RCBO for each circuit is the cure.',
      check: '8.5 mA on the new one, and 3.5 mA left on the sockets. Both are under 9.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'Is it a type AC?',
      words: 'Look for the sign on its front. A type AC is made for plain mains, and most of what leaks today comes in pulses. It may go when nothing is wrong. Worse, it may stay on when something is.\nChange it for a type A, as those here are.',
      show: { t: 'waves', type: 'AC' },
    },
    {
      title: 'Before you finish',
      words: '- Insulation, the ramp and the time have all been read, and written down\n- What leaks all day is under 9 mA on every RCD\n- Nobody has fitted one that trips at more, or taken one out\n- They still have the sheet, and know to ring you if it goes again',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
