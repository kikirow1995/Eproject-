// Keeping off what has been switched off: whose lock it is, what the tag says, two people on one circuit, and fuses. That it has to be locked and not
// taped is regulation 12 of the Electricity at Work Regulations as HSE HSG85 and the IET's page on safe isolation read it.

import type { Written } from '../../lessons'

const SUB = 'Sub-main DB-1'

export default {
  title: 'Locks and tags',
  about: 'Make sure that what you switched off stays off, when there are other people about',
  level: 1,
  build: 'work',
  cover: 5,
  slides: [
    {
      title: 'What this is for',
      words: 'In an office somebody will want their computer back. They find the breaker down, and put it up again while your hands are on the wires. A lock stops them. A tag tells them why, and who to ask.',
      warn: 'Off is not enough. It has to be off, and locked.',
      look: { view: 'board', board: 'DB-1' },
      on: [{ t: 'board', name: 'DB-1' }],
    },
    {
      title: 'What to carry',
      words: 'Lock-offs come in shapes, and no one of them fits every breaker. Carry a set. Your key opens your lock and no other: a bag of locks that all have the same key keeps nobody out.',
      show: { t: 'kit', things: ['lock-off', 'lock', 'key', 'tag', 'pen'] },
    },
    {
      title: 'How it goes on',
      words: 'Off first. Then the lock-off goes over the lever, the lock goes through it, and the tag goes on the lock.',
      check: 'Try to put it back on. The lever does not move, and nothing comes away in your hand.',
      show: { t: 'parts', of: 'lockoff' },
    },
    {
      title: 'What the tag says',
      words: 'Write it so that a stranger can act on it. An old tag with last month’s job on it is worse than none, because people stop reading them.',
      show: { t: 'table', rows: [['On the tag', 'So that'], ['Your name and number', 'They ring you, and nobody else'], ['What is off, and why', 'They know what it is that they would hurt'], ['The day and the time', 'They know that it is today’s']] },
    },
    {
      title: 'Two of you on one circuit',
      words: 'Then it has two locks. A hasp goes where the lock would go, and has room for several. Each of you puts on your own, and keeps your own key.',
      check: 'It cannot go on until the last lock is off.',
      show: { t: 'parts', of: 'hasp' },
    },
    {
      title: 'When it is fuses',
      words: `This office’s main panel feeds the first floor through fuses: {device: ${SUB}}. Lock its switch off. Where there is no switch to lock, take the fuses out and keep them with you, and put a locked blank where they were.`,
      warn: 'A fuse left on top of the board is there for anybody to put back.',
      look: { view: 'board', board: 'Main panel', off: [SUB], locked: true },
      on: [{ t: 'circuit', name: SUB }],
    },
    {
      title: 'There is no lock that fits',
      words: 'It is an old breaker, and nothing in your set will go on it.',
      show: { t: 'kit', things: ['lock-off', 'lock', 'tag'] },
      ask: {
        q: 'What do you do?',
        answers: ['Lock off whatever feeds it, further back', 'Put tape over it, with a tag', 'Ask somebody to stand beside it'],
        right: 1,
        why: 'Tape comes off with a thumb, and people get called away. Go back to the main switch or the isolator before it, and lock that. If that takes too much off, stop and ask whoever is in charge.',
      },
    },
    {
      title: 'Whose lock is it?',
      words: 'Only the one who put it on takes it off. If they have gone home with the key, ring them. Your firm has a way for a lost key, and it starts with being certain that nobody is on the job.',
      show: { t: 'parts', of: 'hasp', lit: ['Your lock', 'Their lock'] },
      ask: {
        q: 'The office wants its lights on. There is a lock on the breaker, and nobody to be seen. What now?',
        answers: ['Cut it off: they have gone', 'Leave it on, and ring the number on the tag', 'Feed the lights from another breaker'],
        right: 2,
        why: 'Nobody to be seen can mean somebody up in the ceiling with the wires in their hands.',
      },
    },
    {
      title: 'Before you finish',
      words: '- Everybody is off the job, and so are the tools\n- Every cover is back on\n- You say that it is going on, before it does\n- You take off your own lock and your own tag, and leave anybody else’s\n- If your firm keeps a record of what was isolated, it is filled in',
      look: { view: 'board', board: 'DB-1' },
      on: [{ t: 'board', name: 'DB-1' }],
    },
  ],
} satisfies Written
