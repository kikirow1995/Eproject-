// A battery in a house: where it may go, what it is joined to, and what has to be true when it feeds the house by itself. The places, the alarm, the
// two metres and the statement that goes with the certificate are out of PAS 63100:2024, which BS 7671 sends people to since the amendment of 2026
// (Regulation 570.6.7.203, in the new Chapter 57), along with what the maker says. That the supplier's earth cannot be counted on with the street cut
// off, and that RCDs then clear the faults, is 551.4.3.2 and what the IET has written about it. When the network operator is told is out of G98 and G99.

import type { Written } from '../../lessons'

export default {
  title: 'A battery in a house',
  about: 'Where it may and may not go, what cuts it off from the street, and how it is tested and handed over',
  level: 3,
  build: 'home',
  cover: 7,
  slides: [
    {
      title: 'What this is for',
      words: 'It fills up on sunshine or cheap electricity, and feeds the house later. Some keep the lights on when the street goes off.\nThe cells in it are live from the day they are made, and nothing turns them off. A fire in one is hard to put out. So most of this job is where it goes.',
      show: { t: 'parts', of: 'home-battery' },
    },
    {
      title: 'Where it may not go',
      words: 'If it burns, people have to be able to wake up, and to get out past it. A cellar with no door to the outside will not do either.\nThe whole list is in PAS\u00a063100. BS\u00a07671 says to go by that, and by the maker.',
      show: {
        t: 'table',
        rows: [
          ['Not here', 'Because'],
          ['A bedroom, or a cupboard that opens into one', 'Somebody is asleep in there'],
          ['The hall, the stairs or the landing', 'That is the way out'],
          ['The loft, or any other roof space', 'It is hot, and nobody would see it'],
        ],
      },
    },
    {
      title: 'Where it may',
      words: '- A garage, or a utility room with a door that shuts\n- Outside, a metre or more from doors, windows and vents\n- On brick or block, where no car can hit it',
      look: { view: '3d', building: 'Garage', from: 'top' },
      on: [{ t: 'room', name: 'Garage', floor: 'Ground floor' }],
      ask: {
        q: 'The customer wants it out of sight. Which would you agree to?',
        answers: ['The cupboard on the landing', 'The back wall of the garage', 'The loft, beside the solar inverter'],
        right: 2,
        why: 'The landing is the way out, and a loft is hot and out of sight. The maker may turn down a claim for either.',
      },
    },
    {
      title: 'Before you lift it',
      words: '- Read the plate. Many weigh as much as a person: two of you, or a lifter\n- The wall has to carry it, with the maker’s bracket and fixings for that wall\n- Never fit one that has been dropped\n- An alarm in the same room sets off the others. The design says if it is for smoke or heat',
      show: { t: 'parts', of: 'home-battery', lit: ['Battery', 'Alarm'] },
    },
    {
      title: 'Joining it up',
      words: 'Its own switch is off, and the other end is dead. Plus to plus. Use the leads that came with it, and tighten them to the maker’s figure.',
      warn: 'Cover one terminal while you work on the other. A spanner across the two melts in your hand.',
      show: { t: 'kit', things: ['torque', 'glasses', 'gloves', 'multimeter'] },
    },
    {
      title: 'Power goes both ways',
      words: 'It feeds the house along the same wires that fill it, so think about each thing on that circuit from both ends.\nThe battery has a label of its own as well: what it is, its volts, and where it is turned off.',
      show: {
        t: 'table',
        rows: [
          ['What', 'How it has to be'],
          ['The breaker', 'Not one that is marked line on one side, load on the other'],
          ['The RCD', 'The type that the inverter’s maker says, shared with nothing'],
          ['The labels', 'Two supplies, turn off both, at the meter and the board'],
        ],
      },
    },
    {
      title: 'When the street goes off',
      words: 'The changeover cuts the house off from the street before the battery feeds it. Otherwise it would feed the cable that somebody is mending.\nThe supplier’s earth cannot be counted on then. So the house has a rod of its own, and RCDs to clear a fault, as a battery may not push enough current to trip a breaker.',
      show: { t: 'parts', of: 'home-battery', lit: ['Changeover', 'Earth rod', 'Battery'] },
    },
    {
      title: 'Test it both ways',
      words: 'Do the usual tests on the mains. Then cut the mains off, and test again with the battery feeding the house.',
      show: {
        t: 'table',
        rows: [
          ['With the mains cut off', 'What has to happen'],
          ['The street side of the changeover', 'Dead, when you prove it'],
          ['Each RCD, on the battery', 'It still turns off in time'],
          ['Put the mains back', 'It goes back by itself, with no bang'],
        ],
      },
      ask: {
        q: 'The street is off, and the lights are on. You turn off the breaker that feeds the battery, to work on the board. Is the board dead?',
        answers: ['Yes, as the street is off', 'Yes, once the lights go out', 'Not until you have proved it'],
        right: 3,
        why: 'There are two supplies, and either can come back. Turn both off, lock both, and prove it.',
      },
    },
    {
      title: 'Who has to be told',
      words: 'A battery that can feed the mains counts as something that makes electricity. Add it to the solar panels, if there are any.\nThe customer gets the certificate, and with it a statement that the battery went in as PAS\u00a063100 says.',
      show: {
        t: 'table',
        rows: [
          ['What they can give, in all', 'Network operator'],
          ['Up to 16 amps a phase', 'Tell them within 28 days (G98)'],
          ['More than that', 'Ask before you fit it (G99)'],
        ],
      },
    },
    {
      title: 'Show them',
      words: '- How to turn it off, from the sheet beside it\n- What runs when the street is off, and what does not\n- A bad smell, a hiss, heat or smoke: everybody out, shut the door, ring 999\n- Nothing on top of it, and no petrol, paint or gas within 2\u00a0m\n- They tell their insurer',
      show: { t: 'kit', things: ['phone', 'book', 'label'] },
    },
    {
      title: 'Before you finish',
      words: '- It is where it may be, on a wall that can carry it\n- It ran the house with the mains cut off, and went back\n- The alarm in that room set off the others\n- Labels, drawing and shutdown sheet are on the wall\n- The certificate is done, and the network operator knows',
      show: { t: 'parts', of: 'home-battery' },
    },
  ],
} satisfies Written
