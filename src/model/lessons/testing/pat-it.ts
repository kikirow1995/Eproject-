// Screens, computers and printers in an office. The limits are those of src/elec/pat.ts. A small current for the earth, and 250 V or the leakage in place
// of 500 V, are what the 5th edition of the IET Code of Practice has for equipment with electronics in it. The rest is how it is gone about.

import type { Written } from '../../lessons'

const FIRST = { building: 'Harbour House', floor: 'First floor' }
const PRINTER = { t: 'asset', name: 'Printer, laser', ...FIRST, room: 'Print room' } as const

export default {
  title: 'PAT: computers',
  about: 'Test what is on a desk without losing anybody’s work, and without harming what is inside it',
  level: 1,
  build: 'work',
  cover: 1,
  slides: [
    {
      title: 'What this is for',
      words: 'An office has more of these than of anything else, and nearly all of them pass. What goes wrong is somebody’s work, lost because a plug was pulled. So a good part of this is how you go about it.',
      look: { view: 'room', ...FIRST, room: 'Open-plan office' },
    },
    {
      title: 'Ask, save, shut down',
      words: 'Ask whoever sits there. They save their work, and they shut it down. Never hold the button in to make it go off. A server, a till or the telephones: only together with whoever looks after them.',
      warn: 'If nobody can say yes, it is not tested today. Write that down.',
      look: { view: 'room', ...FIRST, room: 'Open-plan office', towards: 'bottom' },
    },
    {
      title: 'See what you have',
      words: 'A laptop is fed through a small box on its lead, and that box is what you test. With three pins where its lead goes in, it may well be class I. As always, the plate says so, and not the look of it.',
      show: {
        t: 'table',
        rows: [
          ['What', 'Mostly', 'So you test'],
          ['A screen', 'Class I', 'Earth and insulation'],
          ['A big printer', 'Class I', 'Earth and insulation'],
          ['The box of a laptop', 'Class II', 'Insulation, and what leaks'],
        ],
      },
    },
    {
      title: 'Leads that come off',
      words: 'Most have a lead that pulls out at the back. Next week it may feed something else, so it has a number of its own, and is tested as a lead. Look at the plug, at the fuse, and at the end that goes into the machine.',
      show: { t: 'parts', of: 'plug', lit: ['Fuse', 'Cord grip'] },
    },
    {
      title: 'Look under the desk',
      words: 'One lead plugged into another, a heater on the same block as the screens, a lead under the wheels of a chair. You find more there than the tester ever will. Tell somebody the same day, and put right what you may.',
      show: { t: 'parts', of: 'extension', lit: ['Sockets', 'Lead'] },
    },
    {
      title: 'Its earth, with a small current',
      words: 'Set the tester to IT, or to its low earth current: 200 mA at most. The 10 or 25 A that some of them use can harm what is inside. Clip on to a bare screw at the back.',
      check: 'At most 0.1 Ω, and the bit more that its lead has. Keep the clip off the data sockets.',
      show: { t: 'meter', dial: 'pat-earth', reads: '{read earth of: Printer, laser}', good: true, leads: [{ to: 'A bare screw at the back', tone: 'black' }] },
    },
    {
      title: 'If it reads nothing',
      words: 'Not all the metal on a screen is joined to its earth. A trim or a foot may be joined to nothing, and be meant so. Try a screw close to where the lead goes in. Nothing there either? Test the lead by itself. Then find out from the maker what is meant to be earthed, before you pass it.',
      show: { t: 'meter', dial: 'pat-earth', reads: 'Open', leads: [{ to: 'The trim at the front', tone: 'black' }] },
    },
    {
      title: 'Its insulation, at 250 V',
      words: '500 V can harm electronics, or be held down by the surge protection. So take 250 V. If even that is too much for it, leave it out, and measure what leaks while the thing is running.',
      show: {
        t: 'table',
        rows: [
          ['Test', 'It has to be'],
          ['Class I, to the case', 'At least 1 MΩ'],
          ['Class II, to the case', 'At least 2 MΩ'],
          ['What leaks, running', 'At most 5 mA'],
        ],
      },
    },
    {
      title: 'Bring it back up',
      words: 'Plug it in where it was, switch it on, and wait until it is up. Let whoever sits there see that it works while you are still beside them. What does not start when you have gone was your doing, whatever was wrong with it.',
      look: { view: 'room', ...FIRST, room: 'Print room' },
      on: [PRINTER],
    },
    {
      title: 'Nobody at the desk',
      words: 'The computer is on, with somebody’s work open on it. They are out until three, and you want to be gone by two.',
      look: { view: 'room', ...FIRST, room: 'Open-plan office', towards: 'left' },
      ask: {
        q: 'What do you do?',
        answers: ['Leave it, and write down that it was in use', 'Save it for them, and shut it down', 'Pull the plug: it will save by itself'],
        right: 1,
        why: 'It is not yours to shut down. In use is an honest answer on a certificate, and you can come back for it. You can still look over what is in sight.',
      },
    },
    {
      title: 'Before you finish',
      words: '- Everything that you unplugged is up again, and somebody has seen it\n- Each lead that comes off has its own number and label\n- What you could not test is written down, with the reason\n- What you found under the desk has been said to somebody',
      look: { view: 'room', ...FIRST, room: 'Open-plan office' },
    },
  ],
} satisfies Written
