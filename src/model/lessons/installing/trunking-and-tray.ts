// What cables are carried in through a larger building. Checked against BS 7671: single wires only in something that shuts (521.10.1), line,
// neutral and earth together through steel (521.5.1), supports that do not come down in a fire (521.10.202), and fire stopping (Section 527). The
// 45% is the space factor in the IET On-Site Guide. The order to work in is how it is usually done, and is not out of a book.

import type { Written } from '../../lessons'

export default {
  title: 'Trunking and tray',
  about: 'Choose the right one, hang it, join it, and leave room in it, so that cables go in without being cut',
  level: 1,
  build: 'work',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'In a large building, the cables run above the ceilings and down the walls in steel or plastic made to hold them. It carries their weight, keeps them from harm, and leaves room for more. People call it containment.\nIt goes up before any cable, so it is not live. What is up there already may be.',
      show: { t: 'parts', of: 'trunking' },
    },
    {
      title: 'Which one it is',
      words: 'A single wire has one layer on it and nothing else, so it is always shut in. A cable with a sheath of its own can lie on open tray.',
      show: {
        t: 'table',
        rows: [
          ['What it is', 'What goes in it'],
          ['Trunking, with a lid', 'Single wires, and sheathed cables too'],
          ['Tray and basket', 'Only cables with a sheath of their own'],
          ['Conduit', 'A few single wires, to one place'],
        ],
      },
    },
    {
      title: 'What you need',
      words: 'And a file, for every edge that you cut. Wear the gloves and the eye protection while you do it.',
      show: { t: 'kit', things: ['level', 'tape', 'hacksaw', 'drill', 'spanner', 'gloves', 'glasses', 'ladder'] },
    },
    {
      title: 'Find the way through first',
      words: '- Walk it from the plant room, marked here. Pipes and ducts have got there first\n- Keep it level, square to the walls, and off hot pipes\n- Leave room above it for your hands, and for a lid to come off\n- Mark each wall and floor that stops a fire',
      look: { view: 'plan', building: 'Harbour House', floor: 'Ground floor' },
      on: [{ t: 'room', name: 'Plant room', floor: 'Ground floor' }],
    },
    {
      title: 'Cut it, and file it',
      words: 'A cut edge of steel opens a cable as easily as a hand. File every edge, inside and out, before the piece goes up. Any hole that a cable goes through has a grommet or a bush in it.',
      warn: 'Never drill or cut it with cables already inside.',
      show: { t: 'parts', of: 'trunking', lit: ['Bush'] },
    },
    {
      title: 'Hang it',
      words: '- Fix it as often as the maker says, and close to each joint and bend\n- It has to take the weight of all the cables that it will ever hold\n- Never hang it from a pipe or a ceiling grid\n- Steel holds the cables up in a fire. Plastic ties let them fall on the people below',
      show: { t: 'parts', of: 'trunking', lit: ['Support'] },
    },
    {
      title: 'Join it',
      words: 'Steel with single wires in it has to be earthed, all the way along. Paint and plating get in the way, so a copper link goes across each joint, unless the maker says that the joint does it by itself.',
      check: 'Low ohms from end to end: a small part of one ohm, and steady when you lean on a joint.',
      show: { t: 'parts', of: 'trunking', lit: ['Earth link'] },
    },
    {
      title: 'Go round a corner',
      words: 'Pull a cable round a sharp corner, and the steel cuts into it. Use a made bend, or one with its corner taken off, as here. A thick cable needs a wide bend. Look up how tight it may go.',
      show: { t: 'parts', of: 'trunking', lit: ['Bend', 'Wires'] },
    },
    {
      title: 'Leave room in it',
      words: 'Fill no more than 45% of it. Measure each wire with its insulation on. The room left over lets the heat out, and lets the next person pull one more in.',
      show: { t: 'parts', of: 'trunking-full', lit: ['Room left'] },
      ask: {
        q: 'There is space left, and four more circuits to go in. What else has to be looked at?',
        answers: ['Nothing, if they fit under the lid', 'Whether the cables will still be cool enough', 'Whether the colours are all different'],
        right: 2,
        why: 'Circuits side by side warm each other, so each of them may carry less. That is worked out before they go in.',
      },
    },
    {
      title: 'One circuit, one hole',
      words: 'Where wires go through steel, line, neutral and earth of a circuit go through the same hole. Round one wire by itself, the steel gets hot.',
      show: { t: 'parts', of: 'same-hole' },
    },
    {
      title: 'Through a fire wall',
      words: 'The gap round it is sealed, and so is the inside of the trunking, with something made for that wall. A rag, or foam out of any tin, is not a seal.\nPhotograph it, and put it on the drawing. Somebody will ask.',
      show: { t: 'kit', things: ['camera', 'pen', 'label'] },
    },
    {
      title: 'Before you finish',
      words: '- Every edge is filed, and the filings are out of it\n- A link is across every joint, and tight\n- Nothing sags, and nothing hangs off anybody’s pipe\n- Every lid is on, and every hole in a fire wall is sealed',
      look: { view: '3d', building: 'Harbour House', floor: 'Ground floor', from: 'top' },
    },
  ],
} satisfies Written
