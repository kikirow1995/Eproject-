// Working everything once by hand before it is handed over: the functional tests of BS 7671 643.10, for a house. What the fan, the alarms and the
// charger ought to do is as their makers and BS 5839-6 have it, and what a plug-in tester cannot see is why it comes after the dead tests.

import type { Written } from '../../lessons'

const ALARMS = 'Smoke & heat alarms'

export default {
  title: 'Functional checks',
  about: 'Work every switch, fan, alarm and isolator by hand before you hand a house over, and know what each of them ought to do',
  level: 1,
  build: 'home',
  cover: 7,
  slides: [
    {
      title: 'What this is for',
      words: 'The readings say that the wiring is sound. They do not say that the switch works the right light, or that the fan stops. So before you hand over, everything is worked once, the way that the people who live there will.',
      warn: 'Everything is live now. Every cover is on before you start.',
      look: { view: '3d', whole: true },
    },
    {
      title: 'What you need',
      words: 'The tests are done, and passed. Now it is steps, a plug-in socket tester, the makers’ sheets, and the schedule. Bring somebody along for the stairs and the alarms, to tell you what happens at the other end.',
      show: { t: 'kit', things: ['ladder', 'socket-tester', 'phone', 'form'] },
    },
    {
      title: 'Start at the board',
      words: 'Switch each circuit off, and see what goes off. Then on again. The switch moves cleanly, and stays where you put it. Press the T on each RCD. If there is a surge device, the window on it shows green.',
      check: 'What went off is what it says on the label.',
      look: { view: 'board', board: 'Consumer unit' },
    },
    {
      title: 'Lights, from every switch',
      words: 'On the stairs it is four goes: on at the bottom, off at the top, on at the top, off at the bottom. A dimmer goes from low to high, with no flicker and no buzz.',
      check: 'Either switch works it, whichever way the other was left.',
      look: { view: 'diagram', circuit: 'Lights — first floor' },
      on: [
        { t: 'item', name: 'Stairs switch' },
        { t: 'item', name: 'Landing switch' },
      ],
    },
    {
      title: 'The bathroom fan',
      words: 'Light on, and it runs. Light off, and it runs on for as long as it is set to, then stops by itself. Its isolator stops it dead.',
      look: { view: 'room', building: 'House', floor: 'First floor', room: 'Bathroom' },
      on: [{ t: 'item', name: 'Bathroom fan' }],
      ask: {
        q: 'The fan stops the moment that the light goes off. What is wrong?',
        answers: ['The fan has failed', 'It is set to run on for too long', 'Both of its lines come off the light switch'],
        right: 3,
        why: 'It needs one line that is live all the time, to run on after the light. If that one comes from the switch as well, the fan goes off with the light.',
      },
    },
    {
      title: 'The shower and the cooker',
      words: 'Run the water first, and then switch the shower on. It heats, and the lamp on its isolator is lit. Isolator off: the lamp goes out, and the shower is dead. The cooker is the same, at its switch in the kitchen.',
      look: { view: 'plan', building: 'House', floor: 'First floor', room: 'Bathroom' },
      on: [
        { t: 'item', name: 'Electric shower 9.0 kW' },
        { t: 'item', name: '45 A shower isolator' },
      ],
    },
    {
      title: 'One alarm sets off all of them',
      words: 'Hold the test button on one until all of them sound. Then do the same from each of the others. Next, switch their circuit off and do one again: they have to sound on their batteries too.',
      warn: 'The alarms are loud. Tell the people there, and next door.',
      look: { view: 'diagram', circuit: ALARMS },
      on: [{ t: 'circuit', name: ALARMS }],
    },
    {
      title: 'Every socket',
      words: 'The plug-in tester goes in each one, switched on and then off. It tells you that line and neutral are the right way round. It cannot see a neutral and an earth that are swapped, or an earth that is poor. Your tests before this did that.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner' },
      on: [
        { t: 'item', name: 'Kitchen worktop 1' },
        { t: 'item', name: 'Kitchen worktop 3' },
      ],
    },
    {
      title: 'What has a sheet of its own',
      words: 'A car charger, a boiler, a heat pump: each has steps from its maker for the first time that it is switched on. Go down them in order, and tick them. The charger has a certificate of its own as well, with a line for a try with a car, or with a test adaptor.',
      look: { view: 'certificate', form: 'ev', find: 'Functional test with a vehicle' },
    },
    {
      title: 'If something does not work',
      words: 'Switch it off, lock it off, and prove it dead before you open it. Put one thing right, and try again.',
      warn: 'What you opened has to have its dead tests again. A good reading from this morning is not for the wires that you moved this afternoon.',
      show: { t: 'kit', things: ['lock', 'tag', 'volts', 'proving-unit'] },
    },
    {
      title: 'Before you finish',
      words: '- Every switch, fan, isolator, socket and alarm was worked, from each place that works it\n- Every RCD button was pressed\n- Every label at the board is right\n- Whoever lives there has seen the main switch, the RCD button and the test on an alarm\n- They have the makers’ sheets',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Utility' },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
  ],
} satisfies Written
