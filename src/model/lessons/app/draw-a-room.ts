// The first thing that anybody does in the app, on a phone. It is written from doing it there (src/features/Dock.tsx has the tools and what each
// says of itself), with the sizes of the living room and the hall of this build.

import type { Written } from '../../lessons'

const HOUSE = { building: 'House', floor: 'Ground floor' }
const LIVING = { name: 'Living room', x: 0, y: 0, w: 4.5, d: 4 }
const HALL = { name: 'Hall', x: 4.5, y: 0, w: 1.8, d: 4 }

export default {
  title: 'Draw a room',
  about: 'Draw rooms on the plan with a finger, at their right size, with doors and windows in them',
  level: 1,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'Everything goes on the rooms: the board, the sockets, and every metre of cable. With the rooms the right size, the app can work out lengths and readings for you. Here is a whole floor. You start with the living room, and then the hall beside it.',
      look: { view: 'plan', ...HOUSE },
      on: [{ t: 'room', name: 'Living room', ...HOUSE }],
    },
    {
      title: 'Take up the Room tool',
      words: 'Open the build and press Model. The tools are along the bottom on a phone, and down the side on a laptop. Press Build, and then Room.',
      show: { t: 'press', keys: ['Model', 'Build', 'Room'] },
    },
    {
      title: 'Drag it out',
      words: 'By the tools is Room type: choose Living room. Put a finger where one corner goes, and drag to the corner across from it. The size is in the middle as you go. Near enough will do for now.',
      check: 'You let go, and there are four walls with its name inside.',
      show: { t: 'draw', rooms: [LIVING], finger: 'room' },
    },
    {
      title: 'Put the size right',
      words: 'Press Select and tap the room. Type its Width and its Depth, as you measured them.',
      look: { view: 'plan', ...HOUSE, room: 'Living room' },
      ask: {
        q: 'You type a new Width. Which wall moves?',
        answers: ['The one on the left', 'Both, by half each', 'The one on the right'],
        right: 3,
        why: 'Width moves the wall on the right, and Depth the one at the bottom. So begin with the room at the top left, and work across and down.',
      },
    },
    {
      title: 'The next one shares the wall',
      words: 'Choose Hall as the type, and start at the corner of the living room. It snaps to it. Between the two there is then one wall, and not two side by side.',
      show: { t: 'draw', rooms: [LIVING, HALL], finger: 'room' },
    },
    {
      title: 'Doors',
      words: 'Press Door, choose the sort, and tap the wall that it goes in. Select it afterwards for its size. Hinge other side and Opens other way turn it about.',
      show: { t: 'draw', rooms: [LIVING, HALL], fit: [{ what: 'door', room: 'Living room', wall: 'right', at: 0.8 }], finger: 'fit' },
    },
    {
      title: 'Windows',
      words: 'The same again: press Window, and tap an outside wall. Put them in where they are. They are what tells you later which wall a socket is on.',
      show: {
        t: 'draw',
        rooms: [LIVING, HALL],
        fit: [
          { what: 'door', room: 'Living room', wall: 'right', at: 0.8 },
          { what: 'window', room: 'Living room', wall: 'top', at: 0.5 },
        ],
        finger: 'fit',
      },
    },
    {
      title: 'Look at it in 3D',
      words: '3D shows it from above. Walk stands you in it, and you go about with a finger. It is the same room, so what you change in one is changed in the other.',
      look: { view: 'room', ...HOUSE, room: 'Living room', towards: 'top' },
      show: { t: 'press', keys: ['Walk'] },
    },
    {
      title: 'If it goes wrong',
      words: 'Press Undo. It goes back a step at a time, for 80 steps if it has to, so nothing that you try can spoil the build.',
      show: { t: 'press', keys: ['Undo'] },
    },
    {
      title: 'Before you finish',
      words: '- Every room has its name, and nothing is still called Room 1\n- The sizes are the ones that you measured\n- The doors and windows are in the right walls\n- The name of the floor is at the top left. Upstairs is another floor, drawn over this one',
      look: { view: '3d', ...HOUSE },
    },
  ],
} satisfies Written
