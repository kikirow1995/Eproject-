// What is looked at before anything is tested. Section 642 of BS 7671 has it done first, and as a rule with that part of the installation switched
// off, because most of what is wrong can be seen and a tester finds none of it.

import type { Written } from '../../lessons'

const COOKER = 'Cooker'

export default {
  title: 'Look before you test',
  about: 'Find with your eyes what no tester will tell you, before the first reading',
  level: 1,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'A tester tells you about today. It does not know that a screw is only just gripping, or that a breaker is too big for its cable. You find those by looking, and you look first.',
      warn: 'Isolate the whole board and prove it dead. You will have fronts off and your fingers in boxes.',
      look: { view: '3d', building: 'House', floor: 'Ground floor' },
    },
    {
      title: 'What you need',
      words: 'A light, because boards are in cupboards. A camera, so that you can show somebody. The drawing or the schedule, so that you know what is meant to be there.',
      show: { t: 'kit', things: ['torch', 'driver', 'camera', 'form', 'volts', 'proving-unit', 'lock-off', 'lock'] },
    },
    {
      title: 'What a tester cannot see',
      words: 'Each of these can pass every test on the day.',
      show: { t: 'table', rows: [['What you see', 'What comes of it'], ['A screw that is only just gripping', 'It gets hot, and burns'], ['A breaker too big for its cable', 'The cable burns first'], ['No blank in an empty way', 'Fingers on a live bar']] },
    },
    {
      title: 'Behind each front',
      words: '- The grey sheath comes right into the box\n- No bare copper shows outside a terminal\n- The earths have sleeve on\n- Each wire has had a pull, and none of them moves\n- Nothing is squashed behind the plate',
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'Leg 1', to: 'L', tone: 'brown' },
          { from: 'Leg 1', to: 'N', tone: 'blue' },
          { from: 'Leg 1', to: 'E', tone: 'green' },
          { from: 'Leg 2', to: 'L', tone: 'brown' },
          { from: 'Leg 2', to: 'N', tone: 'blue' },
          { from: 'Leg 2', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'A blue that is not a neutral',
      words: 'In a switch there is often a blue wire that is not a neutral. It takes the line back up to the light when the switch is on. It has to be marked brown at both ends, so that nobody is caught by it.',
      check: 'Brown sleeve on the blue, at the switch and at the light.',
      show: {
        t: 'terminals',
        of: 'switch',
        cores: [
          { from: 'From the light', to: 'COM', tone: 'brown' },
          { from: 'From the light', to: 'L1', tone: 'blue', sleeve: 'brown' },
          { from: 'From the light', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Where the cables go',
      words: 'Straight up, down or along from each thing on the wall, or close to the ceiling or a corner. The green strips are where anybody with a drill expects them. One that goes across at a slant is one to ask about.',
      look: { view: 'wall', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner', towards: 'top', zones: true },
    },
    {
      title: 'At the board',
      words: `Take each breaker with its cable. The cooker is on {device: ${COOKER}}, and its cable is {size: ${COOKER}}, which carries {carries: ${COOKER}} here. The breaker has to be no more than the cable carries.`,
      check: 'The right one in every way, a blank in every empty one, and a list that says what each is.',
      look: { view: 'board', board: 'Consumer unit', off: ['main'], locked: true },
      on: [{ t: 'circuit', name: COOKER }],
    },
    {
      title: 'The earth, and the bonds',
      words: 'Follow the main earth from the board back to the supply. Then go to where the water and the gas come in. Each has a clamp, tight on clean metal, with a label, and a green and yellow wire back to the main earth.',
      show: { t: 'parts', of: 'bond', lit: ['Clamp', 'Label', 'Bond'] },
    },
    {
      title: 'What would you do?',
      words: 'The sheath of a cable stops 50 mm short of the board. Its brown and blue go in through the hole by themselves. Every reading on that circuit is good.',
      show: { t: 'parts', of: 'cable', lit: ['Sheath', 'Line', 'Neutral'] },
      ask: {
        q: 'Is it all right?',
        answers: ['No: the sheath has to go into the board', 'Yes: the readings are good', 'Yes, if there is tape round it'],
        right: 1,
        why: 'The brown and the blue have only their first layer of insulation. The sheath is what keeps them from being knocked, cut or pulled, and no reading shows that it is not there.',
      },
    },
    {
      title: 'Before you finish',
      words: '- Everything has been looked at, and not only what is easy to reach\n- What is wrong is put right before the first test, or written down\n- There is a photograph of anything that will be covered up\n- What you could not see is written down as not seen, with the reason',
      show: { t: 'kit', things: ['camera', 'form', 'pen'] },
    },
  ],
} satisfies Written
