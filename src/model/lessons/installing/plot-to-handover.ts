// A new house on a site, from the first visit to the day it is handed over. The order is how it is done on most sites, and is not out of a book.
// That it is tested while it is being put in and again when it is finished is Regulation 641.1 of BS 7671, and what each certificate has to have on
// it is Part 6. How the work of each visit is done is in lessons of its own.

import type { Written } from '../../lessons'

const PLOT = 3
const circuit = (name: string) => ({ t: 'circuit', name, n: PLOT }) as const

export default {
  title: 'A new house, start to finish',
  about: 'See one plot on a building site through all of its visits, and miss nothing that will be behind plaster by the next',
  level: 2,
  build: 'site',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'On a site of new houses you do not start one and finish it. You come back to each plot several times, with other trades in between. What you forget on one visit is behind plaster by the next.',
      look: { view: '3d', building: 'Plot 6', whole: true, from: 'top' },
    },
    {
      title: 'Three visits',
      words: 'In between come the plumber, the people who board and plaster, and the painters.',
      show: {
        t: 'table',
        rows: [
          ['Visit', 'What goes in'],
          ['First fix', 'Boxes, cables, and all that will be behind plaster'],
          ['Second fix', 'The board, sockets, switches and lights'],
          ['Power on', 'Live tests, and the certificate'],
        ],
      },
    },
    {
      title: 'The right plot, the right drawing',
      words: '- The number on the door is the number on the drawing\n- It is the latest one. Look at its date\n- You know what this buyer has asked for on top\n- Some plots are the same house the other way round. Find the stairs before you measure',
      look: { view: 'plan', building: 'Plot 3', floor: 'Ground floor' },
    },
    {
      title: 'First fix, all of it',
      words: 'It is not only sockets and lights. The alarms, the cooker, the shower, the fan, the heating controls and the car charger all need a cable now. Tick each one off on the drawing, and not in your head.',
      look: { view: 'plan', building: 'Plot 3', floor: 'Ground floor' },
      on: [circuit('Sockets — ground floor'), circuit('Lights — ground floor'), circuit('Cooker'), circuit('Smoke & heat alarms'), circuit('EV charger')],
    },
    {
      title: 'Before the boards go up',
      words: '- Look at every point on the drawing\n- Photograph each wall, with the plot number in the picture\n- Test the insulation of every cable, with nothing connected to it',
      check: 'As high as the tester goes. A nail in a cable is ten minutes’ work today, and a day’s next month.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: 'Over 999 MΩ', good: true },
    },
    {
      title: 'When the plaster is dry',
      words: 'Find every box before you unload the van. They get plastered over, pushed back, and filled.',
      show: { t: 'kit', things: ['camera', 'tape', 'detector', 'knife'] },
      ask: {
        q: 'A socket on your drawing is nowhere on the wall. What do you do?',
        answers: ['Tap along the wall with a hammer', 'Put a new one in on the next wall', 'Measure to it from the corner in your photograph'],
        right: 3,
        why: 'That is what the photographs were for. A hammer finds the cable as well as the box.',
      },
    },
    {
      title: 'Second fix',
      words: '- Every circuit in its own way, in the same order on every plot\n- Every screw to the torque that the maker gives\n- Fronts on after the painters, not before\n- The list on the board filled in, so that anybody can read it',
      look: { view: 'board', board: 'Plot 3 consumer unit' },
    },
    {
      title: 'Dead tests come first',
      words: 'Do them in this order, with the main switch off. Each of them counts on the one before it.',
      warn: 'No power until they are done, and written down.',
      show: {
        t: 'table',
        rows: [
          ['Test', 'What it finds'],
          ['Continuity, and the rings', 'A break, or a wire in the wrong place'],
          ['Insulation', 'A nail, a screw, or a wet cable'],
          ['Polarity', 'A switch in the neutral'],
        ],
      },
    },
    {
      title: 'Power on',
      words: 'The meter goes in, and it is live as far as the main switch. Before you turn that on, see that nobody is working on it, and that no ends are left bare. Then put on one circuit at a time.\nTested on a generator or a temporary supply? The live tests are done again on the real one.',
      look: { view: 'board', board: 'Plot 3 consumer unit', off: ['main'], locked: true },
    },
    {
      title: 'Every plot is tested',
      words: 'This is what three of the boards on this site read.',
      show: {
        t: 'table',
        rows: [
          ['Where', 'Zs at the board'],
          ['Plot 1', '{zdb: Plot 1 consumer unit}'],
          ['Plot 4', '{zdb: Plot 4 consumer unit}'],
          ['Plot 8', '{zdb: Plot 8 consumer unit}'],
        ],
      },
      ask: {
        q: 'Two plots are the same house, wired the same way. Can you copy the readings across?',
        answers: ['Yes, if it is the same cable', 'No. Test it, and write down its own', 'Yes, but not the RCD times'],
        right: 2,
        why: 'The supply to each is a different length, and a loose screw is only ever in one of them.',
      },
    },
    {
      title: 'A certificate for each house',
      words: 'It has this address on it, this board, and what was read here. The buyer keeps it for as long as they have the house.\nBuilding control has to be told as well. Your firm does that through its scheme, as a rule. Find out who, before you go.',
      look: { view: 'certificate', form: 'eic' },
    },
    {
      title: 'Before you finish',
      words: '- Every snag on the list is done, and ticked off\n- All the alarms have gone off together\n- The site manager has seen where the test buttons are\n- The certificate and the instructions are in the folder\n- Nothing of yours is left in the loft',
      look: { view: '3d', building: 'Plot 3', floor: 'Ground floor' },
    },
  ],
} satisfies Written
