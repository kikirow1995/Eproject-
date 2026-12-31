// Second fix, on a house that is finished: what is looked at and tested before a front goes on, and what has to read right before it is handed
// over. The order of the tests is that of IET Guidance Note 3, and the least that insulation may read is that of BS 7671, Table 64.

import type { Written } from '../../lessons'

const LIGHTS = 'Lights — first floor'

export default {
  title: 'Second fix',
  about: 'Fit the fronts, the lights and the board after the plaster, and leave them tested, tidy and ready to hand over',
  level: 1,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'The plaster is dry, and everything behind it was tested before it was covered. Second fix is what people will see and touch: sockets, switches, lights, and the board.',
      warn: 'By now some circuits are live, and others are not. Prove each one before you open it.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Living room' },
      on: [{ t: 'item', name: 'Living room dimmer' }],
    },
    {
      title: 'What you need',
      words: 'Clean the plaster out of every box before you start. Where it is in the thread of a lug, run a 3.5 mm tap through it: a screw that is forced will snap, or strip the lug.',
      show: { t: 'kit', things: ['level', 'torque', 'driver', 'strippers', 'cutters', 'sleeve', 'label', 'tester'] },
    },
    {
      title: 'Test it again before you cover it',
      words: 'Since first fix, a plasterer, a joiner and a kitchen fitter have worked on these walls. Read the insulation of every circuit again at the board, before any front goes on.',
      check: 'Over 1 MΩ, and near to what it read at first fix. Far lower? A nail or a screw has gone in since.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: 'Over 200 MΩ', good: true },
    },
    {
      title: 'Make the ends ready',
      words: 'Cut the tail back to about 150 mm, and take the sheath off so that it ends just inside the box. Sleeve the earth. Then every wire goes to its terminal, is tightened, and has a pull.',
      show: { t: 'parts', of: 'cable', lit: ['Sheath', 'Sleeve'] },
    },
    {
      title: 'Put the fronts on straight',
      words: 'Hold the level on the front, and only then tighten its two screws, a little at a time, one and then the other. Too tight, and the front cracks or the box comes out of the new plaster.',
      check: 'Two fronts side by side line up along the top. Stand back and look.',
      look: { view: 'wall', building: 'House', floor: 'Ground floor', room: 'Living room', towards: 'left' },
      on: [{ t: 'item', name: 'Living socket 3' }],
    },
    {
      title: 'The lights',
      words: 'A light hangs from its hook or its bracket, and never from its wires. Where there is a loft above, look at what lies over it: a hot light must not be under insulation, unless its sheet says that it may.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Living room' },
      on: [{ t: 'item', name: 'Living room light' }],
    },
    {
      title: 'The board',
      words: 'One circuit to a way, with its line, its neutral and its earth in the same place along each bar. Then the list inside the lid: write it for somebody who has to find a breaker in the dark.',
      check: 'Write Kitchen sockets, and not Sockets 2.',
      look: { view: 'board', board: 'Consumer unit' },
    },
    {
      title: 'Dead tests, before anything goes on',
      words: 'Do them in this order: a break in an earth makes the next readings mean nothing.',
      show: {
        t: 'table',
        rows: [
          ['Test', 'What it should show'],
          ['Continuity, and rings in three steps', 'About what the length of the cable gives'],
          ['Insulation', 'Over 1 MΩ, and far over it on new cable'],
          ['Polarity', 'Line at L, and every switch in the line'],
        ],
        mark: [2, 1],
      },
      ask: {
        q: 'The upstairs lights read 0.3 MΩ. What do you do?',
        answers: ['Switch them on, and see if the RCD trips', 'Split the circuit, and test each half', 'Write 0.3 MΩ down, and carry on'],
        right: 2,
        why: 'Under 1 MΩ it may not go live. Split it at a light half way along, read both halves, and go on with the one that reads low, until you find the one cable or the one light.',
      },
    },
    {
      title: 'Then live',
      words: 'Zs, and the RCD, for each circuit, at the end of it that is furthest from the board. Then every switch, every light and every socket is worked, once.',
      check: 'At 30 mA the RCD goes in under 300 ms. The upstairs lights went in {read rcd: Lights — first floor}.',
      show: { t: 'meter', dial: 'rcd', at: '30 mA, 1 ×', reads: '{read rcd: Lights — first floor}', good: true },
    },
    {
      title: 'Write it all down',
      words: 'Every reading goes on the certificate as you take it, and not from memory in the van. This is the cooker of this house on the day: R1+R2 of {read r1r2: Cooker}, and a Zs of {read zs: Cooker}.',
      look: { view: 'certificate', form: 'eic', find: 'Cooker', read: ['{read r1r2: Cooker}', '{read zs: Cooker}'] },
    },
    {
      title: 'Before you finish',
      words: '- Every front is level, clean, and fits flat to the wall\n- The list in the board is right, and somebody else can read it\n- Every circuit is tested, dead and then live, and on the certificate\n- The customer has been shown the main switch, the RCDs and the alarms\n- Dust, offcuts and packets have gone with you',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'circuit', name: LIGHTS }],
    },
  ],
} satisfies Written
