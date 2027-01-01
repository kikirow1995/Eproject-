// Getting about in a building on foot, with a finger. It is written from doing it on a phone: what is on the screen is src/three/View3D.tsx, the small
// map is src/three/MiniMap.tsx, and what the switches do is src/features/Operate.tsx.

import type { Written } from '../../lessons'

const HOUSE = { building: 'House', floor: 'Ground floor' }

export default {
  title: 'Walk round it',
  about: 'Stand in a building that is drawn, get about in it with a finger, look into its walls and work its switches',
  level: 1,
  build: 'home',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'On a plan you see where things are. On foot you see what it is like: how high the sockets are, what is behind the door, and where the cables run. Customers follow this when they cannot follow a plan.',
      look: { view: 'room', ...HOUSE, room: 'Living room', towards: 'top' },
    },
    {
      title: 'Stand in it',
      words: 'Press Model, and then Walk at the top. You stand just inside the front door, or where you stood last. Plan and 3D are beside it, and nothing is lost by going from one to another.',
      show: { t: 'press', keys: ['Model', 'Walk'] },
    },
    {
      title: 'Look, and go',
      words: '- Drag a finger over the picture to look round\n- Push the orange stick to walk\n- Or tap the floor. A ring comes up there. Tap the ring, and you go to it\n- Tap a door, and it opens',
      look: { view: 'room', ...HOUSE, room: 'Living room', towards: 'right' },
    },
    {
      title: 'The small map',
      words: 'At the top right is a small map with an arrow in it: that is you, and the way that you look. Tap the map and it gets big. Tap the room that you want, and you are in it.',
      look: { view: 'plan', ...HOUSE },
      on: [{ t: 'room', name: 'Kitchen / diner', ...HOUSE }],
    },
    {
      title: 'Up the stairs',
      words: 'Walk on to the stairs and you climb them. The arrows up and down at the side take you to the next floor at once. The trees take you outside, to look back at the building.',
      look: { view: 'room', ...HOUSE, room: 'Hall', towards: 'bottom' },
    },
    {
      title: 'What is that?',
      words: 'There is a dot in the middle of the picture, and what it is on is named under it. Tap a thing, and it says what it is at the bottom. Details opens the rest: its circuit, its readings, its photos.',
      look: { view: 'room', ...HOUSE, room: 'Living room' },
      on: [{ t: 'item', name: 'Living socket 1' }],
    },
    {
      title: 'What is behind this wall?',
      words: 'Stand in front of a wall, press the three dots, and then What’s behind this wall. You see it square on, with every cable in it and how high it runs.',
      warn: 'The app knows what was drawn, and not what somebody did last year. Use a detector before you drill.',
      look: { view: 'wall', ...HOUSE, room: 'Living room', towards: 'right' },
    },
    {
      title: 'Work the switches',
      words: 'Press the bulb, and every light goes off. Now tap a light switch, and see which ones come on. Tap a board, and you can turn its circuits off. Press Done when you have finished. Nothing on the build is changed.',
      look: { view: 'room', ...HOUSE, room: 'Utility', towards: 'left' },
      on: [{ t: 'item', name: 'Utility switch' }],
    },
    {
      title: 'Lost, or stuck?',
      words: 'You have walked into a corner behind a sofa, and you want to be in the kitchen.',
      look: { view: 'plan', ...HOUSE, room: 'Living room' },
      ask: {
        q: 'What is the quickest way?',
        answers: ['Tap the small map, and then the kitchen', 'Close the build and open it again', 'Go back to the plan and draw a door'],
        right: 1,
        why: 'The map puts you in any room of that floor with two taps. There is also Walk through walls, under the three dots.',
      },
    },
    {
      title: 'Before you finish',
      words: '- You have looked in every room, and there is nothing in the way of a socket or a switch\n- Every switch works the lights that it should\n- You could show a customer round without looking for a button',
      look: { view: '3d', building: 'House', whole: true },
    },
  ],
} satisfies Written
