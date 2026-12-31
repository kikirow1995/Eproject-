// Why a fire alarm goes off when there is no fire, and how the cause is found. The four kinds, and that two from the same place are looked into, are
// checked against BS 5839-1 and what the fire industry teaches. Which detector goes where is what the app itself says (src/elec/looks/alarms.ts).

import type { Written } from '../../lessons'

const kitchen = { t: 'room', name: 'Kitchen', floor: 'First floor' } as const

export default {
  title: 'False fire alarms',
  about: 'What a zone is, how to read the panel before anybody resets it, and how to find what set it off',
  level: 2,
  build: 'work',
  cover: 2,
  slides: [
    {
      title: 'What this is for',
      words: 'An alarm that goes off for nothing teaches people to stay at their desks. The next one may be a fire. Nearly every false alarm has a cause that you can find, if you get there before somebody has pressed reset.\nUntil somebody has been to look, treat it as a fire.',
      look: { view: 'room', building: 'Harbour House', floor: 'Ground floor', room: 'Entrance lobby', towards: 'left' },
      on: [{ t: 'item', name: 'Fire alarm panel' }],
    },
    {
      title: 'What a zone is',
      words: 'The building is cut up into zones, so that the panel can send people to the right part of it. A zone is one floor, or part of one. Stairs are usually a zone of their own. The plan of them is beside the panel.',
      show: { t: 'parts', of: 'zones' },
    },
    {
      title: 'Read it before you reset it',
      words: '- The time, and the zone. A newer panel names the detector as well\n- Go there. The one that set it off has a red light on, and the light goes out when you reset\n- Ask whoever was there what they were doing',
      show: { t: 'parts', of: 'fire-panel', lit: ['Zone lights', 'Zone plan', 'Reset'] },
      ask: {
        q: 'You arrive and the panel is clear. Reception reset it to stop the noise. What have you lost?',
        answers: ['Only the noise', 'The light on the detector, and with it the place', 'The mains to the panel'],
        right: 2,
        why: 'Look in the panel’s own memory, if it has one, and ask them to leave it next time. Silence stops the noise, and loses nothing.',
      },
    },
    {
      title: 'What kind was it?',
      words: 'There are four kinds, and a person can be two of them. Decide which it was, and write that in the log book, as each has a different cure.',
      show: {
        t: 'table',
        rows: [
          ['What it was', 'For example'],
          ['Something like smoke', 'Steam, toast, dust, spray'],
          ['The equipment', 'Damp in a joint, a worn detector'],
          ['A person', 'Meaning well, or meaning harm'],
        ],
      },
    },
    {
      title: 'What was going on there?',
      words: 'Go at the time of day that it happens.',
      show: {
        t: 'table',
        rows: [
          ['What you find', 'What usually cures it'],
          ['A kettle, a toaster or a shower', 'A detector that looks for heat, or a better place'],
          ['Building work', 'Covers for the day, and somebody on watch'],
          ['Dust, or insects inside', 'Clean it, or change it'],
        ],
      },
    },
    {
      title: 'The right one for the room',
      words: 'Smoke detectors do not belong where there is steam, cooking or dust. One that looks for heat takes a little longer, and does not mind any of those.',
      look: { view: 'plan', building: 'Harbour House', floor: 'First floor', room: 'Kitchen' },
      on: [kitchen],
      ask: {
        q: 'The alarm goes off on this floor most days at about one. What do you look at first?',
        answers: ['The batteries in the panel', 'The call points on the stairs', 'What is cooking, and what is on the ceiling near it'],
        right: 3,
        why: 'Every day at lunchtime is not a fault in a wire. It is a toaster.',
      },
    },
    {
      title: 'When it is the equipment',
      words: 'It goes off with nobody there, or at any time of day.\n- Look for water: a stained ceiling, a green joint, a call point on an outside wall\n- Change the detector for a good one of its kind, with the same address. If the trouble stops, that was it\n- If it goes on, it is the base or the cable',
      show: { t: 'kit', things: ['ladder', 'torch', 'multimeter', 'pen'] },
    },
    {
      title: 'What you never do',
      words: '- Put a glove over it and go home\n- Take it down and leave the base empty\n- Turn off a zone and tell nobody\nIf a part of it has to be off, it is written in the log book, somebody walks round there, and it is on again the same day.',
      show: { t: 'parts', of: 'fire-panel', lit: ['Fault light', 'Key'] },
    },
    {
      title: 'When it comes back',
      words: 'Two from the same place means that the cure has not been found, and one more reset will not find it. Change the detector for another kind, move it, or bring in whoever designed the alarm. Then write down what was changed, and who agreed to it.',
      show: { t: 'parts', of: 'detector-gaps', lit: ['Detector'] },
    },
    {
      title: 'Before you finish',
      words: '- You know what set it off, or it is still being looked for and everybody knows that\n- Nothing is covered, taken down or switched off\n- The panel shows the green light and nothing else\n- The log book has the time, the place, the kind and the cure',
      show: { t: 'parts', of: 'fire-panel', lit: ['Mains light'] },
    },
  ],
} satisfies Written
