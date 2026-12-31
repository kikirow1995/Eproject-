// Which fuse goes in a plug, from the watts on the plate: 3 A up to about 700 W and 13 A over that, which is what the makers of plugs and of appliances
// go by (BS 1363, BS 1362). What each size of flex carries is in src/elec/bs7671.ts. The watts and the fuses are those of the appliances on the build.

import type { Written } from '../../lessons'

const HERE = { building: 'House', floor: 'Ground floor', room: 'Kitchen / diner' }

export default {
  title: 'Which fuse goes in a plug',
  about: 'Work out the fuse from the plate, change it, and know what it means when it blows',
  level: 1,
  build: 'home',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'The fuse in a plug is there for the lead. If a wire in it is cut or crushed, the fuse blows before the lead can burn. Too big a fuse lets a thin lead burn. Too small a one blows with nothing wrong.',
      look: { view: 'room', ...HERE, towards: 'top' },
      on: [
        { t: 'asset', name: 'Toaster', ...HERE },
        { t: 'asset', name: 'Microwave', ...HERE },
      ],
    },
    {
      title: 'What you need',
      words: 'A screwdriver, and fuses of 3, 5 and 13 A with BS\u00a01362 on them. They are all the same size, so the wrong one goes in just as well as the right one.',
      warn: 'Pull the plug out of the socket first, and keep it where you can see it.',
      show: { t: 'parts', of: 'plug', lit: ['Fuse'] },
    },
    {
      title: 'Read its plate',
      words: 'The plate is underneath or on the back. It says how many watts the thing takes. This one is off a vacuum cleaner, and says 900 W.\nIf it says amps and not watts, you have what you need already.',
      show: { t: 'parts', of: 'plate', lit: ['Power'] },
    },
    {
      title: 'Watts into amps',
      words: 'Divide the watts by 230. 3 A is 690 W, so a 3 A fuse does for anything up to about 700 W. Over that it is 13 A, up to 3000 W.',
      show: {
        t: 'table',
        rows: [
          ['In this house', 'Watts', 'Amps', 'Fuse'],
          ['Kettle', '{watts of: Kettle}', '{amps of: Kettle}', '{fuse of: Kettle}'],
          ['Toaster', '{watts of: Toaster}', '{amps of: Toaster}', '{fuse of: Toaster}'],
          ['Floor lamp', '{watts of: Floor lamp}', '{amps of: Floor lamp}', '{fuse of: Floor lamp}'],
        ],
      },
    },
    {
      title: 'When it is 5 A',
      words: 'A television or a computer takes a lot for an instant as it is switched on, and that may blow a 3 A fuse. Many makers ask for 5 A. This television takes {watts of: TV, 55 inch}, and has {fuse of: TV, 55 inch} in its plug.',
      check: 'What the maker says comes first. It is on the plate, on the plug, or in the book.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Living room', towards: 'right' },
      on: [{ t: 'asset', name: 'TV, 55 inch' }],
    },
    {
      title: 'Look at the lead as well',
      words: 'Somebody may have put a thinner lead on it. The size is printed along the sheath. The thing may not take more than its lead can carry, and the thinnest never has more than 3 A in front of it.',
      show: {
        t: 'table',
        rows: [
          ['Size of the lead', 'It carries', 'Enough for'],
          ['0.5 mm²', '3 A', '690 W'],
          ['0.75 mm²', '6 A', '1380 W'],
          ['1.25 mm²', '13 A', '3000 W'],
        ],
      },
    },
    {
      title: 'Change it',
      words: 'Take the cover off, or lift the little carrier between the pins. Lever the old fuse out, and push the new one in until it clips at both ends. A loose fuse gets hot and browns the plug.\nWhile it is open, pull each wire: they stay put.',
      show: { t: 'parts', of: 'plug', lit: ['Fuse', 'Cord grip', 'Earth', 'Neutral', 'Line'] },
    },
    {
      title: 'Is it the fuse?',
      words: 'It is dead, and its socket is not. Take the fuse out, and put a lead on each end. A good one reads close to 0 Ω. This one has blown.',
      check: 'If the new one blows too, stop: the fault is in the lead or the thing.',
      warn: 'Never foil, and never a bigger fuse because the right one keeps blowing.',
      show: { t: 'meter', dial: 'low-ohms', reads: 'Open', good: false, leads: [{ to: 'One end of the fuse', tone: 'red' }, { to: 'The other end', tone: 'black' }] },
    },
    {
      title: 'It works, so is it right?',
      words: 'This lamp takes {watts of: Floor lamp}. It works, and there is a 13 A fuse in its plug.',
      look: { view: 'room', building: 'House', floor: 'Ground floor', room: 'Living room', towards: 'left' },
      on: [{ t: 'asset', name: 'Floor lamp' }],
      ask: {
        q: 'What do you do?',
        answers: ['Leave it: it works', 'Take the fuse out: a lamp has no need of one', 'Put a 3 A one in'],
        right: 3,
        why: 'The lead of a lamp is thin. With 13 A in front of it, it can get hot enough to burn before the fuse goes, and until then nothing shows.',
      },
    },
    {
      title: 'Before you finish',
      words: '- The fuse is right for the watts, or is what the maker asks for\n- It says BS\u00a01362, and it is tight in its clips\n- The cover is back on, and its screw is tight\n- It works, and the fuse that you fitted is written down',
      show: { t: 'parts', of: 'plug', lit: ['Fuse'] },
    },
  ],
} satisfies Written
