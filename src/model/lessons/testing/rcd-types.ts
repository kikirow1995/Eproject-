// The types of RCD, AC, A, F and B: what each of them can see, why smooth d.c. blinds the wrong one, and where each belongs. What each sees is as
// BS EN 61008, 61009, 62423 and BS 7671 531.3.3 have it, and the car charger is 722.531.3.101. The types are the ones on the circuits of this build.

import type { Written } from '../../lessons'

const RING = 'Sockets — ground floor'
const CAR = 'EV charge point'

export default {
  title: 'RCD types: AC, A, F and B',
  about: 'Know the type from the sign on the front, what it can see and what blinds it, and which one goes where',
  level: 2,
  build: 'home',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'What leaks to earth is not always plain mains. Electronics chop it into pulses, and a car charger can leak smooth d.c. The wrong type of RCD does not see that. Worse, some of it can stop the RCD from working at all. The type is the little sign on the front.',
      show: { t: 'parts', of: 'breaker', lit: ['RCD type'] },
    },
    {
      title: 'Type AC: plain mains only',
      words: 'The old sort, with one wave on its sign. It only sees what leaks from something plain, as an immersion heater. BS 7671 allows it for fixed equipment that is known to have no d.c. in it, and for nothing else. So not for sockets.',
      show: { t: 'waves', type: 'AC' },
    },
    {
      title: 'Type A: pulses as well',
      words: 'The usual one in a house. It sees what leaks from chargers, washing machines, LED drivers and computers. If you do not know what will be plugged in, this is the least that will do.',
      check: `The sockets here are on {rcd: ${RING}}.`,
      show: { t: 'waves', type: 'A' },
    },
    {
      title: 'Type F: motors with a drive',
      words: 'A motor whose speed is changed by electronics leaks a mix of fast currents. You find them in some washing machines, heat pumps and air conditioning, on one phase. Fit it where the maker’s sheet asks for it.',
      show: { t: 'waves', type: 'F' },
    },
    {
      title: 'Type B: smooth d.c. too',
      words: 'It sees all of them. Smooth d.c. comes from car chargers, from some solar and batteries, and from three-phase drives. It costs a good deal more, so it goes where it is asked for.',
      check: `The car charger here is on {rcd: ${CAR}}.`,
      show: { t: 'waves', type: 'B' },
    },
    {
      title: 'Why smooth d.c. matters',
      words: 'Inside an RCD is a ring of iron that feels what is missing. Steady d.c. fills that iron, and then it feels nothing: not a fault, and not a person. From outside it looks just the same.',
      warn: 'With more smooth d.c. than its type can stand, an RCD may never trip.',
      show: {
        t: 'table',
        rows: [
          ['Type', 'Smooth d.c. that it can stand'],
          ['AC', 'None that you can count on'],
          ['A', '6 mA'],
          ['F', '10 mA'],
        ],
        mark: [3, 2],
      },
    },
    {
      title: 'A car charger',
      words: 'Each one has an RCD of its own, 30 mA, and d.c. has to be dealt with. That is a type B. Or it is a type A, with a part inside the charger that switches off at 6 mA of d.c. Its maker’s sheet says which you need.',
      look: { view: 'board', board: 'Garage CU' },
      on: [{ t: 'circuit', name: CAR }],
    },
    {
      title: 'What is in front of it',
      words: 'A type B lets more d.c. by before it trips than a type A can stand. So nothing in front of it, back to the meter, may be a type A, AC or F. Here the cable to the garage has a plain breaker in front, and no RCD to blind.',
      check: 'In front: {device: Garage sub-main}, with no RCD.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: 'Garage sub-main' }],
    },
    {
      title: 'An old board full of type AC',
      words: 'You will meet a lot of them. They were right when they went in. On an inspection it is most often a C3, where there is nothing else wrong.',
      show: { t: 'waves', type: 'AC' },
      ask: {
        q: 'You are adding a socket to a circuit on a type AC. What do you do with the RCD?',
        answers: ['Leave it: it was right when it went in', 'Change it for a type A', 'Take it out, and use a plain breaker'],
        right: 2,
        why: 'What you add has to meet the rules of today, and it leans on that RCD. If nobody makes a type A for that board any more, tell the customer before you start.',
      },
    },
    {
      title: 'Which one goes where',
      words: 'The maker’s sheet comes first. If it asks for more than you have, change what you have.',
      show: {
        t: 'table',
        rows: [
          ['What it feeds', 'Type'],
          ['Sockets, lights, most of a house', 'A'],
          ['One motor with a drive, on one phase', 'F, where its maker asks'],
          ['A car, solar, a battery', 'What its maker says, and often B'],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'Before you finish',
      words: '- The type on the front is the type on the schedule\n- No type AC feeds a socket, or anything with electronics in it\n- No type A, AC or F is in front of a type B\n- You have read the maker’s sheet for a car charger, a heat pump, solar or a battery',
      look: { view: 'board', board: 'Garage CU' },
      on: [{ t: 'circuit', name: CAR }],
    },
  ],
} satisfies Written
