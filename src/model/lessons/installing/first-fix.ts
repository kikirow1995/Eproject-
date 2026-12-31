// First fix: what has to be right before the plaster goes on. Heights in a new home are those of Approved Document M (the app holds a build to the
// same, src/elec/looks/items.ts), chases those of Approved Document A, zones those of BS 7671 522.6.202, and joists those of the usual tables.

import type { Written } from '../../lessons'

const RING = 'Sockets — first floor'

export default {
  title: 'First fix',
  about: 'Mark out, set boxes, run and test cables, so that nothing has to be dug out of the plaster later',
  level: 1,
  build: 'trade',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'First fix is everything that the plaster will cover: boxes, cables, and holes through joists. Once it is covered, putting one thing right means a hammer and a new wall.',
      warn: 'A house half done can have live circuits in it. Prove it before you cut, drill or strip anything.',
      look: { view: '3d', building: 'House', floor: 'First floor' },
      on: [{ t: 'circuit', name: RING }],
    },
    {
      title: 'What you need',
      words: 'Something to find what is in the wall already, a level, and the drawing. Clips the size of the cable, grommets, and labels.\nFor every chase, eye protection, an FFP3 mask, and a vacuum on the chaser. The dust of brick and block does harm that you will not feel for years.',
      show: { t: 'kit', things: ['detector', 'level', 'chisel', 'glasses', 'mask', 'clips', 'grommet', 'label'] },
    },
    {
      title: 'Mark every box, with its height',
      words: 'Go round with the drawing first. In a new home, every socket and switch goes between 450 mm and 1.2 m from the finished floor. Look at which way each door opens, so that no switch is behind it.',
      check: 'The heights are to the floor when it is finished. Is there a screed or a board to come?',
      look: { view: 'wall', building: 'House', floor: 'First floor', room: 'Landing', towards: 'right' },
      on: [{ t: 'item', name: 'Landing switch' }, { t: 'item', name: 'Landing socket' }],
    },
    {
      title: 'Cut it to fit',
      words: 'Cut each chase only as deep as it has to be. Going up a wall, no more than a third of its thickness: in one skin of a cavity wall, a third of that skin. Going along it, no more than a sixth. Never two boxes back to back.',
      warn: 'Run the detector over the wall before the chisel touches it.',
      show: { t: 'table', rows: [['Which way', 'At most'], ['Up and down', 'A third of the wall'], ['Along it', 'A sixth of the wall']], mark: [2, 2] },
      ask: {
        q: 'A chase goes along a wall of 100 mm block. How deep may it be?',
        answers: ['About 16 mm', 'About 33 mm', 'As deep as the box'],
        right: 1,
        why: 'Along a wall it is a sixth: 100 mm divided by 6 is about 16 mm. Up and down it may be a third, about 33 mm.',
      },
    },
    {
      title: 'Set the box',
      words: 'It sits level and true, with its front where the plaster will finish. For a socket, 25 mm deep is the least that most makers allow, and 35 mm gives you room for the wires. Put a grommet in every hole that a cable goes through.',
      check: 'Two boxes side by side line up, seen from across the room.',
      show: { t: 'kit', things: ['level', 'drill', 'driver', 'grommet'] },
    },
    {
      title: 'Keep the cables where they are looked for',
      words: 'Straight up or down from the box, or straight along from it. Or in the top 150 mm of the wall, or within 150 mm of a corner. Never at a slant: a cable that nothing shows is the one that gets the nail.',
      look: { view: 'wall', building: 'House', floor: 'First floor', room: 'Landing', towards: 'right', zones: true },
      on: [{ t: 'item', name: 'Landing switch' }, { t: 'item', name: 'Landing socket' }],
    },
    {
      title: 'Through the joists',
      words: 'Holes in the middle of the depth, and notches only near the ends, where the drawing shows. The lesson Safe zones and joists has the sizes.',
      check: 'A cable in the middle of a joist is out of the way of the nails in the floor above.',
      show: { t: 'parts', of: 'joist', lit: ['Holes', 'Middle of the joist'] },
    },
    {
      title: 'Clip it, and leave a tail',
      words: 'Bring the cable straight into the box, and leave about 200 mm of it hanging out: enough to strip and to work with. Coil it in, out of the plaster.\nIf your firm covers it with capping, that is to keep the plasterer’s trowel off it. It does not make a cable safe from a nail.',
      show: { t: 'kit', things: ['clips', 'tape', 'cutters'] },
    },
    {
      title: 'Put a name on both ends',
      words: 'Write it on tape and on the drawing, as you run each one. In a month there will be thirty cables at the board, and every one of them grey.',
      show: { t: 'table', rows: [['Write', 'So that you know'], ['Upstairs ring, leg 1', 'Which circuit, and which end'], ['To landing light, switch', 'Where it goes'], ['Spare', 'That it is not joined to anything']], mark: [2, 1] },
    },
    {
      title: 'Test it now, not after',
      words: 'Read every cable from end to end, each wire of it. Then insulation, between each of them and the others, at 500 V. Write it down, by its label.',
      check: 'Each wire reads about what its length should. Between them, hundreds of MΩ. Low, or open? A nail or a cut is easy to put right today.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', leads: [{ to: 'Line', tone: 'brown' }, { to: 'Neutral', tone: 'blue' }, { to: 'Earth', tone: 'green' }], reads: 'Over 200 MΩ', good: true },
    },
    {
      title: 'Before you finish',
      words: '- A photograph of every wall and ceiling, before it is closed up\n- Every hole through a fire wall or a floor is sealed again\n- Every box is clean, and every tail is inside it\n- Every label is on the drawing as well\n- The tests are written down, and the plasterer knows it is ready',
      look: { view: '3d', building: 'House', floor: 'First floor' },
      on: [{ t: 'circuit', name: RING }],
    },
  ],
} satisfies Written
