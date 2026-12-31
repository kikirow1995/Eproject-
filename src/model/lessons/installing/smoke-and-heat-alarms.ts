// Smoke and heat alarms in a home, on the mains and linked by wire: BS 5839-6. How far from a wall and a light, and how much of a room one covers,
// are the figures that the app holds a build to (src/elec/looks/alarms.ts). The colours are those that makers give for three-core.

import type { Written } from '../../lessons'

const ALARMS = 'Smoke & heat alarms'

export default {
  title: 'Smoke and heat alarms',
  about: 'Put mains alarms where they work, link them so that all of them sound together, and prove that they do',
  level: 2,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'Smoke does not wake people. An alarm does, if it can be heard where they sleep. So they are linked: a fire in the kitchen sets off the one on the landing as well.',
      warn: 'Isolate their circuit, lock it, and prove it dead at the base.',
      look: { view: '3d', building: 'House', whole: true },
      on: [{ t: 'item', name: 'Landing smoke alarm' }, { t: 'item', name: 'Kitchen heat alarm' }],
    },
    {
      title: 'What you need',
      words: 'Alarms of one make, made to be linked. Two makes do not understand each other over the wire, and can burn each other out. Two-core and earth for the feed, three-core and earth for the link, blue sleeve, and connectors for the earths.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'ladder', 'drill', 'sleeve', 'smoke-can', 'tester'] },
    },
    {
      title: 'Which one goes where',
      words: 'Smoke in the hall, on every landing and in the living room, and heat in the kitchen: BS 5839-6 calls that LD2, and it is usual. The design says which it is on your job. An alarm for carbon monoxide goes by the boiler.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'item', name: 'Hall smoke alarm' }, { t: 'item', name: 'Living room smoke alarm' }, { t: 'item', name: 'Kitchen heat alarm' }, { t: 'item', name: 'Boiler CO alarm' }],
    },
    {
      title: 'How far from what',
      words: 'On the ceiling, near the middle. Not in a corner, where the air stands still, and not by a fan or over a heater, which blow the smoke past it.',
      show: {
        t: 'table',
        rows: [
          ['On a flat ceiling', 'How far'],
          ['From any wall, and from a light', '300 mm or more'],
          ['Smoke, to the furthest part', '7.5 m or less'],
          ['Heat, to the furthest part', '5.3 m or less'],
        ],
        mark: [2, 2],
      },
      ask: {
        q: 'The alarm in the kitchen goes off whenever somebody cooks. What do you look at first?',
        answers: ['Whether it is one for smoke, and not for heat', 'Whether its battery is low', 'Whether it is too near the wall'],
        right: 1,
        why: 'A smoke alarm in a kitchen goes off for toast, until somebody takes it down. In a kitchen it is heat, and it is linked to the ones for smoke in the rest of the house.',
      },
    },
    {
      title: 'What feeds them',
      words: 'A breaker of their own, as here, with nothing else on it. The other way is a lighting circuit that is used every day: then somebody notices when it is off. Never through a switch.',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: ALARMS }],
    },
    {
      title: 'The wire that links them',
      words: 'Two-core and earth from the board to the first one. Three-core and earth from each of them to the next: the extra wire is the link. Mark it at every base, so that nobody takes it for a line.',
      show: {
        t: 'table',
        rows: [
          ['Wire', 'What it is', 'Marked'],
          ['Brown', 'L, always live', 'As it is'],
          ['Grey', 'N, the neutral', 'Blue sleeve'],
          ['Black', 'IC, the link', 'IC, or Link'],
        ],
        mark: [4, 2],
      },
    },
    {
      title: 'At each base',
      words: 'L to L, N to N, IC to IC, in and out. The earth has no work to do here, but it is sleeved and joined on, for the next one along.',
      warn: 'The link never touches L, N or earth. Joined to the mains it can burn out every head at once.',
      show: {
        t: 'terminals',
        of: 'alarm',
        cores: [
          { from: 'From the last one', to: 'L', tone: 'brown' },
          { from: 'From the last one', to: 'N', tone: 'grey', sleeve: 'blue' },
          { from: 'From the last one', to: 'IC', tone: 'black' },
          { from: 'On to the next', to: 'L', tone: 'brown' },
          { from: 'On to the next', to: 'N', tone: 'grey', sleeve: 'blue' },
          { from: 'On to the next', to: 'IC', tone: 'black' },
        ],
      },
    },
    {
      title: 'Test with the heads off',
      words: 'The heads slide off their bases. Leave them off for the insulation test: 500 V ruins them. Read R1+R2 at the base furthest along. Add Ze to it for Zs, and no base has to be open while it is live.',
      check: 'Insulation is over 1 MΩ. R1+R2 at the last one here was {read r1r2 at: Landing smoke alarm}.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '{read ir: Smoke & heat alarms}', good: true },
    },
    {
      title: 'Press one, hear them all',
      words: 'Heads on and power on: the green light on each says that the mains is there. Hold the button on one until all of them sound. Then go to the next, and do the same from there.',
      check: 'Whichever you press, every one sounds. One stays quiet? Look at its link wire.',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Landing' },
      on: [{ t: 'item', name: 'Landing smoke alarm' }],
    },
    {
      title: 'Now without the mains',
      words: 'Turn their breaker off, and press one again. A fire can take the mains with it, so they have to sound on their batteries, and still be linked. Then turn it on, and see that every green light comes back.',
      look: { view: 'board', board: 'Consumer unit', off: [ALARMS] },
      on: [{ t: 'circuit', name: ALARMS }],
    },
    {
      title: 'Does it smell smoke?',
      words: 'The button tries the horn and the link. To know that smoke gets in, use the test smoke that is made for it, a short spray, and for one for heat use a heat tester. Never a flame.',
      check: 'It sounds in a few seconds, and stops when the air has cleared.',
      show: { t: 'kit', things: ['smoke-can', 'heat-gun', 'ladder', 'form'] },
    },
    {
      title: 'Before you finish',
      words: '- The dust covers are off, every one of them\n- Each has the date to change it by, and none is over ten years old\n- The customer has pressed a button, and will once a month\n- The certificate for the alarms is filled in and left with them',
      look: { view: 'certificate', form: 'fire-domestic' },
    },
  ],
} satisfies Written
