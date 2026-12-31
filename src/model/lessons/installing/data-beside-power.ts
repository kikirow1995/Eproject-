// Data cable run by an electrician, beside the power. Checked against BS 6701, which has the 50 mm in the open or a divider, for safety, and
// BS EN 50174-2, which may ask for more to keep the network clean, and goes by how many power cables there are. The width of a bend, how far a pair
// may be untwisted and the 90 metres are what makers of the cable say of Cat 6, out of BS EN 50173-1. Power down a data cable has had a section of its
// own in BS 7671 since the amendment of 2026 (Section 716). The 24 to a bundle is the general rule of the makers, and not a limit out of that.

import type { Written } from '../../lessons'

const outlet = (room: string, n?: number) => ({ t: 'item', name: 'Data outlet', room, ...(n ? { n } : {}) }) as const

export default {
  title: 'Data cable beside power',
  about: 'Run network cable so that it is safe next to the mains, and still works when it is plugged in',
  level: 1,
  build: 'work',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'The computers, the phones, the Wi-Fi and the cameras all run on data cable, and it is often the electrician who puts it in. It is thin and easily spoiled, and for most of the way it goes beside power.\nThe data cable is safe to handle. What it runs beside may be live.',
      look: { view: 'plan', building: 'Harbour House', floor: 'Ground floor', room: 'Reception' },
      on: [outlet('Reception', 1), outlet('Reception', 2)],
    },
    {
      title: 'Why they are kept apart',
      words: 'There are two reasons, and the first of them is the one that hurts somebody.',
      show: {
        t: 'table',
        rows: [
          ['What happens', 'What comes of it'],
          ['The power cable is damaged where they touch', '230 volts on a lead that goes to a laptop'],
          ['They lie side by side for a long way', 'The power gets into the signal, and the network slows'],
        ],
      },
    },
    {
      title: 'How far apart',
      words: 'In the open, leave 50\u00a0mm at the least. Beside a lot of power cables, the drawing may ask for 200\u00a0mm or more. Then you go by the drawing. Where the two have to cross, cross straight over.',
      show: { t: 'parts', of: 'data-power' },
    },
    {
      title: 'In the same trunking',
      words: 'Each has its own side, with a divider between them. The divider goes all the way: round the bends, and behind the outlets too.',
      show: { t: 'parts', of: 'trunking-full', lit: ['Divider', 'Data', 'Power'] },
      ask: {
        q: 'The data side is full, and there is plenty of room on the power side. Can one more data cable go in there?',
        answers: ['Yes, if it is only one', 'Yes, if you tape it to the lid', 'No. Find it another way through'],
        right: 3,
        why: 'One is enough to carry 230 volts to somebody’s desk.',
      },
    },
    {
      title: 'Handle it gently',
      words: '- Pull it by hand, and steadily. If it will not come, find out why\n- No kinks. Once it has had one it is scrap, even when you have straightened it\n- No bend tighter than four times its width\n- Tie it loosely, with a strap that opens. A plastic tie pulled tight squashes the pairs',
      show: { t: 'kit', things: ['tape', 'rods', 'strippers', 'label'] },
    },
    {
      title: 'No more than 90 metres',
      words: 'That is from the cabinet to the outlet, along the way that the cable goes. All the cables for this building start here, in the comms room.',
      look: { view: 'plan', building: 'Harbour House', floor: 'First floor' },
      on: [{ t: 'item', name: 'Server cabinet' }],
      ask: {
        q: 'It is 84 metres on the plan. The cabinet is a floor up. Will it do?',
        answers: ['It may not. Add the ups, the downs and the loops', 'Yes, as it is under 90', 'Yes, if you leave no slack'],
        right: 1,
        why: 'Up to the ceiling, along, up a floor and down to the cabinet can be ten metres more than the plan shows.',
      },
    },
    {
      title: 'A number at both ends',
      words: 'Mark the cable at both ends before you pull it, and not after. Put the same number on the outlet, on the panel in the cabinet, and on the drawing. Forty cables that all look the same take a day to sort out.',
      show: { t: 'kit', things: ['label', 'pen', 'form'] },
    },
    {
      title: 'Make the end off',
      words: 'Take off no more of the sheath than you have to, and none of the insulation on the wires. Untwist 13\u00a0mm of each pair at the most. A punch-down tool pushes each wire home.\nThe outlet has two sets of colours, A and B. B is usual here. Use the same one at both ends.',
      show: { t: 'parts', of: 'data-cable', lit: ['Twist', 'Outlet'] },
    },
    {
      title: 'Test it before the ceiling goes up',
      words: 'A light on the switch is not a test.',
      show: {
        t: 'table',
        rows: [
          ['Tester', 'What it tells you'],
          ['Wire map', 'All eight wires go to the right place'],
          ['Certifier', 'It is as fast as it should be, with a report to hand over'],
        ],
      },
    },
    {
      title: 'Power down the data cable',
      words: 'The Wi-Fi points get their power down the same cable, at a voltage that is safe to touch. It warms the cable up, and a fat bundle cannot cool. Keep to 24 in a bundle, or as the drawing says.',
      look: { view: 'room', building: 'Harbour House', floor: 'Ground floor', room: 'Reception', towards: 'right' },
      on: [{ t: 'item', name: 'Wireless access point', room: 'Reception' }],
    },
    {
      title: 'Before you finish',
      words: '- Data and power are apart, or have a divider, all the way\n- Nothing is kinked, squashed or tied tight\n- Every cable has the same number at both ends\n- Every cable has been tested, and the results are saved\n- The spare is in a loose loop, not a tight coil',
      look: { view: 'room', building: 'Harbour House', floor: 'First floor', room: 'Comms room' },
      on: [{ t: 'item', name: 'Server cabinet' }],
    },
  ],
} satisfies Written
