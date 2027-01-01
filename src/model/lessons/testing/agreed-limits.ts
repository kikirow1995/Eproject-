// What goes under “Extent and limitations” on a condition report: how far the inspection goes, what is left out by agreement, and what only came up on the day. That a limit is
// agreed beforehand with whoever ordered the report, and written down with its reason and who agreed, is BS 7671 653.2 and the model report in Appendix 6.
// How an inspection is agreed with a customer is the usual way of the trade: a firm has its own form for it.

import type { Written } from '../../lessons'

const SERVER = 'Server cabinet'

export default {
  title: 'The limits of an EICR',
  about: 'Agree what will be left out before you start, write it so that it is clear, and know what may never be a limit',
  level: 3,
  build: 'work',
  cover: 7,
  slides: [
    {
      title: 'What this is for',
      words: 'Nobody can open every wall and turn off a whole building. So “Extent and limitations” says how far you went. It keeps the customer from thinking that you saw all of it, and it keeps you from answering for what you never saw.',
      look: { view: 'certificate', form: 'eicr', find: 'Extent of the electrical installation' },
    },
    {
      title: 'Ask before the day',
      words: 'Whoever orders the report has to agree to every limit, and before the work starts. So ask while you are giving the price.',
      show: {
        t: 'table',
        rows: [
          ['Ask', 'Why'],
          ['Can I see the last report?', 'It says what to look for'],
          ['What may not be off, and when?', 'You need it off to test it'],
          ['What may I open or move?', 'You see only what is open'],
        ],
      },
    },
    {
      title: 'First the extent',
      words: 'The extent is what you were asked to look at: all three floors, the café, the car park. If you were asked for one floor only, that is the extent, and not a limit. Say it so that nobody can read it two ways.',
      look: { view: '3d', whole: true },
    },
    {
      title: 'What may not be off',
      words: 'Get it down to the least. “No power off” leaves you with half a report. “The servers stay on” leaves out one circuit out of a whole building. And ask for another time first: before they open, or a Saturday.',
      look: { view: 'plan', building: 'Harbour House', floor: 'First floor', room: 'Comms room' },
      on: [{ t: 'item', name: SERVER }],
    },
    {
      title: 'How much you will open',
      words: 'In a big building not every socket comes off the wall. How many do is agreed first. The boards are not a sample: as a rule all of them are opened. If what you find is bad, stop and agree on more.',
      show: {
        t: 'table',
        rows: [
          ['How it is agreed', 'For example'],
          ['Boards', 'All of them, covers off'],
          ['Sockets and switches', 'One in five, and the ends of each circuit'],
          ['If one is bad', 'More on that circuit'],
        ],
      },
    },
    {
      title: 'What you cannot see',
      words: 'Cables in a wall, under a floor or over a fixed ceiling. The form says already that those were not seen, unless you agreed otherwise. If you were to look over the ceiling only where a tile was out, say that as well.',
      look: { view: 'certificate', form: 'eicr', find: 'Agreed limitations including the reasons' },
    },
    {
      title: 'What, why and who',
      words: 'Each limit has three things in it: what was left out, the reason, and the name of whoever agreed. With any of those missing, it says nothing in five years.',
      show: {
        t: 'table',
        rows: [
          ['Too little', 'Enough'],
          ['Some circuits not tested', 'Server cabinet: no dead tests, and its RCD not timed'],
          ['Not possible', 'It may not be turned off in working hours'],
          ['Client agreed', 'Agreed with Erin Cole on 20 November'],
        ],
      },
    },
    {
      title: 'What only came up on the day',
      words: 'The door of the riser is locked, and nobody has the key. Nobody agreed to that: it stopped you. It goes in the next box, as an operational limit, with its reason. Tell them the same day. Often the key turns up.',
      look: { view: 'certificate', form: 'eicr', find: 'Operational limitations including the reasons' },
    },
    {
      title: 'What is never a limit',
      words: 'Being short of time, a tester left in the van, a price that was too low. And a danger that you have seen is never one: it is coded, agreed or not.',
      show: { t: 'kit', things: ['tester', 'form', 'driver', 'pen'] },
      ask: {
        q: 'A landlord wants an EICR by Friday, with no covers off and no tests, and will agree to all of that. What do you do?',
        answers: ['Write it all under agreed limits', 'Say no to an EICR like that', 'Do it, and code nothing'],
        right: 2,
        why: 'With no covers off and no tests, there is nothing left for the report to stand on, whoever agreed. You may offer to look it over and call it that: a visual report. It is not an EICR.',
      },
    },
    {
      title: 'Hold it against the rest',
      words: 'Every LIM in the schedules has its line under “Extent and limitations”, and every line there has its LIM. If it says that the servers were left on, there can be no insulation reading for them on the schedule.',
      look: { view: 'certificate', form: 'eicr', find: SERVER },
    },
    {
      title: 'Before you finish',
      words: '- The extent says what you were asked to look at\n- Each limit was agreed before you began, and says what, why and who\n- What stopped you on the day is in its own box\n- “Extent and limitations” and every LIM say the same\n- Nothing that you saw to be dangerous is left out',
      look: { view: 'certificate', form: 'eicr', find: 'Agreed with' },
    },
  ],
} satisfies Written
