// Hand tools on a building site: why they are on 110 volts, and what to look over before one is plugged in. Checked against HSE HSG141 (electrical
// safety on construction sites), which has the table of how often, HSG107 for what to look for, and BS EN 60309 for the colours and the pins.

import type { Written } from '../../lessons'

export default {
  title: 'Site tools on 110 volts',
  about: 'Know why sites use the yellow leads, and what to look over before you plug a tool in',
  level: 1,
  build: 'site',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'On a building site, leads are dragged, trodden on and left in puddles. So the hand tools there run on 110 volts from a yellow transformer, and not on 230.\nAll that you need is a few minutes and your eyes. Unplug the tool while you look at it.',
      look: { view: '3d', building: 'Plot 3', whole: true },
    },
    {
      title: 'Why it hurts less',
      words: 'Inside the transformer, the middle of the winding is joined to earth. The tool still gets its 110 volts. From either wire to earth, though, there are only 55.',
      warn: 'It is still a shock, and it can still throw you off a ladder.',
      show: { t: 'parts', of: 'site-transformer', lit: ['Middle to earth'] },
    },
    {
      title: 'Both wires are live',
      words: 'There is no neutral on 110 volts. The brown one and the blue one are both live, so a switch or an isolator has to break the two of them.',
      show: { t: 'parts', of: 'site-transformer', lit: ['To the tool'] },
      ask: {
        q: 'A 110\u00a0V light is switched off, by a switch in the brown wire only. Is the blue one dead?',
        answers: ['No. It is still live to earth, at 55\u00a0V', 'Yes, as blue is always the neutral', 'Yes, once the lamp has gone out'],
        right: 1,
        why: 'Unplug it, and prove that it is dead, before you open anything.',
      },
    },
    {
      title: 'Yellow, blue and red',
      words: 'The colour is the voltage. A plug for one does not go into another: the big earth pin is in a different place on the yellow one, and the red one has more pins.',
      warn: 'Never change a plug to make a tool fit the wrong socket.',
      show: { t: 'parts', of: 'site-plugs', lit: ['Earth pin'] },
    },
    {
      title: 'The plug and the lead',
      words: '- No cracks in the plug, and no bent or burnt pins\n- No cuts along the lead, and no tape on it\n- The grip at each end holds the outer sheath. If you can see brown or blue, it has pulled out',
      warn: 'Run your eye along the whole lead, and not only the two ends.',
      show: { t: 'parts', of: 'power-tool', lit: ['Plug', 'Lead', 'Cord grip'] },
    },
    {
      title: 'The tool itself',
      words: '- No cracks in the case, and it is dry\n- The guard is on, where it has one\n- The switch lets go when you do\n- The label says when it was last tested. It may have been dropped off a scaffold since, so you look at it all the same',
      show: { t: 'parts', of: 'power-tool', lit: ['Case', 'Switch', 'Label'] },
    },
    {
      title: 'Where the leads go',
      words: '- Keep the transformer by its socket. The lead on that side is at 230 volts, and short on purpose\n- The long lead goes on the yellow side\n- Take a lead right off its reel. Wound up, it can get hot enough to melt\n- Keep it dry, and out of the way through',
      look: { view: 'plan', building: 'Plot 3', floor: 'Ground floor' },
    },
    {
      title: 'How often it is checked',
      words: 'Look it over each time you pick it up. On top of that, the HSE suggests this, and a site may ask for more.',
      show: {
        t: 'table',
        rows: [
          ['', 'By who uses it', 'A full look', 'Tested'],
          ['110\u00a0V tools, leads', 'Weekly', 'Monthly', 'New to site, then 3 months'],
          ['230\u00a0V tools, leads', 'Every shift', 'Weekly', 'New to site, then monthly'],
          ['Site office', 'Monthly', '6 months', 'New to site, then yearly'],
        ],
      },
    },
    {
      title: 'When something is wrong',
      words: 'Stop using it. Unplug it, put a tag on it that says what is wrong, and hand it in.\nDo not tape over a cut, and do not put it back in the box. The next person will pick it up and trust it.',
      show: { t: 'kit', things: ['tag', 'pen'] },
    },
    {
      title: 'Which to use first',
      words: 'Take the first of these that will do the job.',
      show: {
        t: 'table',
        rows: [
          ['Best first', 'Why'],
          ['Battery tools', 'No lead to cut or to trip over'],
          ['110\u00a0V, from a transformer', 'No more than 55\u00a0V to earth'],
          ['230\u00a0V, through a 30\u00a0mA RCD', 'Only when nothing else will do. Press its test button first'],
        ],
      },
    },
    {
      title: 'Before you finish',
      words: '- Everything is unplugged, and the transformer is switched off\n- Leads are coiled loosely and put away dry\n- What is damaged has a tag on it, and somebody has been told\n- No lead is left where people walk or a machine drives',
      look: { view: '3d', building: 'Plot 3', floor: 'Ground floor' },
    },
  ],
} satisfies Written
