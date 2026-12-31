// Downlights in a ceiling with a floor above it: what the ceiling is there for (Approved Document B), what a hot fitting needs round it, and how
// each is wired from the last. How big the hole is, and what may lie on the fitting, is for its maker to say, and is never given here.

import type { Written } from '../../lessons'

export default {
  title: 'Downlights',
  about: 'Set out, cut in and wire downlights, and keep the ceiling as safe in a fire as it was before',
  level: 2,
  build: 'home',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'There is a bedroom over this kitchen. In a fire the ceiling keeps the flames back while people get out, and each downlight is a hole in it. So the fitting has to be one that puts that right again.',
      warn: 'Isolate the lights and prove them dead before you open the ceiling.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner' },
      on: [{ t: 'item', name: 'Kitchen downlight 2' }],
    },
    {
      title: 'What you need',
      words: 'Fire-rated fittings, and the sheet that comes with them. A hole saw of the size that it gives, and something round it to catch the dust. A ceiling from before 2000 may have asbestos in it: if you are not sure, stop and ask.',
      show: { t: 'kit', things: ['detector', 'tape', 'drill', 'glasses', 'mask', 'ladder', 'strippers', 'tester'] },
    },
    {
      title: 'What is over the ceiling',
      words: 'The fitting stands between two joists, held up by two clips. Its connection box lies beside it. Insulation is kept off it, with the gap that the sheet gives, unless the sheet says that it may be covered.',
      warn: 'A fitting that cannot lose its heat burns out early, or starts a fire.',
      show: { t: 'parts', of: 'downlight', lit: ['Clips', 'Connection box', 'Gap', 'Insulation'] },
    },
    {
      title: 'Is it the right one?',
      words: 'A fire rating is not for every ceiling. It was tested with one kind of joist, one board, and so many fittings to a square metre. The sheet says which.',
      show: {
        t: 'table',
        rows: [
          ['Where', 'Look on the sheet for'],
          ['A floor above', 'A fire rating, with joists like these'],
          ['A loft above', 'If insulation may cover it'],
          ['Over a bath or a shower', 'IPX4 or better: IP65 is usual'],
        ],
        mark: [2, 2],
      },
      ask: {
        q: 'These are I-joists, and the sheet says solid timber only. The box says 90 minutes. May you fit it?',
        answers: ['Yes: 90 minutes is more than enough', 'Yes, if there are fewer of them', 'No: it was never tested in a floor like this'],
        right: 3,
        why: 'The minutes hold only for the floor that it was tested in. I-joists burn through sooner than solid ones. Find a fitting whose sheet has I-joists on it.',
      },
    },
    {
      title: 'Set them out',
      words: 'Leave half as much from the wall to the first as there is from each one to the next. Mark them all, then find the joists, and move the whole row if one of them lands on wood. In a kitchen a row goes over the front edge of the worktop. Behind you, it puts your shadow on your work.',
      show: { t: 'parts', of: 'setting-out', lit: ['Half', 'Whole', 'Worktop'] },
    },
    {
      title: 'A small hole first',
      words: 'Drill a small one in the middle of each mark. Put a bent wire up it and turn it right round: if it touches nothing, no joist, pipe or cable is where the big hole will be. Only then use the hole saw.',
      check: 'Hit a joist? A small hole is filled in a minute. A big one is a patch.',
      show: { t: 'kit', things: ['drill', 'glasses', 'mask', 'ladder'] },
    },
    {
      title: 'From one to the next',
      words: 'The cable from the switch goes to the first, and on from there to each one after it: all the switched lines together, all the neutrals, all the earths. The earth goes to every one, even where the fitting does not use it.',
      show: {
        t: 'terminals',
        of: 'junction',
        cores: [
          { from: 'From the switch', to: 'SL', tone: 'brown' },
          { from: 'From the switch', to: 'N', tone: 'blue' },
          { from: 'From the switch', to: 'E', tone: 'green' },
          { from: 'The fitting', to: 'SL', tone: 'brown' },
          { from: 'The fitting', to: 'N', tone: 'blue' },
          { from: 'On to the next', to: 'SL', tone: 'brown' },
          { from: 'On to the next', to: 'N', tone: 'blue' },
          { from: 'On to the next', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Test before they go in',
      words: 'Read R1+R2 at the last one, with the switch on. Then insulation, before the fittings are joined on, or with line and neutral together: 500 V from one to the other can spoil their electronics.',
      check: 'The last one here read {read r1r2 at: Kitchen downlight 3}. Insulation is over 1 MΩ.',
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'SL, at the last one', tone: 'red' }, { to: 'E, at the last one', tone: 'green' }], reads: '{read r1r2 at: Kitchen downlight 3}', good: true },
    },
    {
      title: 'Close the box, then push it up',
      words: 'The sheath goes right into the box, with the clamp on it. Shut the lid, and feed it up. Fold the clips up beside the fitting, push it in, and they spring down on top of the board.',
      check: 'It is flat to the ceiling all round, with no gap.',
      warn: 'The clips are strong. Keep your fingers out from under them.',
      show: { t: 'parts', of: 'downlight', lit: ['Clips', 'Fitting', 'Ceiling'] },
    },
    {
      title: 'Before you finish',
      words: '- Every fitting is the one that you checked, and right for this ceiling\n- Any hole that you did not use is filled for its whole depth\n- Nothing lies on them that the sheet does not allow\n- Zs and the RCD are tested, live, and written down\n- The customer has the sheet, for when one has to be changed',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner' },
      on: [{ t: 'item', name: 'Kitchen downlight 1' }],
    },
  ],
} satisfies Written
