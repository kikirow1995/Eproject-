// Changing the board of a house, from the tests before to the certificate after. The case is BS 7671 421.1.201, the kind of RCD 531.3.3, surge
// protection 443.4.1, and the order of the tests is that of IET Guidance Note 3. That the old wiring is tested first, and what is put right before
// the new board goes on, is the advice of Electrical Safety First. Who may take the main fuse out is for each network to say.

import { table547 } from '../../../elec/bs7671'
import { table548 } from '../../../elec/intake'
import type { Written } from '../../lessons'

const BOARD = 'Consumer unit'
/** Tails on a main fuse of 100 A, mm². What the main earth and the bonds have to be comes from it. */
const TAILS = 25

export default {
  title: 'Change a consumer unit',
  about: 'A new board for a house, start to finish: what is tested before it, how it goes in, and what proves it',
  level: 3,
  build: 'home',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'The board is what turns a circuit off when it goes wrong. One with an RCBO to every circuit makes the whole house safer, and a fault in one room leaves the rest on. It is a day’s work, and half of that day is testing.',
      warn: 'With the main switch off, what comes in to it is still live.',
      look: { view: 'board', board: BOARD },
    },
    {
      title: 'The supply has to be off too',
      words: 'You are going to take the main switch out, so it has to be dead on both sides. Lock off the isolator by the meter. Is there none? Then it is the main fuse, and only the network, the meter firm, or a firm that the network lets do it may take it out. Ask well before the day.',
      show: { t: 'parts', of: 'intake', lit: ['Main fuse', 'Isolator', 'Tails'] },
    },
    {
      title: 'Test what is there first',
      words: 'Days before, and not on the day. The old board put up with faults that will trip the new one on the first evening. Say what you find, so that the customer knows what has to be put right before you begin.',
      show: {
        t: 'table',
        rows: [
          ['What you find', 'Before the new board'],
          ['A circuit under 1 MΩ', 'Find out why, and mend it'],
          ['Two circuits with one neutral', 'Give each of them its own'],
          ['Bonds missing, or too thin', 'Put them right first'],
        ],
      },
    },
    {
      title: 'A name on every cable',
      words: 'While each is still in its old place, find out what goes off with its breaker, and put a label on the cable. Then photograph all of it. Once they are out, they all look the same.',
      show: { t: 'kit', things: ['label', 'pen', 'camera', 'form'] },
    },
    {
      title: 'Off, locked and proved',
      words: 'Tell the people first: think of the freezer, the alarm, and a machine that somebody needs to keep well. Then lock it off, prove your tester, and try the tails: line to neutral, line to earth, neutral to earth. Prove the tester again.',
      check: 'Nothing on any of the three.',
      show: { t: 'terminals', of: 'board', probes: ['L in', 'N in'], reads: '0 V', good: true },
    },
    {
      title: 'The new case',
      words: 'It is made of steel, or of something else that does not burn. Cut each way in to suit the cables, and put a smooth edge or a gland in it. The sheath of every cable comes right inside. No hole is left open.',
      check: 'No finger can get in anywhere. In the top, not even a wire of 1 mm.',
      show: { t: 'kit', things: ['drill', 'grommet', 'gland', 'level', 'hacksaw', 'glasses'] },
    },
    {
      title: 'The thick ones first',
      words: 'Tails and main earth go in while there is still room to bend them. Then the bonds. Do each screw up to what the maker says, pull the wire, and do it up again.',
      check: 'Both tails come in through one hole. Through two, the steel between them gets hot.',
      show: {
        t: 'table',
        rows: [
          ['In a house like this, on 100 A', 'In copper'],
          ['The tails', `${TAILS} mm²`],
          ['The main earth', `${table547(TAILS)} mm²`],
          ['Each main bond', `${table548(TAILS)} mm²`],
        ],
      },
    },
    {
      title: 'One circuit, one RCBO',
      words: 'The line and the neutral of a circuit go into the same RCBO. On many makes it has two leads of its own, for the bars: blue to neutral, cream to earth. The earth of the circuit goes to the bar, in the same place as its breaker.',
      show: {
        t: 'terminals',
        of: 'rcbo',
        cores: [
          { from: 'The circuit', to: 'L out', tone: 'brown' },
          { from: 'The circuit', to: 'N out', tone: 'blue' },
          { from: 'Busbar', to: 'L in', tone: 'brown' },
        ],
      },
      ask: {
        q: 'One of them trips as soon as a light is switched on, and stays in when it is off. What do you look at first?',
        answers: ['Whether it is too small for the lights', 'Whether the neutral of that circuit is in another RCBO, or on the bar', 'Whether the lamp is a bad one'],
        right: 2,
        why: 'An RCBO weighs what goes out on the line against what comes back on the neutral. If it comes back somewhere else, the two are never the same, and it trips as soon as anything is on.',
      },
    },
    {
      title: 'Type A, and surge protection',
      words: 'Nearly everything has electronics in it now, and a fault there can keep an RCD of type AC from tripping. For new work it is type A or better. A surge protector goes next to the main switch, unless the customer has decided against it: write that down.',
      show: { t: 'waves', type: 'A' },
    },
    {
      title: 'Dead tests, all of them again',
      words: 'Every circuit has been moved, so every one is tested: its earth to the furthest point, each ring in three steps, insulation, polarity. Take the surge protector out first, or it pulls the reading down.',
      check: 'Over 1 MΩ each. One that reads less stays off until you have found out why.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: '{read ir: Sockets — ground floor}', good: true },
    },
    {
      title: 'Supply on, main switch off',
      words: 'Read Ze with the main earth off its bar, and put it back at once. Then the main switch, and one circuit at a time: Zs, the RCD, and its own test button.',
      check: 'Ze here is {ze}, and the fault current {pfc}. That is well under the 6 kA that most of these breakers can break.',
      show: { t: 'origin', earth: 'off', reads: '{ze}', good: true },
    },
    {
      title: 'Before you finish',
      words: '- Everything that was on this morning works, and in every room\n- The list in the lid is right, and a stranger could read it\n- They know the main switch, and to press the test buttons every six months\n- They get the certificate, with every circuit on it\n- In England and Wales, building control is told: your firm’s scheme does it',
      look: { view: 'certificate', form: 'eic', find: 'Sockets — ground floor', read: ['{read r1r2: Sockets — ground floor}', '{read zs: Sockets — ground floor}'] },
    },
  ],
} satisfies Written
