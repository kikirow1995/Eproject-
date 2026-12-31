// R1+R2 of a radial: line and earth joined at the board, and read at each socket in turn. It is the first of the two methods of IET Guidance Note 3
// for the continuity of a protective conductor. The figures are what the app works out for the radial on this build, which has not been tested yet.

import type { Written } from '../../lessons'

const RADIAL = 'Garage sockets'

export default {
  title: 'R1+R2 of a radial',
  about: 'Prove the earth at every socket of a radial, and get the figure that goes on the schedule',
  level: 1,
  build: 'trade',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'A radial goes from the board to one socket, on to the next, and stops at the last. Join its line to its earth at the board, then read between them at each socket. One reading proves both.',
      warn: 'The cover of the board comes off for this. Isolate the whole board, and prove it dead.',
      look: { view: 'plan', building: 'Garage', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: RADIAL }],
    },
    {
      title: 'What you need',
      words: 'A tester that reads low ohms, and a short lead with a clip on each end to join two wires. An adaptor that plugs in, so that you test through the holes of the socket and leave its front on. Unplug everything on the circuit.',
      show: { t: 'kit', things: ['tester', 'leads', 'link', 'ring-lead', 'driver', 'volts', 'proving-unit', 'form'] },
    },
    {
      title: 'Take your leads out of it',
      words: 'The link will be part of what you read, so take that out as well. Put one tip on each of its clips, and press null.',
      check: 'It says 0.00 Ω. Now you read only the cable.',
      show: { t: 'meter', dial: 'low-ohms', reads: '0.00 Ω', good: true, leads: [{ to: 'One end of the link', tone: 'red' }, { to: 'Its other end', tone: 'black' }] },
    },
    {
      title: 'Join line to earth at the board',
      words: 'The main switch is off and locked, and you have proved the board dead. Clip one end of the link to the way out of the breaker, where the brown goes in. Clip the other to the earth bar.',
      show: {
        t: 'terminals',
        of: 'board',
        cores: [
          { from: RADIAL, to: 'Way 1', tone: 'brown' },
          { from: RADIAL, to: 'N bar', tone: 'blue' },
          { from: RADIAL, to: 'E bar', tone: 'green' },
        ],
        links: [['Way 1', 'E bar']],
      },
    },
    {
      title: 'Read at each socket',
      words: 'Start at the one nearest the board. One lead in line, the other in earth. What you read has gone out along one, through the link, and back along the other.',
      check: `At the far end of this one, about {r1r2: ${RADIAL}}.`,
      show: { t: 'path', of: 'r1r2', circuit: RADIAL },
    },
    {
      title: 'It climbs as you go',
      words: 'Garage socket 1 is by the board, and reads least. The next reads more, and the one over the workbench reads the most, because there is more cable in it each time.',
      check: 'Each a little higher than the one before.',
      look: { view: 'diagram', circuit: RADIAL },
      on: [{ t: 'item', name: 'Workbench socket' }],
    },
    {
      title: 'The highest is the one you want',
      words: `Write the highest on the schedule, as R1+R2. This cable is {size: ${RADIAL}}: R1 is its line and R2 is its thinner earth, both all the way to the end. Add the loop at the board to it, and you have the Zs of the circuit.`,
      show: { t: 'meter', dial: 'low-ohms', reads: `{r1r2: ${RADIAL}}`, good: true, leads: [{ to: 'Line, last socket', tone: 'red' }, { to: 'Earth, last socket', tone: 'black' }] },
    },
    {
      title: 'When it is not right',
      words: 'The tester has told you where to look. Start with the screws at each end of the piece of cable that it points to.',
      show: { t: 'table', rows: [['It reads', 'Look at'], ['Open at every one', 'The link, and the wires at the board'], ['Open from one of them on', 'That one, and the one before it'], ['A sudden jump', 'A loose screw behind one of them']] },
    },
    {
      title: 'Only one is open',
      words: 'The first socket and the last both read as they should. The one between them is open.',
      show: { t: 'table', rows: [['Where', 'It reads'], ['Garage socket 1', 'As it should'], ['Garage socket 2', 'Open'], ['Workbench socket', 'As it should']], mark: [3, 2] },
      ask: {
        q: 'What is wrong?',
        answers: ['The cable before it is broken', 'The link has come off', 'Its line and neutral are the wrong way round'],
        right: 3,
        why: 'The line goes on through it to the last one, so the cable is whole. At this one your lead is on the neutral, and that is joined to nothing.',
      },
    },
    {
      title: 'What it does not find',
      words: 'Here the brown and the earth have changed places. They are joined at the board, so it reads just the same as a good one. This test cannot find it, so look behind every front before the power goes on.',
      warn: 'Wired like this, the metal of anything that is plugged in is live.',
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'From the board', to: 'E', tone: 'brown' },
          { from: 'From the board', to: 'N', tone: 'blue' },
          { from: 'From the board', to: 'L', tone: 'green' },
        ],
        probes: ['L', 'E'],
        reads: `{r1r2: ${RADIAL}}`,
      },
    },
    {
      title: 'Before you finish',
      words: '- The link is out of the board: left in, it is a dead short when the power goes on\n- The brown is tight in its breaker and the earth in its bar, and both have had a pull\n- The highest reading is on the schedule\n- Insulation comes next, before any of it is switched on',
      look: { view: 'board', board: 'Garage CU', off: ['main'], locked: true },
      on: [{ t: 'board', name: 'Garage CU' }],
    },
  ],
} satisfies Written
