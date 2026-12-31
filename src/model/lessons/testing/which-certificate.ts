// Which paper goes with which work: an installation certificate, a minor works certificate or a condition report. From BS 7671 Part 6 (644 for new work,
// 653 for a report), the notes with its model forms, 132.16 for what has to be right before anything is added, and Approved Document P for homes in England.

import type { Written } from '../../lessons'

export default {
  title: 'EIC, Minor Works or EICR',
  about: 'Which of the three papers goes with the work that you did, what each has to have with it, and who signs it',
  level: 1,
  build: 'house',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'The paper says what was done, that it was tested, and who answers for it. The wrong one is worth little to whoever has to rely on it. There are three, and one question sorts most of it: is there a new circuit?',
      look: { view: 'certificate', form: 'eic', find: 'ELECTRICAL INSTALLATION' },
    },
    {
      title: 'The three of them',
      words: 'It goes by what was done, and not by how long it took.',
      show: {
        t: 'table',
        rows: [
          ['The work', 'The paper'],
          ['A new circuit, or a new consumer unit', 'EIC'],
          ['A change to a circuit that is there', 'Minor Works'],
          ['Nothing new: what state is it in?', 'EICR'],
        ],
      },
    },
    {
      title: 'EIC: there is a new circuit',
      words: 'It is short for Electrical Installation Certificate. A rewire has one, and so does a single new circuit, however short. The car charger on this garage is one thing on one cable. It is still a new circuit, so it needs an EIC.',
      look: { view: 'plan', building: 'Garage', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: 'EV charge point' }],
    },
    {
      title: 'A new consumer unit too',
      words: 'Not one cable in the walls has to change for this. Every circuit goes on to something new, so every circuit is tested, and the whole of it goes on an EIC. A Minor Works is never for a board.',
      look: { view: 'board', board: 'Consumer unit' },
    },
    {
      title: 'Say what it covers',
      words: 'The first thing that anybody reads is what you did and how far it went. Write what you left alone as well. In five years nobody should think that you looked at it.',
      look: { view: 'certificate', form: 'eic', find: 'Description and extent of the installation' },
    },
    {
      title: 'Minor Works: one circuit, changed',
      words: 'One more socket, one more light, a switch that was moved. Say this cooker hood was put in a year later, on a spur from the ring: that is a Minor Works. It is one circuit to a certificate. If you changed two circuits, that is two.',
      look: { view: 'plan', building: 'House', room: 'Kitchen' },
      on: [{ t: 'item', name: 'Cooker hood spur' }],
    },
    {
      title: 'It is less paper, not less testing',
      words: 'First see that the earthing and the bonding of the whole place are good enough. If they are not, nothing may be added until they are. Then come the tests of that one circuit, dead and live, as on any other job.',
      show: {
        t: 'terminals',
        of: 'earth-bar',
        cores: [
          { from: 'The supply', to: 'Supply', tone: 'green' },
          { from: 'The board', to: 'Board', tone: 'green' },
          { from: 'Water pipe', to: 'Water', tone: 'green' },
          { from: 'Gas pipe', to: 'Gas', tone: 'green' },
        ],
        good: true,
      },
    },
    {
      title: 'One old thing for one new one',
      words: 'A cracked socket front changed for the same again is upkeep. BS 7671 does not ask for a certificate for that, but it is still tested before it goes back on. Many firms write a Minor Works all the same. Ask what yours does.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Study' },
      on: [{ t: 'item', name: 'Study socket 1' }],
      ask: {
        q: 'Somebody wants a socket for a freezer, on a breaker of its own. Which is it?',
        answers: ['Minor Works, as it is only one socket', 'An EICR', 'An EIC'],
        right: 3,
        why: 'A breaker of its own makes it a new circuit, however little is on it. The same socket on a spur from the ring would have been a Minor Works.',
      },
    },
    {
      title: 'EICR: what is there already',
      words: 'It is short for Electrical Installation Condition Report. Nothing is put in. You look, you test, and you say whether it is fit to go on being used. It is a report and not a certificate, so it can never stand in for one after new work.',
      look: { view: 'certificate', form: 'eicr', find: 'UNSATISFACTORY' },
    },
    {
      title: 'Who signs it',
      words: 'An EIC is signed for three things: the design, the building of it, and the tests. One person may sign for all three if they answer for all three. Nobody signs for work that is not theirs to answer for. While you are learning, whoever is in charge of the job signs.',
      look: { view: 'certificate', form: 'eic', find: 'For the design, the construction' },
    },
    {
      title: 'In a home, somebody else has to know',
      words: 'In England it is building control. A firm in a scheme reports the work through it afterwards, and the customer gets a second paper. A firm in none has to tell them before it starts. Wales, Scotland and Northern Ireland have rules of their own.',
      show: {
        t: 'table',
        rows: [
          ['In a home in England', 'Building control'],
          ['A new circuit, or a new consumer unit', 'Has to know'],
          ['A change close to a bath or a shower', 'Has to know'],
          ['One more socket in a bedroom', 'Does not'],
        ],
      },
    },
    {
      title: 'Before you finish',
      words: '- A new circuit or a new board has an EIC, always\n- It says what was done, and what was left alone\n- The schedules that it speaks of are with it: without them it is not valid\n- Whoever answers for the work has signed it\n- The customer has it, and the office has a copy',
      look: { view: 'certificate', form: 'eic', find: 'GUIDANCE FOR RECIPIENTS' },
    },
  ],
} satisfies Written
