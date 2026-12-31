// A loop that has gone up since it was new: which part of it, then which of the two wires, and then the joint. What a supply should come to outside is
// as the app has it (src/elec/odd.ts), and the 200 Ω of a rod is the note under BS 7671 Table 41.5. The readings that are typed in add up with those
// of the build: 1.92 Ω is its garage board and 1.65 Ω more, of which 0.10 Ω is the line and 1.55 Ω the earth.

import type { Written } from '../../lessons'

const SOCKETS = 'Garage sockets'
const FAR = 'Workbench socket'
const HERE = { building: 'Garage', floor: 'Ground floor', room: 'Garage' }

export default {
  title: 'A Zs that has gone up',
  about: 'Find which part of the loop a high Zs is in, which of the two wires, and the joint that is doing it',
  level: 3,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: `When a line touches metal, Zs is what the current has to get through. The higher it is, the longer the metal stays live.\nThe socket at this workbench read {read zs at: ${FAR}} when it was new. Today it reads 1.92 Ω.`,
      warn: 'Nobody uses that circuit until it is mended.',
      look: { view: 'room', ...HERE },
      on: [{ t: 'item', name: FAR, ...HERE }],
    },
    {
      title: 'How bad is it?',
      words: `The most that you may read on this breaker is {max read: ${SOCKETS}}, so it fails. The RCD would still trip, but only while there is an earth. A joint like this gets worse until there is none.`,
      show: {
        t: 'scale',
        marks: [
          { name: 'When it was new', at: `{read zs at: ${FAR}}`, good: true },
          { name: 'Today', at: '1.92 Ω', good: false },
        ],
        most: { name: 'What you may read', at: `{max read: ${SOCKETS}}` },
      },
    },
    {
      title: 'What you need',
      words: 'A tester that reads the loop and low ohms, with an adaptor for sockets. Your voltage tester, proving unit, lock and tag. A torch, as the garage light goes off too. And one long lead, to reach from the garage board to the far socket.',
      show: { t: 'kit', things: ['tester', 'ring-lead', 'volts', 'proving-unit', 'lock-off', 'lock', 'driver', 'torch'] },
    },
    {
      title: 'Go back towards the supply',
      words: 'The loop is the supply, then the cable to the garage, and then the sockets. Read it at each of them, going back, until it is right.',
      warn: 'This is live work. Only if you have been shown how, with leads made for it.',
      show: {
        t: 'table',
        rows: [
          ['Where', 'Should be', 'Today'],
          ['At the workbench', `{read zs at: ${FAR}}`, '1.92 Ω'],
          ['At the garage board', '{zdb: Garage CU}', '{zdb: Garage CU}'],
          ['At the main board', '{ze}', '{ze}'],
        ],
        mark: [2, 3],
      },
    },
    {
      title: 'So it is after this board',
      words: 'It is right at the garage board, and wrong at a socket. All of the trouble is in this one circuit.',
      look: { view: 'board', board: 'Garage CU' },
      on: [{ t: 'circuit', name: SOCKETS }],
      ask: {
        q: 'Why do you not have to look at the cable to the garage?',
        answers: ['It is too thick to go wrong', 'It has a breaker of its own', 'It is part of what read right at the garage board'],
        right: 3,
        why: 'What you read at a board has everything before it in it. If that is right, so is all that it goes through.',
      },
    },
    {
      title: 'If it is high at the main board',
      words: 'Then it is not the sockets at all. With the main switch off, see that the main earth is tight on its bar, and read it again. Still high? It is outside, and the network operator has to mend it. Ring them the same day: 105, in England, Scotland and Wales.',
      show: {
        t: 'table',
        rows: [
          ['How it is earthed', 'The most it should come to'],
          ['PME (TN-C-S), as here', '0.35 Ω'],
          ['The sheath of their cable (TN-S)', '0.8 Ω'],
          ['A rod of your own (TT)', 'Over 200 Ω it may not be steady'],
        ],
      },
    },
    {
      title: 'Make the garage dead',
      words: 'You will have your hands in the garage board, so all of it goes off. Switch the garage off at the main board, lock it, and tag it. Prove the garage board dead, and then the workbench socket.\nUnplug everything. Take the line of the sockets out of its RCBO, and link it to the earth bar.',
      look: { view: 'board', board: 'Consumer unit', off: ['Garage sub-main'], locked: true },
      on: [{ t: 'circuit', name: 'Garage sub-main' }],
    },
    {
      title: 'R1+R2, socket by socket',
      words: 'Set it to low ohms, and null the leads, so that you read only the cable. Then line to earth at each socket, in the order that the cable goes.\nIt climbs a little each time, as it should, and then it jumps.',
      show: {
        t: 'table',
        rows: [
          ['At', 'Should be', 'Today'],
          ['Garage socket 1', '{read r1r2 at: Garage socket 1}', '{read r1r2 at: Garage socket 1}'],
          ['Garage socket 2', '{read r1r2 at: Garage socket 2}', '{read r1r2 at: Garage socket 2}'],
          [FAR, `{read r1r2 at: ${FAR}}`, '1.65 Ω'],
        ],
        mark: [4, 3],
      },
    },
    {
      title: 'The line, or the earth?',
      words: 'Take the link off. Clip the long lead to the earth bar, and read from its other end to the earth at the workbench. Take off what the lead reads by itself. Then the same for the line.\nThe line reads 0.10 Ω, which is right. It is the earth.',
      show: { t: 'meter', dial: 'low-ohms', reads: '1.55 Ω', good: false, leads: [{ to: 'Long lead from the earth bar', tone: 'black' }, { to: 'Earth at the workbench', tone: 'red' }] },
    },
    {
      title: 'One cable, and its two ends',
      words: 'It is between these two sockets. Take both fronts off and look at the earths.\n- A screw that was never tight\n- A screw down on the insulation\n- A wire cut into when it was stripped\n- One wire under a screw with a thicker one',
      look: { view: 'diagram', circuit: SOCKETS },
      on: [{ t: 'item', name: 'Garage socket 2' }, { t: 'item', name: FAR }],
    },
    {
      title: 'Make it good, and read it again',
      words: 'Cut the end back to clean copper, get all of it in, tighten it as its maker says, and pull it. Read R1+R2 again while it is dead. Put the line back, the fronts on, and only then read Zs.',
      check: `R1+R2 {read r1r2 at: ${FAR}}, and then Zs {read zs at: ${FAR}}, as when it was new.`,
      show: {
        t: 'terminals',
        of: 'socket',
        cores: [
          { from: 'From socket 2', to: 'L', tone: 'brown' },
          { from: 'From socket 2', to: 'N', tone: 'blue' },
          { from: 'From socket 2', to: 'E', tone: 'green' },
        ],
        probes: ['L', 'E'],
        reads: `{read r1r2 at: ${FAR}}`,
        good: true,
      },
    },
    {
      title: 'Before you finish',
      words: '- Every socket on it has been read, and not only the one that was wrong\n- The link is off, and the line is back in its RCBO, tight, and pulled\n- The RCD trips in time, and from its button\n- What it read before and after is written down, and what it was',
      look: { view: 'plan', ...HERE },
      on: [{ t: 'circuit', name: SOCKETS }],
    },
  ],
} satisfies Written
