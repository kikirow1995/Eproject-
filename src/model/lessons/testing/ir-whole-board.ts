// The insulation of everything on a board, tested at once from the way out of its main switch. That a board is good if all of it together reads 1 MΩ
// or more is regulation 643.3.2 of BS 7671. That it reads less than the lowest of its circuits is how things side by side add up. Line and neutral
// joined, and tested to earth, is as NICEIC and IET Guidance Note 3 have it, for a house with things in it that cannot be unplugged.

import type { Written } from '../../lessons'

const BOARD = 'Consumer unit'

export default {
  title: 'Insulation of a whole board',
  about: 'Test everything on a board at once, and find the one circuit that is pulling it down',
  level: 2,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'One test of the whole house tells you in a minute if there is anything to look for. It is how many reports on an old house begin. On a new one, test each circuit by itself.',
      warn: 'Isolate the board and prove it dead. While you press, there is 500 V in every room: nobody works on any of it.',
      look: { view: '3d', building: 'House', floor: 'Ground floor' },
    },
    {
      title: 'Go round first',
      words: 'Unplug what you can, lamps out, light switches on. What cannot come off stays, as this test joins the line and neutral. Tell everybody in the house to leave things alone until you say so.',
      show: { t: 'kit', things: ['tester', 'leads', 'link', 'volts', 'proving-unit', 'lock', 'tag', 'form'] },
    },
    {
      title: 'Set the board',
      words: 'The main switch is off and locked. Every breaker is on, so that the test goes through them and out to every circuit.\nThe surge device is unplugged. If these are RCBOs, look up what their maker says about this test before you do it.',
      look: { view: 'board', board: BOARD, off: ['main'], locked: true },
      on: [{ t: 'board', name: BOARD }],
    },
    {
      title: 'Join the line and the neutral',
      words: 'Put a link across the way out of the main switch. Now there is nothing between line and neutral, whatever is still plugged in. All that the tester can find is a way to earth.',
      show: {
        t: 'terminals',
        of: 'isolator',
        cores: [
          { from: 'From the meter', to: 'L supply', tone: 'brown' },
          { from: 'From the meter', to: 'N supply', tone: 'blue' },
          { from: 'To the busbar', to: 'L load', tone: 'brown' },
          { from: 'To the neutral bar', to: 'N load', tone: 'blue' },
        ],
        links: [['L load', 'N load']],
      },
    },
    {
      title: 'Test the pair of them to earth',
      words: 'One lead on the link, the other on the earth bar. Set it to 500 V, press, and hold it until the figure settles. All that cable takes a little longer to fill than one circuit does. Leave the leads on while it empties.',
      check: 'At least 1 MΩ, and on a good house a lot more.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '48 MΩ', good: true, leads: [{ to: 'The link', tone: 'red' }, { to: 'The earth bar', tone: 'black' }] },
    },
    {
      title: 'It reads less than any one of them',
      words: 'Every circuit lets a little through, and here it all adds up. So the whole is always lower than the lowest circuit on it. If the whole is good, each of them is better.',
      show: { t: 'table', rows: [['Circuits, each 200 MΩ', 'All together'], ['1', '200 MΩ'], ['2', '100 MΩ'], ['10', '20 MΩ']] },
    },
    {
      title: 'When it is low',
      words: 'Switch the breakers off one at a time, and test after each. When the reading jumps up, you have the circuit.\nNothing jumps? A breaker with one pole takes only the line away. Take the neutrals out of the bar one at a time as well.',
      show: { t: 'table', rows: [['Breakers off so far', 'It reads'], ['Sockets', '0.4 MΩ'], ['Sockets and lights', '0.4 MΩ'], ['Those, and the cooker', '90 MΩ']], mark: [4, 2] },
    },
    {
      title: 'Which wire is it?',
      words: 'An older board, with one-pole breakers. All of it together reads 0.3 MΩ. With the breaker for the garden lights off it still reads 0.3. With their neutral out as well, it reads 90.',
      show: { t: 'table', rows: [['For the garden lights', 'It reads'], ['All in', '0.3 MΩ'], ['Breaker off', '0.3 MΩ'], ['Neutral out as well', '90 MΩ']], mark: [4, 2] },
      ask: {
        q: 'Where is the fault?',
        answers: ['From their line to earth', 'From their neutral to earth', 'In the breaker'],
        right: 2,
        why: 'Taking the line away changed nothing. Taking the neutral away put it right. A neutral touching earth is a common one: a nicked cable, or water in a light.',
      },
    },
    {
      title: 'What goes on the schedule',
      words: 'Each circuit has two boxes of its own. For a new installation, test every circuit and fill them in. For a report, agree first how it is done, and say on it if they were tested all together.\nYour firm has its own way of writing that.',
      look: { view: 'certificate', form: 'eic', find: 'Cooker', read: ['{read ir: Cooker}'] },
    },
    {
      title: 'Before you finish',
      words: '- The link is off the main switch: left in, it is a dead short\n- The surge device is back, and shows that it is working\n- Every neutral that you took out is back in its own place\n- All that was unplugged is back, and people know that the power is coming on',
      look: { view: 'board', board: BOARD, off: ['main'], locked: true },
      on: [{ t: 'board', name: BOARD }],
    },
  ],
} satisfies Written
