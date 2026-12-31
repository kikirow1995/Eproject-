// What comes off a circuit before its insulation is tested at 500 V, room by room on this build, and what to do about a thing that cannot come off.
// Lamps out, switches on, and dimmers and other electronics disconnected is as IET Guidance Note 3 and NICEIC have it. The test at 250 V after
// something is connected, with the live wires joined, is regulation 643.3.3 of BS 7671.

import type { Written } from '../../lessons'

export default {
  title: 'What to unplug first',
  about: 'Walk the house before an insulation test, and know what each thing would do if you left it in',
  level: 2,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'An insulation test puts 500 V on the cable. Whatever is left on the end of it can spoil the reading, or be spoiled by it. So walk round first, with a list.',
      warn: 'Anything with a cover to take off is live until its circuit is isolated and proved dead.',
      look: { view: '3d', building: 'House', whole: true },
    },
    {
      title: 'All that has a plug',
      words: 'Pull the plug out. Do not trust the switch on the socket: many of them break only the line, and the neutral stays joined to what is plugged in.\nLook behind the sofa and the bed, too.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Living room' },
      on: [{ t: 'asset', name: 'TV, 55 inch' }, { t: 'asset', name: 'Floor lamp' }],
    },
    {
      title: 'The kitchen',
      words: 'The kettle and the toaster are easy. The dishwasher, the fridge and the washing machine have plugs that are hard to get to, so they get forgotten.\nThe cooker has no plug. Its own switch takes it off, line and neutral.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Kitchen / diner' },
      on: [{ t: 'item', name: 'Cooker control unit' }],
    },
    {
      title: 'Lamps out, switches on',
      words: 'A lamp joins the line to the neutral, and it reads low. Take every one out. Then put every light switch on.\nA fitting with its lights built in cannot be emptied. Take its wires off, or test it the way that comes at the end of this.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'circuit', name: 'Lights — ground floor' }],
    },
    {
      title: 'Why the switches are on',
      words: 'The lamps are out, and every light switch is off. Line to earth reads over 999 MΩ.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: 'Over 999 MΩ', leads: [{ to: 'Line', tone: 'red' }, { to: 'Earth', tone: 'black' }] },
      ask: {
        q: 'What have you not tested?',
        answers: ['Nothing: it is all good', 'The wire from each switch to its light', 'The neutral at the board'],
        right: 2,
        why: 'The test stops at an open switch. The wire from there to the light could have a nail through it, and you would not know. With two-way switches, test in both of their places.',
      },
    },
    {
      title: 'Dimmers and clever switches',
      words: 'There are electronics in a dimmer, in a sensor and in a timer, and 500 V can kill them. Take it off the wall, and join its two wires in a connector, so that the test still gets to the light.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Living room' },
      on: [{ t: 'item', name: 'Living room dimmer' }],
    },
    {
      title: 'The bathroom',
      words: 'The fan has a timer in it: switch off its isolator. The shower has an isolator of its own as well.\nThat leaves the last piece of cable to each of them. Test it with line and neutral joined, the way that comes at the end of this.',
      look: { view: 'plan', building: 'House', floor: 'First floor', room: 'Bathroom' },
      on: [{ t: 'item', name: 'Fan isolator' }, { t: 'item', name: 'Bathroom fan' }, { t: 'item', name: '45 A shower isolator' }, { t: 'item', name: 'Electric shower 9.0 kW' }],
    },
    {
      title: 'Alarms, and the boiler',
      words: 'Mains smoke alarms come off their bases. Put them in a box, and count them. The boiler is on a fused spur: switch it off there, and take the fuse out.',
      look: { view: 'plan', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'item', name: 'Hall smoke alarm' }, { t: 'item', name: 'Living room smoke alarm' }, { t: 'item', name: 'Kitchen heat alarm' }, { t: 'item', name: 'Boiler FCU (spur)' }],
    },
    {
      title: 'Surge devices, USB and RCBOs',
      words: 'A surge device is made to let a high voltage go to earth. It reads low with nothing wrong, so unplug its cartridges. A USB socket or an RCBO may stand 500 V, or may not. If its maker does not say so, take the wires out of it.',
      show: { t: 'table', rows: [['Left in', 'What it does'], ['A surge device', 'It reads low'], ['A USB socket', 'It may read low'], ['An RCBO', 'It may read low']] },
    },
    {
      title: 'When it cannot come off',
      words: 'Join the line and the neutral together, and test from the two of them to earth. Then there are no volts across the thing itself.\nOnce it is all connected again, test in the same way at 250 V. It still has to read 1 MΩ or more.',
      show: { t: 'meter', dial: 'insulation', at: '250 V', reads: '199 MΩ', good: true, leads: [{ to: 'Line and neutral', tone: 'red' }, { to: 'Earth', tone: 'black' }] },
    },
    {
      title: 'Before you finish',
      words: '- Go round again with the same list, and put back all that is on it\n- The alarms are on their bases, and each has been pressed\n- The fridge and the freezer are running\n- The boiler is on, and the clocks and timers are right\n- What you could not take off is written down',
      look: { view: '3d', building: 'House', floor: 'Ground floor' },
      on: [{ t: 'asset', name: 'Fridge-freezer' }, { t: 'item', name: 'Hall smoke alarm' }, { t: 'item', name: 'Boiler FCU (spur)' }],
    },
  ],
} satisfies Written
