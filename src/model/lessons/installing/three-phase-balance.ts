// Three lines instead of one, and how the work is shared out between them. The 400 and 230 volts, and a neutral as large as the lines unless it has
// been worked out, are checked against BS 7671 (Appendix 2 and 524.2). What the neutral brings back is worked out by the app from the three lines, and
// is for plain loads. The amps in the drawings are made up to be easy to add; those in the table are the build's own.

import type { Written } from '../../lessons'

export default {
  title: 'Balancing three phases',
  about: 'What the three lines are, how to add up each one, and which of them a new circuit goes on',
  level: 2,
  build: 'work',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'A larger building is fed by three lines, not one. People call them phases. Each has a fuse of its own, so the work is shared out between them. That is balancing. Without it, one fuse blows while the other two do next to nothing.\nIt is done on paper first. The moving about is done dead.',
      look: { view: '3d', building: 'Harbour House', floor: 'Ground floor', from: 'top' },
      on: [{ t: 'board', name: 'Main panel' }],
    },
    {
      title: 'Two voltages in one box',
      words: 'Both of these are in every three-phase board, and in the terminal box of every three-phase motor.',
      warn: 'Across two lines you get 400 volts, not 230. Prove every pair dead: that is ten checks, not three.',
      show: {
        t: 'table',
        rows: [
          ['From', 'To', 'Volts'],
          ['Any line', 'Neutral, or earth', '230'],
          ['Any line', 'Another line', '400'],
          ['Neutral', 'Earth', 'About 0'],
        ],
      },
    },
    {
      title: 'The colours, new and old',
      words: 'The neutral is blue now, and it was black. So a black wire may be a line or a neutral, and so may a blue one. In an older building, go by your tester and never by the colour.',
      show: {
        t: 'table',
        rows: [
          ['When', 'L1', 'L2', 'L3'],
          ['Now', 'Brown', 'Black', 'Grey'],
          ['Before 2006', 'Red', 'Yellow', 'Blue'],
        ],
      },
    },
    {
      title: 'How the board is laid out',
      words: 'Each way has three places, one for each line. So 2L1, 2L2 and 2L3 are three circuits side by side on three lines. A machine that uses all three has one breaker across the lot.',
      look: { view: 'board', board: 'DB-G' },
      ask: {
        q: 'One breaker is on 2L1 and the next is on 2L2. How many volts are there between them?',
        answers: ['400', '230', 'None, as they are side by side'],
        right: 1,
        why: 'They are on two lines. In a three-phase board that is true of nearly every breaker and the one beside it.',
      },
    },
    {
      title: 'Not shared out',
      words: 'Two lines have next to nothing on them, and one has nearly all of it. The fuse on L2 is close to its limit, and there is no room for more, though most of the supply is not used.',
      show: { t: 'phases', amps: [10, 55, 10], fuse: 63 },
    },
    {
      title: 'Shared out',
      words: 'It is the same work, and now there is room on every line. What is left over comes back on the neutral. When all three are the same, there is nothing left over.',
      show: { t: 'phases', amps: [25, 25, 25], fuse: 63 },
    },
    {
      title: 'Look after the neutral',
      words: 'If it comes loose, the lines pull against each other. One circuit may get 300 volts and another 100, and things burn out all over the building.\nLED lights and computers put more on it than the sum says. So it is never made thinner than the lines without somebody working it out.',
      show: { t: 'phases', amps: [12, 40, 28] },
    },
    {
      title: 'Add up each line',
      words: 'This is the ground floor board. Use what the circuits are likely to take, and not the size of their breakers.',
      show: {
        t: 'table',
        rows: [
          ['On DB-G', 'L1', 'L2', 'L3'],
          ['Lights', '{load: Lights, meeting and back rooms}', '{load: Lights, reception and lobby}', '{load: Lights, café}'],
          ['Sockets', '{load: Sockets, reception and lobby}', '{load: Sockets, café and stores}', '{load: Sockets, meeting rooms}'],
          ['The rest', 'Nothing', 'A hand dryer', 'Coffee machine, {load: Coffee machine}'],
        ],
      },
      ask: {
        q: 'The café wants a dishwasher. Which line does it go on?',
        answers: ['L3, as the coffee machine is there', 'Whichever way is next', 'L1'],
        right: 3,
        why: 'L1 has the least on it. A free way on the wrong line is still the wrong line.',
      },
    },
    {
      title: 'Share it out before you start',
      words: '- Put the big things on first, one to each line, as with the car chargers here\n- Things that run at the same time go on different lines\n- Then the sockets, then the lights\n- Write the line on the drawing, so that whoever makes off the board does not have to guess',
      show: {
        t: 'table',
        rows: [
          ['On the main panel', 'It takes', 'Line'],
          ['EV charger 2', '{load: EV charger 2}', 'L1'],
          ['EV charger 3', '{load: EV charger 3}', 'L2'],
          ['EV charger 4', '{load: EV charger 4}', 'L3'],
        ],
      },
    },
    {
      title: 'Measure it when they are busy',
      words: 'A clamp goes round one line at a time, and then round the neutral. An empty building tells you nothing. Go when everybody is in.',
      warn: 'The cover is off and it is live. This is for somebody trained to do it, with the right gloves and a barrier up.',
      show: { t: 'meter', dial: 'clamp', leads: [{ to: 'L2', tone: 'black' }], reads: '41 A' },
    },
    {
      title: 'Move a circuit',
      words: '- Isolate the board, and prove every pair dead\n- The line goes to its new place, and its neutral goes with it, to the terminal with the same number\n- Change the chart at the board, and the schedule\n- Test it again, polarity too',
      show: { t: 'kit', things: ['lock', 'volts', 'torque', 'tester', 'label', 'form'] },
    },
    {
      title: 'Before you finish',
      words: '- The three lines are as near to each other as you can get them\n- Every neutral is tight, and in the place that matches its line\n- The chart on the door says which line each circuit is on\n- You have added it up again, and written it down',
      look: { view: 'board', board: 'DB-G' },
    },
  ],
} satisfies Written
