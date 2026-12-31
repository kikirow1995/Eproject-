// What to do when it lights up after it was switched off, and the one that does not light up and still bites: a neutral that another circuit has
// borrowed. Putting a clamp on the neutral before it is parted is the advice of a maker of testers (Kewtech). The stairs light is the borrowed neutral
// that is met most often in a house, as its two switches are on two floors, and each floor has a circuit of its own.

import type { Written } from '../../lessons'

const DOWN = 'Lights — ground floor'
const UP = 'Lights — first floor'

export default {
  title: 'When it is still live',
  about: 'Find out why a circuit is live after you switched it off, and what a borrowed neutral does',
  level: 2,
  build: 'home',
  cover: 8,
  slides: [
    {
      title: 'What this is for',
      words: 'You switched it off, locked it, and proved your tester. You take the front off a switch in the hall, and the tester lights up. This is what you do next. You need what any isolation needs, and a clamp meter as well.',
      warn: 'It is live, whatever the lock on the board says.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Hall' },
      on: [{ t: 'item', name: 'Hall switch' }],
    },
    {
      title: 'Stop, and cover it up',
      words: 'Probes off. Put the front back, and leave the wires as they are. Tell whoever is working with you. Then find out what it is, with your hands out of the box.',
      warn: 'Never carry on and just be careful.',
      show: { t: 'meter', dial: 'volts', reads: '230 V', good: false, leads: [{ to: 'Line', tone: 'red' }, { to: 'Earth', tone: 'black' }] },
    },
    {
      title: 'What is mostly behind it',
      words: 'It is nearly always one of these three. Look for them in this order.',
      show: { t: 'table', rows: [['What it is', 'How it shows'], ['The wrong breaker', 'Something else has gone off instead'], ['Two circuits in one box', 'Some of the wires are dead, and some are not'], ['Another supply', 'It is live with the main switch off']] },
    },
    {
      title: 'The wrong breaker',
      words: 'Here the first-floor lights were switched off, and that switch is on the ground-floor ones. Put the light on, and have somebody watch it while you switch off one breaker at a time. In an office, ask before you try any.\nThen put the list on the board right, there and then.',
      look: { view: 'board', board: 'Consumer unit', off: [UP] },
      on: [{ t: 'circuit', name: DOWN }],
    },
    {
      title: 'Two circuits in one box',
      words: 'In this hall the switch for the light is on the ground-floor circuit, and the one for the stairs is on the first-floor one. In many houses both are behind the same plate. One breaker makes half of that box dead.',
      check: 'Test every wire in the box, and not only the ones that you came for.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor', room: 'Hall' },
      on: [{ t: 'item', name: 'Hall switch' }, { t: 'item', name: 'Stairs switch' }],
    },
    {
      title: 'Another supply',
      words: 'It is live with the main switch off? Look for solar, a battery or a generator, and for a second board: a garage, a flat, next door. In an office there may be a backup for the computers, or lights that come on when the power fails.\nEach has its own way off. Find it, and lock it.',
      show: { t: 'parts', of: 'intake', lit: ['Main switch'] },
    },
    {
      title: 'It lights a little',
      words: 'A long wire beside a live one picks some of it up. It is faint, and there is nothing behind it. If your tester has a button that puts a load on, press it.\nUntil you know which it is, it is live.',
      show: { t: 'table', rows: [['With the button pressed', 'It is'], ['It drops to nothing', 'Picked up from the wire beside it'], ['It stays', 'Live. Find what feeds it']], mark: [3, 2] },
    },
    {
      title: 'The one that reads dead',
      words: 'A stairs light may take its line from one floor and its neutral from the other. An RCBO trips on that, but many boards have none. The neutral sits at 0\u00a0V while it is joined. Part it, and the end from the light is at 230 V.',
      warn: 'All three pairs read nothing, and a borrowed neutral can still kill.',
      show: { t: 'path', of: 'neutral', broken: 'neutral' },
    },
    {
      title: 'Clamp it before you part it',
      words: 'Before you take a neutral apart, put a clamp meter round it. With its circuit off there is nothing for it to carry. If it carries anything, another circuit is using it. One LED lamp may not show, so lock both circuits off as well.',
      check: 'It says 0.00 A, with the lights on the other floor switched on.',
      show: { t: 'meter', dial: 'clamp', reads: '0.00 A', good: true, leads: [{ to: 'The neutral', tone: 'blue' }] },
    },
    {
      title: 'Lock off both, and start again',
      words: 'Everything that comes into that box is off, locked and tagged. Prove the tester, test every pair on every cable, and prove the tester again.',
      look: { view: 'board', board: 'Consumer unit', off: [DOWN, UP], locked: true },
      on: [{ t: 'circuit', name: DOWN }, { t: 'circuit', name: UP }],
      ask: {
        q: 'The ground-floor lights are locked off, and all three pairs read nothing. You part the neutrals and get a shock. What was it?',
        answers: ['Your tester had stopped working', 'The cable had stored it up', 'A light upstairs was using that neutral'],
        right: 3,
        why: 'It is at nothing only while it is joined. That is why both lighting circuits are locked off for work on a stairs switch, and why the neutral is clamped first.',
      },
    },
    {
      title: 'Before you finish',
      words: '- The list on the board says what is true now\n- If two things feed that box, there is a label on it that says so\n- A borrowed neutral is put right, or whoever is in charge has it in writing\n- Fronts are back, locks are off, and all of it works',
      look: { view: 'board', board: 'Consumer unit' },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
  ],
} satisfies Written
