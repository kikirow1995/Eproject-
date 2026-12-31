// The day a car charger goes in, and how it is tested. Checked against BS 7671 Sections 643 and 722, the certificate for one that the app has, and
// what makers of test adaptors say of the order (the earth first, then a car that is there, then the two faults). That it waits before it starts,
// and is set to charge outside the busy hours, is out of the Smart Charge Points Regulations 2021. The lamps and words of a charger are its maker's.

import type { Written } from '../../lessons'

const CHARGER = { t: 'item', name: 'EV charge point 7.4 kW' } as const

export default {
  title: 'Fit and test a car charger',
  about: 'Fix it, make it off, set the clamp, test it with an adaptor, and hand it over',
  level: 3,
  build: 'home',
  cover: 4,
  slides: [
    {
      title: 'What this is for',
      words: 'The sums are done, the charger is in the van, and the network operator knows or has said yes. This is the day itself.\nAll of the wiring is dead work. The last tests are live, and outdoors, so look at the weather as well as at the job.',
      look: { view: '3d', building: 'Garage' },
      on: [CHARGER],
    },
    {
      title: 'What you need',
      words: 'And a test adaptor, which plugs onto the end of the charger’s lead and makes it think that a car is there. Without one, half of the tests cannot be done.',
      show: { t: 'kit', things: ['drill', 'level', 'torque', 'strippers', 'gland', 'lock', 'tester', 'clamp'] },
    },
    {
      title: 'The board first, dead',
      words: 'All of a board is off before you add a way to it. The garage one is fed from the house, so lock it off there. Then even the top of its main switch is dead. On the house’s own board, that part stays live.',
      check: 'Prove it dead at the garage board, with a tester tried before and after.',
      look: { view: 'board', board: 'Consumer unit', off: ['Garage sub-main'], locked: true },
    },
    {
      title: 'Fix it, and seal it',
      words: '- Use the maker’s holes, and fixings for that wall\n- Any hole through the wall slopes down to the outside\n- Seal the top and the sides. Leave the bottom open, so that water behind it can run out\n- Every hole you do not use has a plug in it',
      show: { t: 'parts', of: 'car-charger', lit: ['Seal', 'Supply cable'] },
    },
    {
      title: 'Make it off',
      words: 'Line to L and neutral to N. Many chargers check, and will not start if the two are crossed. Tighten each one to the maker’s figure with the torque driver. {load: EV charge point} for hours finds a loose screw faster than anything else in the house.',
      show: { t: 'terminals', of: 'charger', cores: [{ from: 'From the board', to: 'L', tone: 'brown' }, { from: 'From the board', to: 'N', tone: 'blue' }, { from: 'From the board', to: 'E', tone: 'green' }] },
    },
    {
      title: 'The clamp at the meter',
      words: 'If there is one, it goes round the line of the meter tails and nothing else, with its arrow the way that the sheet shows.',
      show: { t: 'meter', dial: 'clamp', leads: [{ to: 'Line', tone: 'brown' }, { to: 'Neutral', tone: 'blue' }], reads: '0.2 A', good: false },
      ask: {
        q: 'The kettle is on, and the clamp says 0.2 amps. It is round both tails. Why?',
        answers: ['The kettle is broken', 'What goes out in one comes back in the other', 'The clamp is the wrong way up'],
        right: 2,
        why: 'The two cancel out. The charger would think that the house takes nothing, and the main fuse would find out.',
      },
    },
    {
      title: 'Dead tests',
      words: 'Do these before the charger is joined on, or as its sheet says. 500 volts can break what is inside it.',
      show: {
        t: 'table',
        rows: [
          ['Test', 'It should read', 'Here'],
          ['R1+R2, and polarity', 'Low, and as you worked out', '{read r1r2: EV charge point}'],
          ['Insulation, 500\u00a0V', 'Over 1\u00a0MΩ, and far more if new', '{read ir: EV charge point}'],
        ],
      },
    },
    {
      title: 'Live tests',
      words: 'Now it is live. Cover on, dry hands, and nobody else near it.',
      show: {
        t: 'table',
        rows: [
          ['Test', 'It should read', 'Here'],
          ['Zs, without tripping', '{max read: EV charge point} or less', '{read zs: EV charge point}'],
          ['RCD at 30\u00a0mA', '300\u00a0ms or less', '{read rcd: EV charge point}'],
        ],
      },
    },
    {
      title: 'Now with the adaptor',
      words: 'First touch the pad on it that looks for a live earth. If it lights, touch nothing else. Turn it off at the board, and find out why.',
      show: {
        t: 'table',
        rows: [
          ['Set the adaptor to', 'The charger should'],
          ['No car', 'Give no volts at the plug'],
          ['Charging', 'Click on, and give 230 volts'],
          ['A fault, or no earth', 'Turn off at once, and say so'],
        ],
      },
    },
    {
      title: 'Watch it give way',
      words: 'Put a car on it, or a load on the adaptor. Then turn on the shower and the oven. With a clamp fitted, the charger’s own figure has to come down within seconds. Test what looks after a broken neutral too, the way its maker says.',
      show: { t: 'parts', of: 'load-limit', lit: ['Car', 'Main fuse'] },
      ask: {
        q: 'The shower is on, and the charger still takes 32. The limit was set to 60 on the app. What now?',
        answers: ['Leave it. The main fuse will look after it', 'Tell them not to shower while it charges', 'Find out why, or set the charger lower until you do'],
        right: 3,
        why: 'The clamp may be on the wrong wire, the wrong way round, or not joined up. A main fuse does not blow at 61 amps. It gets hot, and stays hot.',
      },
    },
    {
      title: 'Show them, and write it down',
      words: '- How to start it, stop it, and turn it off in a hurry\n- It is set to wait for the quiet hours, and may take ten minutes to start. It is not broken\n- An installation certificate for the circuit, and a record for the charger\n- The network operator is told within 28 days, and Building Control through your scheme',
      look: { view: 'certificate', form: 'ev', find: 'Smart charging' },
    },
    {
      title: 'Before you finish',
      words: '- Every spare hole has a plug, and the seal is whole\n- It started, and it stopped, with a car or the adaptor\n- The limit works with the house busy\n- The RCD turned it off\n- The customer has started it by themselves',
      show: { t: 'parts', of: 'car-charger' },
    },
  ],
} satisfies Written
