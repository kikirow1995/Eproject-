// The most current that the supply can push through a fault, Ipf: how it is read where the supply comes in, and what it is held against. The method
// is that of IET Guidance Note 3 and BS 7671 643.7.3.201, what a breaker has to be able to break is 434.5.1, and twice line to neutral for three
// phases is what the app works with as well (src/elec). That a whole consumer unit may be good for more than its breakers is the maker's to say.

import type { Written } from '../../lessons'

const BOARD = 'Consumer unit'

export default {
  title: 'Prospective fault current',
  about: 'Read the most current that a fault can draw where the supply comes in, and see that every breaker in the board can stop it',
  level: 2,
  build: 'home',
  cover: 8,
  slides: [
    {
      title: 'What this is for',
      words: 'If line touches neutral at the board, the supply pushes through all that it can. That is the prospective fault current. A breaker has to stop it and stay in one piece. One that is too weak can burst, or weld shut and never let go.',
      look: { view: 'board', board: BOARD },
      on: [{ t: 'board', name: BOARD }],
    },
    {
      title: 'What you need',
      words: 'A tester that reads fault current: PFC, PSCC or Ipf on its dial. A clip for the earth, and what it takes to lock off.\nThis is live work, where nothing but the supplier’s fuse is behind you. Until you are signed off for it, have somebody beside you who is.',
      show: { t: 'kit', things: ['tester', 'leads', 'volts', 'proving-unit', 'lock', 'tag', 'gloves', 'form'] },
    },
    {
      title: 'Main switch off, earths on',
      words: 'Lock the main switch off. Then look at the main earth bar. For Ze you took one earth off. For this they all stay on, pipes and all, as you want the most that can ever flow.',
      check: 'Every earth is in its bar, and tight.',
      show: {
        t: 'terminals',
        of: 'earth-bar',
        cores: [
          { from: 'To the supplier', to: 'Supply', tone: 'green' },
          { from: 'To the board', to: 'Board', tone: 'green' },
          { from: 'Water pipe', to: 'Water', tone: 'green' },
          { from: 'Gas pipe', to: 'Gas', tone: 'green' },
        ],
        good: true,
      },
    },
    {
      title: 'Put the leads on',
      words: 'Green clip on the main earth bar first. Then black on the neutral coming in, and red on the line coming in, last. Look at the tester’s lights before you press.',
      warn: 'The two terminals where the supply comes in are live. Fingers stay behind the guards.',
      show: { t: 'origin', earth: 'on', dial: 'pfc' },
    },
    {
      title: 'Read it both ways',
      words: 'Line to neutral, and then line to earth. Some testers do the two from one press. The higher of them is the one that counts. Here they are much the same, as outside the house neutral and earth are one wire.',
      check: 'The higher one is {pfc}.',
      show: { t: 'origin', earth: 'on', dial: 'pfc', reads: '{pfc}', good: true },
    },
    {
      title: 'It is the loop, upside down',
      words: 'The tester reads a loop, and divides 230 V by it. A low loop is a high current. So if you know one you can check the other in your head.',
      show: {
        t: 'table',
        rows: [
          ['The loop', 'The current'],
          ['1 Ω', '0.23 kA, which is 230 A'],
          ['{ze}, as here', '{pfc}'],
          ['0.05 Ω, near a substation', '4.6 kA'],
        ],
        mark: [3, 2],
      },
    },
    {
      title: 'What each breaker can stop',
      words: 'It is on the front, in a box of its own: 6000 is 6000 A, or 6 kA. On some it is 10000, or 3000. Look at every one of them, and not only the first.',
      show: { t: 'parts', of: 'breaker', lit: ['Breaking capacity'] },
    },
    {
      title: 'Hold one against the other',
      words: 'It is most where the supply comes in, and falls with every metre of cable after that. So the first board is the one that matters most, and the one in the garage has less to stop.',
      check: 'Both are well under what the breakers can stop.',
      show: {
        t: 'scale',
        marks: [
          { name: 'The garage board', at: '{ipf: Garage CU}' },
          { name: 'Where it comes in', at: '{pfc}' },
        ],
        most: { name: 'What a breaker can stop', at: '6 kA' },
      },
    },
    {
      title: 'If it reads more than the breaker',
      words: 'Close to a substation it can. Then the board may still be good, if its maker has tried the breakers and the supplier’s fuse together. It is on the label in the lid, or in the maker’s sheet.',
      show: { t: 'table', rows: [['The maker says', 'Then'], ['16 kA for the whole unit, behind the supplier’s fuse', 'It is good up to that'], ['Nothing', 'Change what is too weak']], mark: [2, 2] },
      ask: {
        q: 'It reads 7.2 kA, and the breakers say 6000. What now?',
        answers: ['Leave it: a fault like that is rare', 'Change every breaker', 'Find what the maker says for the whole unit'],
        right: 3,
        why: 'The fuse in front takes a share of a fault like that. Most consumer units here are tried to 16 kA with it. If yours does not say so, it is not good enough.',
      },
    },
    {
      title: 'On three phases',
      words: 'Between two lines it is more than from line to neutral. Read each line to neutral, take the highest, and double it. That is a little more than it will be, and that is the safe side to be on. A tester that reads line to line will tell you straight.',
      show: { t: 'table', rows: [['The supply', 'What to write'], ['One phase', 'The highest, as it is'], ['Three phases', 'The highest line to neutral, twice']] },
    },
    {
      title: 'Write it down',
      words: 'It goes in kA with the supply, beside Ze. Each board after the first has a box of its own. On the line of each circuit is a box for what its breaker can stop: hold the two together as you fill it in.',
      look: { view: 'certificate', form: 'eic', find: '{pfc}' },
    },
    {
      title: 'Before you finish',
      words: '- Leads off, red first, and the covers back on\n- The higher of the two is written down, in kA\n- Every breaker can stop more than that, or the maker says that the whole unit can\n- Lock and tag off, main switch on, and a light tried',
      show: { t: 'parts', of: 'breaker' },
    },
  ],
} satisfies Written
