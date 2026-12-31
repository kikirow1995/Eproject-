// A neutral that is loose, or has gone: at one light, at the board, or outside, where on PME it is the earth as well. What a supply may be, 230 V and
// from 6 % under to 10 % over, is the Electricity Safety, Quality and Continuity Regulations 2002. The volts with a three-phase neutral gone are
// worked out for loads of three to one to one. 105 is the network operators' own number in England, Scotland and Wales.

import type { Written } from '../../lessons'



export default {
  title: 'A loose neutral',
  about: 'Know the signs of a loose neutral, find where it is, and know when to keep everybody off the metal',
  level: 2,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'Lights that go dim when the kettle goes on. Lights that flicker, or a crackle at the board. That is often a neutral that is loose. Nothing trips, because a breaker and an RCD cannot see it.',
      warn: 'It gets hot where it is loose. Do not leave it for another day.',
      look: { view: 'room', room: 'Living room', floor: 'Ground floor' },
      on: [{ t: 'item', name: 'Living room light' }],
    },
    {
      title: 'When the neutral has gone',
      words: 'The neutral is the way back. Break it, and the light goes out. But the line still comes through the lamp, as far as the break. So the neutral on the light’s side of it is live.',
      warn: 'A light that is out can have both of its wires at 230 V.',
      show: { t: 'path', of: 'neutral', broken: 'neutral' },
    },
    {
      title: 'How much of the house does it?',
      words: 'Ask, and look. Put the kettle on, and watch the lights in more than one room.',
      show: {
        t: 'table',
        rows: [
          ['What flickers', 'Where to look'],
          ['One light, or one socket', 'Behind it, and behind the one before it'],
          ['One circuit, and nothing else', 'Its neutral, at the board'],
          ['All of the house', 'The main neutral, or the supply'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'What you need',
      words: 'A voltage tester, with an adaptor so that you can read at a socket and leave its front on. The proving unit, lock and tag. A torch, a screwdriver, and a torque driver to set what you tighten.',
      show: { t: 'kit', things: ['volts', 'ring-lead', 'proving-unit', 'lock-off', 'lock', 'tag', 'torch', 'torque'] },
    },
    {
      title: 'Read the volts, kettle on and off',
      words: 'The supply may be from 216 to 253 V. Read it at a socket upstairs, so not on the circuit of the kettle. It drops to 198 V when the kettle goes on, and comes back when it goes off. So what is loose is something that all of the house shares.',
      show: { t: 'meter', dial: 'volts', reads: '198 V', good: false, leads: [{ to: 'Line of a socket', tone: 'red' }, { to: 'Its neutral', tone: 'black' }] },
    },
    {
      title: 'If it is outside',
      words: 'This supply is PME: one wire outside is both the neutral and the earth. Lose that, and every piece of metal that is earthed goes live. Lights go too bright as well as dim, and a tap may give a tingle.',
      warn: 'Nothing trips, and the main switch does not take it off.',
      show: { t: 'path', of: 'neutral', broken: 'pen' },
    },
    {
      title: 'What do you do then?',
      words: 'The lights are far too bright, and somebody has had a tingle from the kitchen tap.',
      look: { view: 'room', room: 'Kitchen / diner', floor: 'Ground floor', towards: 'top' },
      ask: {
        q: 'What comes first?',
        answers: ['Tighten the screws of the neutral bar', 'Main switch off, and then it is safe', 'Keep everybody off the metal, and ring the network operator'],
        right: 3,
        why: 'The earth is not switched, so with the main switch off the taps can still be live. It is theirs to mend. In England, Scotland and Wales they are on 105, at any hour.',
      },
    },
    {
      title: 'If it is in the house',
      words: 'Then it is a screw. Main switch off, locked, and the board proved dead.\nIs it where the tails come in? They have to be dead as well. Lock off the isolator by the meter. No isolator? Ask the supplier to come.',
      warn: 'What comes in to the main switch is still live: its neutral too, if that is loose.',
      show: { t: 'parts', of: 'intake', lit: ['Isolator', 'Tails', 'Main switch'] },
    },
    {
      title: 'Look, and then pull',
      words: '- Plastic that has gone brown, or a smell of it\n- A neutral that turns under its screw, or comes out\n- A screw that is down on the insulation\nHere it is the one that every circuit shares: from the main switch to the neutral bar. It came out with one pull.',
      show: {
        t: 'terminals',
        of: 'board',
        cores: [
          { from: 'From the main switch', to: 'N bar', tone: 'blue', off: true },
          ...(['Lights', 'Sockets'] as const).flatMap((from, i) => [
            { from, to: `Way ${i + 1}`, tone: 'brown' as const },
            { from, to: 'N bar', tone: 'blue' as const },
            { from, to: 'E bar', tone: 'green' as const },
          ]),
        ],
      },
    },
    {
      title: 'Put it right',
      words: 'Cut the end back to clean copper, get all of it in, tighten it to what the maker says, and pull it. If the terminal has been hot, change the part that it is in. Then go along the other neutrals: where one was left loose, there is often another.',
      check: 'Kettle on, and the volts hardly move.',
      show: { t: 'meter', dial: 'volts', reads: '236 V', good: true, leads: [{ to: 'Line of a socket', tone: 'red' }, { to: 'Its neutral', tone: 'black' }] },
    },
    {
      title: 'Where there are three phases',
      words: 'There the neutral holds each line at 230 V. Lose it, and the busy line drops while the quiet ones climb, and things burn out. Here L1 has three times as much on it as the others.\nNever take a neutral out of a three-phase board, or one that circuits share, with anything on.',
      show: { t: 'table', rows: [['Line to neutral', 'As it should be', 'With it gone'], ['L1, with the most on it', '230 V', '138 V'], ['L2', '230 V', '287 V'], ['L3', '230 V', '287 V']], mark: [3, 3] },
    },
    {
      title: 'Before you finish',
      words: '- Kettle on and off, and nothing flickers in any room\n- Every neutral in the board has been tightened, and pulled\n- What it read, and what you found, is written down\n- They know to keep off, and ring 105, if metal ever tingles',
      look: { view: 'board', board: 'Consumer unit' },
    },
  ],
} satisfies Written
