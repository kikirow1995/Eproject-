// Making off a gland on armoured cable: what goes on first, how far the steel is cut, and how it is joined to earth. The parts and their order are
// as makers of glands have them on their own sheets, and so is the length of armour, which is never given here. What it reads is the cable to the
// garage of this house, which has a core of copper for its earth as well as the armour, so the armour is read once by itself.

import type { Written } from '../../lessons'

const CABLE = 'Garage sub-main'

export default {
  title: 'A gland on armoured cable',
  about: 'Cut back the steel, clamp it in the gland, join it to earth, and prove that it is',
  level: 2,
  build: 'home',
  cover: 6,
  slides: [
    {
      title: 'What this is for',
      words: 'The steel round this cable is there for the spade. It only works if it is earthed: then a spade that gets through trips the breaker. The gland is what holds the cable, and what joins its steel to earth.',
      warn: 'Be sure which cable it is, and prove it dead, before a saw goes near it.',
      look: { view: '3d', building: 'House', whole: true, from: 'right' },
      on: [{ t: 'circuit', name: CABLE }],
    },
    {
      title: 'What you need',
      words: 'A gland of the size for your cable: the packet says which it fits. The kind marked BW is for dry places indoors. Outside it is CW, which has one more seal, round the outer sheath. Gloves as well: cut steel wire is sharp.',
      show: { t: 'kit', things: ['gland', 'hacksaw', 'knife', 'tape', 'spanner', 'strippers', 'gloves', 'tester'] },
    },
    {
      title: 'First on the cable',
      words: 'The shroud, and then the back nut, with its thread to the end of the cable. Do it now. Once the gland is made off neither of them can go on, and you cut it all off and start again.',
      show: { t: 'parts', of: 'gland', lit: ['Shroud', 'Back nut'] },
    },
    {
      title: 'Measure it at the box',
      words: 'Hold the cable to the box, and see how far its wires have to reach inside. The outer sheath comes off for that length, and for the steel as well, which the sheet of the gland gives. Cut round it and along it with a knife, no deeper than the plastic.',
      check: 'Too long can be cut again. Too short cannot.',
      show: { t: 'kit', things: ['tape', 'pen', 'knife'] },
    },
    {
      title: 'Saw part way, then snap',
      words: 'Put tape round the steel where it is to end. Saw along the edge of the tape, all the way round, about half way into each wire. Then bend them to and fro, a few at a time, until they break.',
      warn: 'Never saw right through. There is a sheath under the steel, and a cut in it does not show.',
      show: { t: 'parts', of: 'gland', lit: ['Armour', 'Inner sheath'] },
    },
    {
      title: 'The cone goes under the steel',
      words: 'Open the wires out a little. Push the body on, so that its cone goes in between the steel and the inner sheath. The wires lie side by side all round it: none crossed, and none left out.',
      check: 'The ends of the steel are right up against the body.',
      show: { t: 'parts', of: 'gland', lit: ['Armour', 'Cone', 'Body'] },
    },
    {
      title: 'Two spanners',
      words: 'Bring the back nut up over the steel and on to the body. One spanner holds the body still, and the other turns the nut. With only one, the whole cable turns, and the wires twist inside it.',
      check: 'Pull the cable, and try to turn it. Nothing moves.',
      show: { t: 'parts', of: 'gland', lit: ['Back nut', 'Body'] },
    },
    {
      title: 'Into the box, with its earth',
      words: 'The earth tag, or banjo, is a flat ring with an ear. It goes between the gland and the box, and the locknut holds it from inside. A bolt goes through the ear and the box, and a wire from it to the earth bar.',
      check: 'The inner sheath comes a little way into the box before the wires part.',
      show: { t: 'parts', of: 'gland', lit: ['Earth tag', 'Box', 'Locknut', 'Inner sheath'] },
      ask: {
        q: 'The box is plastic, the gland is tight, and the banjo is still in its packet. What is wrong?',
        answers: ['Nothing: it holds the cable', 'Water will get in', 'The steel is not joined to earth'],
        right: 3,
        why: 'Plastic carries nothing. The banjo, its bolt and a wire are the only way from the steel to the earth bar. On a box of metal, paint does the same as plastic, so there the banjo goes on as well.',
      },
    },
    {
      title: 'Prove the steel, end to end',
      words: 'Join line and earth at one end, and read them at the other. This cable has an earth core as well as the steel. Take it off its bar, and read again: now it is the steel alone.',
      check: 'First {read r1r2: Garage sub-main}, and then a little more. If it jumps when you move the cable, a gland is loose.',
      show: { t: 'meter', dial: 'low-ohms', leads: [{ to: 'Line, at the far end', tone: 'red' }, { to: 'Earth, at the far end', tone: 'green' }], reads: '{read r1r2: Garage sub-main}', good: true },
    },
    {
      title: 'Then insulation',
      words: 'At 500 V, each wire to all of the others, and each of them to the steel. This is the test that finds a saw cut. Do it before the trench is filled in, and again after.',
      check: 'Never under 1 MΩ, and on new cable far over it. This one read {read ir: Garage sub-main}.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', leads: [{ to: 'Each wire', tone: 'red' }, { to: 'The steel', tone: 'green' }], reads: '{read ir: Garage sub-main}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- The shroud is pushed up over the gland, at both ends\n- The cable does not pull, and does not turn\n- The steel has a wire to earth, and not only paint or a nut\n- No hole in the box is left open\n- What it read is on the schedule',
      show: { t: 'parts', of: 'gland', lit: ['Shroud', 'Earth tag'] },
    },
  ],
} satisfies Written
