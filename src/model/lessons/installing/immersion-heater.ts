// An immersion heater: a circuit of its own, a switch that breaks both poles beside the cylinder, flex that stands heat, and the second cut-out. What it
// takes, its breaker and its cable are the ones that the app itself starts such a circuit with (CIRCUIT_TEMPLATES), and the most that Zs may read is
// worked out from that breaker. A circuit and a switch of its own are what the IET advises for a cylinder of more than 15 litres.

import { maxZs, MEASURED_ZS_FACTOR, RCD_MAX_MS } from '../../../elec/bs7671'
import { CIRCUIT_TEMPLATES } from '../../catalog'
import type { Written } from '../../lessons'

const OWN = CIRCUIT_TEMPLATES.find((t) => t.id === 'immersion')!
const MOST = `${(maxZs(OWN.ocpd, 0.4)! * MEASURED_ZS_FACTOR).toFixed(2)} Ω`
const FLEX = [
  { from: 'Flex from the switch', to: 'L', tone: 'brown' },
  { from: 'Flex from the switch', to: 'N', tone: 'blue' },
  { from: 'Flex from the switch', to: 'E', tone: 'green' },
] as const

export default {
  title: 'An immersion heater',
  about: 'Give a hot water cylinder a circuit, a switch and a flex that last, and know what keeps it from boiling',
  level: 2,
  build: 'home',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'It heats the cylinder when the boiler is off, or when the sun gives more than the house uses. It takes 3 kW for hours, so it has a circuit of its own.',
      warn: 'Isolate at the board, and prove it dead at the heater itself: a timer or a box for solar can feed it from another circuit.',
      show: { t: 'terminals', of: 'immersion', cores: [...FLEX] },
    },
    {
      title: 'What you need',
      words: 'A 20 A switch that breaks line and neutral, with a way out for the flex and a light to say that it is on. Heat-resistant flex, as a rule of 1.5 mm²: the ordinary kind goes hard on a hot cylinder, and cracks. And the sheet that came with the heater.',
      show: { t: 'kit', things: ['volts', 'proving-unit', 'lock-off', 'lock', 'driver', 'strippers', 'sleeve', 'tester'] },
    },
    {
      title: 'Breaker and cable',
      words: 'Work it out at all that it takes, as for a shower: nothing comes off for something that runs for hours.',
      show: {
        t: 'table',
        rows: [
          ['A heater of 3 kW', 'Its circuit'],
          ['It takes', `3,000 W ÷ 230 V, about ${OWN.ib} A`],
          ['Its breaker', `${OWN.ocpd.rating} A, with a 30 mA RCD`],
          ['Its cable', `${OWN.csa} mm², or thicker in insulation`],
        ],
      },
      ask: {
        q: 'There is a fused spur by the cylinder already, off the ring. Why not use that?',
        answers: ['A ring may not go near a cylinder', 'It is at its limit for hours, and it takes nearly half of what the ring can give', 'A fused spur has no earth'],
        right: 2,
        why: 'A 13 A fuse and its holder run hot with 13 A through them all evening, and that is how they burn. And with 13 A gone from a ring of 32 A, a kettle and a washing machine take all of the rest.',
      },
    },
    {
      title: 'At the switch',
      words: 'It goes beside the cylinder, where whoever works on the heater can reach it and see it. The cable from the board goes to supply, and the flex to load. The clamp holds the flex by its sheath, and not by its wires.',
      check: 'Off, it breaks both line and neutral.',
      show: {
        t: 'terminals',
        of: 'isolator',
        cores: [
          { from: 'From the board', to: 'L supply', tone: 'brown' },
          { from: 'From the board', to: 'N supply', tone: 'blue' },
          { from: 'From the board', to: 'E', tone: 'green' },
          { from: 'Flex to the heater', to: 'L load', tone: 'brown' },
          { from: 'Flex to the heater', to: 'N load', tone: 'blue' },
          { from: 'Flex to the heater', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Under the lid',
      words: 'The flex comes in through its grip, and lies clear of the hot plate. On most, brown goes to the thermostat, blue to the element, and the earth to the plate. A short wire, there already, takes the line on from the thermostat to the element.',
      check: 'Every screw is tight, and the lid goes on without touching a wire.',
      show: { t: 'terminals', of: 'immersion', cores: [...FLEX], good: true },
    },
    {
      title: 'What keeps it from boiling',
      words: 'A thermostat can stick, and then the water boils. So a second cut-out has to be there, working by itself. An old heater with none? Tell the customer, and fit a thermostat with one built in.',
      warn: 'On a cylinder at mains pressure, with no tank above it, use only its maker’s parts, and only if you are trained on them.',
      show: {
        t: 'table',
        rows: [
          ['Part', 'What it does'],
          ['Thermostat, at about 60 °C', 'Off when the water is hot, and on again when it cools'],
          ['Cut-out', 'Off if the thermostat sticks, until somebody presses it'],
        ],
        mark: [3, 2],
      },
    },
    {
      title: 'Dead tests',
      words: 'Join line and earth at the board, and read R1+R2 at the heater, its switch on. Then insulation, with line and neutral together, to earth: once with the flex off the heater, and once with it on.',
      check: 'Over 1 MΩ both times. Low only with the heater on? Water has got in to its element.',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: 'Over 200 MΩ', good: true },
    },
    {
      title: 'Water first, then power',
      words: 'Fill the cylinder until water runs from the hot tap. Then put the breaker on, and test the RCD. For Zs, add Ze to R1+R2: no lid comes off live.',
      check: `The RCD goes in under ${RCD_MAX_MS} ms. Zs is never over ${MOST} on a ${OWN.ocpd.curve}${OWN.ocpd.rating}.`,
      warn: 'With no water round it, an element burns out.',
      show: { t: 'meter', dial: 'rcd', at: '30 mA, 1 ×' },
    },
    {
      title: 'Before you finish',
      words: '- Its switch says what it is for, and its light goes out when it is off\n- It got hot, and turned itself off\n- The flex touches nothing hot\n- They know where to turn it on, and to turn it off after\n- It is on the list in the board, and the readings are written down',
      show: { t: 'kit', things: ['label', 'form', 'tester'] },
    },
  ],
} satisfies Written
