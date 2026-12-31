// A light that will not go off, which is nearly always three cables at a ceiling joined by their colours. The lights of this build are looped at
// the light, so what is drawn is how they are wired. That a blue wire used as a line is marked brown is BS 7671, section 514, and that a switch
// is in the line and never in the neutral is regulation 132.14.

import type { Written } from '../../lessons'

const LIGHTS = 'Lights — first floor'
const HERE = { building: 'House', floor: 'First floor', room: 'Bedroom 3' }
const [LINE, BLUE, EARTH] = ['brown', 'blue', 'green'] as const
/** The two cables that are the same as each other: one brings the supply, and one takes it on. */
const loops = ['In', 'On to the next'].flatMap((from) => [
  { from, to: 'Loop', tone: LINE },
  { from, to: 'N', tone: BLUE },
  { from, to: 'E', tone: EARTH },
])
const RIGHT = [
  ...loops,
  { from: 'To the switch', to: 'Loop', tone: LINE },
  { from: 'To the switch', to: 'SL', tone: BLUE, sleeve: LINE },
  { from: 'To the switch', to: 'E', tone: EARTH },
  { from: 'The light', to: 'SL', tone: LINE },
  { from: 'The light', to: 'N', tone: BLUE },
]

export default {
  title: 'A light that will not go off',
  about: 'Find out why a light stays on, sort out the cables at the ceiling, and join them so that the switch works',
  level: 2,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'Somebody has put up a new light in a bedroom. Now it is always on, and when they press the switch the breaker trips. The cables are fine. They have been joined by their colours, and at a light that does not work.',
      warn: 'With the switch off there is still 230 V at the ceiling.',
      look: { view: 'room', ...HERE },
      on: [{ t: 'item', name: 'Bed 3 light', ...HERE }],
    },
    {
      title: 'What you need',
      words: 'Steps, your voltage tester and lock, and a screwdriver. A tester that reads low ohms, to tell one cable from another. A bit of brown sleeve for the wire that comes back from the switch.\nWork from the steps, and not from a chair or the bed.',
      show: { t: 'kit', things: ['ladder', 'volts', 'proving-unit', 'lock-off', 'lock', 'tag', 'driver', 'tester'] },
    },
    {
      title: 'See what it does first',
      words: 'Ask them, or try it once with every cover on. What it does tells you where to look.',
      show: {
        t: 'table',
        rows: [
          ['What it does', 'What it is likely to be'],
          ['Always on, and the switch trips the breaker', 'Joined by colour at the ceiling'],
          ['Always on, and the switch does nothing', 'A stuck switch, or both of its wires in one terminal'],
          ['Goes off, but still glows', 'An LED lamp, with a trace of current in it'],
        ],
        mark: [2, 2],
      },
    },
    {
      title: 'How it should be',
      words: 'Line comes in at the loop. It goes on to the next light, and down to the switch. It comes back up the blue wire of the switch cable, so that one is not a neutral at all. That is why it has brown sleeve on it.',
      show: { t: 'terminals', of: 'light', cores: RIGHT },
    },
    {
      title: 'What they did',
      words: 'Every brown is with the brown of the light, and every blue is with its blue. So the light is straight across the supply. In an older house it is all of the reds, and all of the blacks.',
      show: {
        t: 'terminals',
        of: 'light',
        cores: [...loops, { from: 'To the switch', to: 'Loop', tone: LINE }, { from: 'To the switch', to: 'N', tone: BLUE }, { from: 'To the switch', to: 'E', tone: EARTH }, { from: 'The light', to: 'Loop', tone: LINE }, { from: 'The light', to: 'N', tone: BLUE }],
      },
      ask: {
        q: 'Why does the breaker trip when the switch is pressed?',
        answers: ['The switch now joins line to neutral', 'The new light takes too much', 'The switch has broken'],
        right: 1,
        why: 'Its two wires go to the line and to the neutral. Pressed, it is a short circuit across the supply, and the breaker does what it is there for.',
      },
    },
    {
      title: 'Off, locked, and proved dead',
      words: 'Switch off the lights upstairs at the board, lock the breaker, and tag it. Prove your tester. Drop the light down, test every pair up there, and prove the tester again.',
      check: 'Nothing lights: line to neutral, line to earth, neutral to earth.',
      look: { view: 'board', board: 'Consumer unit', off: [LIGHTS], locked: true },
      on: [{ t: 'circuit', name: LIGHTS }],
    },
    {
      title: 'Which cable is the switch?',
      words: 'Mark what goes with what, and part all of the wires so that none of them touch. Put the tester across the brown and the blue of one cable, and have the switch pressed. Then try the next.\nThe one that changes is the switch.',
      check: 'Pressed, it is under 1 Ω. Off again, it is open.',
      show: { t: 'meter', dial: 'low-ohms', reads: 'Under 1 Ω', good: true, leads: [{ to: 'Brown of that cable', tone: 'red' }, { to: 'Blue of the same one', tone: 'black' }] },
    },
    {
      title: 'Join it up again',
      words: 'The three browns go together in the loop. The blues of the other two cables go to the neutral of the light. The blue from the switch gets its brown sleeve, and goes to the line.\nOnly L and N on the new light? The loop then goes in a connector of its own, in a box.',
      show: { t: 'terminals', of: 'light', cores: RIGHT },
    },
    {
      title: 'See that the switch does it',
      words: 'Test it while it is dead: that line is through the switch, and the earth is there. Then put it on. With the switch off, there is to be nothing at the line of the light.',
      check: 'Switch off, 0 V. Switch on, 230 V, and it lights.',
      show: { t: 'meter', dial: 'volts', reads: '0 V', good: true, leads: [{ to: 'Line of the light', tone: 'red' }, { to: 'Neutral', tone: 'black' }] },
    },
    {
      title: 'If it only glows',
      words: 'An LED lamp needs next to nothing. A little gets across from the wire beside it, or through a neon in the switch. Another lamp will often put an end to it.\nFirst see that the switch is in the line. With it in the neutral a lamp can glow too, and it is live all the time.',
      look: { view: 'room', ...HERE },
      on: [{ t: 'item', name: 'Bed 3 switch', ...HERE }],
    },
    {
      title: 'Before you finish',
      words: '- The blue wire from the switch has brown on it, at both ends\n- All of the earths are joined, and the light and the switch have theirs\n- The switch works it, the breaker holds, and the other lights upstairs still come on\n- What you tested is written down',
      look: { view: 'diagram', circuit: LIGHTS },
      on: [{ t: 'item', name: 'Bed 3 light' }, { t: 'item', name: 'Bed 3 switch' }],
    },
  ],
} satisfies Written
