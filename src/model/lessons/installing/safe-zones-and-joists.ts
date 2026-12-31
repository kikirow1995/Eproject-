// Where a cable may be hidden: the zones and the 50 mm of BS 7671 522.6.201 to 522.6.204, and the usual limits for holes and notches in a solid
// timber joist, which are those of the span tables (a quarter and an eighth of its depth). Joists of any other kind go by their maker.

import type { Written } from '../../lessons'

export default {
  title: 'Safe zones and joists',
  about: 'Put a cable where the next person will look for it, in a wall, under a floor and through a joist',
  level: 1,
  build: 'home',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'Years from now somebody hangs a shelf here. They see the sockets, guess that the cables go straight up or down from them, and drill to one side. Put yours where they will guess, and the drill misses.',
      warn: 'A nail through a cable in the wrong place can kill whoever hangs that shelf.',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bedroom 1', towards: 'top' },
      on: [{ t: 'item', name: 'Bed 1 socket 2' }, { t: 'circuit', name: 'Sockets — first floor' }],
    },
    {
      title: 'What you need',
      words: 'A level, to draw the line that the cable will follow. A tape, for the joists. A drill with a bit that is only as big as the cables need, and steel plates for any notch.',
      show: { t: 'kit', things: ['level', 'tape', 'detector', 'drill', 'clips', 'glasses'] },
    },
    {
      title: 'The places in a wall',
      words: 'Straight up, down or along from a socket, switch or light, as wide as it is. Then the top 150 mm of the wall, and 150 mm from the corner of two walls. Those are the zones.',
      check: 'In a wall of 100 mm or less, the zones of the other side count too, if you can tell where they are.',
      look: { view: 'wall', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner', towards: 'top', zones: true },
      on: [{ t: 'item', name: 'Kitchen worktop 2' }],
    },
    {
      title: 'The zone is only half of it',
      words: 'Nearly every cable in a wall is less than 50 mm down. There it needs both: a zone, and a 30 mA RCD on its circuit. In a wall with a metal frame it needs the RCD at any depth.',
      check: 'Here every circuit has one but the garage sub-main. Its cable has steel round it that is earthed.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: 'Garage sub-main' }],
    },
    {
      title: 'If it cannot be in a zone',
      words: 'Then it needs something that a nail cannot get through, or metal round it that is earthed. A strip of plastic capping is neither.',
      show: {
        t: 'table',
        rows: [
          ['Where it is', 'What it needs'],
          ['In a zone, under 50 mm down', 'A 30 mA RCD'],
          ['Out of a zone, under 50 mm', 'Armour, or steel over it'],
          ['More than 50 mm down', 'Nothing more, in plain brick'],
        ],
        mark: [3, 2],
      },
    },
    {
      title: 'Through a joist',
      words: 'Drill on the middle line, straight through. The cable has to have at least 50 mm of wood above it and below it, so that no nail from the floor or the ceiling can reach it.',
      check: 'In a joist 200 mm deep, the middle is 100 mm from both edges.',
      show: { t: 'parts', of: 'joist', lit: ['Holes', 'Middle of the joist', 'Depth'] },
    },
    {
      title: 'How big, and how far along',
      words: 'A hole is no more than a quarter of the depth of the joist, and a notch no more than an eighth. Measure along from the wall: the span is the whole length between the two walls that it rests on.',
      show: {
        t: 'table',
        rows: [
          ['A joist 200 mm deep', 'Hole', 'Notch'],
          ['At most', '50 mm across', '25 mm deep'],
          ['From either wall', '0.25 to 0.4 of the span', '0.07 to 0.25 of the span'],
          ['Apart', '3 times the hole', '100 mm from any hole'],
        ],
      },
      ask: {
        q: 'This joist spans 3 m. How far from the wall may you drill?',
        answers: ['Anywhere past 500 mm', 'At the middle, 1.5 m', 'From 0.75 m to 1.2 m', 'Up to 0.75 m'],
        right: 3,
        why: 'A quarter of 3 m is 0.75 m, and four tenths is 1.2 m. The middle of the span is where the joist bends most, so nothing is cut there.',
      },
    },
    {
      title: 'A notch is under the boards',
      words: 'It puts the cable just where a floorboard is nailed. Cover every one with a steel plate, and drill instead wherever you can.',
      warn: 'Joists that are not one solid piece of wood, with a web of board or of metal, are never cut without the maker’s own sheet in your hand.',
      show: { t: 'parts', of: 'joist', lit: ['Notches'] },
    },
    {
      title: 'Now look at one of yours',
      words: 'This ring goes under the floor and up the wall to each socket. Follow it from one to the next, and say what keeps each piece of it safe: a zone in the wall, or the depth of a joist.',
      check: 'Can you not say it? Then nobody will guess it either.',
      look: { view: 'wall', building: 'House', floor: 'First floor', room: 'Bedroom 2', towards: 'bottom', zones: true },
      on: [{ t: 'item', name: 'Bed 2 socket 2' }, { t: 'circuit', name: 'Sockets — first floor' }],
    },
    {
      title: 'Before you finish',
      words: '- Every cable goes straight up, down or along from something that can be seen\n- Under 50 mm down, the circuit has a 30 mA RCD\n- Every hole is on the middle line, and every notch has a steel plate\n- You have a photograph of each wall, with a tape measure in it',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bedroom 1', towards: 'top' },
      on: [{ t: 'item', name: 'Bed 1 socket 2' }, { t: 'circuit', name: 'Sockets — first floor' }],
    },
  ],
} satisfies Written
