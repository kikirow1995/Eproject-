// A lesson that nobody has written yet, as Claude would send one that was asked for: how it would first write it, with the name of one thing not
// quite as the build has it, and what it would put right once it had been told. For trying out how lessons are written, without having one written.

const SOCKETS = 'Sockets — ground floor'

export const LESSON = {
  do: 'new',
  title: 'A chart for the board',
  about: 'Find out what each switch in a board turns off, and write it down so that the next person can trust it',
  sort: 'installing',
  level: 1,
  build: 'home',
  slides: [
    {
      title: 'What the chart is for',
      words: 'One day somebody has to turn off one circuit, in the dark and in a hurry. The chart beside the board tells them which switch. It is made when the work is done, while it is still known what is on each.',
      look: { view: 'room', room: 'Utility' },
      on: [{ t: 'board', name: 'Consumer unit' }],
    },
    {
      title: 'What you need',
      words: 'A socket tester shows what has stopped, and never that it is safe to touch, so every cover stays where it is. A torch, a pen, labels, and the schedule to write on.',
      warn: 'Ask before you turn anything off. There may be a freezer on it, or something that somebody’s health depends on.',
      show: { t: 'kit', things: ['socket-tester', 'torch', 'form', 'pen', 'label'] },
    },
    {
      title: 'Turn off one, and only one',
      words: 'Start at the first switch. Turn it off and leave the rest on. Then go round, and find all that has stopped: every socket, every light, and everything that is wired straight in.',
      check: 'What stopped is on that circuit. What did not is on another.',
      look: { view: 'board', board: 'Consumer unit', off: [SOCKETS] },
      on: [{ t: 'circuit', name: SOCKETS }],
    },
    {
      title: 'Some of it you would not guess',
      words: 'The boiler here is on the ground floor sockets, by way of a fused spur. Turn the sockets off and the heating stops. If that is not on the chart, somebody will be looking for it one cold night.',
      look: { view: 'room', room: 'Utility' },
      on: [{ t: 'item', name: 'Boiler spur', room: 'Utility' }],
    },
    {
      title: 'A switch and its light',
      words: 'This switch is in the hall, on the ground floor. The light that it works is upstairs, on the landing.',
      look: { view: 'room', room: 'Hall' },
      on: [{ t: 'item', name: 'Stairs switch' }],
      ask: {
        q: 'You are going to change it. Which circuit has to be off?',
        answers: ['The lights upstairs, with the light that it works', 'The lights downstairs, as it is in the hall', 'Either of them'],
        right: 1,
        why: 'A switch is on the circuit of its light, whichever floor it is on. With only the lights downstairs off, this one is still live.',
      },
    },
    {
      title: 'What goes in each row',
      words: 'The number of the way, what it feeds, what protects it, and the size of its cable. There may be three that are only called sockets, so say which.',
      show: { t: 'table', rows: [['What it feeds', 'Device', 'Cable'], [SOCKETS, `{device: ${SOCKETS}}`, `{size: ${SOCKETS}}`], ['Cooker', '{device: Cooker}', '{size: Cooker}'], ['Electric shower', '{device: Electric shower}', '{size: Electric shower}']] },
    },
    {
      title: 'The same names everywhere',
      words: 'The label in the board, the chart and the certificate all call it by the same name, in the same order. No initials, and nobody’s own name: Tom’s room is somebody else’s next year.',
      look: { view: 'certificate', form: 'eic', find: 'Electric shower' },
    },
    {
      title: 'One for each board',
      words: 'The garage has a board of its own, so it has a chart of its own, beside it. The chart in the house says which switch feeds the garage.',
      look: { view: 'board', board: 'Garage CU' },
    },
    {
      title: 'Before you finish',
      words: '- Turn off any two, and see that what stops is what the chart says\n- Everything is on again, and whoever lives there knows it\n- The clocks and the heating are right after being off\n- The chart is fixed beside the board, where it will last, and there is a copy with the certificate',
      look: { view: 'board', board: 'Consumer unit' },
    },
  ],
}

/** The one thing that was not right in it. */
export const LESSON_RIGHT = { do: 'change', id: 'new', slides: [{ n: 4, on: [{ t: 'item', name: 'Boiler FCU (spur)', room: 'Utility' }] }] }
