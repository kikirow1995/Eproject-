// The test of a fire alarm that the people in a building do for themselves every week, checked against BS 5839-1:2025, Section 6, and against
// what the fire and rescue services tell people who run a building: a different call point each week, at the same time in working hours, for no
// more than about a minute, with the receiving centre told before and after. The six-monthly service is a lesson of its own.

import type { Written } from '../../lessons'

const PANEL = [{ t: 'item', name: 'Fire alarm panel' }] as const
/** By the front door, and by the stairs. */
const DOOR = { t: 'item', name: 'Manual call point', room: 'Entrance lobby', n: 2 } as const
const STAIRS = { t: 'item', name: 'Manual call point', room: 'Entrance lobby', n: 1 } as const

export default {
  title: 'The weekly fire alarm test',
  about: 'Set off one call point, see that the sounders and the panel do what they should, and write it in the log book',
  level: 1,
  build: 'work',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'A call point is the red box that somebody pushes when they see a fire. Once a week one of them is set off, to show that the alarm still works and can be heard. The people in the building usually do it, and may ask you to show them how.\nYou open nothing, so nothing has to be dead.',
      look: { view: 'room', room: 'Entrance lobby', towards: 'top' },
      on: [DOOR],
    },
    {
      title: 'Tell people first',
      words: '- If the alarm is linked to a receiving centre, ring them, or the fire service may be sent\n- Tell everybody in the building when it will be\n- Keep to the same day and time each week, in working hours',
      warn: 'If it rings for longer than you said it would, it is real, and everybody leaves.',
      show: { t: 'kit', things: ['key', 'phone', 'book', 'pen'] },
    },
    {
      title: 'Look at the panel',
      words: 'You want the green light for the mains, and no others. A yellow light is a fault, or a part of the alarm that has been switched off. Write down what it says, and tell whoever looks after the alarm.',
      warn: 'Do not just reset a fault and carry on.',
      show: { t: 'parts', of: 'fire-panel', lit: ['Mains light', 'Fault light'] },
    },
    {
      title: 'A different one each week',
      words: 'These two are by the ways out of the lobby, and there are more upstairs. Take another one each week until all of them have had a turn. The log book says which was last.',
      look: { view: 'plan', building: 'Harbour House', floor: 'Ground floor', room: 'Entrance lobby' },
      on: [DOOR, STAIRS],
    },
    {
      title: 'Set it off with the key',
      words: 'Lift the cover. Push the test key into the slot under the window until the window drops. In a fire, somebody would do that with a thumb. With the key, nothing gets broken.',
      check: 'A coloured band shows in the window, and the alarm starts at once.',
      show: { t: 'parts', of: 'call-point', lit: ['Test key', 'Window'] },
    },
    {
      title: 'Listen on every floor',
      words: 'Have somebody on each floor, or walk round while it rings. You should hear it plainly in every room, with the doors shut. Look for the beacons flashing. Doors that magnets hold open should let go and shut.\nA minute is long enough.',
      look: { view: '3d', building: 'Harbour House', whole: true },
      on: [
        { t: 'item', name: 'Sounder / beacon', room: 'Entrance lobby' },
        { t: 'item', name: 'Sounder / beacon', room: 'Open-plan office' },
        { t: 'item', name: 'Sounder / beacon', room: 'Sales' },
      ],
    },
    {
      title: 'What the panel says',
      words: 'It should show a fire in the zone where that call point is. The plan beside it shows where each zone is.',
      show: { t: 'parts', of: 'fire-panel', lit: ['Zone lights', 'Zone plan'] },
      ask: {
        q: 'You set off the call point by the front door. All the sounders ring, but the panel shows the top floor. What now?',
        answers: ['Nothing. The alarm went off, so it works', 'Reset it, and see if it is right next week', 'Write it down, and have it put right now'],
        right: 3,
        why: 'The fire crew go where the panel sends them. The right zone matters as much as the noise.',
      },
    },
    {
      title: 'Put it back',
      words: '- Silence the sounders\n- Put the call point back with the key, until the band has gone\n- Reset the panel, and close the cover over the call point',
      check: 'The green light, and nothing else. A panel does not reset while a call point is still in.',
      show: { t: 'parts', of: 'fire-panel', lit: ['Silence', 'Reset'] },
    },
    {
      title: 'If something is not right',
      words: 'Tell the person in charge of the alarm before you leave, and not by a note on a desk.',
      show: {
        t: 'table',
        rows: [
          ['What it does', 'What to do'],
          ['No sound anywhere', 'There is no alarm. Say so at once: it cannot wait'],
          ['One sounder is silent', 'Nobody there would hear a fire. Have it put right'],
          ['It will not reset', 'Look for a call point that is still in, or smoke'],
        ],
      },
    },
    {
      title: 'Write it in the log book',
      words: 'Do it every time, and most of all when something was wrong. It shows which call point is next, and it is what an inspector asks for.',
      show: {
        t: 'table',
        rows: [
          ['What to write', 'For example'],
          ['The day and the time', 'Monday, 10 am'],
          ['Which call point', 'By the front door'],
          ['What it did, and your name', 'All rang, right zone, reset. Sam Carter'],
        ],
      },
    },
    {
      title: 'Before you finish',
      words: '- The panel shows the green light and nothing else\n- The receiving centre had the signal, and knows that the test is over\n- People know that the next time it rings, it is real\n- The log book is written up, with whatever was wrong',
      look: { view: 'room', room: 'Entrance lobby', towards: 'left' },
      on: [...PANEL],
    },
  ],
} satisfies Written
