// The loop outside the building, Ze: how it is read with the supplier's earth off its bar, and how that earth is put back and proved. The method is
// that of IET Guidance Note 3 and of BS 7671 643.7.3. The most for each kind of earth is what the network operators of Great Britain say they give,
// and is what the app holds a build to (src/elec). The clamp round the earth before it is parted is good practice, and is in no rule by number.

import type { Written } from '../../lessons'

const BOARD = 'Consumer unit'

export default {
  title: 'Measure Ze',
  about: 'Read the loop outside the building, with the supplier’s earth taken off, and put that earth back so that you know it is on',
  level: 2,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'Ze is the part of the fault loop that is outside: out along the line, through the supplier’s transformer, and back by their earth. If it is high, no breaker in the house can be counted on to trip.',
      warn: 'The house has no earth while you do this. That is why all of it goes off first.',
      show: { t: 'path', of: 'loop', circuit: 'Cooker' },
    },
    {
      title: 'What you need',
      words: 'A tester that reads earth loop, with a clip for the earth. What it takes to prove dead and lock off. A driver that sets the torque, for when that earth goes back.\nThis is live work. Wear the gloves that your firm asks for, and until you are signed off for it, have somebody beside you who is.',
      show: { t: 'kit', things: ['tester', 'leads', 'clamp', 'volts', 'proving-unit', 'lock', 'tag', 'torque'] },
    },
    {
      title: 'All of it off',
      words: 'Tell whoever is there. Then the main switch off, a lock and your tag on it, and the board proved dead past the switch. Solar, a battery or a generator is locked off as well.',
      warn: 'The two terminals where the supply comes in are still live. For this test they have to be.',
      look: { view: 'board', board: BOARD, off: ['main'], locked: true },
      on: [{ t: 'board', name: BOARD }],
    },
    {
      title: 'Is there current in the earth?',
      words: 'Put the clamp round the thick earth that goes to the supplier. With the house off there should be next to nothing in it.',
      warn: 'If there is current in the earth, do not take it off. It may come from next door, by the pipes, and the loose end could be live. Find out why first.',
      show: { t: 'meter', dial: 'clamp', reads: '0.01 A', good: true, leads: [{ to: 'The supplier’s earth', tone: 'green' }] },
    },
    {
      title: 'Take that one earth off',
      words: 'Undo the supplier’s earth at the main earth bar, and lift it clear. Leave all the others where they are. Now the pipes cannot help the reading.',
      check: 'One wire is out, and it touches nothing.',
      show: {
        t: 'terminals',
        of: 'earth-bar',
        cores: [
          { from: 'To the supplier', to: 'Supply', tone: 'green', off: true },
          { from: 'To the board', to: 'Board', tone: 'green' },
          { from: 'Water pipe', to: 'Water', tone: 'green' },
          { from: 'Gas pipe', to: 'Gas', tone: 'green' },
        ],
      },
    },
    {
      title: 'Put the leads on',
      words: 'Set the tester to loop, at its full current. There is no RCD here to trip. Then the leads: green clip on the end of the loose earth, black on the neutral coming in, red on the line coming in, last.',
      warn: 'The two terminals where the supply comes in are live. Fingers stay behind the guards.',
      show: { t: 'origin', earth: 'off' },
    },
    {
      title: 'Press, and read',
      words: 'Look at the tester’s lights first. They say whether line is where it should be, and whether there is an earth. If so, press test, and hold still until the figure settles. Then do it again.',
      check: 'Here it reads {ze}. The two readings are the same, or within a few hundredths.',
      show: { t: 'origin', earth: 'off', reads: '{ze}', good: true },
    },
    {
      title: 'What it should read',
      words: 'The first two are the most that a supplier will tell you. A real one is often well under. A rod is your own: over 200 Ω it may not hold steady as the ground dries.\nThis house is {supply}, and reads {ze}.',
      show: {
        t: 'table',
        rows: [
          ['Where the earth comes from', 'The most'],
          ['Joined to their neutral: TN-C-S', '0.35 Ω'],
          ['The metal of their cable: TN-S', '0.8 Ω'],
          ['A rod of your own: TT', '200 Ω, and lower is better'],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'If it is high, or reads nothing',
      words: 'Clean the end of the earth, bite the clip on to bare copper, and read again. Still wrong? It is on the supplier’s side, and theirs to mend. The house stays off. Ring them: 105 in England, Scotland and Wales, day or night.',
      show: { t: 'origin', earth: 'off', reads: 'Open', good: false },
      ask: {
        q: 'Why take the earth off at all? It could be read with everything joined.',
        answers: ['The tester would trip the RCD', 'It is quicker that way', 'The pipes in the ground would help it, and hide a bad earth'],
        right: 3,
        why: 'A metal water pipe is an earth of its own. It can make a broken supply earth read well, until the day somebody changes the pipe for plastic.',
      },
    },
    {
      title: 'Put the earth back',
      words: 'Leads off, red first. Then the earth goes back before anything else: tight to its torque, and a hard pull. With the main switch still off, read again with the clip on the bar.',
      check: 'As before, or a little less.',
      warn: 'Never switch on with this earth off. One fault, and every tap could be at 230 V.',
      show: { t: 'origin', earth: 'on', reads: `{zdb: ${BOARD}}`, good: true },
    },
    {
      title: 'Write it down',
      words: 'It goes in the part for the supply: Ze, the kind of earth, and that you measured it. You may ask the supplier instead, but they only tell you the most that it can be. That says nothing of this house.',
      look: { view: 'certificate', form: 'eic', find: '{ze}' },
    },
    {
      title: 'Before you finish',
      words: '- The supplier’s earth is in its bar, tight, and you have pulled it\n- You have read it again with that earth on\n- The covers are back on\n- Lock and tag off, main switch on, and a light or a socket tried\n- Ze is written down, and how you got it',
      show: {
        t: 'terminals',
        of: 'earth-bar',
        cores: [
          { from: 'To the supplier', to: 'Supply', tone: 'green' },
          { from: 'To the board', to: 'Board', tone: 'green' },
          { from: 'Water pipe', to: 'Water', tone: 'green' },
          { from: 'Gas pipe', to: 'Gas', tone: 'green' },
        ],
        good: true,
      },
    },
  ],
} satisfies Written
