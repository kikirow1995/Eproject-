// The long test of emergency lights that is done every year, checked against BS EN 50172:2024 and BS 5266-1:2025: every fitting is lit from its
// battery for the whole of the time it was made for. How it is made safe for whoever is in the building, and the day that the batteries take to
// charge, are what the report in the app says too (src/certs/formsEmergency.ts). The short test of every month is a lesson of its own.

import type { Written } from '../../lessons'

/** One of the seven on the first floor, counted from the left. The first, second, fourth and last are in the open-plan office. */
const light = (n: number) => ({ t: 'item', name: 'Emergency luminaire', building: 'Harbour House', floor: 'First floor', n }) as const

export default {
  title: 'Emergency lights, yearly',
  about: 'Run every emergency light from its battery for its full time, without leaving anybody in the dark',
  level: 2,
  build: 'work',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'The monthly test shows that the lights come on. This one shows that they stay on: every one of them runs from its battery for as long as it was made for, which is three hours in most buildings.\nYou open nothing. The danger is afterwards, when all the batteries are flat.',
      look: { view: 'plan', building: 'Harbour House', floor: 'First floor' },
      on: [light(1), light(2), light(4), light(7)],
    },
    {
      title: 'Choose the day, then the lights',
      words: 'After it, the building has nothing to light the way out until they have charged, which can take 24 hours. So do it before a day when nobody is in.\nIf there is no such day, do half of them, where the switches let you: every other one today, and the rest next week.',
      look: { view: 'plan', building: 'Harbour House', floor: 'First floor' },
      on: [light(1), light(3), light(5), light(7)],
    },
    {
      title: 'What you need',
      words: '- The list of every fitting, with its number and how long it should last\n- A torch for yourself, and one for anybody who stays in\n- Enough time. Three hours, and a walk round before and after',
      show: { t: 'kit', things: ['form', 'key', 'torch', 'book'] },
    },
    {
      title: 'Before the mains goes off',
      words: '- Whoever runs the building has said yes to the day\n- Everybody who is in knows that the lights cannot be counted on until tomorrow\n- Dark stairs and rooms with no windows are kept shut, or somebody walks round them\n- You have seen a charging light on every fitting',
      show: { t: 'parts', of: 'emergency-light', lit: ['Charging light'] },
    },
    {
      title: 'Start the clock',
      words: 'Turn off the test switch, or the breaker for the lights, and write down the time. A breaker takes the ordinary lights with it, so see first that nobody is on a stair or up a ladder.',
      check: 'Every lamp comes on, and every charging light goes out.',
      show: { t: 'parts', of: 'emergency-light', lit: ['Test switch', 'Lamp'] },
    },
    {
      title: 'Three walks round',
      words: 'Take the list, and go by the numbers. A lamp that has dimmed so far that you would not trust it on a stair has not lasted.',
      show: {
        t: 'table',
        rows: [
          ['When', 'What you look for'],
          ['At the start', 'Every one of them is lit'],
          ['About half way', 'Any that has gone out, and at what time'],
          ['Just before the end', 'Every one is still lit, and bright enough'],
        ],
      },
      ask: {
        q: 'One of them goes out after two hours and ten minutes. It is made for three hours. What do you write?',
        answers: ['It passed, as it was on for most of it', 'It failed, and when it went out', 'Nothing, and you try it again next month'],
        right: 2,
        why: 'It lasts the whole time or it fails. A battery only gets weaker, so next year it would be out sooner still.',
      },
    },
    {
      title: 'Put the mains back',
      words: 'Turn it on at the end of the three hours and not later. Going on until they die harms the batteries. Then walk round once more.',
      check: 'Every charging light is lit again. One that is not has no mains, or a battery that has gone.',
      show: { t: 'parts', of: 'emergency-light', lit: ['Charging light', 'Battery'] },
    },
    {
      title: 'Until they are full',
      words: 'It is not over when the charging lights come on. That only says that they have started.',
      show: { t: 'kit', things: ['torch', 'phone', 'form'] },
      ask: {
        q: 'You put the mains back at four in the afternoon. There is a party on the second floor at seven. Is that all right?',
        answers: ['Yes, as the charging lights are on', 'Yes, if you are on the end of the phone', 'No. If the mains fails they would be in the dark'],
        right: 3,
        why: 'Three hours of charging is not enough. Move the party, or have people with torches on every stair.',
      },
    },
    {
      title: 'Has the building changed?',
      words: 'Once a year, look with fresh eyes. A new wall or a tall cupboard can leave a corner dark, or hide a sign.',
      show: {
        t: 'table',
        rows: [
          ['There has to be a light close to', 'And also'],
          ['Every door that is a way out', 'Outside it, too'],
          ['Every stair and every step', 'Every turn, and where two ways meet'],
          ['Call points and extinguishers', 'First aid'],
        ],
      },
    },
    {
      title: 'When one has failed',
      words: 'It is mended as soon as it can be, and something stands in for it until then. Batteries are made to last four or five years. If several of one age have gone, the rest will not be long.\nWrite the date on a new battery, and give it a day to charge. Then test it for the full time.',
      show: { t: 'parts', of: 'emergency-light', lit: ['Battery'] },
    },
    {
      title: 'Write it up',
      words: 'The report has every fitting on it, by its number: how long it is made for, how long it lasted, and whether it passed. It stays with the log book, where a fire officer or an insurer can ask to see it.',
      look: { view: 'certificate', form: 'el-periodic', find: 'full duration' },
    },
    {
      title: 'Before you finish',
      words: '- The mains is back on, and every charging light is lit\n- They know how long it is until they can count on the lights\n- Each one that failed is on paper, and somebody is mending it\n- The log book has the day, the time and your name',
      look: { view: 'room', building: 'Harbour House', floor: 'First floor', room: 'Open-plan office', towards: 'bottom' },
      on: [{ t: 'item', name: 'Illuminated exit sign', room: 'Open-plan office' }],
    },
  ],
} satisfies Written
