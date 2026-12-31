// The electricity that a building site runs on before there is a building. Checked against BS 7671 Section 704 (no use of the supplier's combined
// earth, a switch that turns everything off and can be locked, 30 mA on sockets up to 32 A, cables across roads), HSE HSG141 for who looks at it and
// when, and HSE HSG47 for digging near cables. Three months between inspections is what IET Guidance Note 3 has for a construction site.

import type { Written } from '../../lessons'

export default {
  title: 'Power on a building site',
  about: 'What is in it, why it has an earth of its own, where its cables may go, and who looks after it',
  level: 2,
  build: 'site',
  cover: 3,
  slides: [
    {
      title: 'What this is for',
      words: 'A site needs electricity long before there is a building to take it from. Its supply stands outdoors in all weathers, and everybody on the site uses it.\nIt is mains, and it can kill. Learn what is in it, so that you know when something is wrong with it.',
      look: { view: '3d', building: 'Plot 7', whole: true, from: 'top' },
    },
    {
      title: 'It belongs to one person',
      words: '- One electrician is named, and that name is on the cabinet\n- Only that person, or somebody they send, opens it, or adds to it\n- Everybody else may use the sockets, the test buttons and the off switch\n- You see something broken: turn it off, and tell them',
      show: { t: 'kit', things: ['key', 'lock', 'tag', 'phone'] },
    },
    {
      title: 'What is in the cabinet',
      words: 'It is made for the outdoors, and it is kept locked. One switch turns off the whole site. Anybody can get to that switch, and it can be locked off.',
      show: { t: 'parts', of: 'site-supply' },
    },
    {
      title: 'An earth of its own',
      words: 'A supplier will not usually let a site use its earth. If its neutral broke in the street, every steel frame and fence that was joined to it would be live, with people standing on wet ground beside it. So a rod is put in, and that is the earth.',
      show: { t: 'parts', of: 'site-supply', lit: ['Rod', 'Supplier’s earth'] },
      ask: {
        q: 'The rod reads 80 ohms. Will a fault to earth blow a fuse?',
        answers: ['Yes, a fuse always blows', 'No. The RCD has to turn it off', 'Yes, if the fuse is a small one'],
        right: 2,
        why: 'About three amps is all that 230 volts can push through 80 ohms. A fuse will carry that all day.',
      },
    },
    {
      title: 'So the RCDs matter',
      words: 'With a rod, they are the only thing that turns the power off when something goes live that should not.\nEvery socket up to 32 amps that is not on 110 volts has one of 30\u00a0mA. The one for the whole site is slower, so that a fault on one socket does not put everybody in the dark.',
      show: { t: 'parts', of: 'site-supply', lit: ['RCDs', 'Sockets'] },
    },
    {
      title: 'What it feeds',
      words: 'A hand tool goes on 110 volts. One on 230 is only for when nothing else will do the job, and it goes through an RCD of 30\u00a0mA.',
      show: {
        t: 'table',
        rows: [
          ['Volts', 'What for'],
          ['110', 'Hand tools, lead lamps and the lights on the walkways'],
          ['230', 'The office, the canteen, and the transformers'],
          ['400', 'Hoists, cranes and big mixers'],
        ],
      },
    },
    {
      title: 'Where the cables go',
      words: '- Up on posts, higher than anything that drives under them\n- Or in the ground, in a duct, and marked on the drawing\n- Or along a fence, out of the way\n- Never loose on a road or a path',
      warn: 'A wheel can break a cable inside, and leave no mark on it.',
      show: { t: 'parts', of: 'trench' },
    },
    {
      title: 'Before anybody digs',
      words: 'That goes for the temporary cables too. Every cable in the ground is live until it is proved dead. If one is hit, keep everybody away from it, and ring the number on the plan.',
      show: {
        t: 'table',
        rows: [
          ['First', 'Then'],
          ['Get the plans', 'Ask every company that has something in the ground'],
          ['Go over it with a locator', 'Mark what you find, on the ground'],
          ['Dig by hand to find it', 'Only then does a machine come near'],
        ],
      },
    },
    {
      title: 'Who looks, and when',
      words: 'Before the first person plugs in, it is inspected and tested, and it gets a certificate, the same as any other installation. The table is for every day after that.',
      show: {
        t: 'table',
        rows: [
          ['What', 'How often'],
          ['The test button on each RCD', 'Every shift'],
          ['A look at all of it', 'Every week, and after a storm'],
          ['Inspected, tested, and a report', 'Every three months'],
        ],
      },
    },
    {
      title: 'When it trips',
      words: 'Unplug everything that it feeds, then turn it on again. If it holds, plug things in one by one, and the one that trips it comes off the site. If it will not hold with nothing plugged in, it is a cable or the cabinet. Leave it off, and ring.',
      show: { t: 'parts', of: 'site-supply', lit: ['RCDs'] },
      ask: {
        q: 'It trips every time it rains. The foreman wants a bigger RCD in it by dinner. What do you say?',
        answers: ['Put one in, if it stops the trouble', 'Take the RCD out until it is dry', 'No. Water is getting in somewhere, so find it'],
        right: 3,
        why: 'It is telling you that current is going to earth outdoors, where people are. That is what it is there for.',
      },
    },
    {
      title: 'Before you finish',
      words: '- The cabinet is locked, and the off switch is not blocked\n- Every RCD has turned off with its button today\n- No cable is where a machine or a boot will find it\n- When it is no longer needed, it is made dead and taken away',
      show: { t: 'parts', of: 'site-supply', lit: ['Lock', 'Off switch'] },
    },
  ],
} satisfies Written
