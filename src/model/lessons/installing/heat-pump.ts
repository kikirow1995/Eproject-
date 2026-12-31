// The electrician's part of a heat pump: its supply, its switch outside, its controls, and what is not ours to open. The space round one with propane in
// it, with no switch or socket inside, is in the makers' instructions for R290. The type of RCD going by the maker, and one of type B never behind one of
// type A, is the guidance of the Heat Pump Association (March 2025). When the network operator is told is out of the form that they all share for car
// chargers and heat pumps. The breaker and the cable are the ones that the app itself starts such a circuit with.

import { CIRCUIT_TEMPLATES } from '../../catalog'
import type { Written } from '../../lessons'

const OWN = CIRCUIT_TEMPLATES.find((t) => t.id === 'heat-pump')!

export default {
  title: 'A heat pump: your part of it',
  about: 'What it needs from the board, where its switch may go outside, and which parts are not yours to open',
  level: 2,
  build: 'home',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'It takes heat out of the air outside, and puts it into radiators and hot water. You give it a supply, a switch outside, and controls. The gas sealed inside is not yours: only somebody with a ticket for that may open it.',
      warn: 'The fan starts by itself, and the inside stays charged for minutes after it is turned off.',
      show: { t: 'parts', of: 'heat-pump' },
    },
    {
      title: 'Read its sheet first',
      words: 'Read it before you give a price. Every maker wants something a little different, and the sheet has the last word.',
      show: {
        t: 'table',
        rows: [
          ['On the sheet', 'What it settles'],
          ['The most amps it takes', 'The cable, the breaker, and if the main fuse will do'],
          ['Which RCD', 'Its type. If the maker cannot say, it is type B'],
          ['A heater, inside it or in the tank', 'Often a second circuit'],
        ],
      },
    },
    {
      title: 'Will the supply carry it?',
      words: 'Add up what the house takes at its worst, with this on as well. It is the same form as for a car charger. If there is one of those here too, it goes on the form.',
      show: {
        t: 'table',
        rows: [
          ['What you find', 'Network operator'],
          ['60\u00a0A or less in all, and it is on their list', 'Tell them within 28 days'],
          ['More than that, or you are not sure', 'Ask before you fit it'],
        ],
      },
    },
    {
      title: 'A circuit of its own',
      words: `Put one in the app, and it starts with a ${OWN.ocpd.curve}${OWN.ocpd.rating} and ${OWN.csa}\u00a0mm² armoured cable. Type C, as a motor pulls hard when it starts.\nAn RCD of type B never goes behind one of type A. The d.c. that it lets by can stop the other from working. Look at what is above it in the board.`,
      look: { view: 'board', board: 'Consumer unit' },
    },
    {
      title: 'Where its switch goes',
      words: '- On the wall outside, where whoever mends it can see it and reach it\n- It breaks line and neutral, and it can be locked off\n- It is made for rain, and no cable goes in at the top\n- Never behind the unit, or where the fan blows on it',
      show: { t: 'parts', of: 'heat-pump', lit: ['Isolator'] },
    },
    {
      title: 'Keep sparks away from it',
      words: 'Many new ones have propane in them, called R290. It burns, and it is heavier than air, so it lies on the ground. The sheet draws a clear space round the unit. No switch, socket or light goes in there.',
      show: { t: 'parts', of: 'heat-pump', lit: ['Clear space', 'Isolator'] },
      ask: {
        q: 'The neatest place for the isolator is right above the unit. The sheet says 1 metre clear. What do you do?',
        answers: ['Fit it there, as it is made for rain', 'Fit it further along, still in sight', 'Leave it out, and use the breaker indoors'],
        right: 2,
        why: 'Rain cannot get in, but gas can, and a switch makes a small spark each time that it is turned.',
      },
    },
    {
      title: 'At the switch',
      words: 'The supply goes in where it is marked, and the unit comes off the other side. That last piece is flexible, with a loop in it. The unit shakes a little, day and night, and a stiff cable would break at the screw.',
      check: 'Off, it breaks both line and neutral.',
      show: {
        t: 'terminals',
        of: 'isolator',
        cores: [
          { from: 'From the board', to: 'L supply', tone: 'brown' },
          { from: 'From the board', to: 'N supply', tone: 'blue' },
          { from: 'From the board', to: 'E', tone: 'green' },
          { from: 'To the heat pump', to: 'L load', tone: 'brown' },
          { from: 'To the heat pump', to: 'N load', tone: 'blue' },
          { from: 'To the heat pump', to: 'E', tone: 'green' },
        ],
      },
    },
    {
      title: 'Its controls',
      words: 'Wires from the old boiler may still be there, and some are fed from another circuit. Prove each one dead, and find its other end, before you use it again.',
      show: {
        t: 'table',
        rows: [
          ['Which wires', 'What to know'],
          ['Sensors, and the screen', 'Low voltage. Keep them apart from the mains'],
          ['Pumps and valves', '230\u00a0V, and still live if they are fed from elsewhere'],
          ['A contact marked volt-free', 'Never put 230\u00a0V on it. It kills the circuit board'],
        ],
      },
    },
    {
      title: 'Dead tests, without the unit',
      words: 'Leave the unit’s own wires out of the switch. 500 volts can kill what is inside it. Then test from the board to the switch, with the switch on.\n- R1+R2 at the far side of the switch\n- Insulation, line and neutral to earth\n- Polarity',
      show: { t: 'meter', dial: 'insulation', at: '500 V', reads: 'Over 200 MΩ', good: true },
    },
    {
      title: 'The first start',
      words: 'The heating engineer fills it with water, and starts it. You stay for that.',
      warn: 'Lock it off before a hand goes in, and wait for the minutes that the sheet says.',
      show: {
        t: 'table',
        rows: [
          ['What you do', 'What has to happen'],
          ['Zs and the RCD, at the switch', 'Zs within its limit, and off in time'],
          ['Turn the switch off', 'The fan and the pump stop'],
          ['Turn it on again', 'It waits some minutes, and starts by itself'],
        ],
      },
    },
    {
      title: 'Show them',
      words: 'It warms a house slowly, and runs for most of the day. That is how it is meant to work.\nNothing is stacked against it, and leaves are kept off it.',
      show: { t: 'parts', of: 'heat-pump', lit: ['Room sensor', 'Outdoor unit'] },
      ask: {
        q: 'They go away for all of January, and want to turn it off at the switch outside. What do you tell them?',
        answers: ['Leave it on, and set it to holiday', 'Turn it off, as it saves money', 'Turn it off at the breaker instead'],
        right: 1,
        why: 'It warms its own pipes when it freezes outside. With no power it cannot, and a frozen pipe splits.',
      },
    },
    {
      title: 'Before you finish',
      words: '- Its name is in the board, and on the switch outside\n- The switch is in reach, and out of the clear space\n- The RCD is the type that the sheet asks for\n- Every gland is tight, and nothing rattles\n- The certificate is done, and the network operator knows',
      show: { t: 'parts', of: 'heat-pump' },
    },
  ],
} satisfies Written
