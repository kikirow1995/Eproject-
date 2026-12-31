// Two-way and intermediate switching, wired the way that a light already looped in at the rose is made two-way: the drop from the light to the
// first switch, and three-core and earth between them. Every wire in it that carries the line is marked brown at its ends, whatever colour it has.

import type { Written } from '../../lessons'

export default {
  title: 'Two-way switches',
  about: 'Work one light from two places, or from three, and know which wire goes where before you open a box',
  level: 2,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'The landing light of this house is worked from the hall and from the landing. Each switch has three terminals in place of two, and a cable of three wires goes from one to the other.',
      warn: 'Isolate, and prove it dead in both boxes. A hall often has the lights of both floors in one box.',
      look: { view: '3d', building: 'House', whole: true },
      on: [{ t: 'item', name: 'Stairs switch' }, { t: 'item', name: 'Landing switch' }, { t: 'item', name: 'Landing light' }],
    },
    {
      title: 'What you need',
      words: 'Two two-way switches, and three-core and earth cable between them. For a third place, an intermediate switch as well. Brown sleeve for every wire that is not brown and carries the line.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'driver', 'strippers', 'sleeve', 'tester'] },
    },
    {
      title: 'What is inside the switch',
      words: 'COM is joined to L1, or to L2, and never to neither. Pressing it moves COM from one to the other. Try it on the bench before you fit it.',
      check: 'COM to L1 reads about 0 Ω. Press it, and COM to L2 does, while L1 has gone open.',
      show: { t: 'terminals', of: 'two-way', probes: ['COM', 'L1'], reads: '0.00 Ω', good: true },
    },
    {
      title: 'Between the two switches',
      words: 'Join the same to the same: brown from COM to COM, black from L1 to L1, and grey from L2 to L2. All three of them carry the line at some time, so brown sleeve goes on the black and the grey, at both ends.',
      show: {
        t: 'table',
        rows: [
          ['Wire', 'At one end', 'At the other', 'Marked'],
          ['Brown', 'COM', 'COM', 'As it is'],
          ['Black', 'L1', 'L1', 'Brown sleeve'],
          ['Grey', 'L2', 'L2', 'Brown sleeve'],
        ],
      },
    },
    {
      title: 'At the switch the light comes to',
      words: 'The cable down from the light has the line in its brown, and the way back in its blue. Brown goes in L1 with the black. Blue goes in L2 with the grey, and has brown sleeve on it.',
      check: 'Nothing but the three-core goes in COM.',
      show: {
        t: 'terminals',
        of: 'two-way',
        cores: [
          { from: 'From the light', to: 'L1', tone: 'brown' },
          { from: 'From the light', to: 'L2', tone: 'blue', sleeve: 'brown' },
          { from: 'From the light', to: 'E', tone: 'green' },
          { from: 'To the other switch', to: 'COM', tone: 'brown' },
          { from: 'To the other switch', to: 'L1', tone: 'black', sleeve: 'brown' },
          { from: 'To the other switch', to: 'L2', tone: 'grey', sleeve: 'brown' },
          { from: 'To the other switch', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'At the other one',
      words: 'Only the three-core comes to it: brown in COM, black in L1, grey in L2. Now each switch works the light, whichever way the other one is.',
      show: {
        t: 'terminals',
        of: 'two-way',
        cores: [
          { from: 'From the first switch', to: 'COM', tone: 'brown' },
          { from: 'From the first switch', to: 'L1', tone: 'black', sleeve: 'brown' },
          { from: 'From the first switch', to: 'L2', tone: 'grey', sleeve: 'brown' },
          { from: 'From the first switch', to: 'E', tone: 'green' },
          { from: 'The metal box', to: 'E', tone: 'green' },
        ],
      },
      ask: {
        q: 'With this switch one way, the light stays on and the other switch does nothing. What is wrong?',
        answers: ['The black and the grey are crossed at one end', 'The brown is not in COM at one of the switches', 'The two switches are not the same make'],
        right: 2,
        why: 'Crossing the black and the grey only turns a switch upside down. With the brown in L1 or L2, one switch can join the line straight to the light, and the other one is left out of it.',
      },
    },
    {
      title: 'A third place: the intermediate',
      words: 'It goes in the three-core, between the other two. The black and the grey go in one side of it and out of the other, and it turns them over each time it is pressed. The brown goes past it, joined in a connector.',
      warn: 'Makers mark them differently. The drawing on the back says which two are a pair.',
      show: {
        t: 'terminals',
        of: 'intermediate',
        cores: [
          { from: 'From the first switch', to: 'A1', tone: 'black', sleeve: 'brown' },
          { from: 'From the first switch', to: 'A2', tone: 'grey', sleeve: 'brown' },
          { from: 'From the first switch', to: 'E', tone: 'green' },
          { from: 'To the last switch', to: 'B1', tone: 'black', sleeve: 'brown' },
          { from: 'To the last switch', to: 'B2', tone: 'grey', sleeve: 'brown' },
          { from: 'To the last switch', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Prove every way of it',
      words: 'Join line and earth at the board, and read at the light from the switched line to earth. Move one switch, then the other, and with a third the middle one too, until each has been worked both ways.',
      check: 'Every press changes it: it reads, or it goes open. If a press changes nothing, that switch is wired wrong.',
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'SL, at the light', tone: 'red' }, { to: 'E, at the light', tone: 'green' }], reads: '{read r1r2 at: Landing light}', good: true },
    },
    {
      title: 'Insulation, then live',
      words: 'The insulation test needs both switches in the way that joins the light, or the switched wires are never tested. Then put the lid on, switch on, and read Zs at the light.',
      check: 'Over 1 MΩ. Then Zs, never over {max read: Lights — first floor}. This light read {read zs at: Landing light}.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '{read ir: Lights — first floor}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- The light goes on and off from each switch, whichever way the others are\n- Every black, grey and blue that can be live has brown sleeve on it, at both ends\n- Both boxes are earthed, and so is every metal front\n- It is on the drawing which switch the light comes to',
      look: { view: 'plan', building: 'House', floor: 'First floor', room: 'Landing' },
      on: [{ t: 'item', name: 'Landing switch' }],
    },
  ],
} satisfies Written
